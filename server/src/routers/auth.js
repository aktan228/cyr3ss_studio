import express from 'express'
import rateLimit from 'express-rate-limit'
import { authenticateAdmin, generateToken } from '../services/auth.js'
import { requireAdmin } from '../middleware/auth.js'

export const authRouter = express.Router()

// Stricter rate limit for login attempts
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много попыток входа. Попробуйте через 15 минут.', status: 429 }
})

// POST /api/auth/login
authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {}

  if (!email || !password) {
    return res.status(400).json({
      error: 'Укажите email и пароль',
      status: 400
    })
  }

  const user = await authenticateAdmin(email, password)

  if (!user) {
    return res.status(401).json({
      error: 'Неверный email или пароль',
      status: 401
    })
  }

  const token = generateToken(user)
  console.log(`[CYR3S Auth] Admin logged in: ${user.email} at ${new Date().toISOString()}`)

  res.status(200).json({
    success: true,
    token,
    user: {
      email: user.email,
      role: user.role
    }
  })
})

// GET /api/auth/me
authRouter.get('/me', requireAdmin, (req, res) => {
  res.status(200).json({
    success: true,
    user: req.admin
  })
})

