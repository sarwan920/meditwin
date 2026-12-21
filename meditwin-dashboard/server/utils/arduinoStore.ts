import { EventEmitter } from 'node:events'

export type ArduinoConnectionMode = 'NONE' | 'USB_WEB_SERIAL' | 'PYTHON_BRIDGE' | 'WIFI_HTTP'

export interface ArduinoHardwareEvent {
  id: string
  timestamp: string
  raw: string
}

export interface ArduinoHeartbeatPayload {
  deviceId?: string
  board?: string
  mode?: ArduinoConnectionMode
  port?: string
  ip?: string
  fwVersion?: string
  uptimeSec?: number
  amIr?: number
  pmIr?: number
  amPill?: boolean
  pmPill?: boolean
  buzzerOn?: boolean
  ledState?: string
  rssi?: number | null
  event?: string
}

export interface ArduinoDeviceState {
  deviceId: string
  board: string
  mode: ArduinoConnectionMode
  portOrIp: string
  fwVersion: string
  uptimeSec: number
  lastHeartbeatMs: number | null
  amIr: number | null
  pmIr: number | null
  amPill: boolean | null
  pmPill: boolean | null
  buzzerOn: boolean
  ledState: string
  rssi: number | null
  heartbeatCount: number
  pendingCommands: string[]
  recentEvents: ArduinoHardwareEvent[]
}

// Fast 2.5s timeout for silent power/Wi-Fi loss; USB unplug pushes disconnect immediately (<300ms)!
export const ARDUINO_OFFLINE_TIMEOUT_MS = 2500
const BRIDGE_INSTANT_CMD_URL = 'http://127.0.0.1:3001/cmd'

export const arduinoBus = new EventEmitter()
arduinoBus.setMaxListeners(50)

const store: ArduinoDeviceState = {
  deviceId: 'meditwin-uno-01',
  board: 'Arduino UNO R4 WiFi',
  mode: 'NONE',
  portOrIp: '—',
  fwVersion: '2.1.0',
  uptimeSec: 0,
  lastHeartbeatMs: null,
  amIr: null,
  pmIr: null,
  amPill: null,
  pmPill: null,
  buzzerOn: false,
  ledState: 'OFF',
  rssi: null,
  heartbeatCount: 0,
  pendingCommands: [],
  recentEvents: []
}

let offlineWatchdog: ReturnType<typeof setTimeout> | null = null

function emitUpdate() {
  arduinoBus.emit('update', getArduinoSnapshot())
}

function resetOfflineWatchdog() {
  if (offlineWatchdog) clearTimeout(offlineWatchdog)
  offlineWatchdog = setTimeout(() => {
    store.buzzerOn = false
    emitUpdate()
  }, ARDUINO_OFFLINE_TIMEOUT_MS + 100)
}

export function recordHeartbeat(payload: ArduinoHeartbeatPayload, clientIp?: string) {
  const now = Date.now()
  if (payload.deviceId) store.deviceId = payload.deviceId
  if (payload.board) store.board = payload.board
  if (payload.mode) store.mode = payload.mode
  if (payload.port) store.portOrIp = payload.port
  else if (payload.ip) store.portOrIp = payload.ip
  else if (clientIp && store.mode === 'WIFI_HTTP') store.portOrIp = clientIp

  if (payload.fwVersion) store.fwVersion = payload.fwVersion
  if (typeof payload.uptimeSec === 'number') store.uptimeSec = payload.uptimeSec
  if (typeof payload.amIr === 'number') store.amIr = payload.amIr
  if (typeof payload.pmIr === 'number') store.pmIr = payload.pmIr
  if (typeof payload.amPill === 'boolean') store.amPill = payload.amPill
  if (typeof payload.pmPill === 'boolean') store.pmPill = payload.pmPill
  if (typeof payload.buzzerOn === 'boolean') store.buzzerOn = payload.buzzerOn
  if (payload.ledState) store.ledState = payload.ledState
  if (payload.rssi !== undefined) store.rssi = payload.rssi

  store.lastHeartbeatMs = now
  store.heartbeatCount += 1

  if (payload.event && payload.event.trim()) {
    const raw = payload.event.trim()
    if (raw === 'ACK:BUZZ:ON') store.buzzerOn = true
    if (raw === 'ACK:BUZZ:OFF') store.buzzerOn = false
    store.recentEvents.unshift({
      id: `HW-${now}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      timestamp: new Date(now).toTimeString().slice(0, 8),
      raw
    })
    if (store.recentEvents.length > 30) {
      store.recentEvents.pop()
    }
  }

  resetOfflineWatchdog()
  emitUpdate()

  const commands = [...store.pendingCommands]
  store.pendingCommands = []

  return {
    ok: true,
    serverTimeEpoch: Math.floor(now / 1000),
    commands
  }
}

export async function dispatchArduinoCommand(command: string) {
  const clean = command.trim()
  if (!clean) return { ok: false, instant: false }

  if (clean === 'CMD:BUZZ:ON') {
    store.buzzerOn = true
    emitUpdate()
  } else if (clean === 'CMD:BUZZ:OFF') {
    store.buzzerOn = false
    emitUpdate()
  }

  // Try instant direct delivery to local Serial Bridge (<15ms!)
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 300)
    const res = await fetch(BRIDGE_INSTANT_CMD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: clean,
      signal: controller.signal
    })
    clearTimeout(timer)
    if (res.ok) {
      return { ok: true, instant: true }
    }
  } catch {
    // Bridge instant listener not running (e.g. Wi-Fi mode) -> queue for next heartbeat
  }

  store.pendingCommands.push(clean)
  if (store.pendingCommands.length > 20) {
    store.pendingCommands.shift()
  }
  return { ok: true, instant: false }
}

export function markArduinoDisconnected() {
  if (offlineWatchdog) {
    clearTimeout(offlineWatchdog)
    offlineWatchdog = null
  }
  store.lastHeartbeatMs = null
  store.mode = 'NONE'
  store.portOrIp = '—'
  store.buzzerOn = false
  emitUpdate()
}

export function getArduinoSnapshot() {
  const now = Date.now()
  const secondsSinceHeartbeat =
    store.lastHeartbeatMs === null ? null : Math.max(0, Math.round((now - store.lastHeartbeatMs) / 1000))
  const online =
    store.lastHeartbeatMs !== null && now - store.lastHeartbeatMs <= ARDUINO_OFFLINE_TIMEOUT_MS

  return {
    online,
    timeoutSeconds: Number((ARDUINO_OFFLINE_TIMEOUT_MS / 1000).toFixed(1)),
    secondsSinceHeartbeat,
    lastHeartbeatIso: store.lastHeartbeatMs ? new Date(store.lastHeartbeatMs).toISOString() : null,
    deviceId: store.deviceId,
    board: store.board,
    mode: online ? store.mode : 'NONE',
    portOrIp: online ? store.portOrIp : '—',
    fwVersion: store.fwVersion,
    uptimeSec: store.uptimeSec,
    amIr: store.amIr,
    pmIr: store.pmIr,
    amPill: store.amPill,
    pmPill: store.pmPill,
    buzzerOn: online ? store.buzzerOn : false,
    ledState: store.ledState,
    rssi: store.rssi,
    heartbeatCount: store.heartbeatCount,
    pendingCommandsCount: store.pendingCommands.length,
    recentEvents: store.recentEvents
  }
}
