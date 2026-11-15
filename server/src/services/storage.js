import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = process.env.LEADS_DATA_DIR ? path.resolve(process.env.LEADS_DATA_DIR) : path.resolve(__dirname, '../../data')
const LEADS_FILE = path.join(DATA_DIR, 'leads.json')
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json')
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json')
const EVENTS_FILE = path.join(DATA_DIR, 'events.json')

// Default portfolio projects scaffold (Editorial / Studio showcase)
const DEFAULT_STUDIO_PROJECTS = [
  {
    id: 'proj-01',
    code: 'ASTEROID 01',
    asteroidNumber: 1,
    slug: 'nexus-autonomous-core',
    title: 'Nexus Autonomous Core',
    client: 'Vanguard Systems',
    category: 'Autonomous Systems',
    year: '2026',
    featured: true,
    status: 'published',
    summary: 'Autonomous AI infrastructure and predictive agent engine with real-time neural pipelines.',
    tagline: 'Self-governing agentic workflows, predictive engines, and neural backend pipelines.',
    techStack: ['Python', 'FastAPI', 'PyTorch', 'Redis', 'Docker'],
    metrics: { latency: '< 45ms', throughput: '10k req/s', uptime: '99.98%' }
  },
  {
    id: 'proj-02',
    code: 'ASTEROID 02',
    asteroidNumber: 2,
    slug: 'spatial-webgl-odyssey',
    title: 'Spatial WebGL Odyssey',
    client: 'Monolith Media',
    category: 'Spatial 3D & WebGL',
    year: '2026',
    featured: true,
    status: 'published',
    summary: 'Real-time procedural GPU geometry, volumetric lighting, and interactive physics simulation.',
    tagline: 'Cinematic browser experiences and GPU shader simulations.',
    techStack: ['Three.js', 'GLSL Shaders', 'WebGPU', 'Blender'],
    metrics: { fps: '60+ FPS', assetOptimized: 'Draco / KTX2', renderEngine: 'WebGL 2.0' }
  },
  {
    id: 'proj-03',
    code: 'ASTEROID 03',
    asteroidNumber: 3,
    slug: 'editorial-cloud-platform',
    title: 'Editorial Cloud Ecosystem',
    client: 'Aura Luxury Group',
    category: 'High-End Platforms',
    year: '2025',
    featured: false,
    status: 'published',
    summary: 'Bespoke microservice-backed digital editorial platform with sub-second response times.',
    tagline: 'Scalable cloud backends, microservices, and bespoke editorial CMS solutions.',
    techStack: ['Node.js', 'Next.js', 'PostgreSQL', 'AWS Lightsail'],
    metrics: { performanceScore: '100/100', security: 'A+ Grade', deployment: 'Automated CI/CD' }
  },
  {
    id: 'proj-04',
    code: 'ASTEROID 04',
    asteroidNumber: 4,
    slug: 'ice-concept-sandbox',
    title: 'Sub-Zero Concept Lab',
    client: 'Internal R&D',
    category: 'Experimental R&D',
    year: '2026',
    featured: false,
    status: 'draft',
    summary: 'Explorations in physical light transmission, sub-surface scattering, and compute shaders.',
    tagline: 'Future interface explorations, experimental shaders, and algorithmic art.',
    techStack: ['WebGPU', 'Rust / Wasm', 'Compute Shaders'],
    metrics: { stage: 'Alpha', access: 'Invite Only' }
  }
]

// Default studio settings
const DEFAULT_SETTINGS = {
  siteName: 'CYR3S Studio',
  tagline: 'Digital Products · AI Solutions · Autonomous Systems',
  email: 'contact@cyr3s.com',
  phone: '+1 (555) 019-2834',
  instagramUrl: 'https://www.instagram.com/cyr3s_com/',
  telegramChat: '@cyr3s_studio',
  timezone: 'Europe/Moscow',
  maintenanceMode: false,
  telegramEnabled: false
}

// Ensure data directory and files exist
async function initializeStorage() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true })

    try {
      await fs.access(LEADS_FILE)
    } catch {
      await fs.writeFile(LEADS_FILE, JSON.stringify([], null, 2), 'utf-8')
    }

    try {
      await fs.access(PROJECTS_FILE)
    } catch {
      await fs.writeFile(PROJECTS_FILE, JSON.stringify(DEFAULT_STUDIO_PROJECTS, null, 2), 'utf-8')
    }

    try {
      await fs.access(SETTINGS_FILE)
    } catch {
      await fs.writeFile(SETTINGS_FILE, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf-8')
    }
  } catch (err) {
    console.error('[Storage] Init failed:', err.message)
  }
}

const storageReady = initializeStorage()
async function initStorage() { await storageReady }

// ==========================================
// 1. Leads / Messages Management
// ==========================================
// Serialize lead mutations so simultaneous submissions/status changes cannot overwrite each other.
let leadWrites = Promise.resolve()
function mutateLeads(change) {
  const operation = leadWrites.then(async () => {
    await initStorage()
    const leads = JSON.parse(await fs.readFile(LEADS_FILE, 'utf-8'))
    const result = change(leads)
    if (!result) return result
    const pendingFile = `${LEADS_FILE}.tmp`
    await fs.writeFile(pendingFile, JSON.stringify(leads, null, 2), 'utf-8')
    await fs.rename(pendingFile, LEADS_FILE)
    return result
  })
  leadWrites = operation.catch(() => {})
  return operation
}

export async function saveLead(leadData) {
  try {
    return await mutateLeads(leads => {
      const newLead = { ...leadData, status: leadData.status || 'new', timestamp: leadData.timestamp || new Date().toISOString() }
      leads.unshift(newLead)
      return newLead
    })
  } catch (err) {
    console.error('[Storage] Failed to save lead:', err.message)
    return false
  }
}

export async function getAllLeads(filter = {}) {
  try {
    await initStorage()
    await leadWrites
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    let leads = JSON.parse(content || '[]').map(lead => ({ ...lead, status: lead.status || 'new' }))
    const { status, search } = filter
    if (status && status !== 'all') leads = leads.filter(l => l.status === status)
    if (search) {
      const q = search.trim().toLowerCase()
      leads = leads.filter(l => [l.name, l.company, l.email, l.message, l.ticketId].some(value => typeof value === 'string' && value.toLowerCase().includes(q)))
    }
    return leads
  } catch (err) {
    console.error('[Storage] Failed to read leads:', err.message)
    return []
  }
}

export async function updateLead(ticketId, updates = {}) {
  try {
    return await mutateLeads(leads => {
      const index = leads.findIndex(l => l.ticketId === ticketId)
      if (index === -1) return null
      leads[index] = { ...leads[index], status: leads[index].status || 'new', ...updates, updatedAt: new Date().toISOString() }
      return leads[index]
    })
  } catch (err) {
    console.error('[Storage] Failed to update lead:', err.message)
    return null
  }
}

export async function deleteLead(ticketId) {
  try {
    return await mutateLeads(leads => {
      const index = leads.findIndex(l => l.ticketId === ticketId)
      if (index === -1) return false
      leads.splice(index, 1)
      return true
    })
  } catch (err) {
    console.error('[Storage] Failed to delete lead:', err.message)
    return false
  }
}

// ==========================================
// 2. Projects (Portfolio Scaffold)
// ==========================================
export async function getProjects() {
  try {
    await initStorage()
    const content = await fs.readFile(PROJECTS_FILE, 'utf-8')
    return JSON.parse(content || '[]')
  } catch (err) {
    console.error('[Storage] Failed to read projects:', err.message)
    return DEFAULT_STUDIO_PROJECTS
  }
}

export async function getProject(param) {
  const projects = await getProjects()
  const num = parseInt(param, 10)
  return projects.find((p, index) =>
    p.id === param ||
    p.slug === param ||
    (!isNaN(num) && (num === index + 1 || p.id === `proj-0${num}`))
  ) || null
}


export async function createProject(projectData) {
  try {
    await initStorage()
    const projects = await getProjects()
    const newProj = {
      id: `proj-${Date.now().toString().slice(-4)}`,
      slug: (projectData.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      year: String(new Date().getFullYear()),
      featured: false,
      status: 'published',
      ...projectData,
      createdAt: new Date().toISOString()
    }

    projects.unshift(newProj)
    await fs.writeFile(PROJECTS_FILE, JSON.stringify(projects, null, 2), 'utf-8')
    return newProj
  } catch (err) {
    console.error('[Storage] Failed to create project:', err.message)
    return null
  }
}

export async function updateProject(idOrSlug, updates = {}) {
  try {
    await initStorage()
    const projects = await getProjects()
    const num = parseInt(idOrSlug, 10)
    const index = projects.findIndex((p, idx) =>
      p.id === idOrSlug ||
      p.slug === idOrSlug ||
      (!isNaN(num) && (num === idx + 1 || p.id === `proj-0${num}`))
    )

    if (index === -1) return null

    projects[index] = {
      ...projects[index],
      ...updates,
      updatedAt: new Date().toISOString()
    }

    await fs.writeFile(PROJECTS_FILE, JSON.stringify(projects, null, 2), 'utf-8')
    return projects[index]
  } catch (err) {
    console.error('[Storage] Failed to update project:', err.message)
    return null
  }
}

export async function deleteProject(idOrSlug) {
  try {
    await initStorage()
    const projects = await getProjects()
    const filtered = projects.filter(p => p.id !== idOrSlug && p.slug !== idOrSlug)

    if (filtered.length === projects.length) return false

    await fs.writeFile(PROJECTS_FILE, JSON.stringify(filtered, null, 2), 'utf-8')
    return true
  } catch (err) {
    console.error('[Storage] Failed to delete project:', err.message)
    return false
  }
}

// ==========================================
// 3. Settings Management
// ==========================================
export async function getSettings() {
  try {
    await initStorage()
    const content = await fs.readFile(SETTINGS_FILE, 'utf-8')
    return JSON.parse(content || '{}')
  } catch (err) {
    return DEFAULT_SETTINGS
  }
}

export async function updateSettings(updates = {}) {
  try {
    await initStorage()
    const current = await getSettings()
    const merged = { ...current, ...updates, updatedAt: new Date().toISOString() }
    await fs.writeFile(SETTINGS_FILE, JSON.stringify(merged, null, 2), 'utf-8')
    return merged
  } catch (err) {
    console.error('[Storage] Failed to update settings:', err.message)
    return null
  }
}

// ==========================================
// 4. Analytics Events Management
// ==========================================
export async function recordAnalyticsEvent(event) {
  try {
    await initStorage()
    let events = []
    try {
      const content = await fs.readFile(EVENTS_FILE, 'utf-8')
      events = JSON.parse(content || '[]')
    } catch {}
    events.push(event)
    if (events.length > 10000) {
      events = events.slice(-10000)
    }
    await fs.writeFile(EVENTS_FILE, JSON.stringify(events, null, 2), 'utf-8')
    return true
  } catch (err) {
    console.error('[Storage] Failed to record event:', err.message)
    return false
  }
}

export async function getAnalyticsEvents() {
  try {
    await initStorage()
    const content = await fs.readFile(EVENTS_FILE, 'utf-8')
    return JSON.parse(content || '[]')
  } catch {
    return []
  }
}
