import { sendContactForm } from '../services/api.js'
import './contact-panel.css'

export default class ContactPanel {
  constructor(experience, opener) {
    this.experience = experience
    this.opener = opener
    this.root = document.createElement('dialog')
    this.root.id = 'contact-dialog'
    this.root.className = 'contact-dialog'
    this.root.setAttribute('aria-labelledby', 'contact-title')
    this.root.setAttribute('aria-describedby', 'contact-description')
    this.root.innerHTML = `
      <div class="contact-backdrop" aria-hidden="true"></div>
      <div class="contact-sheet">
        <header class="contact-header"><button type="button" class="contact-close" aria-label="Close contact form"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M6 6 18 18M18 6 6 18" /></svg></button></header>
        <div class="contact-layout">
          <div class="contact-intro"><span class="contact-eyebrow">START A CONVERSATION</span>
            <h1 id="contact-title">Let's build<br><span>what's next.</span></h1>
            <p id="contact-description">Tell us about your idea.<br>Leave your email so we can get back to you.</p>
            <span class="contact-signature" aria-hidden="true">IDEA → POSSIBILITY</span></div>
          <form class="contact-form" novalidate>
            <div class="contact-field-row">
            <div class="contact-field"><label for="contact-name">Name <span>Optional</span></label>
              <input id="contact-name" name="name" type="text" autocomplete="name" maxlength="80" placeholder="Your name" aria-describedby="contact-name-error">
              <span class="contact-error" id="contact-name-error"></span></div>
            <div class="contact-field"><label for="contact-company">Company <span>Optional</span></label>
              <input id="contact-company" name="company" type="text" autocomplete="organization" maxlength="120" placeholder="Your company" aria-describedby="contact-company-error">
              <span class="contact-error" id="contact-company-error"></span></div>
            </div>
            <div class="contact-field"><label for="contact-email">Email <span>Required</span></label>
              <input id="contact-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="you@example.com" aria-describedby="contact-email-error">
              <span class="contact-error" id="contact-email-error"></span></div>
            <div class="contact-field"><label for="contact-message">Your idea <span>Required</span></label>
              <textarea id="contact-message" name="message" rows="4" required minlength="5" maxlength="5000" placeholder="What would you like to create?" aria-describedby="contact-message-error"></textarea>
              <span class="contact-error" id="contact-message-error"></span></div>
            <button class="contact-submit" type="submit"><span>Send message</span><span aria-hidden="true">↗</span></button>
            <p class="contact-status" role="status" aria-live="polite" aria-atomic="true"></p>
          </form></div>
        <footer class="contact-footer"><span>© 2026 CYR3S · <a href="/model-sources.html" target="_blank" rel="noopener noreferrer" aria-label="Credits and licenses (opens in a new tab)">Credits</a></span><span>BUILD · INTELLIGENCE · AUTONOMY</span></footer>
      </div>`
    document.body.append(this.root)
    this.backdrop = this.root.querySelector('.contact-backdrop')
    this.sheet = this.root.querySelector('.contact-sheet')
    this.form = this.root.querySelector('form')
    this.fields = [...this.form.querySelectorAll('input,textarea')]
    this.submit = this.form.querySelector('[type="submit"]')
    this.status = this.root.querySelector('.contact-status')
    this.closeButton = this.root.querySelector('.contact-close')
    this.closeButton.autofocus = true
    this.designHost = document.createElement('div')
    this.designHost.className = 'contact-design-host'
    this.root.querySelector('.contact-header').after(this.designHost)
    this.onOpen = () => this.open()
    this.onPreload = () => this.loadDesign()
    this.onCloseClick = () => this.close()
    this.onBackdrop = event => { if (event.target === this.root || event.target === this.backdrop) this.close() }
    this.onCancel = event => { event.preventDefault(); this.close() }
    this.onClosed = () => {
      // Native close events are queued: a quick reopen must not be hidden by
      // the preceding close event arriving after showModal().
      if (this.isOpen || this.destroyed) return
      this.design?.setActive(false)
      this.opener?.focus({ preventScroll: true })
    }
    this.onInput = event => {
      if (event.target.matches('input,textarea') && event.target.getAttribute('aria-invalid') === 'true') this.validate(event.target)
      if (!this.pending) this.status.textContent = ''
    }
    this.onBlur = event => { if (event.target.matches('input,textarea')) this.validate(event.target) }
    this.onSubmit = event => { event.preventDefault(); this.send() }
    this.stopSceneInput = event => event.stopPropagation()
    this.blockedEvents = ['wheel', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend']
    this.blockedEvents.forEach(name => this.root.addEventListener(name, this.stopSceneInput))
    opener.addEventListener('click', this.onOpen)
    opener.addEventListener('pointerenter', this.onPreload)
    opener.addEventListener('focus', this.onPreload)
    this.closeButton.addEventListener('click', this.onCloseClick)
    this.root.addEventListener('click', this.onBackdrop)
    this.root.addEventListener('close', this.onClosed)
    this.root.addEventListener('cancel', this.onCancel)
    this.form.addEventListener('input', this.onInput)
    this.form.addEventListener('focusout', this.onBlur)
    this.form.addEventListener('submit', this.onSubmit)
    // Fetch and mount while the scene loader/intro is running, before CONTACT
    // can be opened. Keep the complete layout hidden until it is ready.
    this.loadDesign()
  }

  get isOpen() { return this.root.open }

  loadDesign() {
    return this.designReady ??= import('./ContactGlobeMount.tsx').then(({ mountContactGlobe }) => {
      if (this.destroyed) return
      this.design = mountContactGlobe(this.designHost, this.form, this.isOpen)
      this.root.querySelector('.contact-layout')?.remove()
      this.root.dataset.design = 'globe'
    }).catch(error => {
      // The working form remains usable if the optional visual chunk fails.
      this.designReady = null
      console.warn('Contact globe unavailable; keeping the contact form.', error)
    })
  }

  cancelClose() {
    clearTimeout(this.closeTimer)
    this.closeTimer = null
    if (this.onCloseEnd) {
      this.backdrop.removeEventListener('transitionend', this.onCloseEnd)
      this.onCloseEnd = null
    }
    this.closing = false
    delete this.root.dataset.closing
  }

  open() {
    if (this.destroyed || !this.experience.ready) return
    if (this.closing) {
      this.cancelClose()
      this.root.dataset.open = 'true'
      this.design?.setActive(true)
      return
    }
    if (this.isOpen) return
    if (!this.design) this.loadDesign()
    const { navigation, camera } = this.experience
    navigation.targetProgress = navigation.progress
    navigation.transitioning = false
    navigation.manual = true
    navigation.beginInspection()
    navigation.touch = null
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
    this.experience.explorePanel?.close()
    delete this.root.dataset.open
    delete this.root.dataset.closing
    this.root.showModal()
    this.root.scrollTop = 0
    this.design?.setActive(true)
    void this.root.offsetWidth
    this.root.dataset.open = 'true'
    this.closeButton.focus({ preventScroll: true })
  }

  validate(field) {
    const value = field.value.trim()
    let error = ''
    if (field.name === 'email' && (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || field.validity.typeMismatch)) error = 'Enter a valid email address.'
    if (field.name === 'message' && value.length < 5) error = 'Please write at least 5 characters.'
    if (value.length > field.maxLength) error = `Use no more than ${field.maxLength} characters.`
    field.setAttribute('aria-invalid', String(Boolean(error)))
    this.root.querySelector(`#${field.id}-error`).textContent = error
    return !error
  }

  close() {
    if (!this.isOpen || this.closing) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      delete this.root.dataset.open
      delete this.root.dataset.closing
      this.root.close()
      return
    }
    this.closing = true
    this.root.dataset.closing = 'true'
    delete this.root.dataset.open
    const finishClose = () => {
      if (!this.closing) return
      this.cancelClose()
      if (this.isOpen) this.root.close()
    }
    this.onCloseEnd = event => {
      if (event.target === this.backdrop && event.propertyName === 'opacity') finishClose()
    }
    this.backdrop.addEventListener('transitionend', this.onCloseEnd)
    this.closeTimer = setTimeout(finishClose, 440)
  }

  async send() {
    if (this.pending || this.destroyed) return
    const valid = this.fields.map(field => this.validate(field))
    if (valid.includes(false)) {
      this.fields[valid.indexOf(false)].focus()
      this.status.textContent = 'Please check the highlighted fields.'
      return
    }
    this.pending = true
    this.form.setAttribute('aria-busy', 'true')
    this.submit.disabled = true
    this.fields.forEach(field => { field.readOnly = true })
    this.submit.firstElementChild.textContent = 'Sending…'
    this.status.dataset.state = 'pending'
    this.status.textContent = 'Sending your message…'
    const result = await sendContactForm(Object.fromEntries(this.fields.map(field => [field.name, field.value.trim()])))
    if (this.destroyed) return
    this.pending = false
    this.form.removeAttribute('aria-busy')
    this.submit.disabled = false
    this.fields.forEach(field => { field.readOnly = false })
    this.submit.firstElementChild.textContent = 'Send message'
    if (result.success) {
      this.form.reset()
      this.fields.forEach(field => field.removeAttribute('aria-invalid'))
      this.status.dataset.state = 'success'
      this.status.textContent = `Message received. Thank you for reaching out.${result.ticketId ? ` Reference: ${result.ticketId}.` : ''}`
    } else {
      this.status.dataset.state = 'error'
      this.status.textContent = result.status === 429
        ? 'Too many attempts. Please try again in 15 minutes. Your message is still here.'
        : result.status === 400 ? 'Please check your details and try again. Your message is still here.'
          : 'We couldn’t send your message. Please try again shortly. Your message is still here.'
      const field = this.fields.find(field => field.name === result.field)
      if (field && this.isOpen) { this.validate(field); field.focus() }
    }
  }

  destroy() {
    this.destroyed = true
    this.cancelClose()
    if (this.isOpen) this.root.close()
    this.opener.removeEventListener('click', this.onOpen)
    this.opener.removeEventListener('pointerenter', this.onPreload)
    this.opener.removeEventListener('focus', this.onPreload)
    this.closeButton.removeEventListener('click', this.onCloseClick)
    this.root.removeEventListener('click', this.onBackdrop)
    this.root.removeEventListener('close', this.onClosed)
    this.root.removeEventListener('cancel', this.onCancel)
    this.form.removeEventListener('input', this.onInput)
    this.form.removeEventListener('focusout', this.onBlur)
    this.form.removeEventListener('submit', this.onSubmit)
    this.blockedEvents.forEach(name => this.root.removeEventListener(name, this.stopSceneInput))
    this.design?.destroy()
    this.root.remove()
  }
}
