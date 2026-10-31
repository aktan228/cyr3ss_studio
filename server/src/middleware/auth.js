import { verifyToken } from '../services/auth.js'

export function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Требуется авторизация (отсутствует токен)',
      status: 401
    })
  }

  const token = authHeader.split(' ')[1]
  const decoded = verifyToken(token)

  if (!decoded || decoded.role !== 'admin') {
    return res.status(401).json({
      error: 'Недействительный или истекший токен сессии',
      status: 401
    })
  }

  req.admin = decoded
  next()
}

