import React from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import ContactWithGlobe from '@/components/ui/contact-with-globe'
import './contact-tailwind.css'

export function mountContactGlobe(host: HTMLElement, formElement: HTMLFormElement, active: boolean) {
  const root = createRoot(host)
  const focused = formElement.contains(document.activeElement) ? document.activeElement as HTMLElement : null
  const render = (active: boolean) => flushSync(() => root.render(<ContactWithGlobe formElement={formElement} active={active} />))
  render(active)
  focused?.focus({ preventScroll: true })
  return { setActive: render, destroy: () => root.unmount() }
}
