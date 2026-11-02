import '../../UI/liquid-metal-button.css'
import React, { useEffect, useRef, useState } from 'react'
import { ShaderMount, liquidMetalFragmentShader } from '@paper-design/shaders'
import { ArrowUpRight, Sparkles, createLucideIcon } from 'lucide-react'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const InstagramIcon = createLucideIcon('Instagram', [
  ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 5, key: 'frame' }],
  ['circle', { cx: 12, cy: 12, r: 4, key: 'lens' }],
  ['circle', { cx: 17.5, cy: 6.5, r: .8, fill: 'currentColor', stroke: 'none', key: 'flash' }],
])

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const changed = () => setReduced(media.matches)
    media.addEventListener('change', changed)
    return () => media.removeEventListener('change', changed)
  }, [])
  return reduced
}

export function LiquidMetalButton({ label = 'Get Started', viewMode = 'text', href, className, radius = 10, onClick, ariaLabel, icon: Icon }) {
  const shellRef = useRef(null)
  const buttonRef = useRef(null)
  const shaderRef = useRef(null)
  const mountRef = useRef(null)
  const nextRipple = useRef(0)
  const reduced = useReducedMotion()
  const [dimensions, setDimensions] = useState({ width: viewMode === 'icon' ? 56 : 202, height: 56 })
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const [shaderReady, setShaderReady] = useState(false)
  const [ripples, setRipples] = useState([])
  const lit = isHovered || isFocused

  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect
      setDimensions(old => old.width === width && old.height === height ? old : { width, height })
    })
    observer.observe(shellRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let mount
    try {
      mount = new ShaderMount(shaderRef.current, liquidMetalFragmentShader, {
        u_colorBack: [.025, .10, .18, 1], u_colorTint: [.24, .65, 1, .65],
        u_repetition: 1.5, u_softness: .65, u_shiftRed: .08, u_shiftBlue: .10,
        u_distortion: .20, u_contour: .6, u_angle: 65, u_shape: 0, u_isImage: false,
        u_fit: 0, u_scale: 1, u_rotation: 0, u_originX: .5, u_originY: .5,
        u_offsetX: 0, u_offsetY: 0, u_worldWidth: 0, u_worldHeight: 0,
      }, { alpha: true, premultipliedAlpha: true }, 0, 7300, 1.5, 140000)
      mountRef.current = mount
      setShaderReady(true)
    } catch (error) {
      // The semantic link and blue chrome fallback stay usable without WebGL2.
      console.warn('Liquid metal uses its static fallback:', error)
    }
    return () => { mountRef.current = null; mount?.dispose() }
  }, [])

  useEffect(() => {
    mountRef.current?.setSpeed(reduced ? 0 : lit ? .65 : .18)
    mountRef.current?.setUniforms({ u_distortion: lit && !reduced ? .38 : .20 })
    if (reduced) setRipples([])
  }, [lit, reduced, shaderReady])

  const resetTilt = () => {
    for (const name of ['--paper-rx', '--paper-ry', '--paper-x', '--paper-y']) shellRef.current?.style.removeProperty(name)
    mountRef.current?.setUniforms({ u_offsetX: 0, u_offsetY: 0 })
  }
  const handleMove = event => {
    if (reduced || event.pointerType === 'touch') return
    const rect = buttonRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    const style = shellRef.current.style
    style.setProperty('--paper-rx', `${(y - .5) * -8}deg`)
    style.setProperty('--paper-ry', `${(x - .5) * 8}deg`)
    style.setProperty('--paper-x', `${x * 100}%`)
    style.setProperty('--paper-y', `${y * 100}%`)
    mountRef.current?.setUniforms({ u_offsetX: (x - .5) * .08, u_offsetY: (y - .5) * .08 })
  }
  const handleLeave = () => { setIsHovered(false); setIsPressed(false); resetTilt() }
  const handleClick = event => {
    if (!reduced) {
      const rect = buttonRef.current.getBoundingClientRect()
      const keyboard = event.detail === 0
      const ripple = { id: ++nextRipple.current, x: keyboard ? rect.width / 2 : event.clientX - rect.left, y: keyboard ? rect.height / 2 : event.clientY - rect.top }
      setRipples(old => [...old.slice(-3), ripple])
    }
    setIsPressed(false)
    onClick?.(event)
  }
  const Control = href ? 'a' : 'button'

  return (
    <div ref={shellRef} data-paper-status={shaderReady ? 'ready' : 'fallback'}
      className={twMerge(clsx('liquid-metal-button', className, {
        'is-icon': viewMode === 'icon', 'is-hovered': lit, 'is-pressed': isPressed && !reduced,
      }))} style={{ '--liquid-radius': `${radius}px` }}>
      <div className="paper-metal-card">
        <div ref={shaderRef} className="paper-metal-shader" aria-hidden="true" />
        <div className="paper-metal-face" aria-hidden="true" />
        <Control ref={buttonRef} id={href ? 'instagram-contact' : undefined}
          {...(href ? { href, target: '_blank', rel: 'noopener noreferrer' } : { type: 'button' })}
          onClick={handleClick} onMouseEnter={() => setIsHovered(true)} onMouseLeave={handleLeave}
          onPointerMove={handleMove} onPointerDown={() => setIsPressed(true)}
          onPointerUp={() => setIsPressed(false)} onPointerCancel={handleLeave}
          onFocus={() => setIsFocused(true)} onBlur={() => { setIsFocused(false); setIsPressed(false); resetTilt() }}
          className="paper-metal-control"
          style={{ width: `${dimensions.width}px`, height: `${dimensions.height}px`, borderRadius: `${radius}px` }}
          aria-label={ariaLabel ?? (href ? `${label} (opens in a new tab)` : label)}>
          <span className="paper-metal-content">
            {viewMode === 'icon' ? (Icon ? <Icon size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />) : <>{Icon ? <Icon size={19} aria-hidden="true" /> : null}<span>{label}</span><ArrowUpRight className="paper-metal-arrow" size={18} aria-hidden="true" /></>}
          </span>
          {ripples.map(ripple => <span key={ripple.id} className="paper-metal-ripple"
            style={{ left: `${ripple.x}px`, top: `${ripple.y}px` }} aria-hidden="true"
            onAnimationEnd={() => setRipples(old => old.filter(item => item.id !== ripple.id))} />)}
        </Control>
      </div>
    </div>
  )
}
