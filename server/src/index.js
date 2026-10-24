import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import rateLimit from 'express-rate-limit'

import { ASTEROID_PROJECTS } from './data/projects.js'
import { saveLead, getAllLeads } from './services/storage.js'
import { notifyNewLead } from './services/telegram.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 5000
const NODE_ENV = process.env.NODE_ENV || 'development'
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*'

// Trust reverse proxy (Nginx) headers for accurate client IP
app.set('trust proxy', 1)

// Rate Limiting (Security & Anti-Spam)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // Limit each IP to 200 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много запросов. Попробуйте позже.', status: 429 }
})

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 submissions per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Превышен лимит отправки заявок. Пожалуйста, подождите 15 минут.', status: 429 }
})

// Middleware
app.use(generalLimiter)
app.use(cors({
  origin: CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(','),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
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
    version: '1.1.0',
    timestamp: new Date().toISOString(),
    uptime: uptimeSeconds,
    environment: NODE_ENV
  })
}

app.get('/api/health', healthHandler)
app.get('/health', healthHandler)

// ==========================================
// 2. Projects & Asteroids API (EXPLORE data)
// ==========================================
// Get all projects / asteroids
app.get('/api/projects', (req, res) => {
  res.status(200).json({
    success: true,
    count: ASTEROID_PROJECTS.length,
    data: ASTEROID_PROJECTS
  })
})

// Get specific asteroid project by ID or number (e.g. /api/projects/1 or /api/projects/asteroid-01)
app.get('/api/projects/:param', (req, res) => {
  const { param } = req.params
  const project = ASTEROID_PROJECTS.find(p => 
    p.id === param || 
    p.asteroidNumber === parseInt(param, 10) ||
    p.code.toLowerCase().replace(/\s+/g, '-') === param.toLowerCase()
  )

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
// 3. Contact & Lead Intake (with rate limit)
// ==========================================
app.post('/api/contact', contactLimiter, async (req, res) => {
  const { name, email, message, budget } = req.body || {}

  // Basic validation
  if (!email || !email.includes('@')) {
    return res.status(400).json({
      error: 'Укажите корректный email адрес',
      field: 'email',
      status: 400
    })
  }

  if (!message || message.trim().length < 5) {
    return res.status(400).json({
      error: 'Сообщение должно содержать не менее 5 символов',
      field: 'message',
      status: 400
    })
  }

  const ticketId = `CYR-${Date.now().toString().slice(-6)}`
  const lead = {
    ticketId,
    name: name?.trim() || null,
    email: email.trim(),
    message: message.trim(),
    budget: budget || null,
    timestamp: new Date().toISOString(),
    ip: req.ip
  }

  // Persist to storage
  await saveLead(lead)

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
