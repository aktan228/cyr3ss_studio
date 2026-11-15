export function validateContact(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { field: 'email', error: 'Укажите корректный email адрес' }
  const { email, message, name, budget, company } = body
  if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return { field: 'email', error: 'Укажите корректный email адрес' }
  }
  if (typeof message !== 'string' || message.trim().length < 5 || message.trim().length > 5000) {
    return { field: 'message', error: 'Сообщение должно содержать от 5 до 5000 символов' }
  }
  if (name != null && (typeof name !== 'string' || name.trim().length > 80)) {
    return { field: 'name', error: 'Имя должно содержать не более 80 символов' }
  }
  if (budget != null && (typeof budget !== 'string' || budget.length > 100)) {
    return { field: 'budget', error: 'Некорректный бюджет' }
  }
  if (company != null && (typeof company !== 'string' || company.trim().length > 120)) {
    return { field: 'company', error: 'Название компании должно содержать не более 120 символов' }
  }
  return null
}
