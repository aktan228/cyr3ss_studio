import { createRoot } from 'react-dom/client'
import { FluidType } from '@/components/ui/fluid-type'

const colors = ['#1454d4', '#83e1ff', '#5840a0', '#acc4ff']

export function mountExploreFluid(host: HTMLElement, paragraph: HTMLParagraphElement) {
  const root = createRoot(host)
  let seq = 0
  const render = (refreshKey?: number) => {
    root.render(<FluidType lines={[]} textElement={paragraph} colors={colors} spill={0.12} refreshKey={refreshKey} />)
  }
  render(0)
  return {
    refresh() { render(++seq) },
    clear() { render(-(++seq)) },
    unmount() { root.unmount() },
  }
}
