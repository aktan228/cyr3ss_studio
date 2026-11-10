import './liquid-metal-button.css'

let metalModules
const loadMetalModules = () => metalModules ??= Promise.all([
  import('react'), import('react-dom/client'), import('../components/ui/liquid-metal-button.jsx'),
])

// The intro uses the same metal component and releases its shader on arrival.
export function mountIntroSkipButton(intro) {
  if (!intro) return () => {}
  const fallback = intro.skip
  const host = document.createElement('div')
  host.className = 'intro-skip-metal'
  host.hidden = true
  document.body.append(host)
  // Fetch while the arrival loader is still visible, before the flight starts.
  const modules = loadMetalModules()
  modules.catch(() => {}) // The active mount below reports failures and keeps the fallback.
  let root = null, disposed = false, loading = false
  const dispose = () => {
    disposed = true
    observer.disconnect()
    const focused = host.contains(document.activeElement)
    host.remove()
    const mountedRoot = root
    root = null
    if (mountedRoot && window.requestIdleCallback) {
      window.requestIdleCallback(() => mountedRoot.unmount(), { timeout: 1200 })
    } else {
      mountedRoot?.unmount()
    }
    fallback.classList.remove('has-metal-button')
    if (intro.done && focused) document.querySelector('#home-brand')?.focus({ preventScroll: true })
  }
  const update = () => {
    if (intro.done) { dispose(); return }
    if (!intro.active || loading) return
    loading = true
    modules.then(([React, ReactDOM, component]) => {
      if (disposed || intro.done) return
      const focused = document.activeElement === fallback
      host.hidden = false
      root = ReactDOM.createRoot(host)
      // Commit before hiding the working fallback, preserving keyboard focus.
      root.render(React.createElement(component.LiquidMetalButton, {
        label: 'SKIP', showArrow: false, ariaLabel: 'Skip space flight and open home', radius: 10,
        autoFocus: focused,
        onClick: () => {
          const focused = host.contains(document.activeElement)
          intro.finish()
          if (focused) document.querySelector('#home-brand')?.focus({ preventScroll: true })
        },
        onReady: () => fallback.classList.add('has-metal-button'),
      }))
    }).catch(error => console.warn('Skip intro uses its static fallback:', error))
  }
  const observer = new MutationObserver(update)
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-intro'] })
  update()
  return dispose
}

export function mountLiquidMetalButton(host) {
  if (!host) return () => {}
  let root = null, modules = null, active = false, disposed = false
  const update = () => {
    const body = document.body
    active = body.classList.contains('scene-ready') && body.dataset.world === 'socials' && body.dataset.worldTransition === 'complete'
    host.hidden = !active
    if (!active) { root?.render(null); return }
    modules ??= loadMetalModules()
    modules.then(([React, ReactDOM, component]) => {
      if (disposed || !active) return
      root ??= ReactDOM.createRoot(host)
      root.render(React.createElement(component.LiquidMetalButton, {
        label: 'Instagram', icon: component.InstagramIcon, ariaLabel: 'Open CYR3S on Instagram (opens in a new tab)', href: 'https://www.instagram.com/cyr3s_com/', radius: 10,
      }))
    }).catch(error => console.error('Unable to mount Instagram button:', error))
  }
  const observer = new MutationObserver(update)
  observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-world', 'data-world-transition'] })
  update()
  return () => { disposed = true; observer.disconnect(); root?.unmount(); host.hidden = true }
}
