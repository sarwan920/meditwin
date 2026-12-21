<template>
  <section class="bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col h-[500px] overflow-hidden">
    <!-- Clean Header -->
    <div class="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
      <div class="flex items-center gap-2.5">
        <div class="w-8 h-8 rounded-full bg-sky-500 flex items-center justify-center">
          <Send class="w-4 h-4 text-white" />
        </div>
        <div>
          <div class="text-sm font-bold leading-none">Carer Telegram Bot</div>
          <div class="text-[11px] text-sky-300 mt-0.5">Instant alerts &amp; quick remote commands</div>
        </div>
      </div>
    </div>

    <!-- Chat Feed -->
    <div ref="scrollBox" class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
      <div
        v-for="msg in state.telegramMessages"
        :key="msg.id"
        class="flex"
        :class="msg.sender === 'CARER' ? 'justify-end' : 'justify-start'"
      >
        <div
          class="max-w-[88%] rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-sm border whitespace-pre-line"
          :class="bubbleClass(msg)"
        >
          <div>{{ msg.text }}</div>
          <div class="text-[10px] mt-1 opacity-65 text-right">{{ msg.timestamp }}</div>
        </div>
      </div>
    </div>

    <!-- One-Click Helper Commands -->
    <div class="px-3.5 py-2.5 border-t border-slate-200 bg-white flex flex-wrap gap-1.5">
      <button
        v-for="chip in quickCommands"
        :key="chip.cmd"
        type="button"
        @click="sendTelegramCommand(chip.cmd)"
        class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 border border-slate-200 transition-colors"
      >
        {{ chip.label }}
      </button>
    </div>

    <!-- Input -->
    <form @submit.prevent="submitInput" class="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
      <input
        v-model="draft"
        type="text"
        placeholder="Type a command like /status or /refill 60..."
        class="flex-1 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-sky-500"
      />
      <button
        type="submit"
        class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5"
      >
        <Send class="w-3.5 h-3.5" />
        Send
      </button>
    </form>
  </section>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { Send } from 'lucide-vue-next'
import { useMediTwin, type TelegramMessage } from '~/composables/useMediTwin'

const { state, sendTelegramCommand } = useMediTwin()
const draft = ref('')
const scrollBox = ref<HTMLElement | null>(null)

const quickCommands = [
  { label: 'Check Status (/status)', cmd: '/status' },
  { label: 'Clear Box 2 (/ack)', cmd: '/ack' },
  { label: 'Refill 60 Doses (/refill 60)', cmd: '/refill 60' },
  { label: 'Set 08:30 / 20:30', cmd: '/schedule 08:30 20:30' }
]

function submitInput() {
  if (!draft.value.trim()) return
  sendTelegramCommand(draft.value)
  draft.value = ''
}

function bubbleClass(msg: TelegramMessage) {
  if (msg.sender === 'CARER') {
    return 'bg-sky-600 text-white border-sky-700'
  }
  switch (msg.severity) {
    case 'danger':
      return 'bg-red-50 text-red-950 border-red-200'
    case 'warning':
      return 'bg-amber-50 text-amber-950 border-amber-200'
    case 'success':
      return 'bg-emerald-50 text-emerald-950 border-emerald-200'
    default:
      return 'bg-white text-slate-800 border-slate-200'
  }
}

watch(
  () => state.telegramMessages.length,
  async () => {
    await nextTick()
    if (scrollBox.value) {
      scrollBox.value.scrollTop = scrollBox.value.scrollHeight
    }
  }
)
</script>
