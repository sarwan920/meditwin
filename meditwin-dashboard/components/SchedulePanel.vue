<template>
  <section class="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-5">
    <div>
      <h2 class="text-base font-extrabold text-slate-900">Dose Times &amp; Refill</h2>
      <p class="text-xs text-slate-500 mt-0.5">
        Set when the pill box lights up and rings each day. Updates sync to Box 1 automatically.
      </p>
    </div>

    <form @submit.prevent="saveSchedule" class="space-y-3.5">
      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="text-xs font-bold text-slate-700">Morning Reminder</span>
          <input
            v-model="amInput"
            type="time"
            class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </label>
        <label class="block">
          <span class="text-xs font-bold text-slate-700">Evening Reminder</span>
          <input
            v-model="pmInput"
            type="time"
            class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </label>
      </div>

      <button
        type="submit"
        class="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5"
      >
        <RefreshCw class="w-4 h-4" />
        Save &amp; Send to Pill Box
      </button>
    </form>

    <hr class="border-slate-200" />

    <div class="space-y-3">
      <div>
        <h3 class="text-sm font-bold text-slate-900">Refill Home Medicine Stock</h3>
        <p class="text-xs text-slate-500 mt-0.5">
          After picking up a new prescription bottle, reset how many doses you have at home.
        </p>
      </div>

      <div class="flex items-center gap-2.5">
        <input
          v-model.number="refillCount"
          type="number"
          min="2"
          max="180"
          step="2"
          class="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
        <span class="text-xs text-slate-500">doses ({{ (refillCount / 2).toFixed(0) }} days)</span>
        <button
          type="button"
          @click="refillPrescription(refillCount, 'Carer Settings')"
          class="ml-auto px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
        >
          Update Stock
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import { useMediTwin } from '~/composables/useMediTwin'
import { useArduinoLink } from '~/composables/useArduinoLink'

const { state, updateSchedule, refillPrescription } = useMediTwin()
const { arduino, sendCommand } = useArduinoLink()

const amInput = ref(state.compartments.AM.scheduledTime)
const pmInput = ref(state.compartments.PM.scheduledTime)
const refillCount = ref(60)

watch(
  () => state.compartments.AM.scheduledTime,
  (val) => (amInput.value = val)
)
watch(
  () => state.compartments.PM.scheduledTime,
  (val) => (pmInput.value = val)
)

function saveSchedule() {
  updateSchedule(amInput.value, pmInput.value, 'Carer Schedule Settings')
  if (arduino.online) {
    sendCommand(`CMD:SCHED:${amInput.value},${pmInput.value}`)
  }
}
</script>
