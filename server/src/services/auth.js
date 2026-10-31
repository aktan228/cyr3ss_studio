import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'

const JWT_SECRET = process.env.JWT_SECRET || 'cyr3s-studio-dev-secret-key-2026'
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@cyr3s.com').toLowerCase().trim()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin'
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || null

// Hash initialization
let adminPasswordHash = ADMIN_PASSWORD_HASH

export async function initAuth() {
  if (process.env.NODE_ENV === 'production') {
    if (ADMIN_PASSWORD === 'admin' && !ADMIN_PASSWORD_HASH) {
      console.warn('[CYR3S SECURITY WARNING] Production mode detected with default admin password! Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH in environment variables.')
    }
  }

  if (!adminPasswordHash) {
    adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10)
  }
}

// Generate JWT token
export function generateToken(user) {
  return jwt.sign(
    {
      email: user.email,
      role: 'admin'
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  )
}

// Verify JWT token
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

// Authenticate admin credentials
export async function authenticateAdmin(email, password) {
  await initAuth()

  if (!email || !password) return null

  if (email.toLowerCase().trim() !== ADMIN_EMAIL) {
    return null
  }

  const isValid = await bcrypt.compare(password, adminPasswordHash)
  if (!isValid) {
    return null
  }

  return {
    email: ADMIN_EMAIL,
    role: 'admin'
  }
}

