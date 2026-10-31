import express from 'express'
import { requireAdmin } from '../middleware/auth.js'
import {
  getAllLeads,
  updateLead,
  deleteLead,
  getProjects,
  createProject,
  updateProject,
  deleteProject,
  getSettings,
  updateSettings
} from '../services/storage.js'
import { getAnalyticsSummary } from '../services/analytics.js'
import { notifyNewLead } from '../services/telegram.js'

export const adminRouter = express.Router()

// All routes here require valid admin JWT
adminRouter.use(requireAdmin)

// ==========================================
// 1. Analytics Endpoint (Matches efem-studio)
// ==========================================
adminRouter.get('/analytics', async (req, res) => {
  const timeframe = req.query.timeframe || '30d'
  const data = await getAnalyticsSummary(timeframe)
  res.status(200).json({
    success: true,
    data
  })
})

// Backward compatibility stats
adminRouter.get('/stats', async (req, res) => {
  const analytics = await getAnalyticsSummary('30d')
  res.status(200).json({
    success: true,
    data: {
      uptime: Math.floor(process.uptime()),
      leads: {
        total: analytics.kpi.totalInquiries,
        new: analytics.kpi.newInquiries
      },
      system: {
        nodeVersion: process.version,
        memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024)
      }
    }
  })
})

// ==========================================
// 2. Messages / Inquiries (Leads)
// ==========================================
const handleGetMessages = async (req, res) => {
  const { status, search } = req.query
  const leads = await getAllLeads({ status, search })
  res.status(200).json({
    success: true,
    count: leads.length,
    data: leads
  })
}

adminRouter.get('/messages', handleGetMessages)
adminRouter.get('/leads', handleGetMessages) // alias

const handleUpdateMessage = async (req, res) => {
  const { ticketId } = req.params
  const { status, notes } = req.body || {}

  const updates = {}
  if (status && ['new', 'read', 'archived'].includes(status)) {
    updates.status = status
  }
  if (typeof notes === 'string') {
    updates.notes = notes
  }

  const updated = await updateLead(ticketId, updates)
  if (!updated) {
    return res.status(404).json({ error: `Сообщение ${ticketId} не найдено`, status: 404 })
  }

  res.status(200).json({ success: true, message: 'Статус обновлен', data: updated })
}

adminRouter.patch('/messages/:ticketId', handleUpdateMessage)
adminRouter.patch('/leads/:ticketId', handleUpdateMessage) // alias

const handleDeleteMessage = async (req, res) => {
  const { ticketId } = req.params
  const success = await deleteLead(ticketId)
  if (!success) {
    return res.status(404).json({ error: `Сообщение ${ticketId} не найдено`, status: 404 })
  }
  res.status(200).json({ success: true, message: `Сообщение ${ticketId} удалено` })
}

adminRouter.delete('/messages/:ticketId', handleDeleteMessage)
adminRouter.delete('/leads/:ticketId', handleDeleteMessage) // alias

// ==========================================
// 3. Projects (Portfolio Scaffold)
// ==========================================
adminRouter.get('/projects', async (req, res) => {
  const projects = await getProjects()
  res.status(200).json({
    success: true,
    count: projects.length,
    data: projects
  })
})

adminRouter.post('/projects', async (req, res) => {
  const project = await createProject(req.body || {})
  if (!project) {
    return res.status(400).json({ error: 'Ошибка создания проекта', status: 400 })
  }
  res.status(201).json({ success: true, data: project })
})

adminRouter.put('/projects/:idOrSlug', async (req, res) => {
  const { idOrSlug } = req.params
  const updated = await updateProject(idOrSlug, req.body || {})
  if (!updated) {
    return res.status(404).json({ error: `Проект ${idOrSlug} не найден`, status: 404 })
  }
  res.status(200).json({ success: true, data: updated })
})

adminRouter.delete('/projects/:idOrSlug', async (req, res) => {
  const { idOrSlug } = req.params
  const success = await deleteProject(idOrSlug)
  if (!success) {
    return res.status(404).json({ error: `Проект ${idOrSlug} не найден`, status: 404 })
  }
  res.status(200).json({ success: true, message: 'Проект удален' })
})

// ==========================================
// 4. Studio Settings
// ==========================================
adminRouter.get('/settings', async (req, res) => {
  const settings = await getSettings()
  res.status(200).json({
    success: true,
    data: {
      ...settings,
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
    }
  })
})

adminRouter.put('/settings', async (req, res) => {
  const updated = await updateSettings(req.body || {})
  res.status(200).json({
    success: true,
    message: 'Настройки сохранены',
    data: updated
  })
})

// ==========================================
// 5. Test Telegram Ping
// ==========================================
adminRouter.post('/test-telegram', async (req, res) => {
  const testLead = {
    ticketId: `TEST-${Date.now().toString().slice(-4)}`,
    name: 'CYR3S Admin Ping',
    email: 'admin@cyr3s.com',
    message: 'Тестовое уведомление из панели управления CYR3S Studio',
    budget: 'N/A',
    timestamp: new Date().toISOString()
  }

  const result = await notifyNewLead(testLead)
  res.status(200).json({
    success: result.sent,
    details: result
  })
})
