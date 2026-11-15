import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = process.env.LEADS_DATA_DIR ? path.resolve(process.env.LEADS_DATA_DIR) : path.resolve(__dirname, '../../data')
const LEADS_FILE = path.join(DATA_DIR, 'leads.json')

// Ensure data directory and file exist
async function initStorage() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true })
    try {
      await fs.access(LEADS_FILE)
    } catch {
      await fs.writeFile(LEADS_FILE, JSON.stringify([], null, 2), 'utf-8')
    }
  } catch (err) {
    console.error('[Storage] Init failed:', err.message)
  }
}

initStorage()

export async function saveLead(leadData) {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    const leads = JSON.parse(content || '[]')
    leads.unshift(leadData) // add new lead to the beginning
    await fs.writeFile(LEADS_FILE, JSON.stringify(leads, null, 2), 'utf-8')
    return true
  } catch (err) {
    console.error('[Storage] Failed to save lead:', err.message)
    return false
  }
}

export async function getAllLeads() {
  try {
    await initStorage()
    const content = await fs.readFile(LEADS_FILE, 'utf-8')
    return JSON.parse(content || '[]')
  } catch (err) {
    console.error('[Storage] Failed to read leads:', err.message)
    return []
  }
}
