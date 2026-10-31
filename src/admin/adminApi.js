/**
 * CYR3S Admin API Client
 * Clean, extensible communication layer for Studio Control Panel.
 */

const API_BASE = '/api'
const TOKEN_KEY = 'cyr3s_admin_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

export function logout() {
  setToken(null)
  window.location.reload()
}

async function request(endpoint, options = {}) {
  const token = getToken()
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  })

  const data = await res.json().catch(() => ({}))

  if (res.status === 401) {
    setToken(null)
    throw new Error('Сессия истекла. Пожалуйста, войдите снова.')
  }

  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}: ${res.statusText}`)
  }

  return data
}

// ==========================================
// Auth API
// ==========================================
export async function login(email, password) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  })
  if (data.token) {
    setToken(data.token)
  }
  return data
}

export async function getMe() {
  return request('/auth/me')
}

// ==========================================
// Admin Dashboard & Leads API
// ==========================================
export async function getStats() {
  const res = await request('/admin/stats')
  return res.data
}

export async function getLeads(params = {}) {
  const query = new URLSearchParams()
  if (params.status && params.status !== 'all') query.set('status', params.status)
  if (params.search) query.set('search', params.search)
  
  const endpoint = `/admin/leads${query.toString() ? `?${query.toString()}` : ''}`
  const res = await request(endpoint)
  return res.data || []
}

export async function updateLeadStatus(ticketId, status) {
  return request(`/admin/leads/${ticketId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  })
}

export async function deleteLead(ticketId) {
  return request(`/admin/leads/${ticketId}`, {
    method: 'DELETE'
  })
}

// ==========================================
// Asteroids / Projects API
// ==========================================
export async function getProjects() {
  const res = await request('/admin/projects')
  return res.data || []
}

export async function updateProject(idOrNumber, updates) {
  return request(`/admin/projects/${idOrNumber}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  })
}

// ==========================================
// System & Telegram API
// ==========================================
export async function testTelegram() {
  return request('/admin/test-telegram', {
    method: 'POST'
  })
}

