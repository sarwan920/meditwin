import { defineEventHandler, readBody, getRequestIP, setResponseHeader } from 'h3'
import { recordHeartbeat, type ArduinoHeartbeatPayload } from '~/server/utils/arduinoStore'

export default defineEventHandler(async (event) => {
  // Allow cross-origin requests from local ESP32 / Wi-Fi devices or scripts
  setResponseHeader(event, 'Access-Control-Allow-Origin', '*')
  const body = (await readBody<ArduinoHeartbeatPayload>(event).catch(() => ({}))) || {}
  const clientIp = getRequestIP(event, { xForwardedFor: true }) || undefined

  return recordHeartbeat(
    {
      ...body,
      mode: body.mode || 'WIFI_HTTP'
    },
    clientIp
  )
})
