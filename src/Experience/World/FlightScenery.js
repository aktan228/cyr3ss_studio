import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { applyIntroSurface, atmosphereMaterial } from './IntroSurface.js'
import { FLIGHT_DURATION, FINAL_RUSH_START, INTRO_PLANET_PLACEMENTS, INTRO_BELT_PLACEMENT } from './FlightPath.js'

export { INTRO_PLANET_PLACEMENTS } from './FlightPath.js'

export default class FlightScenery {
  constructor(experience) {
    this.experience = experience
    this.root = new THREE.Group()
    this.root.name = 'Intro flight / world anchored scenery'
    this.root.quaternion.copy(experience.camera.homeQuaternion)
    this.root.visible = false
    experience.scene.add(this.root)
    this.resources = new Set()
    this.destroyed = false
    this.dummy = new THREE.Object3D()
    this.createPlanets()
    this.createStars(experience.sizes.width < 768 ? 480 : 900)
    this.createFlightDust(experience.sizes.width < 768 ? 64 : 100)
    const light = experience.world.environment.introLight
    light.position.set(-30, 25, 60).applyQuaternion(experience.camera.homeQuaternion)
    this.light = light
    // All assets participate in the existing opaque loading screen.
    // Fixtures without a loading manager can install decoded assets directly.
    if (experience.loadingManager) this.loadAssets(experience)
  }

  own(resource) { this.resources.add(resource); return resource }

  trackMesh(mesh) {
    this.own(mesh.geometry)
    for (const material of [mesh.material].flat()) {
      this.own(material)
      for (const value of Object.values(material)) if (value?.isTexture) this.own(value)
    }
  }

  loadAssets(experience) {
    const manager = experience.loadingManager
    const token = '/models/intro/install'
    manager.itemStart(token)
    const loader = new GLTFLoader(manager)
    const names = ['asteroid-1a', 'asteroid-1e', 'asteroid-2a', 'belt-planet', 'belt-rock', 'tatooine', 'planet_mercury', 'planet_commerce', 'ice_planet_blink']
    const models = names.map(name => loader.loadAsync(`/models/intro/${name}.glb`).then(gltf => {
      gltf.scene.traverse(node => { if (node.isMesh) this.trackMesh(node) })
      if (this.destroyed) this.disposeResources()
      return gltf
    }))
    const manifest = new THREE.FileLoader(manager).setResponseType('json').loadAsync('/models/intro/manifest.json')
    this.assetsReady = Promise.all([...models, manifest]).then(results => {
      const meshes = results.slice(0, 5).map(gltf => {
        let mesh
        gltf.scene.traverse(node => { if (node.isMesh) mesh = node })
        return mesh
      })
      if (this.destroyed) {
        this.disposeResources()
        return
      }
      const mobile = experience.sizes.width < 768
      this.installAssets(meshes, results.at(-1), mobile)
      INTRO_PLANET_PLACEMENTS.forEach(([name, index, desktopX, mobileX, y, z, radius]) => {
        const planet = results[index].scene
        planet.name = name
        planet.userData.introX = [desktopX, mobileX]
        planet.position.set(mobile ? mobileX : desktopX, y, z)
        planet.scale.setScalar(radius)
        this.planets.push(planet)
        this.root.add(planet)
      })
      this.tatooine = this.planets[0]
    }).catch(error => {
      this.destroy()
      manager.itemError(token)
      console.error('Unable to load intro models', error)
    }).finally(() => manager.itemEnd(token))
  }

  installAssets(meshes, manifest, mobile) {
    meshes.forEach((mesh, i) => {
      this.trackMesh(mesh)
      applyIntroSurface(mesh.material, { planet: i === 3 })
    })
    this.createRocks(meshes.slice(0, 3), mobile ? 32 : 60)
    this.createBeltPlanet(meshes[3], meshes[4], manifest.belt, mobile)
  }

  createRocks(prototypes, count) {
    this.rocks = prototypes.map((mesh, i) => {
      const field = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.floor((count + 2 - i) / 3))
      field.name = `Intro downloaded asteroid ${['1a', '1e', '2a'][i]}`
      this.root.add(field)
      return field
    })
    for (let i=0; i<count; i++) {
      const angle = i*2.399963, radius = 14 + (Math.sin(i*19.7)*0.5+0.5)*42
      this.dummy.position.set(Math.cos(angle)*radius, Math.sin(angle)*radius*0.7, 25+(i/count)*330)
      this.dummy.rotation.set(i*1.3, i*0.7, i*2.1)
      this.dummy.scale.setScalar(0.35+(Math.sin(i*7.3)*0.5+0.5)*1.55)
      this.dummy.updateMatrix()
      this.rocks[i % 3].setMatrixAt(Math.floor(i / 3), this.dummy.matrix)
    }
    this.rocks.forEach(field => {
      field.instanceMatrix.needsUpdate = true
      field.computeBoundingSphere()
      this.own(field)
    })
  }

  createPlanets() {
    // The downloaded GLBs are installed after loading; no placeholder spheres.
    this.planets = []
  }

  createBeltPlanet(planetMesh, rockMesh, matrices, mobile) {
    this.beltPlanet = new THREE.Group()
    this.beltPlanet.name = 'spacehead / planet_with_asteroid_belt / CC BY 3.0'
    // The original belt extends ~6 planet radii: fit the entire system to
    // the former ring's footprint, keeping it safely outside the flight path.
    this.beltPlanet.position.set(INTRO_BELT_PLACEMENT[mobile ? 1 : 0], INTRO_BELT_PLACEMENT[2], INTRO_BELT_PLACEMENT[3])
    this.beltPlanet.scale.setScalar(3.1)
    this.beltPlanet.rotation.set(0.34, 0, -0.2)
    this.planetSurface = new THREE.Mesh(planetMesh.geometry, planetMesh.material)
    this.beltPlanet.add(this.planetSurface)
    const count = Math.min(matrices.length, mobile ? 100 : 200)
    const belt = new THREE.InstancedMesh(rockMesh.geometry, rockMesh.material, count)
    belt.name = 'Original particle belt / instanced'
    for (let i = 0; i < count; i++) {
      this.dummy.matrix.fromArray(matrices[Math.floor(i * matrices.length / count)])
      belt.setMatrixAt(i, this.dummy.matrix)
    }
    belt.instanceMatrix.needsUpdate = true
    belt.computeBoundingSphere()
    this.own(belt)
    this.beltPlanet.add(belt)
    const atmosphere = new THREE.Mesh(planetMesh.geometry, this.own(atmosphereMaterial()))
    atmosphere.scale.setScalar(1.035)
    atmosphere.name = 'Cold atmospheric limb'
    this.beltPlanet.add(atmosphere)
    this.root.add(this.beltPlanet)
    this.belt = belt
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
    this.starMaterial.onBeforeCompile = shader => {
      // Perspective attenuation can turn a nearby point into a large square.
      // Keep it small and fade the sprite to zero before its corners.
      shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', `
        gl_PointSize = min(gl_PointSize, 8.0);
        #include <logdepthbuf_vertex>
      `)
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
        float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
        diffuseColor.a *= 1.0 - smoothstep(0.35, 1.0, radius);
        #include <alphatest_fragment>
      `)
    }
    this.stars = new THREE.Points(geometry,this.starMaterial)
    this.stars.frustumCulled = false
    this.root.add(this.stars)
  }

  createFlightDust(count) {
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      // Fixed world points move across the viewport as the camera passes them.
      const angle = i * 2.399963
      const radius = 4 + ((i * 0.618034) % 1) * 16
      positions.set([Math.cos(angle) * radius, Math.sin(angle) * radius, 4 + i * 78 / count], i * 3)
    }
    const geometry = this.own(new THREE.BufferGeometry())
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    this.dustMaterial = this.own(new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uPixelRatio: { value: 1 },
      },
      vertexShader: `
        uniform float uPixelRatio;
        varying float vOpacity;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewPosition;
          float depth = max(0.1, -viewPosition.z);
          vec2 screen = abs(gl_Position.xy / max(0.1, gl_Position.w));
          float edge = max(screen.x, screen.y);
          float peripheral = smoothstep(0.48, 0.78, edge);
          vOpacity = peripheral * smoothstep(3.0, 8.0, depth) * (1.0 - smoothstep(30.0, 55.0, depth));
          gl_PointSize = clamp(70.0 / depth, 1.0, 4.0) * uPixelRatio;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vOpacity;
        void main() {
          float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
          float alpha = 1.0 - smoothstep(0.12, 1.0, radius);
          gl_FragColor = vec4(0.53, 0.73, 1.0, alpha * vOpacity * uOpacity);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }))
    const dust = new THREE.Points(geometry, this.dustMaterial)
    dust.name = 'Intro flight dust'
    dust.frustumCulled = false
    this.root.add(dust)
  }

  update(time, rush, fade) {
    this.light.intensity = 3.5 * (1 - THREE.MathUtils.smoothstep(time, FINAL_RUSH_START, FLIGHT_DURATION - 0.8))
    this.starMaterial.opacity = fade*0.65
    this.dustMaterial.uniforms.uOpacity.value = 0.85 * rush
    this.dustMaterial.uniforms.uPixelRatio.value = this.experience.sizes.pixelRatio ?? 1
    this.planets.forEach((planet,i) => {
      planet.rotation.y=time*(0.025+i*0.01)
      if (planet.userData.introX) planet.position.x = planet.userData.introX[this.experience.sizes.width < 768 ? 1 : 0]
    })
    if (this.beltPlanet) {
      this.beltPlanet.position.x = INTRO_BELT_PLACEMENT[this.experience.sizes.width < 768 ? 1 : 0]
      this.belt.rotation.y = time * 0.012
      this.planetSurface.rotation.y = time * 0.035
    }
  }

  destroy() {
    this.destroyed = true
    this.light.intensity = 0
    this.root.removeFromParent()
    this.disposeResources()
  }

  disposeResources() {
    this.resources.forEach(resource => resource.dispose())
    this.resources.clear()
  }
}


