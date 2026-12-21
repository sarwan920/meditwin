<template>
  <section
    class="rounded-2xl border-2 bg-white shadow-sm transition-all overflow-hidden"
    :class="arduino.online ? 'border-emerald-300' : 'border-slate-200/90'"
  >
    <!-- Main Compact Row -->
    <div class="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div class="flex items-start gap-3.5">
        <!-- Live Hardware Status Indicator -->
        <div
          class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border"
          :class="
            arduino.online
              ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
              : 'bg-slate-100 border-slate-200 text-slate-400'
          "
        >
          <Cpu class="w-5 h-5" />
        </div>

        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-sm sm:text-base font-extrabold text-slate-900">
              Physical Arduino Status
            </h2>
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border"
              :class="
                arduino.online
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              "
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="arduino.online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'"
              />
              {{ arduino.online ? 'ONLINE' : 'OFFLINE' }}
            </span>
            <span
              v-if="arduino.online"
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200"
            >
              {{ connectionLabel }} · Instant
            </span>
          </div>

          <p class="text-xs text-slate-500 mt-1">
            <template v-if="arduino.online">
              <strong>{{ arduino.board }}</strong> ({{ arduino.portOrIp }}) ·
              Uptime <strong>{{ formattedUptime }}</strong> ·
              Buzzer pins <strong>GND / 12 / 13</strong>
              <span v-if="arduino.rssi !== null"> · Wi-Fi {{ arduino.rssi }} dBm</span>
            </template>
            <template v-else>
              Arduino is currently disconnected. Plug in USB cable to reconnect instantly.
            </template>
          </p>

          <p v-if="arduino.error" class="text-xs text-red-600 font-medium mt-1">
            {{ arduino.error }}
          </p>
        </div>
      </div>

      <!-- Instant Hardware Action Buttons -->
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <!-- Instant Buzzer Beep Button -->
        <button
          type="button"
          :disabled="!arduino.online"
          @click="soundBuzzerOnce"
          class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed bg-teal-600 hover:bg-teal-700 active:scale-95 text-white"
        >
          <Volume2 class="w-4 h-4" />
          Sound Buzzer
        </button>

        <!-- Continuous Alarm ON / Stop Button -->
        <button
          type="button"
          :disabled="!arduino.online"
          @click="toggleBuzzerAlarm"
          class="px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          :class="
            arduino.buzzerOn
              ? 'bg-red-600 hover:bg-red-700 text-white border-red-700 animate-pulse'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
          "
        >
          <VolumeX v-if="arduino.buzzerOn" class="w-4 h-4" />
          <BellRing v-else class="w-4 h-4" />
          {{ arduino.buzzerOn ? 'Stop Buzzer' : 'Alarm ON' }}
        </button>

        <!-- Blink LED Test -->
        <button
          type="button"
          :disabled="!arduino.online"
          @click="sendCommand('CMD:BLINK')"
          class="px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
        >
          <Zap class="w-3.5 h-3.5" />
          Blink LED
        </button>

        <!-- Direct Browser USB Toggle (only shown if offline or already using Web Serial) -->
        <button
          v-if="!arduino.online && !arduino.usbConnected"
          type="button"
          :disabled="arduino.connecting"
          @click="connectUsb"
          class="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors flex items-center gap-1.5"
        >
          <Usb class="w-3.5 h-3.5" />
          {{ arduino.connecting ? 'Connecting…' : 'Browser USB' }}
        </button>

        <button
          v-else-if="arduino.usbConnected"
          type="button"
          @click="disconnectUsb"
          class="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors flex items-center gap-1.5"
        >
          <Unplug class="w-3.5 h-3.5" />
          Disconnect
        </button>

        <button
          type="button"
          @click="showGuide = !showGuide"
          class="px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1"
        >
          <HelpCircle class="w-3.5 h-3.5" />
          {{ showGuide ? 'Hide' : 'Help' }}
        </button>
      </div>
    </div>

    <!-- Collapsible Setup Guide -->
    <div
      v-if="showGuide"
      class="border-t border-slate-200 bg-slate-50/80 px-5 py-4 text-xs text-slate-700 space-y-2"
    >
      <div class="font-bold text-slate-900">Buzzer &amp; Instant Live Connection Setup</div>
      <ul class="list-disc ml-5 space-y-1 text-slate-600">
        <li><strong>Buzzer wiring:</strong> Connect your buzzer to <strong>GND</strong>, <strong>Pin 12</strong>, and <strong>Pin 13</strong> (both active and passive 2-pin/3-pin modules are supported).</li>
        <li><strong>Instant commands:</strong> Clicking <strong>Sound Buzzer</strong>, <strong>Alarm ON</strong>, or <strong>Stop Buzzer</strong> delivers straight to COM8 in &lt;25ms.</li>
        <li><strong>Instant Online / Offline:</strong> Unplugging USB pushes an immediate disconnect over Server-Sent Events (SSE) so the badge flips in under half a second.</li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Cpu, Usb, Unplug, Zap, HelpCircle, Volume2, VolumeX, BellRing } from 'lucide-vue-next'
import { useArduinoLink } from '~/composables/useArduinoLink'

const {
  arduino,
  connectionLabel,
  formattedUptime,
  connectUsb,
  disconnectUsb,
  sendCommand,
  soundBuzzerOnce,
  toggleBuzzerAlarm
} = useArduinoLink()

const showGuide = ref(false)
</script>
