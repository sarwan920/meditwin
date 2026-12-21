import { computed, reactive } from 'vue'

export type DoseSlot = 'AM' | 'PM'
export type CompartmentStatus = 'LOADED' | 'DUE' | 'SNOOZED' | 'TAKEN' | 'MISSED' | 'LATE_TAKEN'
export type LedMode = 'OFF' | 'SOLID_DUE' | 'PULSE_SNOOZE' | 'BLINK_MISSED' | 'SOLID_TAKEN'
export type BuzzerState = 'OFF' | 'RINGING' | 'SNOOZED' | 'WRONG_SLOT_BEEP'
export type PharmacyStatus = 'IDLE' | 'ORDER_RECEIVED' | 'PREPARING' | 'READY'
export type BusChannel = 'SERIAL' | 'MQTT' | 'TWIN_TO_TWIN' | 'CLOUD'

export interface CompartmentState {
  slot: DoseSlot
  label: string
  medication: string
  scheduledTime: string
  pillPresent: boolean
  irRawValue: number // 0-1023 TCRT5000 reflective reading
  status: CompartmentStatus
  ledMode: LedMode
  debounceProgress: number // 0..100 for 3-second empty verification
  debouncing: boolean
  lastUpdated: string | null
}

export interface BusMessage {
  id: string
  timestamp: string
  channel: BusChannel
  direction: 'UP' | 'DOWN' | 'TWIN'
  topicOrCmd: string
  payload: string
  queued?: boolean
}

export interface QueuedEvent {
  id: string
  timestamp: string
  serialEvent: string
  slot: DoseSlot
  eventType: 'DUE' | 'SNOOZE' | 'TAKEN' | 'MISSED' | 'LATE' | 'WRONG'
}

export interface TelegramMessage {
  id: string
  sender: 'BOT' | 'CARER'
  timestamp: string
  text: string
  severity?: 'info' | 'success' | 'warning' | 'danger'
}

export interface DayAdherence {
  day: string
  dateLabel: string
  am: 'TAKEN' | 'MISSED' | 'LATE_TAKEN' | 'DUE' | 'LOADED'
  pm: 'TAKEN' | 'MISSED' | 'LATE_TAKEN' | 'DUE' | 'LOADED'
  isToday?: boolean
}

function nowTime(): string {
  const d = new Date()
  return d.toTimeString().slice(0, 8)
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

const state = reactive({
  // Patient & System Meta
  patientName: 'Eleanor M. (Age 78)',
  deviceId: 'meditwin-box1',
  internetOnline: true,
  rtcInstalled: true,
  lastNtpSync: nowTime(),
  buzzer: 'OFF' as BuzzerState,
  activeDueSlot: null as DoseSlot | null,
  snoozeSecondsLeft: 0,
  graceSecondsLeft: 0,

  // Physical Box 1 Compartments (2 slots: Morning & Evening)
  compartments: {
    AM: {
      slot: 'AM',
      label: 'Morning Slot',
      medication: 'Metformin 500mg + Vit D3',
      scheduledTime: '08:00',
      pillPresent: true,
      irRawValue: 742,
      status: 'LOADED',
      ledMode: 'OFF',
      debounceProgress: 0,
      debouncing: false,
      lastUpdated: null
    } as CompartmentState,
    PM: {
      slot: 'PM',
      label: 'Evening Slot',
      medication: 'Lisinopril 10mg + Atorvastatin',
      scheduledTime: '20:00',
      pillPresent: true,
      irRawValue: 768,
      status: 'LOADED',
      ledMode: 'OFF',
      debounceProgress: 0,
      debouncing: false,
      lastUpdated: null
    } as CompartmentState
  },

  // Twin Service: Home Prescription Supply (separate from 2-slot daily box!)
  prescriptionName: 'Chronic Care Regimen (AM/PM)',
  remainingDoses: 11, // Starts at 5.5 days so 2 doses trigger <5-day Pharmacy Twin demo!
  dosesPerDay: 2,
  reorderThresholdDays: 5,
  orderPending: false,
  activeOrderId: null as string | null,
  duplicateBlockedCount: 0,

  // Box 2 Twin (Household Companion)
  box2: {
    deviceId: 'meditwin-box2-kitchen',
    location: 'Household Companion (Kitchen / Partner)',
    alertActive: false,
    reason: '',
    lastTriggered: null as string | null,
    acknowledgedBy: null as string | null
  },

  // Pharmacy Twin Simulator
  pharmacy: {
    twinId: 'pharmacy-twin-central',
    name: 'Central Care Pharmacy Twin',
    status: 'IDLE' as PharmacyStatus,
    lastOrderTime: null as string | null,
    orderQty: 60,
    estimatedPickup: 'Ready in simulated 3s'
  },

  // Python Bridge Offline Event Queue
  offlineQueue: [] as QueuedEvent[],

  // Live Serial + MQTT Protocol Event Bus
  busMessages: [
    {
      id: uid('BUS'),
      timestamp: nowTime(),
      channel: 'SERIAL',
      direction: 'DOWN',
      topicOrCmd: `CMD:TIME:${Math.floor(Date.now() / 1000)}`,
      payload: 'Hourly NTP clock sync from Python Bridge to Arduino UNO'
    },
    {
      id: uid('BUS'),
      timestamp: nowTime(),
      channel: 'CLOUD',
      direction: 'DOWN',
      topicOrCmd: 'ThingsBoard Attributes → Box 1',
      payload: '{"amTime":"08:00","pmTime":"20:00","supplyDoses":11}'
    }
  ] as BusMessage[],

  // Interactive Telegram Carer Bot Log
  telegramMessages: [
    {
      id: uid('TG'),
      sender: 'BOT',
      timestamp: nowTime(),
      severity: 'info',
      text: 'MediTwin Carer Bot online. Box 1 (AM 08:00 / PM 20:00) synced with ThingsBoard. Home supply: 11 doses (5.5 days left). Type /status, /refill 60, /schedule 08:30 20:30, or /ack.'
    }
  ] as TelegramMessage[],

  // 7-Day Adherence History
  weeklyHistory: [
    { day: 'Mon', dateLabel: 'Dec 14', am: 'TAKEN', pm: 'TAKEN' },
    { day: 'Tue', dateLabel: 'Dec 15', am: 'TAKEN', pm: 'TAKEN' },
    { day: 'Wed', dateLabel: 'Dec 16', am: 'TAKEN', pm: 'MISSED' },
    { day: 'Thu', dateLabel: 'Dec 17', am: 'TAKEN', pm: 'LATE_TAKEN' },
    { day: 'Fri', dateLabel: 'Dec 18', am: 'TAKEN', pm: 'TAKEN' },
    { day: 'Sat', dateLabel: 'Dec 19', am: 'TAKEN', pm: 'TAKEN' },
    { day: 'Sun', dateLabel: 'Dec 20', am: 'LOADED', pm: 'LOADED', isToday: true }
  ] as DayAdherence[],

  // Demo Toast Banner
  toast: null as { title: string; detail: string; type: 'teal' | 'blue' | 'amber' | 'red' } | null
})

let timerStarted = false
let toastTimer: ReturnType<typeof setTimeout> | null = null
const debounceIntervals: Partial<Record<DoseSlot, ReturnType<typeof setInterval>>> = {}

function showToast(title: string, detail: string, type: 'teal' | 'blue' | 'amber' | 'red' = 'teal') {
  state.toast = { title, detail, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    state.toast = null
  }, 4200)
}

function logBus(
  channel: BusChannel,
  direction: 'UP' | 'DOWN' | 'TWIN',
  topicOrCmd: string,
  payload: string,
  queued = false
) {
  state.busMessages.unshift({
    id: uid('BUS'),
    timestamp: nowTime(),
    channel,
    direction,
    topicOrCmd,
    payload,
    queued
  })
  if (state.busMessages.length > 60) {
    state.busMessages.pop()
  }
}

function pushTelegram(
  sender: 'BOT' | 'CARER',
  text: string,
  severity: 'info' | 'success' | 'warning' | 'danger' = 'info'
) {
  state.telegramMessages.push({
    id: uid('TG'),
    sender,
    timestamp: nowTime(),
    text,
    severity
  })
}

function updateTodayHistory(slot: DoseSlot, status: CompartmentStatus) {
  const today = state.weeklyHistory.find((d) => d.isToday)
  if (!today) return
  const mapped =
    status === 'SNOOZED' ? 'DUE' : (status as DayAdherence['am'])
  if (slot === 'AM') today.am = mapped
  else today.pm = mapped
}

function processEventInTwinService(
  eventType: QueuedEvent['eventType'],
  slot: DoseSlot,
  fromReplay = false
) {
  const ts = nowTime()
  const mqttPayload = JSON.stringify({
    deviceId: state.deviceId,
    event: `EVT:${eventType}`,
    slot,
    ts,
    replayed: fromReplay
  })

  logBus('MQTT', 'UP', 'meditwin/box1/events', mqttPayload)
  logBus(
    'CLOUD',
    'UP',
    'ThingsBoard Telemetry (Box 1)',
    JSON.stringify({ slot, state: eventType, remainingDoses: state.remainingDoses })
  )

  if (eventType === 'TAKEN' || eventType === 'LATE') {
    if (state.remainingDoses > 0) {
      state.remainingDoses -= 1
    }
    const daysLeft = Number((state.remainingDoses / state.dosesPerDay).toFixed(1))

    if (eventType === 'LATE') {
      if (state.box2.alertActive) {
        state.box2.alertActive = false
        state.box2.acknowledgedBy = 'Cleared automatically (Late dose taken on Box 1)'
        logBus(
          'TWIN_TO_TWIN',
          'TWIN',
          'meditwin/box2/alert',
          JSON.stringify({ action: 'CLEAR', reason: `Box 1 ${slot} dose taken late` })
        )
      }
      pushTelegram(
        'BOT',
        `Late recovery: ${slot} dose was taken after the 15-min deadline. Box 2 alert cleared. Remaining home supply: ${state.remainingDoses} doses (${daysLeft} days).`,
        'success'
      )
    }

    // Check < 5 days supply threshold + idempotent duplicate-order guard
    if (daysLeft < state.reorderThresholdDays) {
      if (!state.orderPending) {
        const orderId = `ORD-${Math.floor(1000 + Math.random() * 9000)}`
        state.orderPending = true
        state.activeOrderId = orderId
        state.pharmacy.status = 'ORDER_RECEIVED'
        state.pharmacy.lastOrderTime = nowTime()

        logBus(
          'TWIN_TO_TWIN',
          'TWIN',
          'meditwin/pharmacy/order',
          JSON.stringify({
            orderId,
            medication: state.prescriptionName,
            qty: state.pharmacy.orderQty,
            daysLeft
          })
        )
        showToast(
          'Twin → Twin: Pharmacy Reorder Sent',
          `Supply dropped to ${daysLeft} days (<5). Order ${orderId} dispatched to Pharmacy Twin.`,
          'blue'
        )

        // Simulate Pharmacy Twin preparing and replying READY
        setTimeout(() => {
          if (state.activeOrderId !== orderId) return
          state.pharmacy.status = 'PREPARING'
          logBus(
            'MQTT',
            'TWIN',
            'meditwin/pharmacy/status',
            JSON.stringify({ orderId, status: 'PREPARING' })
          )
        }, 1200)

        setTimeout(() => {
          if (state.activeOrderId !== orderId) return
          state.pharmacy.status = 'READY'
          logBus(
            'TWIN_TO_TWIN',
            'TWIN',
            'meditwin/pharmacy/status',
            JSON.stringify({ orderId, status: 'READY' })
          )
          logBus(
            'CLOUD',
            'UP',
            'ThingsBoard Telemetry (Pharmacy Twin)',
            JSON.stringify({ orderId, status: 'READY' })
          )
          pushTelegram(
            'BOT',
            `Pharmacy Twin Ready: Order ${orderId} (${state.pharmacy.orderQty} doses) is ready for pickup at ${state.pharmacy.name}. Send /refill 60 after collecting.`,
            'info'
          )
          showToast(
            'Pharmacy Order READY',
            `Order ${orderId} is ready for pickup. Carer notified on Telegram.`,
            'blue'
          )
        }, 2800)
      } else {
        state.duplicateBlockedCount += 1
        logBus(
          'CLOUD',
          'UP',
          'Twin Service Reorder Guard',
          `Skipped duplicate pharmacy order (daysLeft=${daysLeft}, order_pending=true, active=${state.activeOrderId})`
        )
      }
    }
  } else if (eventType === 'MISSED') {
    state.box2.alertActive = true
    state.box2.reason = `Box 1 missed ${slot} dose (>15 min)`
    state.box2.lastTriggered = nowTime()
    state.box2.acknowledgedBy = null

    logBus(
      'TWIN_TO_TWIN',
      'TWIN',
      'meditwin/box2/alert',
      JSON.stringify({ action: 'BLINK', reason: state.box2.reason })
    )
    logBus(
      'CLOUD',
      'UP',
      'ThingsBoard Telemetry (Box 2 Twin)',
      JSON.stringify({ alertActive: true, source: 'meditwin-box1', slot })
    )
    pushTelegram(
      'BOT',
      `MISSED DOSE ALERT: ${state.patientName} did not take the ${slot} dose (${state.compartments[slot].medication}) within 15 minutes. Box 2 in the household is now blinking. Reply /ack to silence Box 2.`,
      'danger'
    )
    showToast(
      'Twin → Twin: Box 2 Household Alert',
      `${slot} dose missed. Carer alerted via Telegram & Box 2 is blinking.`,
      'red'
    )
  } else if (eventType === 'WRONG') {
    pushTelegram(
      'BOT',
      `WRONG COMPARTMENT WARNING: ${slot} compartment was emptied while ${state.activeDueSlot} dose is due! Box 1 emitted a double-beep warning. Please check on ${state.patientName}.`,
      'warning'
    )
    showToast(
      'Wrong Compartment Detected!',
      `${slot} pill removed during ${state.activeDueSlot} window. Double-beep + carer alert sent.`,
      'amber'
    )
  }
}

function emitArduinoEvent(eventType: QueuedEvent['eventType'], slot: DoseSlot) {
  const serialEvent = `EVT:${eventType}:${slot}`
  logBus(
    'SERIAL',
    'UP',
    serialEvent,
    state.internetOnline
      ? 'Arduino UNO → Python Bridge (9600 baud)'
      : 'Arduino UNO → Python Bridge [QUEUED OFFLINE]',
    !state.internetOnline
  )

  if (!state.internetOnline) {
    state.offlineQueue.push({
      id: uid('Q'),
      timestamp: nowTime(),
      serialEvent,
      slot,
      eventType
    })
    return
  }

  processEventInTwinService(eventType, slot, false)
}

function startTickLoop() {
  if (timerStarted) return
  timerStarted = true
  setInterval(() => {
    if (state.snoozeSecondsLeft > 0) {
      state.snoozeSecondsLeft -= 1
      if (state.snoozeSecondsLeft === 0 && state.activeDueSlot) {
        const comp = state.compartments[state.activeDueSlot]
        if (comp.status === 'SNOOZED') {
          comp.status = 'DUE'
          comp.ledMode = 'SOLID_DUE'
          state.buzzer = 'RINGING'
          showToast('Snooze Expired', `${state.activeDueSlot} buzzer resumed until dose is taken.`, 'amber')
        }
      }
    }

    if (state.graceSecondsLeft > 0 && state.activeDueSlot) {
      state.graceSecondsLeft -= 1
      if (state.graceSecondsLeft === 0) {
        triggerMissedDose(state.activeDueSlot)
      }
    }
  }, 1000)
}

// ==================== PUBLIC ACTIONS ====================

function triggerDoseDue(slot: DoseSlot) {
  const comp = state.compartments[slot]
  if (!comp.pillPresent) {
    comp.pillPresent = true
    comp.irRawValue = 755
  }
  comp.status = 'DUE'
  comp.ledMode = 'SOLID_DUE'
  comp.lastUpdated = nowTime()
  state.activeDueSlot = slot
  state.buzzer = 'RINGING'
  state.snoozeSecondsLeft = 0
  state.graceSecondsLeft = 15 * 60 // 15-minute window
  updateTodayHistory(slot, 'DUE')
  emitArduinoEvent('DUE', slot)
  showToast(`${slot} Dose Due Now`, `${comp.medication} — LED illuminated & buzzer ringing.`, 'teal')
}

function pressSnoozeButton() {
  if (!state.activeDueSlot) {
    // If Box 2 is blinking locally, allow button to acknowledge
    if (state.box2.alertActive) {
      acknowledgeBox2('Physical Box Push Button')
    }
    return
  }
  const slot = state.activeDueSlot
  const comp = state.compartments[slot]
  if (comp.status !== 'DUE') return

  comp.status = 'SNOOZED'
  comp.ledMode = 'PULSE_SNOOZE'
  comp.lastUpdated = nowTime()
  state.buzzer = 'SNOOZED'
  state.snoozeSecondsLeft = 5 * 60 // 5-minute mute, deadline unchanged
  emitArduinoEvent('SNOOZE', slot)
  showToast('Buzzer Snoozed (5 min)', `LED remains pulsing; 15-min missed deadline still active.`, 'amber')
}

function removePillFromCompartment(slot: DoseSlot) {
  const comp = state.compartments[slot]
  if (!comp.pillPresent || comp.debouncing) return

  // Check wrong-compartment scenario!
  if (state.activeDueSlot && state.activeDueSlot !== slot && comp.status === 'LOADED') {
    comp.pillPresent = false
    comp.irRawValue = 92
    comp.lastUpdated = nowTime()
    state.buzzer = 'WRONG_SLOT_BEEP'
    emitArduinoEvent('WRONG', slot)
    setTimeout(() => {
      if (state.buzzer === 'WRONG_SLOT_BEEP') {
        state.buzzer = state.activeDueSlot ? 'RINGING' : 'OFF'
      }
    }, 2500)
    return
  }

  // Start 3-second TCRT5000 optical debounce verification
  comp.pillPresent = false
  comp.irRawValue = 84 // Matte-black floor reflection (low IR)
  comp.debouncing = true
  comp.debounceProgress = 0

  if (debounceIntervals[slot]) clearInterval(debounceIntervals[slot])
  const start = Date.now()
  const durationMs = 3000

  debounceIntervals[slot] = setInterval(() => {
    const elapsed = Date.now() - start
    comp.debounceProgress = Math.min(100, Math.round((elapsed / durationMs) * 100))
    if (elapsed >= durationMs) {
      clearInterval(debounceIntervals[slot])
      delete debounceIntervals[slot]
      comp.debouncing = false
      comp.debounceProgress = 100
      finalizePillRemoval(slot)
    }
  }, 80)
}

function finalizePillRemoval(slot: DoseSlot) {
  const comp = state.compartments[slot]
  const wasMissed = comp.status === 'MISSED'

  comp.status = wasMissed ? 'LATE_TAKEN' : 'TAKEN'
  comp.ledMode = 'SOLID_TAKEN'
  comp.lastUpdated = nowTime()

  if (state.activeDueSlot === slot) {
    state.activeDueSlot = null
    state.graceSecondsLeft = 0
    state.snoozeSecondsLeft = 0
    state.buzzer = 'OFF'
  } else if (wasMissed) {
    state.buzzer = 'OFF'
  }

  updateTodayHistory(slot, comp.status)
  emitArduinoEvent(wasMissed ? 'LATE' : 'TAKEN', slot)

  if (!wasMissed) {
    showToast(
      `${slot} Dose Confirmed (3s IR Debounce)`,
      state.internetOnline
        ? 'LED off. Synced to ThingsBoard & decremented home supply.'
        : 'LED off locally. Event queued in Python Bridge (Offline).',
      'teal'
    )
  }
}

function triggerMissedDose(slot: DoseSlot) {
  const comp = state.compartments[slot]
  if (!comp.pillPresent) return
  comp.status = 'MISSED'
  comp.ledMode = 'BLINK_MISSED'
  comp.lastUpdated = nowTime()
  state.activeDueSlot = null
  state.graceSecondsLeft = 0
  state.snoozeSecondsLeft = 0
  state.buzzer = 'OFF'
  updateTodayHistory(slot, 'MISSED')
  emitArduinoEvent('MISSED', slot)
}

function reloadDailyBox() {
  for (const s of ['AM', 'PM'] as DoseSlot[]) {
    const comp = state.compartments[s]
    if (debounceIntervals[s]) {
      clearInterval(debounceIntervals[s])
      delete debounceIntervals[s]
    }
    comp.pillPresent = true
    comp.irRawValue = s === 'AM' ? 745 : 770
    comp.status = 'LOADED'
    comp.ledMode = 'OFF'
    comp.debouncing = false
    comp.debounceProgress = 0
    comp.lastUpdated = nowTime()
    updateTodayHistory(s, 'LOADED')
  }
  state.activeDueSlot = null
  state.buzzer = 'OFF'
  state.graceSecondsLeft = 0
  state.snoozeSecondsLeft = 0
  logBus('SERIAL', 'UP', 'BOX:DAILY_RELOAD', 'Carer reloaded Morning & Evening compartments (IR sensors high)')
  showToast('Daily 2-Slot Box Reloaded', 'AM & PM slots loaded (home prescription stock unchanged).', 'teal')
}

function acknowledgeBox2(source = 'Box 2 Local Button') {
  if (!state.box2.alertActive) return
  state.box2.alertActive = false
  state.box2.acknowledgedBy = `${source} (${nowTime()})`
  logBus(
    'TWIN_TO_TWIN',
    'TWIN',
    'meditwin/box2/ack',
    JSON.stringify({ acknowledgedBy: source, ts: nowTime() })
  )
  showToast('Box 2 Alert Cleared', `Household companion alert acknowledged via ${source}.`, 'blue')
}

function toggleInternetConnectivity() {
  state.internetOnline = !state.internetOnline
  if (!state.internetOnline) {
    logBus('CLOUD', 'DOWN', 'NETWORK:OFFLINE', 'Internet disconnected — Arduino local schedule & Python Bridge queue active')
    showToast(
      'Internet Disconnected (Offline Mode)',
      'Box 1 continues locally; Python Bridge will queue events until reconnection.',
      'amber'
    )
  } else {
    state.lastNtpSync = nowTime()
    logBus('SERIAL', 'DOWN', `CMD:TIME:${Math.floor(Date.now() / 1000)}`, 'Reconnected — NTP clock resynced to Arduino UNO')
    const count = state.offlineQueue.length
    if (count > 0) {
      const queuedCopy = [...state.offlineQueue]
      state.offlineQueue = []
      queuedCopy.forEach((ev) => {
        processEventInTwinService(ev.eventType, ev.slot, true)
      })
      showToast(
        `Internet Restored — ${count} Event(s) Synced`,
        'Python Bridge flushed offline queue to Mosquitto, ThingsBoard & Telegram.',
        'teal'
      )
    } else {
      showToast('Internet Restored', 'Cloud connection & NTP sync active.', 'teal')
    }
  }
}

function updateSchedule(amTime: string, pmTime: string, source = 'ThingsBoard Dashboard') {
  state.compartments.AM.scheduledTime = amTime
  state.compartments.PM.scheduledTime = pmTime
  logBus('CLOUD', 'DOWN', 'ThingsBoard Shared Attributes', JSON.stringify({ amTime, pmTime, source }))
  logBus('MQTT', 'DOWN', 'meditwin/box1/cmd', JSON.stringify({ cmd: 'SET_SCHEDULE', amTime, pmTime }))
  logBus('SERIAL', 'DOWN', `CMD:SCHED:${amTime},${pmTime}`, 'Synced updated schedule to Arduino UNO')
  showToast('Schedule Synced to Box 1', `Morning ${amTime} · Evening ${pmTime} pushed via MQTT → Serial.`, 'teal')
}

function refillPrescription(doses = 60, source = 'Telegram /refill') {
  state.remainingDoses = doses
  state.orderPending = false
  state.activeOrderId = null
  state.pharmacy.status = 'IDLE'
  logBus(
    'CLOUD',
    'DOWN',
    'Twin Service Supply Reset',
    JSON.stringify({ remainingDoses: doses, orderPending: false, source })
  )
  showToast(
    'Prescription Supply Refilled',
    `Home stock reset to ${doses} doses (${(doses / state.dosesPerDay).toFixed(1)} days). Reorder guard cleared.`,
    'teal'
  )
}

function sendTelegramCommand(rawInput: string) {
  const cmd = rawInput.trim()
  if (!cmd) return
  pushTelegram('CARER', cmd)

  const parts = cmd.split(/\s+/)
  const action = parts[0].toLowerCase()

  if (action === '/status') {
    const daysLeft = (state.remainingDoses / state.dosesPerDay).toFixed(1)
    pushTelegram(
      'BOT',
      `Status Summary:\n• AM (${state.compartments.AM.scheduledTime}): ${state.compartments.AM.status}\n• PM (${state.compartments.PM.scheduledTime}): ${state.compartments.PM.status}\n• Home Supply: ${state.remainingDoses} doses (${daysLeft} days)\n• Pharmacy Order: ${state.orderPending ? `${state.activeOrderId} (${state.pharmacy.status})` : 'None'}\n• Box 2 Alert: ${state.box2.alertActive ? 'BLINKING' : 'Clear'}`,
      'info'
    )
  } else if (action === '/refill') {
    const qty = Math.max(2, Math.min(180, Number.parseInt(parts[1] || '60', 10) || 60))
    refillPrescription(qty, 'Telegram /refill')
    pushTelegram(
      'BOT',
      `Supply updated to ${qty} doses (${(qty / state.dosesPerDay).toFixed(1)} days). Pending pharmacy order flag cleared.`,
      'success'
    )
  } else if (action === '/ack') {
    if (state.box2.alertActive) {
      acknowledgeBox2('Telegram /ack')
      pushTelegram('BOT', 'Acknowledged! Commanded Box 2 Twin to stop blinking.', 'success')
    } else {
      pushTelegram('BOT', 'No active Box 2 alert right now.', 'info')
    }
  } else if (action === '/schedule') {
    const am = parts[1] && /^\d{2}:\d{2}$/.test(parts[1]) ? parts[1] : state.compartments.AM.scheduledTime
    const pm = parts[2] && /^\d{2}:\d{2}$/.test(parts[2]) ? parts[2] : state.compartments.PM.scheduledTime
    updateSchedule(am, pm, 'Telegram /schedule')
    pushTelegram('BOT', `Schedule updated to Morning ${am} & Evening ${pm}. Synced to Box 1 Arduino.`, 'success')
  } else {
    pushTelegram(
      'BOT',
      'Available commands:\n• /status — Live adherence, stock & twin state\n• /refill <doses> — Reset home supply (e.g. /refill 60)\n• /schedule <AM> <PM> — Update dose times (e.g. /schedule 08:30 20:30)\n• /ack — Clear active Box 2 household blink alert',
      'info'
    )
  }
}

function runLowStockDemo() {
  // Set home supply to 10 doses (5.0 days) and trigger/take a dose cleanly so user watches <5-day Pharmacy Twin auto-order!
  state.remainingDoses = 10
  state.orderPending = false
  state.activeOrderId = null
  state.pharmacy.status = 'IDLE'
  const comp = state.compartments.AM
  comp.pillPresent = true
  comp.irRawValue = 750
  comp.status = 'DUE'
  comp.ledMode = 'SOLID_DUE'
  state.activeDueSlot = 'AM'
  state.buzzer = 'RINGING'
  state.graceSecondsLeft = 15 * 60
  updateTodayHistory('AM', 'DUE')
  emitArduinoEvent('DUE', 'AM')
  removePillFromCompartment('AM')
  showToast(
    'Testing Low-Stock Reorder',
    'Morning pill removed (3s sensor check) — supply will drop from 5.0 to 4.5 days and trigger the Pharmacy Twin!',
    'blue'
  )
}

function resetDemo() {
  for (const s of ['AM', 'PM'] as DoseSlot[]) {
    if (debounceIntervals[s]) {
      clearInterval(debounceIntervals[s])
      delete debounceIntervals[s]
    }
    const comp = state.compartments[s]
    comp.pillPresent = true
    comp.irRawValue = s === 'AM' ? 742 : 768
    comp.status = 'LOADED'
    comp.ledMode = 'OFF'
    comp.debouncing = false
    comp.debounceProgress = 0
    comp.lastUpdated = null
    updateTodayHistory(s, 'LOADED')
  }
  state.internetOnline = true
  state.offlineQueue = []
  state.activeDueSlot = null
  state.buzzer = 'OFF'
  state.snoozeSecondsLeft = 0
  state.graceSecondsLeft = 0
  state.remainingDoses = 11
  state.orderPending = false
  state.activeOrderId = null
  state.duplicateBlockedCount = 0
  state.pharmacy.status = 'IDLE'
  state.box2.alertActive = false
  state.box2.reason = ''
  state.box2.acknowledgedBy = null
  showToast('Demo Reset', 'Everything is back to a fresh morning state (11 doses / 5.5 days left).', 'teal')
}

function logHardwareMessage(
  channel: BusChannel,
  direction: 'UP' | 'DOWN' | 'TWIN',
  topicOrCmd: string,
  payload: string
) {
  logBus(channel, direction, topicOrCmd, payload)
}

export function useMediTwin() {
  if (import.meta.client) {
    startTickLoop()
  }

  const daysLeft = computed(() => Number((state.remainingDoses / state.dosesPerDay).toFixed(1)))

  const headlineStatus = computed(() => {
    if (!state.internetOnline) {
      return {
        tone: 'amber' as const,
        title: 'Internet is offline — Box 1 is still working locally',
        subtitle: `${state.offlineQueue.length} event(s) saved in the local bridge queue and will sync automatically when Wi-Fi returns.`
      }
    }
    if (state.box2.alertActive) {
      return {
        tone: 'red' as const,
        title: 'A scheduled dose was missed — Companion Box is blinking',
        subtitle: 'The carer has been alerted on Telegram. Take the pill late or click "Stop Blinking" to clear the alert.'
      }
    }
    if (state.activeDueSlot) {
      const slot = state.activeDueSlot
      const comp = state.compartments[slot]
      if (comp.status === 'SNOOZED') {
        return {
          tone: 'amber' as const,
          title: `${comp.label} reminder is snoozed (buzzer muted)`,
          subtitle: `Light is still pulsing on the ${slot} slot. Take the pill before the 15-minute window ends.`
        }
      }
      return {
        tone: 'teal' as const,
        title: `${comp.label} is due now — Light & sound are on`,
        subtitle: `${comp.medication} (${comp.scheduledTime}). Remove the pill from the glowing slot or press Snooze.`
      }
    }
    if (state.pharmacy.status === 'READY') {
      return {
        tone: 'blue' as const,
        title: 'Pharmacy refill order is ready for pickup',
        subtitle: `Order ${state.activeOrderId} (${state.pharmacy.orderQty} doses) is waiting at ${state.pharmacy.name}. Click "Refill Stock" once collected.`
      }
    }
    if (state.compartments.AM.status === 'TAKEN' && state.compartments.PM.status === 'TAKEN') {
      return {
        tone: 'teal' as const,
        title: 'All doses for today are taken',
        subtitle: 'Great adherence today! Reload the 2 daily slots when preparing for tomorrow.'
      }
    }
    return {
      tone: 'neutral' as const,
      title: 'Everything is on track',
      subtitle: `Next reminders: Morning at ${state.compartments.AM.scheduledTime} and Evening at ${state.compartments.PM.scheduledTime}.`
    }
  })

  const weeklyAdherencePct = computed(() => {
    let total = 0
    let taken = 0
    for (const d of state.weeklyHistory) {
      for (const s of [d.am, d.pm]) {
        if (s === 'TAKEN' || s === 'LATE_TAKEN' || s === 'MISSED') {
          total += 1
          if (s === 'TAKEN' || s === 'LATE_TAKEN') taken += 1
        }
      }
    }
    return total === 0 ? 100 : Math.round((taken / total) * 100)
  })

  return {
    state,
    daysLeft,
    headlineStatus,
    weeklyAdherencePct,
    triggerDoseDue,
    pressSnoozeButton,
    removePillFromCompartment,
    triggerMissedDose,
    reloadDailyBox,
    acknowledgeBox2,
    toggleInternetConnectivity,
    updateSchedule,
    refillPrescription,
    sendTelegramCommand,
    runLowStockDemo,
    resetDemo,
    logHardwareMessage
  }
}
