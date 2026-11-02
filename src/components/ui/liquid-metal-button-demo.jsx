import React from 'react'
import { LiquidMetalButton } from '@/components/ui/liquid-metal-button'

export default function LiquidMetalButtonDemo() {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 32, padding: 32 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
      <LiquidMetalButton label="Get Started" />
      <LiquidMetalButton viewMode="icon" label="Explore" />
    </div>
  </div>
}
