<template>
  <section class="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-6">
    <!-- Clean Header -->
    <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div>
        <h2 class="text-lg font-extrabold text-slate-900">Today's Pill Box</h2>
        <p class="text-xs sm:text-sm text-slate-500">
          2 daily compartments with light, sound, and automatic pill-removal sensing.
        </p>
      </div>

      <button
        type="button"
        @click="reloadDailyBox"
        class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center gap-1.5"
      >
        <RotateCcw class="w-3.5 h-3.5" />
        Reload Today's 2 Slots
      </button>
    </div>

    <!-- 2 Spacious, Easy-to-Read Compartments -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        v-for="slotKey in (['AM', 'PM'] as const)"
        :key="slotKey"
        class="rounded-2xl border-2 p-5 transition-all flex flex-col justify-between gap-4"
        :class="cardClass(state.compartments[slotKey].status)"
      >
        <!-- Top: Time, Name, Status Pill & Light -->
        <div>
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div
                class="w-10 h-10 rounded-xl flex items-center justify-center"
                :class="slotKey === 'AM' ? 'bg-amber-100/80 text-amber-600' : 'bg-indigo-100/80 text-indigo-600'"
              >
                <Sun v-if="slotKey === 'AM'" class="w-5 h-5" />
                <Moon v-else class="w-5 h-5" />
              </div>
              <div>
                <div class="text-base font-extrabold text-slate-900 leading-tight">
                  {{ slotKey === 'AM' ? 'Morning' : 'Evening' }} · {{ state.compartments[slotKey].scheduledTime }}
                </div>
                <div class="text-xs text-slate-500 mt-0.5">
                  {{ state.compartments[slotKey].medication }}
                </div>
              </div>
            </div>

            <!-- Simple Visual Light Indicator -->
            <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 shrink-0">
              <span class="w-2.5 h-2.5 rounded-full" :class="ledClass(state.compartments[slotKey].ledMode)" />
              <span class="text-[11px] font-bold" :class="badgeTextClass(state.compartments[slotKey].status)">
                {{ friendlyStatus(state.compartments[slotKey].status) }}
              </span>
            </div>
          </div>

          <!-- Clear Plain-English Slot Body -->
          <div class="mt-4 rounded-xl bg-white/90 border border-slate-200/80 px-4 py-3.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <CheckCircle2
                  v-if="state.compartments[slotKey].status === 'TAKEN' || state.compartments[slotKey].status === 'LATE_TAKEN'"
                  class="w-5 h-5 text-emerald-600 shrink-0"
                />
                <Pill
                  v-else
                  class="w-5 h-5 shrink-0"
                  :class="state.compartments[slotKey].pillPresent ? 'text-teal-600' : 'text-slate-400'"
                />
                <div>
                  <div class="text-sm font-semibold text-slate-800">
                    <template v-if="state.compartments[slotKey].debouncing">
                      Confirming pill was taken…
                    </template>
                    <template v-else-if="state.compartments[slotKey].status === 'TAKEN'">
                      Taken on time
                    </template>
                    <template v-else-if="state.compartments[slotKey].status === 'LATE_TAKEN'">
                      Taken late (alert cleared)
                    </template>
                    <template v-else-if="state.compartments[slotKey].status === 'MISSED'">
                      Missed — Pill is still inside
                    </template>
                    <template v-else-if="state.compartments[slotKey].pillPresent">
                      Pill is inside the box
                    </template>
                    <template v-else>
                      Compartment is empty
                    </template>
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">
                    <template v-if="state.compartments[slotKey].debouncing">
                      Holding 3 seconds to avoid accidental bumps ({{ state.compartments[slotKey].debounceProgress }}%)
                    </template>
                    <template v-else-if="state.activeDueSlot === slotKey">
                      {{ formatClock(state.graceSecondsLeft) }} left before missed alert
                      <span v-if="state.snoozeSecondsLeft > 0" class="text-amber-700 font-semibold">
                        · Sound muted ({{ formatClock(state.snoozeSecondsLeft) }})
                      </span>
                    </template>
                    <template v-else-if="state.compartments[slotKey].lastUpdated">
                      Last updated at {{ state.compartments[slotKey].lastUpdated }}
                    </template>
                    <template v-else>
                      Waiting for scheduled time
                    </template>
                  </div>
                </div>
              </div>
            </div>

            <!-- 3s Verification Progress Bar -->
            <div v-if="state.compartments[slotKey].debouncing" class="mt-3 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                class="h-full bg-teal-500 transition-all duration-75 rounded-full"
                :style="{ width: `${state.compartments[slotKey].debounceProgress}%` }"
              />
            </div>
          </div>
        </div>

        <!-- Clean Single Action Row -->
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="!state.compartments[slotKey].pillPresent || state.compartments[slotKey].debouncing"
            @click="removePillFromCompartment(slotKey)"
            class="flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            :class="primaryButtonClass(slotKey)"
          >
            <template v-if="state.compartments[slotKey].debouncing">
              Checking Sensor…
            </template>
            <template v-else-if="state.compartments[slotKey].status === 'MISSED'">
              Take Pill Late
            </template>
            <template v-else-if="state.activeDueSlot && state.activeDueSlot !== slotKey && state.compartments[slotKey].pillPresent">
              Wrong Slot (Test Warning)
            </template>
            <template v-else-if="!state.compartments[slotKey].pillPresent">
              Compartment Empty
            </template>
            <template v-else>
              Take {{ slotKey === 'AM' ? 'Morning' : 'Evening' }} Pill
            </template>
          </button>

          <button
            v-if="state.activeDueSlot === slotKey && state.compartments[slotKey].status === 'DUE'"
            type="button"
            @click="pressSnoozeButton"
            class="py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 transition-colors flex items-center gap-1.5 shrink-0"
          >
            <BellOff class="w-4 h-4" />
            Snooze 5m
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Sun, Moon, Pill, CheckCircle2, BellOff, RotateCcw } from 'lucide-vue-next'
import { useMediTwin, type CompartmentStatus, type DoseSlot, type LedMode } from '~/composables/useMediTwin'

const {
  state,
  pressSnoozeButton,
  removePillFromCompartment,
  reloadDailyBox
} = useMediTwin()

function cardClass(status: CompartmentStatus) {
  switch (status) {
    case 'DUE':
      return 'border-teal-500 bg-teal-50/40'
    case 'SNOOZED':
      return 'border-amber-400 bg-amber-50/40'
    case 'MISSED':
      return 'border-red-400 bg-red-50/50'
    case 'TAKEN':
    case 'LATE_TAKEN':
      return 'border-emerald-300 bg-emerald-50/30'
    default:
      return 'border-slate-200 bg-slate-50/40'
  }
}

function ledClass(mode: LedMode) {
  switch (mode) {
    case 'SOLID_DUE':
      return 'bg-teal-500 shadow-[0_0_8px_2px_rgba(20,184,166,0.65)]'
    case 'PULSE_SNOOZE':
      return 'bg-amber-500 animate-led-pulse'
    case 'BLINK_MISSED':
      return 'bg-red-500 animate-led-rapid'
    case 'SOLID_TAKEN':
      return 'bg-emerald-500'
    default:
      return 'bg-slate-300'
  }
}

function badgeTextClass(status: CompartmentStatus) {
  switch (status) {
    case 'DUE':
      return 'text-teal-700'
    case 'SNOOZED':
      return 'text-amber-700'
    case 'MISSED':
      return 'text-red-700'
    case 'TAKEN':
    case 'LATE_TAKEN':
      return 'text-emerald-700'
    default:
      return 'text-slate-600'
  }
}

function friendlyStatus(status: CompartmentStatus) {
  const labels: Record<CompartmentStatus, string> = {
    LOADED: 'Ready',
    DUE: 'Due Now',
    SNOOZED: 'Snoozed',
    TAKEN: 'Taken',
    MISSED: 'Missed',
    LATE_TAKEN: 'Taken Late'
  }
  return labels[status]
}

function primaryButtonClass(slotKey: DoseSlot) {
  const comp = state.compartments[slotKey]
  if (comp.status === 'MISSED') {
    return 'bg-red-600 hover:bg-red-700 text-white shadow-sm'
  }
  if (state.activeDueSlot && state.activeDueSlot !== slotKey && comp.pillPresent) {
    return 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
  }
  if (state.activeDueSlot === slotKey) {
    return 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
  }
  return 'bg-slate-900 hover:bg-slate-800 text-white'
}

function formatClock(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
</script>
