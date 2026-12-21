import { defineEventHandler, readBody } from 'h3'
import { dispatchArduinoCommand, markArduinoDisconnected } from '~/server/utils/arduinoStore'

export default defineEventHandler(async (event) => {
  const body = (await readBody<{ command?: string; action?: string }>(event).catch(() => ({}))) || {}

  if (body.action === 'disconnect') {
    markArduinoDisconnected()
    return { ok: true, disconnected: true }
  }

  if (!body.command || !body.command.trim()) {
    return { ok: false, error: 'Missing command string' }
  }

  const result = await dispatchArduinoCommand(body.command)
  return { ok: result.ok, instant: result.instant, command: body.command.trim() }
})
