/**
 * CYR3S Backend API Client
 * Standardized communication layer between Frontend and Backend.
 */

const API_BASE = '/api'

/**
 * Checks backend health status.
 * @returns {Promise<{ status: string, service: string, version: string, timestamp: string, uptime: number } | null>}
 */
export async function checkBackendHealth() {
  try {
    const response = await fetch(`${API_BASE}/health`, {
      headers: {
        'Accept': 'application/json'
      }
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const data = await response.json()
    console.log('[CYR3S Core] Connected to Backend API:', data)
    return data
  } catch (error) {
    console.warn('[CYR3S Core] Backend unavailable or offline:', error.message)
    return null
  }
}

/**
 * Sends a client inquiry / contact form to the backend.
 * @param {{ name?: string, company?: string, email: string, message: string, budget?: string }} formData
 * @returns {Promise<{ success: boolean, ticketId?: string, error?: string }>}
 */
export async function sendContactForm(formData) {
  try {
    const response = await fetch(`${API_BASE}/contact`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(formData),
      signal: AbortSignal.timeout(15000),
    })

    const data = await response.json().catch(() => null)
    if (!response.ok) {
      return { success: false, error: data?.error || `HTTP ${response.status}`, status: response.status, field: data?.field }
    }
    if (data?.success !== true || typeof data.ticketId !== 'string') return { success: false, error: 'Invalid server response' }
    return data
  } catch (error) {
    return { success: false, error: error.message }
  }
}

/**
 * Retrieves all studio projects / asteroid showcase items.
 * @returns {Promise<Array<object>>}
 */
export async function fetchProjects() {
  try {
    const response = await fetch(`${API_BASE}/projects`, {
      headers: { 'Accept': 'application/json' }
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    return json.data || []
  } catch (error) {
    console.error('[CYR3S API] Failed to fetch projects:', error.message)
    return []
  }
}

/**
 * Retrieves details for a specific asteroid project (for EXPLORE interaction).
 * @param {number|string} asteroidNumber - e.g. 1, 2, 3, 4 or 'asteroid-01'
 * @returns {Promise<object|null>}
 */
export async function fetchAsteroidProject(asteroidNumber) {
  try {
    const response = await fetch(`${API_BASE}/projects/${asteroidNumber}`, {
      headers: { 'Accept': 'application/json' }
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    return json.data || null
  } catch (error) {
    console.error(`[CYR3S API] Failed to fetch asteroid ${asteroidNumber}:`, error.message)
    return null
  }
}
