# MediTwin — Smart IoT Medication Adherence Box & Digital Twin Dashboard

MediTwin is a smart medication reminder and **Digital Twin** ecosystem built with **Arduino** (UNO / UNO R4 WiFi) and a **Nuxt 3** real-time web dashboard. It provides instant hardware **ONLINE / OFFLINE** detection, instant buzzer & LED controls, twin-to-twin household alerts (**Box 2**), automated low-stock **Pharmacy Twin** reordering, and an interactive **Carer Telegram Bot**.

---

## Project Structure

```text
.
├── README.md                              # This step-by-step setup & run guide
├── MediTwin_Project_Idea_Improved.pdf     # Full 4-page MediTwin system specification
├── arduino/
│   ├── meditwin_uno/
│   │   └── meditwin_uno.ino               # Arduino UNO / UNO R4 WiFi USB firmware (v2.1 Instant)
│   ├── meditwin_wifi/
│   │   └── meditwin_wifi.ino              # Direct Wi-Fi firmware (Arduino UNO R4 WiFi / ESP32)
│   ├── serial_bridge.ps1                  # Instant Windows USB Serial bridge (zero installs!)
│   ├── serial_bridge.py                   # Cross-platform Python USB Serial bridge
│   └── README.md                          # Quick Arduino hardware reference
└── meditwin-dashboard/                    # Nuxt 3 + Tailwind CSS + Nitro API web app
    ├── app.vue                            # Main dashboard layout & guided demo scenarios
    ├── composables/
    │   ├── useMediTwin.ts                 # Digital Twin state machine (Box 1, Box 2, Pharmacy, Bot)
    │   └── useArduinoLink.ts              # Live SSE stream + Web Serial + instant commands
    ├── components/
    │   ├── ArduinoStatusCard.vue          # Live ONLINE/OFFLINE badge, Buzzer & Blink controls
    │   ├── Box1TwinCard.vue               # Morning & Evening 2-compartment pill box UI
    │   ├── TwinNetworkPanel.vue           # Companion Box 2 & Pharmacy Twin cards + live SVG
    │   ├── AdherenceChart.vue             # 7-day adherence matrix + CSV export
    │   ├── SchedulePanel.vue              # Dose times & home prescription refill controls
    │   ├── TelegramBotPanel.vue           # Interactive Carer Telegram Bot simulator
    │   └── ProtocolBusPanel.vue           # Live Arduino Serial / MQTT / ThingsBoard log
    └── server/
        ├── utils/arduinoStore.ts          # Real-time heartbeat state & instant command forwarder
        └── api/arduino/
            ├── heartbeat.post.ts          # Receives heartbeats & events from bridge / Wi-Fi
            ├── status.get.ts              # Returns current hardware status JSON
            ├── stream.get.ts              # Server-Sent Events (SSE) for instant UI updates
            └── command.post.ts            # Dispatches instant commands (CMD:BUZZ, CMD:BLINK, etc.)
```

---

## 1. Prerequisites — What You Need

### Hardware Required
- **Arduino UNO R4 WiFi** *(recommended)* or **Arduino UNO R3**
- **USB data cable** (USB-C for UNO R4 WiFi, or USB-B for UNO R3)
- **Buzzer** (2-pin or 3-pin active/passive module) + jumper wires
- *(Optional, for full pill-box build later)*: 2× TCRT5000 IR sensors, 2× LEDs + 220 Ω resistors, 1× push button

### Software to Install
Install the following on your computer before starting:

1. **Node.js (v20 LTS or v22 LTS)**
   - Download from: https://nodejs.org/
   - Verify in PowerShell / Terminal:
     ```powershell
     node -v
     ```
2. **pnpm (Package Manager)**
   - Install globally once via npm:
     ```powershell
     npm install -g pnpm
     ```
   - Verify:
     ```powershell
     pnpm -v
     ```
3. **Arduino IDE 2.x**
   - Download from: https://www.arduino.cc/en/software
   - Open Arduino IDE → click **Boards Manager** (left sidebar) and install:
     - **Arduino UNO R4 Boards** *(if using Arduino UNO R4 WiFi)*
     - **Arduino AVR Boards** *(if using classic Arduino UNO R3)*
4. **Modern Browser:** Google Chrome or Microsoft Edge (recommended for live dashboard & optional direct Browser USB).
5. *(Optional)* **Python 3** — only needed if you prefer `serial_bridge.py` instead of the built-in Windows `serial_bridge.ps1` bridge.

---

## 2. Step-by-Step Setup & Installation

### Step 1 — Open a Terminal in the Project Folder
Open **PowerShell** (Windows) and navigate to the project directory:

```powershell
cd "E:\freelance\random project"
```

### Step 2 — Install Nuxt Dashboard Dependencies
Install all frontend & server packages inside `meditwin-dashboard`:

```powershell
cd meditwin-dashboard
pnpm install
```

> Wait until `pnpm install` finishes and prints `Types generated in .nuxt.`

### Step 3 — Connect Your Hardware (Buzzer Wiring)
Connect your buzzer to your Arduino using these exact pins:

| Buzzer Pin | Arduino Pin | Notes |
|---|---|---|
| **GND (`-`)** | **`GND`** | Ground |
| **Pin A (`+` / VCC)** | **`13`** | Also flashes onboard LED |
| **Pin B (`S` / I/O)** | **`12`** | Driven at 2.2–2.8 kHz / HIGH |

> Both active and passive 2-pin/3-pin buzzer modules are supported automatically. Both pins are pulled `LOW` when silent.

<details>
<summary><strong>Optional: Full Pill-Box Sensor Wiring (for later)</strong></summary>

Once you wire the rest of the box components, open `arduino/meditwin_uno/meditwin_uno.ino` and change `#define ENABLE_FULL_SENSORS false` to `true`:

| Component | Arduino Pin |
|---|---|
| Morning TCRT5000 IR Sensor (AO) | `A0` |
| Evening TCRT5000 IR Sensor (AO) | `A1` |
| Snooze Push Button (other leg to GND) | `D2` |
| Morning LED (+ 220 Ω resistor to GND) | `D4` |
| Evening LED (+ 220 Ω resistor to GND) | `D5` |
| Buzzer | `GND`, `D12`, `D13` |

</details>

### Step 4 — Upload Firmware to Your Arduino
Plug your Arduino into your PC with a USB cable.

#### Option A — Using Arduino IDE (Easiest)
1. Open **`arduino/meditwin_uno/meditwin_uno.ino`** in **Arduino IDE**.
2. Go to **Tools → Board** and choose **Arduino UNO R4 WiFi** (or **Arduino Uno**).
3. Go to **Tools → Port** and select your Arduino's COM port (for example, `COM8`).
4. Click the **Upload (→)** button and wait for `Done uploading.`
5. **Important:** Close the **Serial Monitor** in Arduino IDE before connecting the dashboard (only one app can hold a COM port at a time).

#### Option B — Using `arduino-cli` in PowerShell (1-Line Command)
Find your COM port first:
```powershell
& "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe" board list
```
Then compile and upload (replace `COM8` with your port if different):
```powershell
& "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe" compile --upload -p COM8 --fqbn arduino:renesas_uno:unor4wifi "E:\freelance\random project\arduino\meditwin_uno"
```
*(For a classic Arduino UNO R3, replace `--fqbn arduino:renesas_uno:unor4wifi` with `--fqbn arduino:avr:uno`.)*

---

## 3. Running the Project (Every Time You Start)

You need **two terminal windows** (one for the web dashboard, one for the instant USB bridge):

### Terminal 1 — Start the MediTwin Web Dashboard
```powershell
cd "E:\freelance\random project\meditwin-dashboard"
pnpm dev --host 0.0.0.0 --port 3000
```
Wait until you see:
```text
➜ Local:   http://0.0.0.0:3000/
➜ Network: http://<YOUR-PC-IP>:3000/
```
Open **http://localhost:3000/** in Chrome or Edge.

### Terminal 2 — Connect the Arduino (Pick ONE Method)

#### Method 1 — Instant Windows USB Bridge *(Recommended — Zero Installs, ~25ms Latency)*
Replace `COM8` with your Arduino's COM port if needed:
```powershell
powershell -ExecutionPolicy Bypass -File "E:\freelance\random project\arduino\serial_bridge.ps1" -PortName COM8
```
You should immediately see:
```text
[BRIDGE] Connected to COM8! Instant relay active.
```
Look at **http://localhost:3000/** — the **Physical Arduino Status** badge turns **ONLINE** instantly!

#### Method 2 — Cross-Platform Python Bridge *(macOS / Linux / Windows)*
Install `pyserial` once, then run:
```powershell
pip install pyserial
python "E:\freelance\random project\arduino\serial_bridge.py"
```

#### Method 3 — Direct Browser USB *(No Bridge Terminal Needed)*
1. Make sure neither Arduino Serial Monitor nor any bridge script is running.
2. Open **http://localhost:3000/** in **Chrome or Edge**.
3. Click **Browser USB** on the **Physical Arduino Status** card and pick your COM port.

#### Method 4 — Cable-Free Wi-Fi Mode *(Arduino UNO R4 WiFi / ESP32)*
1. Find your computer's local Wi-Fi IP address by running `ipconfig` in PowerShell (look for **IPv4 Address**, e.g. `192.168.1.42`).
2. Open **`arduino/meditwin_wifi/meditwin_wifi.ino`** in Arduino IDE.
3. Fill in `WIFI_SSID`, `WIFI_PASSWORD`, and `SERVER_HOST` (your PC's IPv4 address).
4. Upload to your board. As long as Terminal 1 (`pnpm dev --host 0.0.0.0 --port 3000`) is running and Windows Firewall allows port `3000`, the board appears **ONLINE** over Wi-Fi automatically!

---

## 4. Testing Every Feature on the Dashboard

Once **http://localhost:3000/** is open:

1. **Instant Buzzer Test:** Click **Sound Buzzer** for a crisp chime, or **Alarm ON / Stop Buzzer** for a repeating alarm with instant silence.
2. **Instant Online / Offline Test:** Physically unplug your Arduino USB cable — the dashboard flips to **OFFLINE** in under a second. Plug it back in to see it auto-reconnect to **ONLINE**.
3. **Guided Demo Scenarios Bar:**
   - **1. Morning Dose Due** — lights the Morning slot, rings the real Arduino buzzer, and lets you test **Snooze 5m** or **Take Morning Pill** (with 3-second optical debounce).
   - **2. Missed Dose Alert** — triggers **Companion Box (Room 2)** blinking + sends an alert in **Carer & Alerts**.
   - **3. Low Stock Auto-Order** — drops home medicine supply under 5 days, automatically triggers the **Pharmacy Twin** order, and verifies the duplicate-order guard.
   - **4. Cut / Restore Wi-Fi** — tests offline queueing and automatic sync on reconnect.
4. **Carer & Alerts Tab:** Change Morning/Evening dose times (pushes `CMD:SCHED` to the real Arduino) and test Telegram commands (`/status`, `/ack`, `/refill 60`, `/schedule 08:30 20:30`).
5. **Under the Hood Tab:** View the live 4-layer IoT topology SVG, raw sensor readings, duplicate-order guard counter, and live Serial / MQTT message log.

---

## 5. Production Build (Optional)

To compile and run the optimized production bundle instead of dev mode:

```powershell
cd "E:\freelance\random project\meditwin-dashboard"
pnpm build
node .output/server/index.mjs
```

---

## 6. Troubleshooting

| Issue | Fix |
|---|---|
| **`Access to port COMx is denied`** | Close Arduino IDE's **Serial Monitor** or stop any other running bridge script using that COM port. |
| **Dashboard stays `OFFLINE`** | Verify the correct COM port in **Device Manager → Ports (COM & LPT)** and pass `-PortName COMx` to `serial_bridge.ps1`. |
| **Buzzer makes no sound** | Confirm wires are firmly seated in `GND`, `12`, and `13`, and that `meditwin_uno.ino` (`v2.1`) was uploaded successfully. |
| **`pnpm` is not recognized** | Restart PowerShell after running `npm install -g pnpm`, or run `corepack enable`. |
| **Wi-Fi board can't reach PC** | Ensure Nuxt was started with `--host 0.0.0.0` and allow TCP port `3000` in Windows Defender Firewall on private networks. |

---

## 7. Git Quick Reference

```powershell
# Check modified files
git status

# Stage & commit your changes
git add .
git commit -m "Describe your change"

# Connect to GitHub and push (replace with your repo URL)
git remote add origin https://github.com/<your-username>/meditwin.git
git push -u origin main
```
