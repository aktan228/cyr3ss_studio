import express from 'express'
import { requireAdmin } from '../middleware/auth.js'
import {
  getAllLeads,
  updateLead,
  deleteLead,
  getProjects,
  updateProject
} from '../services/storage.js'
import { notifyNewLead } from '../services/telegram.js'

export const adminRouter = express.Router()

// All routes here require valid admin JWT
adminRouter.use(requireAdmin)

// ==========================================
// 1. Dashboard System Statistics
// ==========================================
adminRouter.get('/stats', async (req, res) => {
  const leads = await getAllLeads()
  const projects = await getProjects()

  const leadsCount = {
    total: leads.length,
    new: leads.filter(l => l.status === 'new').length,
    read: leads.filter(l => l.status === 'read').length,
    archived: leads.filter(l => l.status === 'archived').length
  }

  const memoryUsage = process.memoryUsage()

  res.status(200).json({
    success: true,
    data: {
      uptime: Math.floor(process.uptime()),
      leads: leadsCount,
      projectsCount: projects.length,
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      system: {
        nodeVersion: process.version,
        memoryRssMb: Math.round(memoryUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024)
      }
    }
  })
})

// ==========================================
// 2. Leads Management
// ==========================================
// GET /api/admin/leads?status=new&search=alex
adminRouter.get('/leads', async (req, res) => {
  const { status, search } = req.query
  const leads = await getAllLeads({ status, search })

  res.status(200).json({
    success: true,
    count: leads.length,
    data: leads
  })
})

// PATCH /api/admin/leads/:ticketId (update status or notes)
adminRouter.patch('/leads/:ticketId', async (req, res) => {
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
    return res.status(404).json({
      error: `Заявка с тикетом ${ticketId} не найдена`,
      status: 404
    })
  }

  res.status(200).json({
    success: true,
    message: 'Заявка успешно обновлена',
    data: updated
  })
})

// DELETE /api/admin/leads/:ticketId
adminRouter.delete('/leads/:ticketId', async (req, res) => {
  const { ticketId } = req.params
  const success = await deleteLead(ticketId)

  if (!success) {
    return res.status(404).json({
      error: `Заявка с тикетом ${ticketId} не найдена`,
      status: 404
    })
  }

  res.status(200).json({
    success: true,
    message: `Заявка ${ticketId} успешно удалена`
  })
})

// ==========================================
// 3. Asteroid Projects Management
// ==========================================
// GET /api/admin/projects
adminRouter.get('/projects', async (req, res) => {
  const projects = await getProjects()
  res.status(200).json({
    success: true,
    count: projects.length,
    data: projects
  })
})

// PUT /api/admin/projects/:idOrNumber
adminRouter.put('/projects/:param', async (req, res) => {
  const { param } = req.params
  const updates = req.body || {}

  const allowedFields = [
    'title',
    'category',
    'tagline',
    'description',
    'techStack',
    'metrics',
    'status'
  ]

  const cleanUpdates = {}
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      cleanUpdates[field] = updates[field]
    }
  }

  const updated = await updateProject(param, cleanUpdates)

  if (!updated) {
    return res.status(404).json({
      error: `Проект ${param} не найден`,
      status: 404
    })
  }

  res.status(200).json({
    success: true,
    message: 'Параметры астероида успешно обновлены',
    data: updated
  })
})

// ==========================================
// 4. Test Telegram Ping
// ==========================================
adminRouter.post('/test-telegram', async (req, res) => {
  const testLead = {
    ticketId: `TEST-${Date.now().toString().slice(-4)}`,
    name: 'Admin Test Ping',
    email: 'admin@cyr3s.com',
    message: 'Тестовое уведомление из панели управления CYR3S Studio',
    budget: '$0 (Test)',
    timestamp: new Date().toISOString()
  }

  const result = await notifyNewLead(testLead)

  res.status(200).json({
    success: result.sent,
    details: result
  })
})

