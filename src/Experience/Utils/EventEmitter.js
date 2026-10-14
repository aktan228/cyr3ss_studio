/**
 * Lightweight EventEmitter for loose module coupling.
 */
export default class EventEmitter {
  constructor() {
    this.callbacks = {}
  }

  on(_names, callback) {
    if (typeof _names === 'undefined' || _names === '') return false
    if (typeof callback !== 'function') return false

    const names = _names.split(' ')

    names.forEach((_name) => {
      const parts = _name.split('.')
      const name = parts[0]
      const namespace = parts[1] || 'base'

      if (!this.callbacks[name]) {
        this.callbacks[name] = {}
      }

      if (!this.callbacks[name][namespace]) {
        this.callbacks[name][namespace] = []
      }

      this.callbacks[name][namespace].push(callback)
    })

    return this
  }

  off(_names) {
    if (typeof _names === 'undefined' || _names === '') return false

    const names = _names.split(' ')

    names.forEach((_name) => {
      const parts = _name.split('.')
      const name = parts[0]
      const namespace = parts[1]

      if (name && this.callbacks[name]) {
        if (namespace) {
          delete this.callbacks[name][namespace]
        } else {
          delete this.callbacks[name]
        }
      }
    })

    return this
  }

  trigger(_name, _args = []) {
    if (typeof _name === 'undefined' || _name === '') return false

    const parts = _name.split('.')
    const name = parts[0]
    const namespace = parts[1]

    if (this.callbacks[name]) {
      if (namespace && this.callbacks[name][namespace]) {
        this.callbacks[name][namespace].forEach((callback) => callback.apply(this, _args))
      } else {
        Object.values(this.callbacks[name]).forEach((callbacks) => {
          callbacks.forEach((callback) => callback.apply(this, _args))
        })
      }
    }

    return this
  }
}
