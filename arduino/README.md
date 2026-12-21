# MediTwin — Arduino Setup & Live Connection Guide

You have **3 ways** to show live **Arduino ONLINE / OFFLINE** status on the MediTwin web dashboard (`http://localhost:3000/`). Pick the one that matches your board:

---

## Option 1 — Classic Arduino UNO (Fastest: Direct USB in Chrome/Edge, Zero Installs!)

1. Open `arduino/meditwin_uno/meditwin_uno.ino` in **Arduino IDE**.
2. Select **Tools → Board → Arduino UNO** and your **COM port**, then click **Upload**.
3. **Close Arduino Serial Monitor** (only one app can use the COM port at a time).
4. Open **http://localhost:3000/** in **Google Chrome or Microsoft Edge**.
5. Click **"Connect Arduino (USB)"** and select your Arduino COM port.
6. The dashboard immediately flips to **Arduino: ONLINE**! Click **"Blink LED"** to watch the built-in pin-13 LED on your Arduino flash, or unplug USB to watch it switch to **OFFLINE**.

---

## Option 2 — Classic Arduino UNO via Python Bridge (Works Across All Tabs/Devices)

1. Upload `arduino/meditwin_uno/meditwin_uno.ino` to your Arduino UNO (same sketch as Option 1).
2. Install `pyserial` once:
   ```powershell
   pip install pyserial
   ```
3. Run the bridge:
   ```powershell
   python "e:\freelance\random project\arduino\serial_bridge.py"
   ```
4. The bridge auto-detects your Arduino COM port and sends live heartbeats to `http://localhost:3000/api/arduino/heartbeat`.

---

## Option 3 — Wi-Fi Board (Arduino UNO R4 WiFi or ESP32)

1. Open `arduino/meditwin_wifi/meditwin_wifi.ino` in **Arduino IDE**.
2. Set `WIFI_SSID`, `WIFI_PASSWORD`, and `SERVER_HOST` (run `ipconfig` in PowerShell to get your computer's IPv4 address).
3. Upload to your board. It will POST a heartbeat every 3 seconds over Wi-Fi to your dashboard.

---

## Pinout (When Ready to Wire Sensors)

In `meditwin_uno.ino`, change `#define ENABLE_FULL_SENSORS false` to `true`:

| Arduino Pin | Component |
|---|---|
| `A0` | Morning TCRT5000 IR sensor (AO) |
| `A1` | Evening TCRT5000 IR sensor (AO) |
| `D2` | Snooze push button (other pin to GND) |
| `D4` | Morning LED (+ 220 Ω resistor) |
| `D5` | Evening LED (+ 220 Ω resistor) |
| `D6` | Piezo Buzzer |
| `D13` | Built-in status & blink-test LED |
