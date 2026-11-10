import * as THREE from 'three'
import { applyRockSurface } from './RockSurface.js'

export default class FlightScenery {
  constructor(experience) {
    this.root = new THREE.Group()
    this.root.name = 'Intro flight / world anchored scenery'
    this.root.quaternion.copy(experience.camera.homeQuaternion)
    this.root.visible = false
    experience.scene.add(this.root)
    this.resources = new Set()
    this.dummy = new THREE.Object3D()
    this.createRocks(experience.sizes.width < 768 ? 32 : 60)
    this.createPlanets()
    this.createStars(experience.sizes.width < 768 ? 480 : 900)
    const light = experience.world.environment.introLight
    light.position.set(-30, 25, 60).applyQuaternion(experience.camera.homeQuaternion)
    this.light = light
  }

  own(resource) { this.resources.add(resource); return resource }

  createRocks(count) {
    const geometry = this.own(new THREE.IcosahedronGeometry(1, 2))
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
      const r = 1 + 0.16*Math.sin(x*9+y*6+z*11) + 0.08*Math.cos(y*15-z*7)
      p.setXYZ(i, x*r, y*r*0.8, z*r*1.2)
    }
    geometry.computeVertexNormals()
    const material = this.own(new THREE.MeshStandardMaterial({color: 0x565c68, roughness: 0.94, metalness: 0.12}))
    applyRockSurface(material)
    this.rocks = new THREE.InstancedMesh(geometry, material, count)
    for (let i=0; i<count; i++) {
      const angle = i*2.399963, radius = 14 + (Math.sin(i*19.7)*0.5+0.5)*42
      this.dummy.position.set(Math.cos(angle)*radius, Math.sin(angle)*radius*0.7, 25+(i/count)*330)
      this.dummy.rotation.set(i*1.3, i*0.7, i*2.1)
      this.dummy.scale.setScalar(0.35+(Math.sin(i*7.3)*0.5+0.5)*1.55)
      this.dummy.updateMatrix()
      this.rocks.setMatrixAt(i, this.dummy.matrix)
    }
    this.root.add(this.rocks)
  }

  createPlanets() {
    const geometry = this.own(new THREE.SphereGeometry(1, 48, 32))
    this.planets = []
    const specs = [[-32,14,320,7,0x665245], [38,-18,185,9,0x325b74], [-45,24,50,11,0x655565]]
    for (const [x,y,z,r,color] of specs) {
      const material = this.own(new THREE.MeshStandardMaterial({color, roughness: 0.88, metalness: 0.05}))
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlightLocal;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlightLocal = position;')
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlightLocal;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            float cloud = sin(vFlightLocal.y*26.0 + sin(vFlightLocal.x*9.0+vFlightLocal.z*7.0)*1.7);
            float grain = sin(vFlightLocal.x*93.0)*sin(vFlightLocal.y*81.0)*sin(vFlightLocal.z*87.0);
            diffuseColor.rgb *= 0.75 + cloud*0.19 + grain*0.045;`)
      }
      material.customProgramCacheKey = () => 'intro-planet-bands-v1'
      const planet = new THREE.Mesh(geometry, material)
      planet.position.set(x,y,z); planet.scale.setScalar(r)
      this.planets.push(planet); this.root.add(planet)
    }
    const ringMaterial = this.own(new THREE.MeshBasicMaterial({color:0xa9a2ac, side:THREE.DoubleSide, transparent:true, opacity:0.24, depthWrite:false}))
    const ring = new THREE.Mesh(this.own(new THREE.RingGeometry(13.6,18.1,128)), ringMaterial)
    ring.position.copy(this.planets[2].position); ring.rotation.set(1.05,0.35,0.25)
    this.root.add(ring)
  }

  createStars(count) {
    const vertices = new Float32Array(count*3)
    // Independent, repeatable samples avoid the visible spiral of evenly spaced stars.
    let seed = 0x73c3a91
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 0x100000000
    }
    for(let i=0; i<count; i++) {
      const angle = random()*Math.PI*2, radius = Math.sqrt(random())*97
      vertices.set([Math.cos(angle)*radius, Math.sin(angle)*radius, random()*420-30], i*3)
    }
    const geometry = this.own(new THREE.BufferGeometry())
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices,3))
    this.starMaterial = this.own(new THREE.PointsMaterial({color:0xa6ccff, size:0.32, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false}))
    this.stars = new THREE.Points(geometry,this.starMaterial)
    this.stars.frustumCulled = false
    this.root.add(this.stars)
  }

  update(time, rush, fade) {
    this.light.intensity = 3.5 * (1 - THREE.MathUtils.smoothstep(time,7.5,10))
    this.starMaterial.opacity = fade*0.65
    this.planets.forEach((planet,i) => { planet.rotation.y=time*(0.025+i*0.01) })
  }

  destroy() {
    this.light.intensity = 0
    this.root.removeFromParent()
    this.resources.forEach(resource => resource.dispose())
    this.resources.clear()
  }
}


