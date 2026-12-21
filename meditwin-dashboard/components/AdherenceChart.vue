<template>
  <section class="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div>
        <h2 class="text-base font-extrabold text-slate-900">This Week's Adherence</h2>
        <p class="text-xs text-slate-500">Morning &amp; evening check-in history (Mon – Sun)</p>
      </div>
      <div class="flex items-center gap-3">
        <div class="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
          {{ weeklyAdherencePct }}% Taken
        </div>
        <button
          type="button"
          @click="exportCsv"
          class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center gap-1.5"
        >
          <Download class="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>
    </div>

    <div class="grid grid-cols-7 gap-2">
      <div
        v-for="day in state.weeklyHistory"
        :key="day.day"
        class="rounded-xl border p-2.5 text-center transition-all"
        :class="day.isToday ? 'border-teal-400 bg-teal-50/40' : 'border-slate-200/80 bg-slate-50/50'"
      >
        <div class="text-xs font-bold text-slate-800">{{ day.day }}</div>
        <div class="text-[10px] text-slate-400 mb-2">{{ day.isToday ? 'Today' : day.dateLabel }}</div>

        <div class="space-y-1.5">
          <div
            class="rounded-lg py-1 text-[11px] font-bold border"
            :class="pillClass(day.am)"
            :title="`Morning: ${day.am}`"
          >
            AM {{ symbol(day.am) }}
          </div>
          <div
            class="rounded-lg py-1 text-[11px] font-bold border"
            :class="pillClass(day.pm)"
            :title="`Evening: ${day.pm}`"
          >
            PM {{ symbol(day.pm) }}
          </div>
        </div>
      </div>
    </div>

    <div class="mt-3.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
      <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Taken</span>
      <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-amber-400" /> Taken Late</span>
      <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-red-500" /> Missed</span>
      <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-teal-500" /> Due Now</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Download } from 'lucide-vue-next'
import { useMediTwin, type DayAdherence } from '~/composables/useMediTwin'

const { state, weeklyAdherencePct } = useMediTwin()

function pillClass(val: DayAdherence['am']) {
  switch (val) {
    case 'TAKEN':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'LATE_TAKEN':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'MISSED':
      return 'bg-red-50 text-red-700 border-red-200'
    case 'DUE':
      return 'bg-teal-600 text-white border-teal-700'
    default:
      return 'bg-white text-slate-400 border-slate-200'
  }
}

function symbol(val: DayAdherence['am']) {
  switch (val) {
    case 'TAKEN':
      return '✓'
    case 'LATE_TAKEN':
      return '⏱'
    case 'MISSED':
      return '✕'
    case 'DUE':
      return '●'
    default:
      return '·'
  }
}

function exportCsv() {
  const rows = [
    ['Day', 'Date', 'Morning_AM', 'Evening_PM'],
    ...state.weeklyHistory.map((d) => [d.day, d.dateLabel, d.am, d.pm])
  ]
  const csv = rows.map((r) => r.join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'meditwin-adherence-report.csv'
  a.click()
  URL.revokeObjectURL(url)
}
</script>
