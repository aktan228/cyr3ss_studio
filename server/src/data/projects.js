/**
 * CYR3S Asteroids & Projects Showcase Data
 * Serves dynamic content for the frontend EXPLORE interactions.
 */

export const ASTEROID_PROJECTS = [
  {
    id: 'ai-autonomous-systems',
    asteroidNumber: 1,
    code: 'ASTEROID 01',
    title: 'Autonomous Systems & AI Infrastructure',
    category: 'Artificial Intelligence',
    tagline: 'Self-governing agentic workflows, predictive engines, and neural backend pipelines.',
    description: 'We architect and deploy autonomous digital agents, custom LLM fine-tunes, and event-driven automation for next-generation enterprises.',
    techStack: ['Python', 'FastAPI', 'PyTorch', 'Redis', 'Docker', 'PostgreSQL'],
    metrics: {
      latency: '< 45ms',
      uptime: '99.98%',
      throughput: '10k req/sec'
    },
    status: 'active'
  },
  {
    id: 'digital-product-architecture',
    asteroidNumber: 2,
    code: 'ASTEROID 02',
    title: 'High-End Web Platforms & Digital Ecosystems',
    category: 'Engineering & Platforms',
    tagline: 'Scalable cloud backends, microservices, and bespoke editorial CMS solutions.',
    description: 'Full-cycle engineering of commercial web platforms designed to handle massive concurrency without compromise on security and user delight.',
    techStack: ['Node.js', 'Next.js', 'Go', 'GraphQL', 'AWS Lightsail', 'Docker'],
    metrics: {
      performanceScore: '100/100',
      deployment: 'Automated CI/CD',
      security: 'A+ Grade'
    },
    status: 'active'
  },
  {
    id: 'spatial-3d-webgl',
    asteroidNumber: 3,
    code: 'ASTEROID 03',
    title: '3D Spatial WebGL & Interactive Experiences',
    category: 'Creative Technology',
    tagline: 'Cinematic browser experiences, GPU shader simulations, and immersive product showcases.',
    description: 'Pushing the boundary of the web canvas with real-time procedural geometry, physical transmission lighting, and silky 60+ FPS performance.',
    techStack: ['Three.js', 'GLSL Shaders', 'WebGPU', 'Blender', 'GSAP', 'Lenis'],
    metrics: {
      targetFPS: '60+ FPS',
      renderEngine: 'WebGL 2.0',
      assetOptimized: 'GLTF / Draco'
    },
    status: 'active'
  },
  {
    id: 'ice-labs-experimental',
    asteroidNumber: 4,
    code: 'ASTEROID 04',
    title: 'Ice Lab: Experimental R&D & Concept Labs',
    category: 'Research & Development',
    tagline: 'Future interface explorations, experimental shaders, and algorithmic art.',
    description: 'Our internal skunkworks sandbox where we prototype bleeding-edge technologies before introducing them into client productions.',
    techStack: ['WebGPU', 'Compute Shaders', 'Rust / Wasm', 'Procedural Meshing'],
    metrics: {
      status: 'In Development',
      access: 'Invite Only',
      stage: 'Alpha Release'
    },
    status: 'experimental'
  }
]
