import { defineEventHandler, setResponseHeaders } from 'h3'
import { arduinoBus, getArduinoSnapshot } from '~/server/utils/arduinoStore'

export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  })

  const res = event.node.res
  res.flushHeaders?.()

  const pushSnapshot = (snapshot: ReturnType<typeof getArduinoSnapshot>) => {
    if (res.writableEnded) return
    res.write(`data: ${JSON.stringify(snapshot)}\n\n`)
  }

  // Send immediate snapshot on connect
  pushSnapshot(getArduinoSnapshot())

  // Push every ONLINE/OFFLINE/event update in <10ms
  arduinoBus.on('update', pushSnapshot)

  // Keep-alive comment every 15s
  const keepAlive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n')
    }
  }, 15000)

  // Clean up on browser disconnect
  event.node.req.on('close', () => {
    clearInterval(keepAlive)
    arduinoBus.off('update', pushSnapshot)
    if (!res.writableEnded) res.end()
  })

  // Keep handler promise pending until client disconnects
  return new Promise<void>((resolve) => {
    event.node.req.on('close', () => resolve())
  })
})
