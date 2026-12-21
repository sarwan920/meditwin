<template>
  <section class="space-y-5">
    <!-- SIMPLE MODE (Shown on Today's Box: just 2 ultra-clear connected cards!) -->
    <div v-if="!technical" class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Card 1: Companion Box (Box 2 Twin) -->
      <div
        class="rounded-2xl border-2 p-5 bg-white shadow-sm transition-all flex flex-col justify-between gap-4"
        :class="state.box2.alertActive ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200/90'"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <span class="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
              Connected Twin · Home
            </span>
            <h3 class="text-base font-extrabold text-slate-900 mt-2">Companion Box (Room 2)</h3>
            <p class="text-xs text-slate-500 mt-0.5">
              Blinks in another room if a dose is missed for 15 minutes.
            </p>
          </div>
          <div
            class="w-10 h-10 rounded-full border-2 flex items-center justify-center shrink-0"
            :class="
              state.box2.alertActive
                ? 'bg-blue-600 border-blue-700 text-white animate-twin-blink'
                : 'bg-slate-100 border-slate-200 text-slate-400'
            "
          >
            <Bell class="w-5 h-5" />
          </div>
        </div>

        <div class="rounded-xl p-3.5 text-sm border" :class="state.box2.alertActive ? 'bg-white border-blue-200' : 'bg-slate-50 border-slate-200/70'">
          <template v-if="state.box2.alertActive">
            <div class="font-bold text-red-700">Blinking Now — Missed Dose!</div>
            <div class="text-xs text-slate-600 mt-0.5">{{ state.box2.reason }}</div>
          </template>
          <template v-else>
            <div class="font-semibold text-slate-700">All quiet</div>
            <div class="text-xs text-slate-500 mt-0.5">
              {{ state.box2.acknowledgedBy ? `Last cleared: ${state.box2.acknowledgedBy}` : 'Standing by for household alerts.' }}
            </div>
          </template>
        </div>

        <button
          v-if="state.box2.alertActive"
          type="button"
          @click="acknowledgeBox2('Companion Box Button')"
          class="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold transition-colors"
        >
          Stop Blinking (Acknowledge)
        </button>
      </div>

      <!-- Card 2: Pharmacy Auto-Refill (Pharmacy Twin) -->
      <div
        class="rounded-2xl border-2 p-5 bg-white shadow-sm transition-all flex flex-col justify-between gap-4"
        :class="state.orderPending ? 'border-blue-500 bg-blue-50/20' : 'border-slate-200/90'"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <span class="text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
              Connected Twin · Pharmacy
            </span>
            <h3 class="text-base font-extrabold text-slate-900 mt-2">Medicine Supply &amp; Auto-Order</h3>
            <p class="text-xs text-slate-500 mt-0.5">
              Automatically orders a refill when under 5 days remain.
            </p>
          </div>
          <div class="text-right shrink-0">
            <div class="text-2xl font-extrabold leading-none" :class="daysLeft < 5 ? 'text-red-600' : 'text-slate-900'">
              {{ daysLeft }}<span class="text-xs font-semibold text-slate-500 ml-0.5">days</span>
            </div>
            <div class="text-xs text-slate-500 mt-1">{{ state.remainingDoses }} doses left</div>
          </div>
        </div>

        <!-- Clean Stock Progress Bar -->
        <div>
          <div class="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden relative border border-slate-200">
            <div
              class="h-full transition-all duration-500 rounded-full"
              :class="daysLeft < 5 ? 'bg-red-500' : 'bg-teal-500'"
              :style="{ width: `${Math.min(100, (state.remainingDoses / 60) * 100)}%` }"
            />
            <div class="absolute top-0 bottom-0 left-[16.6%] w-0.5 bg-slate-700" title="5-day auto-order point" />
          </div>
          <div class="mt-2 flex items-center justify-between text-xs">
            <span class="font-semibold" :class="pharmacyStatusClass">
              {{ friendlyPharmacyStatus }}
            </span>
            <button
              type="button"
              @click="refillPrescription(60, 'Dashboard Refill Button')"
              class="font-bold text-teal-700 hover:text-teal-800 hover:underline"
            >
              + Mark Refilled (60)
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- TECHNICAL MODE (Shown ONLY inside the "Under the Hood" tab!) -->
    <template v-else>
      <!-- Live 4-Layer Architecture SVG -->
      <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Live Digital Twin Architecture</h2>
            <p class="text-xs text-slate-500">
              How physical events travel from Arduino UNO to Mosquitto MQTT, ThingsBoard Cloud, Box 2, and Pharmacy Twins.
            </p>
          </div>
          <span class="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
            {{ state.deviceId }} · 9600 baud
          </span>
        </div>

        <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-3 overflow-x-auto">
          <svg viewBox="0 0 740 124" class="w-full min-w-[540px] h-28" xmlns="http://www.w3.org/2000/svg">
            <line
              x1="178" y1="62" x2="296" y2="62"
              :stroke="state.internetOnline ? '#0D9488' : '#F59E0B'"
              stroke-width="2.5"
              :stroke-dasharray="state.internetOnline ? '0' : '6 4'"
            />
            <path
              d="M 444 62 L 485 62 L 485 32 L 538 32"
              fill="none"
              :stroke="state.box2.alertActive ? '#DC2626' : '#94A3B8'"
              :stroke-width="state.box2.alertActive ? '3' : '2'"
            />
            <path
              d="M 444 62 L 485 62 L 485 92 L 538 92"
              fill="none"
              :stroke="state.orderPending ? '#2563EB' : '#94A3B8'"
              :stroke-width="state.orderPending ? '3' : '2'"
            />

            <rect x="10" y="24" width="168" height="76" rx="10" fill="#0F172A" />
            <text x="94" y="48" text-anchor="middle" fill="#2DD4BF" font-size="12" font-weight="800">Box 1 (Arduino UNO)</text>
            <text x="94" y="65" text-anchor="middle" fill="#E2E8F0" font-size="10">2× TCRT5000 IR · LED · Buzzer</text>
            <text x="94" y="83" text-anchor="middle" fill="#94A3B8" font-size="9.5">
              AM IR: {{ state.compartments.AM.irRawValue }} · PM IR: {{ state.compartments.PM.irRawValue }}
            </text>

            <rect x="296" y="22" width="148" height="80" rx="10" fill="#1E3A8A" />
            <text x="370" y="46" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="800">Twin Service</text>
            <text x="370" y="63" text-anchor="middle" fill="#BFDBFE" font-size="9.5">Mosquitto + ThingsBoard</text>
            <text x="370" y="82" text-anchor="middle" fill="#93C5FD" font-size="9.5">
              order_pending = {{ state.orderPending }}
            </text>

            <rect
              x="538" y="8" width="192" height="48" rx="9"
              :fill="state.box2.alertActive ? '#FEF2F2' : '#FFFFFF'"
              :stroke="state.box2.alertActive ? '#DC2626' : '#CBD5E1'"
              stroke-width="2"
            />
            <text x="634" y="29" text-anchor="middle" :fill="state.box2.alertActive ? '#991B1B' : '#0F172A'" font-size="11" font-weight="800">
              Box 2 Twin
            </text>
            <text x="634" y="45" text-anchor="middle" :fill="state.box2.alertActive ? '#DC2626' : '#64748B'" font-size="9.5" font-weight="600">
              {{ state.box2.alertActive ? '● BLINKING (meditwin/box2/alert)' : 'Idle · Subscribed' }}
            </text>

            <rect
              x="538" y="68" width="192" height="48" rx="9"
              :fill="state.orderPending ? '#EFF6FF' : '#FFFFFF'"
              :stroke="state.orderPending ? '#2563EB' : '#CBD5E1'"
              stroke-width="2"
            />
            <text x="634" y="89" text-anchor="middle" :fill="state.orderPending ? '#1E3A8A' : '#0F172A'" font-size="11" font-weight="800">
              Pharmacy Twin
            </text>
            <text x="634" y="105" text-anchor="middle" :fill="state.orderPending ? '#2563EB' : '#64748B'" font-size="9.5" font-weight="600">
              {{ state.orderPending ? `${state.activeOrderId} · ${state.pharmacy.status}` : 'Idle · Ready (<5d)' }}
            </text>
          </svg>
        </div>

        <!-- Hardware & Guard Telemetry Pills -->
        <div class="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div class="text-[10px] font-bold uppercase text-slate-400">TCRT5000 IR Sensors</div>
            <div class="font-mono font-bold text-slate-900 mt-1">
              AM {{ state.compartments.AM.irRawValue }} · PM {{ state.compartments.PM.irRawValue }}
            </div>
          </div>
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div class="text-[10px] font-bold uppercase text-slate-400">Piezo Buzzer</div>
            <div class="font-mono font-bold text-slate-900 mt-1">{{ state.buzzer }}</div>
          </div>
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div class="text-[10px] font-bold uppercase text-slate-400">Duplicate Order Guard</div>
            <div class="font-mono font-bold text-slate-900 mt-1">
              {{ state.orderPending ? 'LOCKED' : 'OPEN' }} ({{ state.duplicateBlockedCount }} blocked)
            </div>
          </div>
          <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div class="text-[10px] font-bold uppercase text-slate-400">Timekeeping</div>
            <div class="font-mono font-bold text-slate-900 mt-1">
              {{ state.rtcInstalled ? 'DS3231 + NTP' : 'Bridge NTP' }}
            </div>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Bell } from 'lucide-vue-next'
import { useMediTwin } from '~/composables/useMediTwin'

withDefaults(
  defineProps<{
    technical?: boolean
  }>(),
  {
    technical: false
  }
)

const { state, daysLeft, acknowledgeBox2, refillPrescription } = useMediTwin()

const friendlyPharmacyStatus = computed(() => {
  if (state.pharmacy.status === 'READY') return `Order ${state.activeOrderId} is ready for pickup!`
  if (state.pharmacy.status === 'PREPARING') return `Pharmacy is preparing ${state.activeOrderId}…`
  if (state.pharmacy.status === 'ORDER_RECEIVED') return `Auto-order ${state.activeOrderId} sent to pharmacy`
  if (daysLeft.value < 5) return 'Low stock — ready to reorder'
  return 'Stock is healthy (watching daily)'
})

const pharmacyStatusClass = computed(() => {
  if (state.pharmacy.status === 'READY') return 'text-blue-700'
  if (state.orderPending) return 'text-blue-600'
  if (daysLeft.value < 5) return 'text-red-600'
  return 'text-slate-600'
})
</script>
