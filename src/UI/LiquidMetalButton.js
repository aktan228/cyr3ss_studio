import './liquid-metal-button.css'

let metalModules
const loadMetalModules = () => metalModules ??= Promise.all([
  import('react'), import('react-dom/client'), import('../components/ui/liquid-metal-button.jsx'),
])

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
