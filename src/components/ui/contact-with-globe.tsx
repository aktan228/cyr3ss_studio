// Adapted from the user's ContactWithGlobe reference: same wireframe globe,
// contact column and form card, with the existing live form slotted in intact.
import * as React from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import * as SeparatorPrimitive from '@radix-ui/react-separator'
import { geoGraticule, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import world from 'world-atlas/countries-110m.json'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const countries = feature(world as unknown as Topology<{ countries: GeometryCollection }>, world.objects.countries as unknown as GeometryCollection)
const ease = [0.25, 0.1, 0.25, 1] as const
const planetGrid = geoGraticule().step([60, 45])()

export function GlobeWireframe({ active, decorative = false }: { active: boolean; decorative?: boolean }) {
  const container = React.useRef<HTMLDivElement>(null)
  const paths = React.useRef<SVGPathElement[]>([])
  const outline = React.useRef<SVGPathElement>(null)
  const rotation = React.useRef<[number, number]>([-20, -15])
  const drag = React.useRef<{ id: number; x: number; y: number } | null>(null)
  const draw = React.useRef<() => void>(() => {})
  const reduced = useReducedMotion()
  const [visible, setVisible] = React.useState(false)

  React.useEffect(() => {
    const node = container.current!
    const projection = geoOrthographic().clipAngle(90).precision(0.5)
    const path = geoPath(projection).digits(2)
    const paint = () => {
      const size = node.clientWidth || 300
      node.querySelector('svg')?.setAttribute('viewBox', `0 0 ${size} ${size}`)
      projection.scale(size * .45).translate([size / 2, size / 2]).rotate(rotation.current)
      if (decorative) paths.current[0]?.setAttribute('d', path(planetGrid) || '')
      else countries.features.forEach((country, i) => paths.current[i]?.setAttribute('d', path(country) || ''))
      outline.current?.setAttribute('d', path({ type: 'Sphere' }) || '')
    }
    draw.current = paint
    const resize = new ResizeObserver(paint)
    resize.observe(node)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .05 })
    observer.observe(node)
    paint()
    return () => { resize.disconnect(); observer.disconnect(); draw.current = () => {} }
  }, [decorative])

  React.useEffect(() => {
    if (!active || !visible || reduced) return
    let frame = 0, last = 0
    const animate = (now: number) => {
      if (last && !document.hidden && !drag.current) {
        rotation.current[0] = (rotation.current[0] + Math.min(now - last, 64) * .012) % 360
        draw.current()
      }
      last = now
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [active, visible, reduced])

  return <div ref={container} className="cw-globe" data-rotating={Boolean(active && visible && !reduced)}>
    <svg viewBox="0 0 400 400" role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : 'Interactive wireframe globe'} tabIndex={decorative ? undefined : 0}
      onPointerDown={event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const previous = drag.current
        if (previous?.id !== event.pointerId) return
        rotation.current = [rotation.current[0] + (event.clientX - previous.x) * .4,
          Math.max(-70, Math.min(70, rotation.current[1] - (event.clientY - previous.y) * .4))]
        previous.x = event.clientX; previous.y = event.clientY
        draw.current()
      }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onLostPointerCapture={() => { drag.current = null }}
      onKeyDown={event => {
        const delta = { ArrowLeft: -10, ArrowRight: 10 }[event.key as 'ArrowLeft' | 'ArrowRight']
        if (delta) { event.preventDefault(); rotation.current[0] += delta; draw.current() }
      }}>
      {decorative
        ? <path ref={node => { if (node) paths.current[0] = node }} className="cw-country" />
        : countries.features.map((country, i) => <path key={country.id ?? i} ref={node => { if (node) paths.current[i] = node }} className="cw-country" />)}
      <path ref={outline} className="cw-sphere" />
    </svg>
  </div>
}

interface ContactWithGlobeProps { formElement: HTMLFormElement; active: boolean; className?: string }
export default function ContactWithGlobe({ formElement, active, className }: ContactWithGlobeProps) {
  const slot = React.useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  React.useLayoutEffect(() => { slot.current!.append(formElement) }, [formElement])
  const appear = (delay: number) => ({ initial: reduced ? false as const : { opacity: 0, y: 14 },
    animate: { opacity: active || reduced ? 1 : 0, y: active || reduced ? 0 : 14 }, transition: { duration: .6, delay: reduced ? 0 : delay, ease } })
  return <section className={cn('cw-contact', className)}>
    <div className="cw-heading flex flex-col items-center text-center">
      <motion.h1 {...appear(.08)} id="contact-title">Contact us</motion.h1>
      <motion.p {...appear(.14)} id="contact-description">Have an idea in mind? Tell us what you’re building<br className="cw-desktop-break" /> and let’s explore what comes next.</motion.p>
    </div>
    <div className="cw-columns grid grid-cols-1 md:grid-cols-2">
      <motion.div {...appear(.18)} className="cw-info">
        <h2>Get in touch</h2>
        <p>Digital products. Intelligent systems.<br />Start a conversation with CYR3S.</p>
        <Button asChild variant="ghost" className="cw-social">
          <a href="https://www.instagram.com/cyr3s_com/" target="_blank" rel="noopener noreferrer" aria-label="CYR3S on Instagram (opens in a new tab)">
            <div className="cw-link-icon cw-mini-planet" aria-hidden="true"><GlobeWireframe active={active} decorative /></div><span>@cyr3s_com</span><ArrowUpRight size={16} />
          </a>
        </Button>
        <div className="cw-globe-window"><GlobeWireframe active={active} /><div className="cw-globe-fade" /></div>
        <span className="cw-global-label">CONNECTED ACROSS THE GLOBE</span>
      </motion.div>
      <motion.div {...appear(.24)} className="cw-card">
        <h2>Send a message</h2><p>Tell us a little about your project.</p>
        <SeparatorPrimitive.Root decorative className="cw-dots" />
        <div ref={slot} />
      </motion.div>
    </div>
  </section>
}
