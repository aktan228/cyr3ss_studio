import {
  getToken,
  login,
  getMe,
  logout,
  getAnalytics,
  getMessages,
  updateMessageStatus,
  deleteMessage,
  getProjects,
  createProject,
  updateProject,
  deleteProject,
  getSettings,
  updateSettings,
  testTelegram
} from './adminApi.js'

// State
let currentUser = null
let activeNav = 'analytics'
let currentAnalyticsTimeframe = '30d'
let messagesList = []
let currentMessageFilter = 'all'
let currentMessageSearch = ''
let selectedMessage = null

let projectsList = []
let editingProject = null

// DOM Elements - Screens
const screenChecking = document.getElementById('screen-checking')
const screenLogin = document.getElementById('screen-login')
const screenShell = document.getElementById('screen-shell')

const loginForm = document.getElementById('login-form')
const loginError = document.getElementById('login-error')
const loginBtn = document.getElementById('login-btn')

const navButtons = document.querySelectorAll('.sidebar-link[data-nav]')
const viewSections = {
  analytics: document.getElementById('view-analytics'),
  projects: document.getElementById('view-projects'),
  messages: document.getElementById('view-messages'),
  settings: document.getElementById('view-settings')
}

const pageEyebrow = document.getElementById('page-eyebrow')
const pageTitle = document.getElementById('page-title')
const pageDesc = document.getElementById('page-desc')

const toastContainer = document.getElementById('toast-container')

function showToast(msg) {
  const t = document.createElement('div')
  t.className = 'toast-msg'
  t.textContent = msg
  toastContainer.appendChild(t)
  setTimeout(() => t.remove(), 3200)
}

function setScreen(screenName) {
  // screenName: 'checking' | 'login' | 'shell'
  if (screenChecking) {
    screenChecking.hidden = (screenName !== 'checking')
    screenChecking.classList.toggle('is-active', screenName === 'checking')
  }
  if (screenLogin) {
    screenLogin.hidden = (screenName !== 'login')
    screenLogin.classList.toggle('is-active', screenName === 'login')
  }
  if (screenShell) {
    screenShell.hidden = (screenName !== 'shell')
    screenShell.classList.toggle('is-active', screenName === 'shell')
  }
}

// ==========================================
// 1. App Initialization & Auth Guard
// ==========================================
async function init() {
  setScreen('checking')

  const token = getToken()
  if (!token) {
    showLogin()
    return
  }

  try {
    const res = await getMe()
    currentUser = res.user
    showAdmin()
  } catch {
    logout()
    showLogin()
  }
}

function showLogin() {
  setScreen('login')
  if (window.history && window.history.replaceState) {
    if (!window.location.pathname.includes('/login')) {
      window.history.replaceState({}, '', '/studio-panel-2026/login')
    }
  }
}

function showAdmin() {
  setScreen('shell')
  const path = window.location.pathname
  if (path.includes('analytics')) {
    switchNav('analytics', false)
  } else if (path.includes('messages')) {
    switchNav('messages', false)
  } else if (path.includes('settings')) {
    switchNav('settings', false)
  } else {
    // Default in EFEM Studio is projects
    switchNav('projects', false)
  }
}

// Login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const email = document.getElementById('admin-email').value.trim()
  const password = document.getElementById('admin-password').value

  loginError.hidden = true
  loginBtn.disabled = true
  loginBtn.textContent = 'AUTHENTICATING...'

  try {
    const res = await login(email, password)
    currentUser = res.user
    showAdmin()
    showToast('Signed in successfully')
  } catch (err) {
    loginError.textContent = err.message || 'Wrong email or password'
    loginError.hidden = false
  } finally {
    loginBtn.disabled = false
    loginBtn.textContent = 'LOGIN'
  }
})

// Logout
document.getElementById('logout-btn').addEventListener('click', () => {
  logout()
  currentUser = null
  showLogin()
  showToast('Logged out')
})

// ==========================================
// 2. Navigation Routing
// ==========================================
navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    switchNav(btn.dataset.nav, true)
  })
})

window.addEventListener('popstate', () => {
  const path = window.location.pathname
  const segments = path.split('/').filter(Boolean)
  const last = segments[segments.length - 1]
  if (['projects', 'messages', 'analytics', 'settings'].includes(last)) {
    switchNav(last, false)
  }
})

function switchNav(navKey, updateUrl = true) {
  activeNav = navKey

  navButtons.forEach(b => {
    b.classList.toggle('active', b.dataset.nav === navKey)
  })

  Object.keys(viewSections).forEach(k => {
    if (viewSections[k]) viewSections[k].hidden = (k !== navKey)
  })

  // Timeframe group only visible for analytics
  const timeframeGroup = document.getElementById('analytics-timeframe')
  if (timeframeGroup) {
    timeframeGroup.hidden = (navKey !== 'analytics')
  }

  // Update browser URL
  if (updateUrl && window.history && window.history.pushState) {
    const targetUrl = `/studio-panel-2026/${navKey}`
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ nav: navKey }, '', targetUrl)
    }
  }

  // Header content per section
  const headerMeta = {
    projects: {
      eyebrow: 'CYR3S STUDIO // PORTFOLIO',
      title: 'Studio Projects',
      desc: 'Manage editorial case studies and digital production portfolio.'
    },
    messages: {
      eyebrow: 'CYR3S STUDIO // INBOX',
      title: 'Client Inquiries',
      desc: 'Inbound leads, client consultation requests, and project briefs.'
    },
    analytics: {
      eyebrow: 'CYR3S STUDIO // ANALYTICS',
      title: 'Performance & Traffic',
      desc: 'Visitor traffic, inbound client leads, and audience engagement overview.'
    },
    settings: {
      eyebrow: 'CYR3S STUDIO // CONFIG',
      title: 'System & Preferences',
      desc: 'Studio credentials, Telegram notifications, and server infrastructure.'
    }
  }

  const meta = headerMeta[navKey] || headerMeta.projects
  pageEyebrow.textContent = meta.eyebrow
  pageTitle.textContent = meta.title
  pageDesc.textContent = meta.desc

  if (navKey === 'analytics') loadAnalytics(currentAnalyticsTimeframe)
  if (navKey === 'projects') loadProjects()
  if (navKey === 'messages') loadMessages()
  if (navKey === 'settings') loadSettings()
}

// ==========================================
// 3. Analytics View Logic
// ==========================================
const timeframeBtns = document.querySelectorAll('.timeframe-btn')
timeframeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    timeframeBtns.forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    currentAnalyticsTimeframe = btn.dataset.timeframe
    loadAnalytics(currentAnalyticsTimeframe)
  })
})

async function loadAnalytics(timeframe = '30d') {
  try {
    const data = await getAnalytics(timeframe)
    renderAnalytics(data)
  } catch (err) {
    showToast(err.message)
  }
}

function renderAnalytics(data) {
  const kpi = data.kpi
  document.getElementById('kpi-visitors').textContent = kpi.uniqueVisitors.toLocaleString()
  document.getElementById('kpi-pageviews').textContent = kpi.pageViews.toLocaleString()
  document.getElementById('kpi-inquiries').textContent = kpi.totalInquiries
  document.getElementById('kpi-conversion').textContent = kpi.conversionRate

  // Daily Chart Bars
  const chartWrap = document.getElementById('analytics-chart-bars')
  chartWrap.innerHTML = ''
  const maxViews = Math.max(...data.dailyMetrics.map(m => m.pageViews), 1)

  data.dailyMetrics.forEach(metric => {
    const col = document.createElement('div')
    col.className = 'chart-col'
    const pct = Math.round((metric.pageViews / maxViews) * 100)
    col.innerHTML = `
      <div class="chart-bar" style="height: ${Math.max(12, pct)}%;" title="${metric.date}: ${metric.pageViews} views (${metric.uniqueVisitors} visitors)"></div>
      <span class="chart-date">${metric.date}</span>
    `
    chartWrap.appendChild(col)
  })

  // Devices Breakdown
  const devWrap = document.getElementById('analytics-device-list')
  devWrap.innerHTML = `
    <div class="breakdown-row"><span>Desktop</span><span class="font-mono">${data.deviceBreakdown.desktop}%</span></div>
    <div class="breakdown-row"><span>Mobile (iOS / Android)</span><span class="font-mono">${data.deviceBreakdown.mobile}%</span></div>
    <div class="breakdown-row"><span>Tablet / iPad</span><span class="font-mono">${data.deviceBreakdown.tablet}%</span></div>
  `

  // Traffic Sources
  const srcWrap = document.getElementById('analytics-traffic-sources')
  srcWrap.innerHTML = ''
  if (!data.trafficSources || data.trafficSources.length === 0) {
    srcWrap.innerHTML = '<p class="font-mono text-muted" style="font-size: 0.8rem; padding: 12px 0;">No traffic events recorded yet</p>'
  } else {
    data.trafficSources.forEach(s => {
      const row = document.createElement('div')
      row.className = 'breakdown-row'
      row.innerHTML = `<span>${s.source}</span><span class="font-mono text-muted">${s.percentage}% (${s.count})</span>`
      srcWrap.appendChild(row)
    })
  }

  // Commercial Funnel
  const funnelWrap = document.getElementById('analytics-funnel')
  funnelWrap.innerHTML = ''
  data.funnel.forEach(step => {
    const row = document.createElement('div')
    row.style.marginBottom = '14px'
    row.innerHTML = `
      <div style="display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 0.75rem; margin-bottom: 5px;">
        <span>${step.step}</span>
        <span class="text-muted">${step.count} (${step.percentage}%)</span>
      </div>
      <div style="height: 4px; background: rgba(255,255,255,0.06); width: 100%;">
        <div style="height: 100%; background: #ffffff; width: ${step.percentage}%;"></div>
      </div>
    `
    funnelWrap.appendChild(row)
  })
}

// ==========================================
// 4. Projects View (Studio Portfolio Scaffold)
// ==========================================
const projectsTbody = document.getElementById('projects-tbody')
const btnNewProject = document.getElementById('btn-new-project')
const projectModal = document.getElementById('project-modal')
const projectModalClose = document.getElementById('project-modal-close')
const projectForm = document.getElementById('project-form')

async function loadProjects() {
  try {
    projectsList = await getProjects()
    renderProjects()
  } catch (err) {
    showToast(err.message)
  }
}

function renderProjects() {
  projectsTbody.innerHTML = ''

  if (projectsList.length === 0) {
    projectsTbody.innerHTML = '<tr><td colspan="6" class="text-muted font-mono" style="text-align: center; padding: 40px;">No projects yet.</td></tr>'
    return
  }

  projectsList.forEach(proj => {
    const tr = document.createElement('tr')
    const badgeClass = proj.status === 'published' ? 'status-badge-published' : 'status-badge-draft'

    tr.innerHTML = `
      <td><span class="font-mono text-muted" style="font-size:0.75rem">${proj.id}</span></td>
      <td>
        <strong style="color: #fff; font-weight: 500;">${escapeHtml(proj.title)}</strong>
        <div class="font-mono text-muted" style="font-size: 0.75rem;">${proj.client || 'Internal'}</div>
      </td>
      <td><span class="font-mono" style="font-size: 0.8rem;">${escapeHtml(proj.category)}</span></td>
      <td><span class="font-mono text-muted" style="font-size: 0.8rem;">${proj.year}</span></td>
      <td><span class="status-badge ${badgeClass}">${proj.status}</span></td>
      <td>
        <div style="display: flex; gap: 8px;">
          <button class="btn-outline btn-edit-proj" type="button">EDIT</button>
          <button class="btn-outline btn-delete-proj" type="button" style="color: #f87171;">DEL</button>
        </div>
      </td>
    `

    tr.querySelector('.btn-edit-proj').addEventListener('click', (e) => {
      e.stopPropagation()
      openProjectModal(proj)
    })

    tr.querySelector('.btn-delete-proj').addEventListener('click', async (e) => {
      e.stopPropagation()
      if (!confirm(`Delete project "${proj.title}"?`)) return
      await deleteProject(proj.id)
      showToast('Project deleted')
      loadProjects()
    })

    projectsTbody.appendChild(tr)
  })
}

function closeProjectModal() {
  projectModal.hidden = true
  projectModal.classList.remove('is-active')
}

function openProjectModal(proj) {
  editingProject = proj
  document.getElementById('modal-proj-heading').textContent = proj ? 'Edit Project' : 'New Project'
  document.getElementById('proj-title').value = proj?.title || ''
  document.getElementById('proj-client').value = proj?.client || ''
  document.getElementById('proj-category').value = proj?.category || 'Digital Production'
  document.getElementById('proj-year').value = proj?.year || String(new Date().getFullYear())
  document.getElementById('proj-status').value = proj?.status || 'published'
  document.getElementById('proj-summary').value = proj?.summary || ''
  document.getElementById('proj-tech').value = (proj?.techStack || []).join(', ')

  projectModal.hidden = false
  projectModal.classList.add('is-active')
}

btnNewProject.addEventListener('click', () => openProjectModal(null))
projectModalClose.addEventListener('click', closeProjectModal)
projectModal.addEventListener('click', (e) => {
  if (e.target === projectModal) closeProjectModal()
})

projectForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const payload = {
    title: document.getElementById('proj-title').value.trim(),
    client: document.getElementById('proj-client').value.trim(),
    category: document.getElementById('proj-category').value.trim(),
    year: document.getElementById('proj-year').value.trim(),
    status: document.getElementById('proj-status').value,
    summary: document.getElementById('proj-summary').value.trim(),
    techStack: document.getElementById('proj-tech').value.split(',').map(s => s.trim()).filter(Boolean)
  }

  try {
    if (editingProject) {
      await updateProject(editingProject.id, payload)
      showToast('Project updated successfully')
    } else {
      await createProject(payload)
      showToast('Project created successfully')
    }
    closeProjectModal()
    loadProjects()
  } catch (err) {
    showToast(err.message)
  }
})

// ==========================================
// 5. Messages / Inquiries (Leads with Drawer)
// ==========================================
const messagesTbody = document.getElementById('messages-tbody')
const messageSearch = document.getElementById('message-search')
const messageFilterBtns = document.querySelectorAll('.message-filter-btn')
const messagesSidebarBadge = document.getElementById('sidebar-messages-count')

// Drawer
const drawerBackdrop = document.getElementById('drawer-backdrop')
const drawerPanel = document.getElementById('drawer-panel')
const drawerTicket = document.getElementById('drawer-ticket')
const drawerClient = document.getElementById('drawer-client')
const drawerEmail = document.getElementById('drawer-email')
const drawerCompany = document.getElementById('drawer-company')
const drawerBudget = document.getElementById('drawer-budget')
const drawerDate = document.getElementById('drawer-date')
const drawerStatusBadge = document.getElementById('drawer-status-badge')
const drawerContent = document.getElementById('drawer-content')
const btnDrawerRead = document.getElementById('btn-drawer-read')
const btnDrawerArchive = document.getElementById('btn-drawer-archive')
const btnDrawerDelete = document.getElementById('btn-drawer-delete')
const drawerClose = document.getElementById('drawer-close')

async function loadMessages() {
  try {
    messagesList = await getMessages({
      status: currentMessageFilter,
      search: currentMessageSearch
    })
    renderMessages()

    const all = await getMessages()
    const newCount = all.filter(m => m.status === 'new').length
    messagesSidebarBadge.textContent = newCount
    messagesSidebarBadge.hidden = (newCount === 0)
  } catch (err) {
    showToast(err.message)
  }
}

function renderMessages() {
  messagesTbody.innerHTML = ''

  if (messagesList.length === 0) {
    messagesTbody.innerHTML = '<tr><td colspan="6" class="text-muted font-mono" style="text-align: center; padding: 40px;">No inquiries found.</td></tr>'
    return
  }

  messagesList.forEach(msg => {
    const tr = document.createElement('tr')
    const badgeClass = msg.status === 'new' ? 'status-badge-new' : msg.status === 'read' ? 'status-badge-read' : 'status-badge-archived'
    const dateFormatted = new Date(msg.timestamp).toLocaleDateString('ru-RU', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    })

    tr.innerHTML = `
      <td><span class="font-mono text-muted" style="font-size:0.75rem">${escapeHtml(msg.ticketId)}</span></td>
      <td>
        <strong style="color: #fff; font-weight: 500;">${escapeHtml(msg.name || 'Anonymous')}</strong>
        <div class="font-mono text-muted" style="font-size: 0.75rem;">${escapeHtml(msg.email)}</div>
        <div class="font-mono text-muted" style="font-size: 0.75rem;">${escapeHtml(msg.company || '')}</div>
      </td>
      <td><span class="font-mono" style="font-size: 0.8rem; color: #38bdf8;">${escapeHtml(msg.budget || '—')}</span></td>
      <td><div style="max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #a1a1aa; font-size: 0.85rem;">${escapeHtml(msg.message)}</div></td>
      <td><span class="status-badge ${badgeClass}">${escapeHtml(msg.status)}</span></td>
      <td><span class="font-mono text-muted" style="font-size: 0.75rem;">${dateFormatted}</span></td>
    `

    tr.addEventListener('click', () => openMessageDrawer(msg))
    messagesTbody.appendChild(tr)
  })
}

// Drawer Controls
function openMessageDrawer(msg) {
  selectedMessage = msg
  drawerTicket.textContent = msg.ticketId
  drawerClient.textContent = msg.name || 'Anonymous'
  drawerEmail.textContent = msg.email
  drawerEmail.href = `mailto:${msg.email}`
  drawerCompany.textContent = msg.company || 'Not specified'
  drawerBudget.textContent = msg.budget || 'Not specified'
  drawerDate.textContent = new Date(msg.timestamp).toLocaleString('ru-RU')
  drawerContent.textContent = msg.message

  const badgeClass = msg.status === 'new' ? 'status-badge-new' : msg.status === 'read' ? 'status-badge-read' : 'status-badge-archived'
  drawerStatusBadge.className = `status-badge ${badgeClass}`
  drawerStatusBadge.textContent = msg.status

  drawerBackdrop.hidden = false
  drawerBackdrop.classList.add('is-active')
  drawerPanel.hidden = false
  drawerPanel.classList.add('is-active')
}

function closeDrawer() {
  drawerBackdrop.hidden = true
  drawerBackdrop.classList.remove('is-active')
  drawerPanel.hidden = true
  drawerPanel.classList.remove('is-active')
}

drawerClose.addEventListener('click', closeDrawer)
drawerBackdrop.addEventListener('click', closeDrawer)

btnDrawerRead.addEventListener('click', async () => {
  if (!selectedMessage) return
  await updateMessageStatus(selectedMessage.ticketId, 'read')
  showToast(`Inquiry ${selectedMessage.ticketId} marked as read`)
  closeDrawer()
  loadMessages()
})

btnDrawerArchive.addEventListener('click', async () => {
  if (!selectedMessage) return
  await updateMessageStatus(selectedMessage.ticketId, 'archived')
  showToast(`Inquiry ${selectedMessage.ticketId} archived`)
  closeDrawer()
  loadMessages()
})

btnDrawerDelete.addEventListener('click', async () => {
  if (!selectedMessage) return
  if (!confirm(`Delete inquiry ${selectedMessage.ticketId}?`)) return
  await deleteMessage(selectedMessage.ticketId)
  showToast('Inquiry deleted')
  closeDrawer()
  loadMessages()
})

// Filters & Search
messageFilterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    messageFilterBtns.forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    currentMessageFilter = btn.dataset.status
    loadMessages()
  })
})

messageSearch.addEventListener('input', (e) => {
  currentMessageSearch = e.target.value
  loadMessages()
})

// ==========================================
// 6. Settings View
// ==========================================
const settingsForm = document.getElementById('settings-form')
const btnTestTg = document.getElementById('btn-test-tg')

async function loadSettings() {
  try {
    const s = await getSettings()
    document.getElementById('set-sitename').value = s.siteName || ''
    document.getElementById('set-tagline').value = s.tagline || ''
    document.getElementById('set-email').value = s.email || ''
    document.getElementById('set-phone').value = s.phone || ''
    document.getElementById('set-instagram').value = s.instagramUrl || ''
    document.getElementById('set-telegram').value = s.telegramChat || ''

    const tgBadge = document.getElementById('settings-tg-badge')
    if (s.telegramConfigured) {
      tgBadge.textContent = 'ACTIVE / CONNECTED'
      tgBadge.className = 'status-badge status-badge-published'
    } else {
      tgBadge.textContent = 'NOT CONFIGURED (.env)'
      tgBadge.className = 'status-badge status-badge-archived'
    }
  } catch (err) {
    showToast(err.message)
  }
}

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const payload = {
    siteName: document.getElementById('set-sitename').value.trim(),
    tagline: document.getElementById('set-tagline').value.trim(),
    email: document.getElementById('set-email').value.trim(),
    phone: document.getElementById('set-phone').value.trim(),
    instagramUrl: document.getElementById('set-instagram').value.trim(),
    telegramChat: document.getElementById('set-telegram').value.trim()
  }

  try {
    await updateSettings(payload)
    showToast('Settings saved successfully')
  } catch (err) {
    showToast(err.message)
  }
})

btnTestTg.addEventListener('click', async () => {
  try {
    const res = await testTelegram()
    if (res.success) {
      showToast('Telegram ping notification sent successfully!')
    } else {
      showToast('Telegram notification simulated (Token not set in .env)')
    }
  } catch (err) {
    showToast(err.message)
  }
})

// Helper
function escapeHtml(str) {
  if (!str) return ''
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Start
init()
