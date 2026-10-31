import {
  getToken,
  login,
  getMe,
  logout,
  getStats,
  getLeads,
  updateLeadStatus,
  deleteLead,
  getProjects,
  updateProject,
  testTelegram
} from './adminApi.js'

// State
let currentUser = null
let currentTab = 'leads'
let leadsList = []
let currentFilter = 'all'
let currentSearch = ''
let selectedLead = null
let editingProject = null

// Elements
const loginScreen = document.getElementById('login-screen')
const adminLayout = document.getElementById('admin-layout')
const loginForm = document.getElementById('login-form')
const loginAlert = document.getElementById('login-alert')
const loginBtn = document.getElementById('login-btn')

const userEmailEl = document.getElementById('user-email')
const logoutBtn = document.getElementById('logout-btn')

const tabBtns = document.querySelectorAll('.tab-btn')
const tabContents = {
  leads: document.getElementById('tab-leads'),
  projects: document.getElementById('tab-projects'),
  system: document.getElementById('tab-system')
}

const leadsTbody = document.getElementById('leads-tbody')
const leadsEmpty = document.getElementById('leads-empty')
const searchInput = document.getElementById('search-input')
const filterPills = document.querySelectorAll('.filter-pill')
const leadsBadge = document.getElementById('leads-badge')

// Detail Modal
const leadModal = document.getElementById('lead-modal')
const modalClose = document.getElementById('modal-close')
const modalTicket = document.getElementById('modal-ticket')
const modalName = document.getElementById('modal-name')
const modalEmail = document.getElementById('modal-email')
const modalBudget = document.getElementById('modal-budget')
const modalDate = document.getElementById('modal-date')
const modalStatus = document.getElementById('modal-status')
const modalMessage = document.getElementById('modal-message')
const btnMarkRead = document.getElementById('btn-mark-read')
const btnMarkArchived = document.getElementById('btn-mark-archived')
const btnDeleteLead = document.getElementById('btn-delete-lead')

// Project Modal
const projectModal = document.getElementById('project-modal')
const projectModalClose = document.getElementById('project-modal-close')
const projectForm = document.getElementById('project-form')
const projTitle = document.getElementById('proj-title')
const projCategory = document.getElementById('proj-category')
const projTagline = document.getElementById('proj-tagline')
const projDescription = document.getElementById('proj-description')
const projTech = document.getElementById('proj-tech')
const projStatus = document.getElementById('proj-status')

// Toast Container
const toastContainer = document.getElementById('toast-container')

function showToast(message) {
  const toast = document.createElement('div')
  toast.className = 'toast'
  toast.textContent = message
  toastContainer.appendChild(toast)
  setTimeout(() => {
    toast.remove()
  }, 3000)
}

// ==========================================
// Initialization & Auth Flow
// ==========================================
async function init() {
  const token = getToken()

  if (!token) {
    showLogin()
    return
  }

  try {
    const data = await getMe()
    currentUser = data.user
    showAdmin()
  } catch {
    showLogin()
  }
}

function showLogin() {
  loginScreen.hidden = false
  adminLayout.hidden = true
}

async function showAdmin() {
  loginScreen.hidden = true
  adminLayout.hidden = false
  userEmailEl.textContent = currentUser.email

  await loadDashboard()
}

// Login Form Submit
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const email = document.getElementById('login-email').value.trim()
  const password = document.getElementById('login-password').value

  loginAlert.hidden = true
  loginBtn.disabled = true
  loginBtn.textContent = 'CONNECTING...'

  try {
    const res = await login(email, password)
    currentUser = res.user
    showAdmin()
  } catch (err) {
    loginAlert.textContent = err.message || 'Ошибка входа'
    loginAlert.hidden = false
  } finally {
    loginBtn.disabled = false
    loginBtn.textContent = 'ACCESS CONTROL HUB'
  }
})

logoutBtn.addEventListener('click', logout)

// ==========================================
// Tabs Switching
// ==========================================
tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab
    switchTab(tab)
  })
})

function switchTab(tab) {
  currentTab = tab
  tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tab))
  Object.keys(tabContents).forEach(t => {
    tabContents[t].hidden = (t !== tab)
  })

  if (tab === 'leads') loadLeads()
  if (tab === 'projects') loadProjects()
  if (tab === 'system') loadSystemStats()
}

async function loadDashboard() {
  await Promise.all([
    loadLeads(),
    loadSystemStats()
  ])
}

// ==========================================
// Tab 1: Leads Logic
// ==========================================
async function loadLeads() {
  try {
    leadsList = await getLeads({
      status: currentFilter,
      search: currentSearch
    })

    renderLeads()

    // Update new badge count
    const allLeads = await getLeads()
    const newCount = allLeads.filter(l => l.status === 'new').length
    leadsBadge.textContent = newCount
    leadsBadge.hidden = newCount === 0
  } catch (err) {
    showToast(err.message)
  }
}

function renderLeads() {
  leadsTbody.innerHTML = ''

  if (leadsList.length === 0) {
    leadsEmpty.hidden = false
    return
  }

  leadsEmpty.hidden = true

  leadsList.forEach(lead => {
    const tr = document.createElement('tr')
    const badgeClass = lead.status === 'new' ? 'badge-new' : lead.status === 'read' ? 'badge-read' : 'badge-archived'
    const dateFormatted = new Date(lead.timestamp).toLocaleDateString('ru-RU', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    })

    tr.innerHTML = `
      <td><span class="ticket-id">${lead.ticketId}</span></td>
      <td>
        <div class="lead-client">${lead.name || 'Anonymous'}</div>
        <div class="lead-email">${lead.email}</div>
      </td>
      <td><span class="font-mono text-cyan">${lead.budget || '—'}</span></td>
      <td><span class="message-preview">${escapeHtml(lead.message)}</span></td>
      <td><span class="badge ${badgeClass}">${lead.status}</span></td>
      <td><span class="font-mono text-muted" style="font-size:0.75rem">${dateFormatted}</span></td>
    `

    tr.addEventListener('click', () => openLeadModal(lead))
    leadsTbody.appendChild(tr)
  })
}

// Filters & Search
filterPills.forEach(pill => {
  pill.addEventListener('click', () => {
    filterPills.forEach(p => p.classList.remove('active'))
    pill.classList.add('active')
    currentFilter = pill.dataset.status
    loadLeads()
  })
})

searchInput.addEventListener('input', (e) => {
  currentSearch = e.target.value
  loadLeads()
})

// Lead Detail Modal
function openLeadModal(lead) {
  selectedLead = lead
  modalTicket.textContent = lead.ticketId
  modalName.textContent = lead.name || 'Anonymous'
  modalEmail.textContent = lead.email
  modalBudget.textContent = lead.budget || 'Не указан'
  modalDate.textContent = new Date(lead.timestamp).toLocaleString('ru-RU')
  modalStatus.textContent = lead.status.toUpperCase()
  modalMessage.textContent = lead.message

  leadModal.hidden = false
}

modalClose.addEventListener('click', () => { leadModal.hidden = true })
leadModal.addEventListener('click', (e) => {
  if (e.target === leadModal) leadModal.hidden = true
})

btnMarkRead.addEventListener('click', async () => {
  if (!selectedLead) return
  await updateLeadStatus(selectedLead.ticketId, 'read')
  showToast(`Заявка ${selectedLead.ticketId} помечена как прочитанная`)
  leadModal.hidden = true
  loadLeads()
})

btnMarkArchived.addEventListener('click', async () => {
  if (!selectedLead) return
  await updateLeadStatus(selectedLead.ticketId, 'archived')
  showToast(`Заявка ${selectedLead.ticketId} архивирована`)
  leadModal.hidden = true
  loadLeads()
})

btnDeleteLead.addEventListener('click', async () => {
  if (!selectedLead) return
  if (!confirm(`Удалить заявку ${selectedLead.ticketId}?`)) return
  await deleteLead(selectedLead.ticketId)
  showToast(`Заявка ${selectedLead.ticketId} удалена`)
  leadModal.hidden = true
  loadLeads()
})

// ==========================================
// Tab 2: Projects Logic
// ==========================================
async function loadProjects() {
  const container = document.getElementById('projects-grid')
  container.innerHTML = '<div class="empty-state">Загрузка каталога астероидов...</div>'

  try {
    const projects = await getProjects()
    container.innerHTML = ''

    projects.forEach(proj => {
      const card = document.createElement('div')
      card.className = 'project-card'
      card.innerHTML = `
        <div class="project-badge">${proj.code} · ${proj.status.toUpperCase()}</div>
        <h3 class="project-title">${proj.title}</h3>
        <p class="project-category">${proj.category}</p>
        <p class="project-tagline">${proj.tagline}</p>
        <div class="project-footer">
          <button class="btn-secondary" type="button">EDIT ASTEROID ↗</button>
        </div>
      `
      card.querySelector('button').addEventListener('click', () => openProjectModal(proj))
      container.appendChild(card)
    })
  } catch (err) {
    showToast(err.message)
  }
}

function openProjectModal(proj) {
  editingProject = proj
  document.getElementById('project-modal-code').textContent = proj.code
  projTitle.value = proj.title || ''
  projCategory.value = proj.category || ''
  projTagline.value = proj.tagline || ''
  projDescription.value = proj.description || ''
  projTech.value = (proj.techStack || []).join(', ')
  projStatus.value = proj.status || 'active'

  projectModal.hidden = false
}

projectModalClose.addEventListener('click', () => { projectModal.hidden = true })
projectModal.addEventListener('click', (e) => {
  if (e.target === projectModal) projectModal.hidden = true
})

projectForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!editingProject) return

  const updates = {
    title: projTitle.value.trim(),
    category: projCategory.value.trim(),
    tagline: projTagline.value.trim(),
    description: projDescription.value.trim(),
    techStack: projTech.value.split(',').map(s => s.trim()).filter(Boolean),
    status: projStatus.value
  }

  try {
    await updateProject(editingProject.id, updates)
    showToast(`Астероид ${editingProject.code} успешно обновлен!`)
    projectModal.hidden = true
    loadProjects()
  } catch (err) {
    showToast(err.message)
  }
})

// ==========================================
// Tab 3: System & Telegram Stats
// ==========================================
async function loadSystemStats() {
  try {
    const stats = await getStats()
    document.getElementById('stat-total-leads').textContent = stats.leads.total
    document.getElementById('stat-new-leads').textContent = stats.leads.new
    document.getElementById('stat-uptime').textContent = `${Math.floor(stats.uptime / 60)} мин`
    document.getElementById('stat-ram').textContent = `${stats.system.memoryRssMb} MB`

    const tgStatus = document.getElementById('stat-tg-status')
    if (stats.telegramConfigured) {
      tgStatus.textContent = 'CONNECTED'
      tgStatus.className = 'badge badge-new'
    } else {
      tgStatus.textContent = 'NOT CONFIGURED (.env)'
      tgStatus.className = 'badge badge-archived'
    }
  } catch (err) {
    console.warn('[Admin] Failed to load stats:', err.message)
  }
}

document.getElementById('btn-test-tg')?.addEventListener('click', async () => {
  try {
    const res = await testTelegram()
    if (res.success) {
      showToast('Тестовое уведомление успешно отправлено в Telegram!')
    } else {
      showToast(`Telegram mock: ${res.details?.reason || 'Токен не задан в .env'}`)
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

