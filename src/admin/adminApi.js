/**
 * CYR3S Admin API Client
 * Clean, extensible communication layer for Studio Control Panel.
 * Pattern matched to efem-studio admin client.
 */

const API_BASE = '/api'
const TOKEN_KEY = 'cyr3s_admin_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('efem_admin_token')
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem('efem_admin_token', token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem('efem_admin_token')
  }
}

export function logout() {
  setToken(null)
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
// 1. Authentication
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
// 2. Analytics (efem-studio pattern)
// ==========================================
export async function getAnalytics(timeframe = '30d') {
  const res = await request(`/admin/analytics?timeframe=${timeframe}`)
  return res.data
}

// ==========================================
// 3. Messages / Leads
// ==========================================
export async function getMessages(params = {}) {
  const query = new URLSearchParams()
  if (params.status && params.status !== 'all') query.set('status', params.status)
  if (params.search) query.set('search', params.search)

  const endpoint = `/admin/messages${query.toString() ? `?${query.toString()}` : ''}`
  const res = await request(endpoint)
  return res.data || []
}

export async function updateMessageStatus(ticketId, status) {
  return request(`/admin/messages/${ticketId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  })
}

export async function deleteMessage(ticketId) {
  return request(`/admin/messages/${ticketId}`, {
    method: 'DELETE'
  })
}

// ==========================================
// 4. Projects (Studio Portfolio Scaffold)
// ==========================================
export async function getProjects() {
  const res = await request('/admin/projects')
  return res.data || []
}

export async function createProject(projectData) {
  return request('/admin/projects', {
    method: 'POST',
    body: JSON.stringify(projectData)
  })
}

export async function updateProject(idOrSlug, updates) {
  return request(`/admin/projects/${idOrSlug}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  })
}

export async function deleteProject(idOrSlug) {
  return request(`/admin/projects/${idOrSlug}`, {
    method: 'DELETE'
  })
}

// ==========================================
// 5. Settings & Telegram
// ==========================================
export async function getSettings() {
  const res = await request('/admin/settings')
  return res.data
}

export async function updateSettings(settings) {
  return request('/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings)
  })
}

export async function testTelegram() {
  return request('/admin/test-telegram', {
    method: 'POST'
  })
}
