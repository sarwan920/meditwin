<template>
  <div class="min-h-screen bg-[#F6F8FB] text-slate-900 flex flex-col">
    <!-- Clean Top Navigation Bar -->
    <header class="bg-white/95 backdrop-blur border-b border-slate-200/90 sticky top-0 z-30">
      <div class="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <!-- Brand -->
        <div class="flex items-center gap-2.5 shrink-0">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center shadow-sm">
            <Pill class="w-5 h-5 text-white" />
          </div>
          <div>
            <div class="text-base font-extrabold tracking-tight leading-none">
              Medi<span class="text-teal-600">Twin</span>
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5 hidden sm:block">{{ state.patientName }}</div>
          </div>
        </div>

        <!-- 3 Simple Navigation Tabs -->
        <nav class="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            @click="activeTab = tab.id"
            class="px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5"
            :class="
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            "
          >
            <component :is="tab.icon" class="w-3.5 h-3.5 hidden sm:block" />
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.dot"
              class="w-2 h-2 rounded-full"
              :class="tab.dot"
            />
          </button>
        </nav>

        <!-- Live Physical Arduino Status Pill -->
        <button
          type="button"
          @click="activeTab = 'today'"
          class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors"
          :class="
            arduino.online
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
          "
          title="Live physical Arduino connection status"
        >
          <span
            class="w-2 h-2 rounded-full"
            :class="arduino.online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'"
          />
          <span>Arduino: {{ arduino.online ? 'Online' : 'Offline' }}</span>
        </button>
      </div>
    </header>

    <!-- Main Centered Content -->
    <main class="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
      <!-- Plain-English Status Banner (Always tells you what's happening right now) -->
      <section
        class="rounded-2xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
        :class="bannerClass(headlineStatus.tone)"
      >
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5" :class="bannerIconBg(headlineStatus.tone)">
            <AlertCircle v-if="headlineStatus.tone === 'red'" class="w-5 h-5" />
            <WifiOff v-else-if="!state.internetOnline" class="w-5 h-5" />
            <Clock v-else-if="headlineStatus.tone === 'teal' || headlineStatus.tone === 'amber'" class="w-5 h-5" />
            <PackageCheck v-else-if="headlineStatus.tone === 'blue'" class="w-5 h-5" />
            <CheckCircle2 v-else class="w-5 h-5" />
          </div>
          <div>
            <h1 class="text-base font-bold leading-snug">{{ headlineStatus.title }}</h1>
            <p class="text-xs sm:text-sm opacity-85 mt-0.5">{{ headlineStatus.subtitle }}</p>
          </div>
        </div>

        <button
          v-if="!state.internetOnline"
          type="button"
          @click="toggleInternetConnectivity"
          class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-colors"
        >
          Reconnect Wi-Fi
        </button>
        <button
          v-else-if="state.box2.alertActive"
          type="button"
          @click="acknowledgeBox2('Top Banner Button')"
          class="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 transition-colors"
        >
          Stop Box 2 Blinking
        </button>
      </section>

      <!-- Clearly Separated Guided Demo Bar (Never mixed with real carer controls!) -->
      <section class="rounded-2xl border border-dashed border-slate-300 bg-white/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs font-bold text-slate-600">
          <Sparkles class="w-4 h-4 text-teal-600" />
          <span>Try a Demo Scenario:</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="triggerMorningDoseWithHardware"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors"
          >
            1. Morning Dose Due
          </button>
          <button
            type="button"
            @click="simulateMissedQuick"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition-colors"
          >
            2. Missed Dose Alert
          </button>
          <button
            type="button"
            @click="runLowStockDemo"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition-colors"
          >
            3. Low Stock Auto-Order
          </button>
          <button
            type="button"
            @click="toggleInternetConnectivity"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors"
          >
            4. {{ state.internetOnline ? 'Cut Wi-Fi' : 'Restore Wi-Fi' }}
          </button>
          <button
            type="button"
            @click="resetDemo"
            class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors flex items-center gap-1"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </section>

      <!-- Subtle Toast Feedback -->
      <Transition name="fade">
        <div
          v-if="state.toast"
          class="rounded-xl px-4 py-2.5 border text-xs flex items-center justify-between gap-3 bg-white shadow-sm"
          :class="toastBorder(state.toast.type)"
        >
          <div>
            <strong class="font-bold text-slate-900">{{ state.toast.title }}</strong>
            <span class="text-slate-600 ml-1.5">{{ state.toast.detail }}</span>
          </div>
          <button type="button" @click="state.toast = null" class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
        </div>
      </Transition>

      <!-- TAB 1: TODAY'S BOX (Simple, calm, immediately understandable) -->
      <template v-if="activeTab === 'today'">
        <ArduinoStatusCard />
        <Box1TwinCard />
        <TwinNetworkPanel :technical="false" />
        <AdherenceChart />
      </template>

      <!-- TAB 2: CARER & ALERTS (Telegram Bot + Easy Schedule) -->
      <template v-else-if="activeTab === 'carer'">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div class="lg:col-span-5">
            <SchedulePanel />
          </div>
          <div class="lg:col-span-7">
            <TelegramBotPanel />
          </div>
        </div>
      </template>

      <!-- TAB 3: UNDER THE HOOD (Optional IoT Architecture & Live Serial/MQTT Logs) -->
      <template v-else-if="activeTab === 'tech'">
        <ArduinoStatusCard />
        <TwinNetworkPanel :technical="true" />
        <ProtocolBusPanel />
      </template>
    </main>

    <!-- Quiet Footer -->
    <footer class="max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 text-center text-xs text-slate-400">
      MediTwin Smart Pill Box · Digital Twin Dashboard
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Pill,
  Home,
  MessageSquare,
  Cpu,
  WifiOff,
  Sparkles,
  RotateCcw,
  AlertCircle,
  Clock,
  PackageCheck,
  CheckCircle2
} from 'lucide-vue-next'
import { useMediTwin } from '~/composables/useMediTwin'
import { useArduinoLink } from '~/composables/useArduinoLink'

const { arduino, soundBuzzerOnce } = useArduinoLink()
const {
  state,
  headlineStatus,
  triggerDoseDue,
  triggerMissedDose,
  acknowledgeBox2,
  toggleInternetConnectivity,
  runLowStockDemo,
  resetDemo
} = useMediTwin()

const activeTab = ref<'today' | 'carer' | 'tech'>('today')

const tabs = computed(() => [
  {
    id: 'today' as const,
    label: "Today's Box",
    icon: Home,
    dot: state.box2.alertActive ? 'bg-red-500 animate-pulse' : state.activeDueSlot ? 'bg-teal-500' : ''
  },
  {
    id: 'carer' as const,
    label: 'Carer & Alerts',
    icon: MessageSquare,
    dot: state.telegramMessages.length > 1 ? 'bg-sky-500' : ''
  },
  {
    id: 'tech' as const,
    label: 'Under the Hood',
    icon: Cpu,
    dot: state.offlineQueue.length > 0 ? 'bg-amber-500' : ''
  }
])

function triggerMorningDoseWithHardware() {
  triggerDoseDue('AM')
  if (arduino.online) {
    soundBuzzerOnce()
  }
}

function simulateMissedQuick() {
  const slot = state.activeDueSlot || 'AM'
  if (!state.compartments[slot].pillPresent) {
    state.compartments[slot].pillPresent = true
    state.compartments[slot].irRawValue = 755
  }
  triggerMissedDose(slot)
}

function bannerClass(tone: 'neutral' | 'teal' | 'blue' | 'amber' | 'red') {
  switch (tone) {
    case 'red':
      return 'bg-red-50 border-red-200 text-red-950'
    case 'amber':
      return 'bg-amber-50 border-amber-200 text-amber-950'
    case 'teal':
      return 'bg-teal-50 border-teal-200 text-teal-950'
    case 'blue':
      return 'bg-blue-50 border-blue-200 text-blue-950'
    default:
      return 'bg-white border-slate-200 text-slate-900'
  }
}

function bannerIconBg(tone: 'neutral' | 'teal' | 'blue' | 'amber' | 'red') {
  switch (tone) {
    case 'red':
      return 'bg-red-100 text-red-600'
    case 'amber':
      return 'bg-amber-100 text-amber-700'
    case 'teal':
      return 'bg-teal-100 text-teal-700'
    case 'blue':
      return 'bg-blue-100 text-blue-700'
    default:
      return 'bg-emerald-50 text-emerald-600'
  }
}

function toastBorder(type: 'teal' | 'blue' | 'amber' | 'red') {
  switch (type) {
    case 'blue':
      return 'border-l-4 border-l-blue-500 border-slate-200'
    case 'amber':
      return 'border-l-4 border-l-amber-500 border-slate-200'
    case 'red':
      return 'border-l-4 border-l-red-500 border-slate-200'
    default:
      return 'border-l-4 border-l-teal-500 border-slate-200'
  }
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
