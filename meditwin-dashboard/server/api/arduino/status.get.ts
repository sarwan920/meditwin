import { defineEventHandler } from 'h3'
import { getArduinoSnapshot } from '~/server/utils/arduinoStore'

export default defineEventHandler(() => {
  return getArduinoSnapshot()
})
