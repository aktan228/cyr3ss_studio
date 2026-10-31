import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ASTEROID_PROJECTS } from '../data/projects.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../../data')
const LEADS_FILE = path.join(DATA_DIR, 'leads.json')
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json')

// Ensure data directory and files exist
async function initStorage() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true })
    
    // Check leads file
    try {
      await fs.access(LEADS_FILE)
    } catch {
      await fs.writeFile(LEADS_FILE, JSON.stringify([], null, 2), 'utf-8')
    }

    // Check projects file
    try {
      await fs.access(PROJECTS_FILE)
    } catch {
      await fs.writeFile(PROJECTS_FILE, JSON.stringify(ASTEROID_PROJECTS, null, 2), 'utf-8')
    }
  } catch (err) {
    console.error('[Storage] Init failed:', err.message)
  }
}

initStorage()

// ==========================================
// Leads Management
// ==========================================
export async function saveLead(leadData) {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    const leads = JSON.parse(content || '[]')
    
    // Ensure default status
    const newLead = {
      ...leadData,
      status: leadData.status || 'new'
    }

    leads.unshift(newLead)
    await fs.writeFile(LEADS_FILE, JSON.stringify(leads, null, 2), 'utf-8')
    return newLead
  } catch (err) {
    console.error('[Storage] Failed to save lead:', err.message)
    return false
  }
}

export async function getAllLeads(filter = {}) {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    let leads = JSON.parse(content || '[]')

    const { status, search } = filter

    if (status && status !== 'all') {
      leads = leads.filter(l => l.status === status)
    }

    if (search) {
      const q = search.trim().toLowerCase()
      leads = leads.filter(l => 
        (l.name && l.name.toLowerCase().includes(q)) ||
        (l.email && l.email.toLowerCase().includes(q)) ||
        (l.message && l.message.toLowerCase().includes(q)) ||
        (l.ticketId && l.ticketId.toLowerCase().includes(q))
      )
    }

    return leads
  } catch (err) {
    console.error('[Storage] Failed to read leads:', err.message)
    return []
  }
}

export async function updateLead(ticketId, updates = {}) {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    const leads = JSON.parse(content || '[]')
    const index = leads.findIndex(l => l.ticketId === ticketId)

    if (index === -1) return null

    leads[index] = {
      ...leads[index],
      ...updates,
      updatedAt: new Date().toISOString()
    }

    await fs.writeFile(LEADS_FILE, JSON.stringify(leads, null, 2), 'utf-8')
    return leads[index]
  } catch (err) {
    console.error('[Storage] Failed to update lead:', err.message)
    return null
  }
}

export async function deleteLead(ticketId) {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    const leads = JSON.parse(content || '[]')
    const filtered = leads.filter(l => l.ticketId !== ticketId)

    if (filtered.length === leads.length) return false

    await fs.writeFile(LEADS_FILE, JSON.stringify(filtered, null, 2), 'utf-8')
    return true
  } catch (err) {
    console.error('[Storage] Failed to delete lead:', err.message)
    return false
  }
}

// ==========================================
// Projects / Asteroids Management
// ==========================================
export async function getProjects() {
  try {
    await initStorage()
    const content = await fs.readFile(PROJECTS_FILE, 'utf-8')
    return JSON.parse(content || '[]')
  } catch (err) {
    console.error('[Storage] Failed to read projects:', err.message)
    return ASTEROID_PROJECTS
  }
}

export async function getProject(param) {
  const projects = await getProjects()
  return projects.find(p => 
    p.id === param || 
    p.asteroidNumber === parseInt(param, 10) ||
    p.code.toLowerCase().replace(/\s+/g, '-') === param.toLowerCase()
  ) || null
}

export async function updateProject(param, updates = {}) {
  try {
    await initStorage()
    const projects = await getProjects()
    const index = projects.findIndex(p => 
      p.id === param || 
      p.asteroidNumber === parseInt(param, 10) ||
      p.code.toLowerCase().replace(/\s+/g, '-') === param.toLowerCase()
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
