import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import rateLimit from 'express-rate-limit'

import { getProjects, getProject, saveLead, recordAnalyticsEvent } from './services/storage.js'
import { notifyNewLead } from './services/telegram.js'
import { validateContact } from './services/contact-validation.js'
import { authRouter } from './routers/auth.js'
import { adminRouter } from './routers/admin.js'


const app = express()
const PORT = process.env.PORT || 5000
const NODE_ENV = process.env.NODE_ENV || 'development'
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*'

// Trust reverse proxy (Nginx) headers for accurate client IP
app.set('trust proxy', 1)

// Rate Limiting (Security & Anti-Spam)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много запросов. Попробуйте позже.', status: 429 }
})

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Превышен лимит отправки заявок. Пожалуйста, подождите 15 минут.', status: 429 }
})

// Middleware
app.use(generalLimiter)
app.use(cors({
  origin: CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(','),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}))
app.use(express.json())

// Request logger
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const duration = Date.now() - start
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`)
  })
  next()
})

const startTime = Date.now()

// ==========================================
// 1. Health check endpoint
// ==========================================
const healthHandler = (req, res) => {
  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000)
  res.status(200).json({
    status: 'healthy',
    service: 'cyr3s-backend',
    version: '1.2.0',
    timestamp: new Date().toISOString(),
    uptime: uptimeSeconds,
    environment: NODE_ENV
  })
}

app.get('/api/health', healthHandler)
app.get('/health', healthHandler)

// ==========================================
// 2. Public Projects & Asteroids API (EXPLORE)
// ==========================================
app.get('/api/projects', async (req, res) => {
  const projects = await getProjects()
  res.status(200).json({
    success: true,
    count: projects.length,
    data: projects
  })
})

app.get('/api/projects/:param', async (req, res) => {
  const { param } = req.params
  const project = await getProject(param)

  if (!project) {
    return res.status(404).json({
      error: `Проект для астероида "${param}" не найден`,
      status: 404
    })
  }

  res.status(200).json({
    success: true,
    data: project
  })
})

// ==========================================
// 3. Public Contact / Lead Intake
// ==========================================
app.post('/api/contact', contactLimiter, async (req, res) => {
  const validation = validateContact(req.body)
  if (validation) return res.status(400).json({ ...validation, status: 400 })
  const { name, email, message, budget, company } = req.body

  const ticketId = `CYR-${randomUUID()}`
  const lead = {
    ticketId,
    name: name?.trim() || null,
    company: company?.trim() || null,
    email: email.trim(),
    message: message.trim(),
    budget: budget || null,
    status: 'new',
    timestamp: new Date().toISOString(),
    ip: req.ip
  }

  // Persist to storage
  const saved = await saveLead(lead)
  if (!saved) return res.status(503).json({ success: false, error: 'Не удалось сохранить сообщение. Попробуйте позже.', status: 503 })

  // Dispatch background Telegram notification
  notifyNewLead(lead).catch(err => console.error('[Lead Dispatch]', err))

  console.log(`[CYR3S Lead ${ticketId}] Saved and registered: ${lead.email}`)

  res.status(201).json({
    success: true,
    message: 'Заявка успешно принята',
    ticketId,
    timestamp: lead.timestamp
  })
})

// ==========================================
// 4. Public Visitor Analytics Ingestion
// ==========================================
app.post('/api/analytics/event', async (req, res) => {
  const { type = 'pageview', path: eventPath = '/', referrer: clientReferrer = '' } = req.body || {}
  const event = {
    type,
    path: eventPath,
    ip: req.ip || req.socket.remoteAddress,
    userAgent: req.headers['user-agent'] || '',
    referrer: clientReferrer || req.headers['referer'] || req.headers['referrer'] || 'direct',
    timestamp: new Date().toISOString()
  }

  await recordAnalyticsEvent(event).catch(err => console.error('[Analytics Event Error]', err.message))
  res.status(204).end()
})

// ==========================================
// 5. Auth & Admin API Routers
// ==========================================
app.use('/api/auth', authRouter)
app.use('/api/admin', adminRouter)

// 404 handler for API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    path: req.originalUrl
  })
})

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[CYR3S ERROR]', err)
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    status: err.status || 500
  })
})

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[CYR3S Backend] Server listening on port ${PORT} (env: ${NODE_ENV})`)
})

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`[CYR3S Backend] Received ${signal}. Shutting down gracefully...`)
  server.close(() => {
    console.log('[CYR3S Backend] HTTP server closed.')
    process.exit(0)
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

export { app, server }
