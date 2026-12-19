import * as THREE from 'three'
import { shellVertex, shellFragment } from './InstagramShaders.js'
import InstagramProjector from './InstagramProjector.js'
import InstagramCapsule from './InstagramCapsule.js'
import InstagramContainerRings, { FIELD_RADIUS, FIELD_HALF_HEIGHT } from './InstagramContainerRings.js'

// Switch between 'capsule', 'projector' and 'field' to compare the variants.
export const INSTAGRAM_PRESENTATION='field'

export function installationStages(progress, out = {}) {
  out.shell = THREE.MathUtils.smoothstep(progress, .05, .9)
  out.particles = THREE.MathUtils.smoothstep(progress, .22, 1)
  return out
}

export default class InstagramInstallation {
  constructor(parent,shared,{presentation=INSTAGRAM_PRESENTATION,projector}={}) {
    const style=projector===undefined?presentation:projector?'projector':'field'
    this.group=new THREE.Group();this.group.name='Instagram_Installation';parent.add(this.group)
    this.uniforms={...shared,uShell:{value:0}}
    this.stage = {}
    const source=new THREE.CylinderGeometry(FIELD_RADIUS,FIELD_RADIUS,2*FIELD_HALF_HEIGHT,96,32,true)
    const geometry=source.toNonIndexed();source.dispose()
    const bary=new Float32Array(geometry.attributes.position.count*3)
    for(let i=0;i<geometry.attributes.position.count;i++)bary[i*3+i%3]=1
    geometry.setAttribute('aBary',new THREE.BufferAttribute(bary,3))
    this.shell=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true,
      uniforms:this.uniforms,vertexShader:shellVertex,fragmentShader:shellFragment,
    }))
    this.shell.name='Instagram_Shifting_Triangular_Field'
    this.shell.frustumCulled=false
    this.group.add(this.shell)
    this.projector=style==='projector'?new InstagramProjector(this.group,shared):null
    this.capsule=style==='capsule'?new InstagramCapsule(this.group,shared):null
    this.rings=style==='field'?new InstagramContainerRings(this.group,shared):null
  }

  update(progress) {
    const stage=installationStages(progress,this.stage)
    this.uniforms.uShell.value=stage.shell
    this.shell.visible=stage.shell>.001
    this.projector?.update(progress)
    this.capsule?.update(progress)
    this.rings?.update(progress)
    return stage
  }

  destroy() {
    this.group.removeFromParent()
    this.shell.geometry.dispose();this.shell.material.dispose()
    this.projector?.destroy()
    this.capsule?.destroy()
    this.rings?.destroy()
  }
}
