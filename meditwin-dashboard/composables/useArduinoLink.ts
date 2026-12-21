import { reactive, computed } from 'vue'
import { useMediTwin, type DoseSlot } from '~/composables/useMediTwin'

export type ArduinoConnectionMode = 'NONE' | 'USB_WEB_SERIAL' | 'PYTHON_BRIDGE' | 'WIFI_HTTP'

interface ServerArduinoSnapshot {
  online: boolean
  timeoutSeconds: number
  secondsSinceHeartbeat: number | null
  lastHeartbeatIso: string | null
  deviceId: string
  board: string
  mode: ArduinoConnectionMode
  portOrIp: string
  fwVersion: string
  uptimeSec: number
  amIr: number | null
  pmIr: number | null
  amPill: boolean | null
  pmPill: boolean | null
  buzzerOn: boolean
  ledState: string
  rssi: number | null
  heartbeatCount: number
  pendingCommandsCount: number
  recentEvents: Array<{ id: string; timestamp: string; raw: string }>
}

const arduino = reactive({
  online: false,
  connecting: false,
  usbConnected: false,
  webSerialSupported: false,
  error: '' as string,
  board: 'Arduino UNO R4 WiFi',
  mode: 'NONE' as ArduinoConnectionMode,
  portOrIp: '—',
  fwVersion: '2.1.0',
  uptimeSec: 0,
  secondsSinceHeartbeat: null as number | null,
  lastHeartbeatLocalMs: null as number | null,
  heartbeatCount: 0,
  amIr: null as number | null,
  pmIr: null as number | null,
  buzzerOn: false,
  ledState: 'OFF',
  rssi: null as number | null,
  lastReply: '' as string,
  recentEvents: [] as Array<{ id: string; timestamp: string; raw: string }>
})

let sseSource: EventSource | null = null
let watchdogTimer: ReturnType<typeof setInterval> | null = null
let serialPort: any = null
let serialReader: ReadableStreamDefaultReader<string> | null = null
let serialWriter: WritableStreamDefaultWriter<string> | null = null
let keepReading = false
const handledEventIds = new Set<string>()

function syncHardwareSensorsToTwin(amIr?: number | null, pmIr?: number | null) {
  const { state } = useMediTwin()
  if (typeof amIr === 'number') state.compartments.AM.irRawValue = amIr
  if (typeof pmIr === 'number') state.compartments.PM.irRawValue = pmIr
}

function handleHardwareLineEvent(rawLine: string) {
  const clean = rawLine.trim()
  if (!clean) return
  const {
    triggerDoseDue,
    pressSnoozeButton,
    removePillFromCompartment,
    triggerMissedDose,
    acknowledgeBox2,
    logHardwareMessage
  } = useMediTwin()

  logHardwareMessage('SERIAL', 'UP', clean, 'Real Arduino hardware event')

  if (clean.startsWith('EVT:DUE:')) {
    const slot = clean.slice(8).trim() as DoseSlot
    if (slot === 'AM' || slot === 'PM') triggerDoseDue(slot)
  } else if (clean.startsWith('EVT:SNOOZE:')) {
    pressSnoozeButton()
  } else if (clean.startsWith('EVT:TAKEN:')) {
    const slot = clean.slice(10).trim() as DoseSlot
    if (slot === 'AM' || slot === 'PM') removePillFromCompartment(slot)
  } else if (clean.startsWith('EVT:MISSED:')) {
    const slot = clean.slice(11).trim() as DoseSlot
    if (slot === 'AM' || slot === 'PM') triggerMissedDose(slot)
  } else if (clean.startsWith('EVT:ACK:')) {
    acknowledgeBox2('Arduino Physical Button')
  } else if (clean === 'ACK:BUZZ:ON') {
    arduino.buzzerOn = true
    arduino.lastReply = clean
  } else if (clean === 'ACK:BUZZ:OFF') {
    arduino.buzzerOn = false
    arduino.lastReply = clean
  } else if (clean.startsWith('ACK:') || clean.startsWith('PONG:') || clean.startsWith('BOOT:')) {
    arduino.lastReply = clean
  }
}

function parseHeartbeatLine(line: string) {
  const body = line.slice(3).trim()
  const out: Record<string, string> = {}
  for (const part of body.split(',')) {
    const idx = part.indexOf('=')
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim()
    }
  }
  return {
    board: out.board || 'Arduino UNO R4 WiFi',
    fwVersion: out.fw || '2.1.0',
    uptimeSec: Number.parseInt(out.uptime || '0', 10) || 0,
    amIr: out.amIr !== undefined ? Number.parseInt(out.amIr, 10) : null,
    pmIr: out.pmIr !== undefined ? Number.parseInt(out.pmIr, 10) : null,
    amPill: out.amPill === '1',
    pmPill: out.pmPill === '1',
    buzzerOn: out.buzz === '1',
    ledState: out.led || 'IDLE'
  }
}

function applyServerSnapshot(data: ServerArduinoSnapshot) {
  if (arduino.usbConnected) return

  arduino.online = data.online
  arduino.board = data.board
  arduino.mode = data.mode
  arduino.portOrIp = data.portOrIp
  arduino.fwVersion = data.fwVersion
  arduino.uptimeSec = data.uptimeSec
  arduino.secondsSinceHeartbeat = data.secondsSinceHeartbeat
  arduino.heartbeatCount = data.heartbeatCount
  arduino.amIr = data.amIr
  arduino.pmIr = data.pmIr
  arduino.buzzerOn = Boolean(data.buzzerOn)
  arduino.ledState = data.ledState
  arduino.rssi = data.rssi
  arduino.recentEvents = data.recentEvents || []

  if (data.online) {
    syncHardwareSensorsToTwin(data.amIr, data.pmIr)
  }

  for (const ev of (data.recentEvents || []).slice().reverse()) {
    if (!handledEventIds.has(ev.id)) {
      handledEventIds.add(ev.id)
      handleHardwareLineEvent(ev.raw)
    }
  }
}

function startLiveStream() {
  if (!import.meta.client) return
  arduino.webSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator

  // Instant push via Server-Sent Events (replaces 2-second polling!)
  if (!sseSource && typeof EventSource !== 'undefined') {
    const es = new EventSource('/api/arduino/stream')
    es.onmessage = (evt) => {
      try {
        const snapshot = JSON.parse(evt.data) as ServerArduinoSnapshot
        applyServerSnapshot(snapshot)
      } catch {}
    }
    sseSource = es
  }

  if (!watchdogTimer) {
    watchdogTimer = setInterval(() => {
      if (arduino.usbConnected && arduino.lastHeartbeatLocalMs !== null) {
        const elapsedMs = Date.now() - arduino.lastHeartbeatLocalMs
        arduino.secondsSinceHeartbeat = Math.floor(elapsedMs / 1000)
        if (elapsedMs > 2500) {
          arduino.online = false
          arduino.buzzerOn = false
        }
      }
    }, 400)
  }
}

async function connectUsb() {
  arduino.error = ''
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    arduino.error = 'Direct USB requires Chrome or Edge on desktop. Use the Serial Bridge or Wi-Fi option instead.'
    return
  }

  try {
    arduino.connecting = true
    const port = await (navigator as any).serial.requestPort()
    await port.open({ baudRate: 115200 })
    await port.setSignals({ dataTerminalReady: true, requestToSend: true }).catch(() => {})

    serialPort = port
    arduino.usbConnected = true
    arduino.mode = 'USB_WEB_SERIAL'
    arduino.portOrIp = 'USB Serial (115200 baud)'

    const textEncoder = new TextEncoderStream()
    textEncoder.readable.pipeTo(port.writable)
    serialWriter = textEncoder.writable.getWriter()

    const textDecoder = new TextDecoderStream()
    port.readable.pipeTo(textDecoder.writable)
    serialReader = textDecoder.readable.getReader()

    // Instant offline detection when USB cable is unplugged
    port.addEventListener('disconnect', () => {
      disconnectUsb()
    })

    keepReading = true
    let lineBuffer = ''

    setTimeout(() => {
      if (arduino.usbConnected) sendCommand('CMD:PING')
    }, 300)

    ;(async () => {
      try {
        while (keepReading && serialReader) {
          const { value, done } = await serialReader.read()
          if (done) break
          if (!value) continue
          lineBuffer += value
          const lines = lineBuffer.split(/\r?\n/)
          lineBuffer = lines.pop() || ''

          for (const raw of lines) {
            const trimmed = raw.trim()
            if (!trimmed) continue

            if (trimmed.startsWith('HB:')) {
              const parsed = parseHeartbeatLine(trimmed)
              arduino.online = true
              arduino.board = parsed.board
              arduino.fwVersion = parsed.fwVersion
              arduino.uptimeSec = parsed.uptimeSec
              arduino.amIr = parsed.amIr
              arduino.pmIr = parsed.pmIr
              arduino.buzzerOn = parsed.buzzerOn
              arduino.ledState = parsed.ledState
              arduino.lastHeartbeatLocalMs = Date.now()
              arduino.secondsSinceHeartbeat = 0
              arduino.heartbeatCount += 1
              syncHardwareSensorsToTwin(parsed.amIr, parsed.pmIr)

              $fetch('/api/arduino/heartbeat', {
                method: 'POST',
                body: {
                  deviceId: 'meditwin-uno-01',
                  board: parsed.board,
                  mode: 'USB_WEB_SERIAL',
                  port: 'Browser USB Serial',
                  fwVersion: parsed.fwVersion,
                  uptimeSec: parsed.uptimeSec,
                  amIr: parsed.amIr,
                  pmIr: parsed.pmIr,
                  amPill: parsed.amPill,
                  pmPill: parsed.pmPill,
                  buzzerOn: parsed.buzzerOn,
                  ledState: parsed.ledState
                }
              }).catch(() => {})
            } else {
              arduino.online = true
              arduino.lastHeartbeatLocalMs = Date.now()
              arduino.secondsSinceHeartbeat = 0
              arduino.recentEvents.unshift({
                id: `USB-${Date.now()}`,
                timestamp: new Date().toTimeString().slice(0, 8),
                raw: trimmed
              })
              if (arduino.recentEvents.length > 20) arduino.recentEvents.pop()
              handleHardwareLineEvent(trimmed)
            }
          }
        }
      } catch {
        await disconnectUsb()
      }
    })()
  } catch (err: any) {
    if (err?.name !== 'NotFoundError') {
      arduino.error =
        err?.message ||
        'Could not open COM port. Close Arduino Serial Monitor (or stop the background bridge) first.'
    }
  } finally {
    arduino.connecting = false
  }
}

async function disconnectUsb() {
  keepReading = false
  arduino.usbConnected = false
  arduino.online = false
  arduino.buzzerOn = false
  arduino.mode = 'NONE'
  arduino.portOrIp = '—'
  arduino.lastHeartbeatLocalMs = null
  arduino.secondsSinceHeartbeat = null

  try {
    if (serialReader) {
      await serialReader.cancel().catch(() => {})
      serialReader.releaseLock()
      serialReader = null
    }
  } catch {}

  try {
    if (serialWriter) {
      await serialWriter.close().catch(() => {})
      serialWriter.releaseLock()
      serialWriter = null
    }
  } catch {}

  try {
    if (serialPort) {
      await serialPort.close().catch(() => {})
      serialPort = null
    }
  } catch {}

  await $fetch('/api/arduino/command', {
    method: 'POST',
    body: { action: 'disconnect' }
  }).catch(() => {})
}

async function sendCommand(command: string) {
  const clean = command.trim()
  if (!clean) return false

  const { logHardwareMessage } = useMediTwin()
  logHardwareMessage('SERIAL', 'DOWN', clean, 'Dashboard → Real Arduino (instant)')

  if (arduino.usbConnected && serialWriter) {
    try {
      await serialWriter.write(`${clean}\n`)
      return true
    } catch (err: any) {
      arduino.error = err?.message || 'Failed to write to Arduino USB port.'
      return false
    }
  }

  try {
    await $fetch('/api/arduino/command', {
      method: 'POST',
      body: { command: clean }
    })
    return true
  } catch {
    return false
  }
}

async function soundBuzzerOnce() {
  await sendCommand('CMD:BUZZ')
}

async function toggleBuzzerAlarm() {
  if (arduino.buzzerOn) {
    arduino.buzzerOn = false
    await sendCommand('CMD:BUZZ:OFF')
  } else {
    arduino.buzzerOn = true
    await sendCommand('CMD:BUZZ:ON')
  }
}

export function useArduinoLink() {
  startLiveStream()

  const connectionLabel = computed(() => {
    switch (arduino.mode) {
      case 'USB_WEB_SERIAL':
        return 'Direct USB (Browser)'
      case 'PYTHON_BRIDGE':
        return 'USB Live Bridge'
      case 'WIFI_HTTP':
        return 'Wi-Fi Direct'
      default:
        return 'Not Connected'
    }
  })

  const formattedUptime = computed(() => {
    const s = arduino.uptimeSec || 0
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60
    if (h > 0) return `${h}h ${m}m ${sec}s`
    if (m > 0) return `${m}m ${sec}s`
    return `${sec}s`
  })

  return {
    arduino,
    connectionLabel,
    formattedUptime,
    connectUsb,
    disconnectUsb,
    sendCommand,
    soundBuzzerOnce,
    toggleBuzzerAlarm
  }
}
