/**
 * Telegram Notification Service
 * Sends new lead notifications directly to team chat when configured.
 */

export async function notifyNewLead(lead) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID

  const text = [
    `🚀 *Новая заявка CYR3S Studio*`,
    `━━━━━━━━━━━━━━━━━━`,
    `*Тикет:* \`${lead.ticketId}\``,
    `*Имя:* ${lead.name || 'Не указано'}`,
    lead.company ? `*Компания:* ${lead.company}` : null,
    `*Email:* ${lead.email}`,
    lead.budget ? `*Бюджет:* ${lead.budget}` : null,
    `*Сообщение:*`,
    `_${lead.message}_`,
    `━━━━━━━━━━━━━━━━━━`,
    `*Время:* ${new Date(lead.timestamp).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}`
  ].filter(Boolean).join('\n')

  if (!token || !chatId) {
    console.log(`[Telegram Mock] Notification prepared for Lead #${lead.ticketId} (Tokens not set in .env)`)
    return { sent: false, reason: 'credentials_missing' }
  }

  try {
    const url = `https://api.telegram.org/bot${token}/sendMessage`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown'
      })
    })

    const data = await res.json()
    if (!data.ok) {
      console.warn('[Telegram Error] API returned error:', data.description)
      return { sent: false, error: data.description }
    }

    console.log(`[Telegram] Lead notification #${lead.ticketId} sent to chat ${chatId}`)
    return { sent: true }
  } catch (err) {
    console.error('[Telegram Error] Failed to send message:', err.message)
    return { sent: false, error: err.message }
  }
}
