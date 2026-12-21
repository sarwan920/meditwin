<template>
  <section class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col">
    <!-- Header + Filters -->
    <div class="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-extrabold text-slate-900">
          Live Device &amp; MQTT Message Log
        </h2>
        <p class="text-xs text-slate-500">
          Real-time Serial events (Arduino UNO), Mosquitto MQTT topics, and ThingsBoard updates.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="f in filters"
          :key="f.id"
          type="button"
          @click="activeFilter = f.id"
          class="px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors border"
          :class="
            activeFilter === f.id
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
          "
        >
          {{ f.label }}
        </button>
      </div>
    </div>

    <!-- Offline Queue Banner when Internet is Down -->
    <div
      v-if="state.offlineQueue.length > 0"
      class="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
    >
      <div class="flex items-center gap-2">
        <HardDrive class="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          <strong>Python Bridge Offline Queue:</strong>
          {{ state.offlineQueue.length }} event(s) waiting to sync:
          <code class="ml-1 font-mono bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">
            {{ state.offlineQueue.map((q) => q.serialEvent).join(', ') }}
          </code>
        </span>
      </div>
      <button
        type="button"
        @click="toggleInternetConnectivity"
        class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
      >
        Reconnect &amp; Sync
      </button>
    </div>

    <!-- Log Stream -->
    <div class="bg-slate-950 text-slate-200 font-mono text-xs divide-y divide-slate-800/80 max-h-[380px] overflow-y-auto">
      <div
        v-for="item in filteredMessages"
        :key="item.id"
        class="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 hover:bg-slate-900/70 transition-colors"
      >
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-[11px] text-slate-500">{{ item.timestamp }}</span>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded uppercase" :class="channelBadge(item.channel)">
            {{ item.channel.replace('_', '→') }}
          </span>
          <span v-if="item.queued" class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
            QUEUED
          </span>
        </div>

        <div class="font-semibold text-teal-300 shrink-0">{{ item.topicOrCmd }}</div>
        <div class="text-slate-400 truncate sm:ml-auto">{{ item.payload }}</div>
      </div>

      <div v-if="filteredMessages.length === 0" class="p-8 text-center text-slate-500">
        No events in this filter yet. Try a scenario in the bar above!
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { HardDrive } from 'lucide-vue-next'
import { useMediTwin, type BusChannel } from '~/composables/useMediTwin'

const { state, toggleInternetConnectivity } = useMediTwin()

const activeFilter = ref<'ALL' | BusChannel>('ALL')

const filters: Array<{ id: 'ALL' | BusChannel; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'SERIAL', label: 'Arduino Serial' },
  { id: 'MQTT', label: 'MQTT' },
  { id: 'TWIN_TO_TWIN', label: 'Twin → Twin' },
  { id: 'CLOUD', label: 'ThingsBoard' }
]

const filteredMessages = computed(() => {
  if (activeFilter.value === 'ALL') return state.busMessages
  return state.busMessages.filter((m) => m.channel === activeFilter.value)
})

function channelBadge(channel: BusChannel) {
  switch (channel) {
    case 'SERIAL':
      return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
    case 'MQTT':
      return 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
    case 'TWIN_TO_TWIN':
      return 'bg-blue-500/25 text-blue-300 border border-blue-400/40'
    case 'CLOUD':
      return 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
  }
}
</script>
