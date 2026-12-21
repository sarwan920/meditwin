/*
 * MediTwin — Arduino UNO / UNO R4 WiFi Firmware (v2.1 Instant)
 * ------------------------------------------------------------
 * Fast 115200 baud serial + 500ms heartbeats + instant buzzer control
 * for a buzzer wired to GND, Pin 12, and Pin 13.
 *
 * Buzzer Wiring Supported (GND + Pin 12 + Pin 13):
 *   - 3-pin active or passive buzzer module (GND + VCC + SIG on 12/13 in either order)
 *   - 2-pin active or passive piezo buzzer on Pin 12 + GND or Pin 13 + GND
 *   - Both Pin 12 and Pin 13 are driven LOW when silent (0V = guaranteed off).
 */

#define ENABLE_FULL_SENSORS false  // Set to true once TCRT5000 IR sensors & push button are wired

#if defined(ARDUINO_UNOR4_WIFI)
  #define MEDITWIN_BOARD_NAME "Arduino UNO R4 WiFi"
#elif defined(ARDUINO_UNOR4_MINIMA)
  #define MEDITWIN_BOARD_NAME "Arduino UNO R4 Minima"
#else
  #define MEDITWIN_BOARD_NAME "Arduino UNO"
#endif

const int PIN_IR_AM   = A0;
const int PIN_IR_PM   = A1;
const int PIN_BTN     = 2;
const int PIN_LED_AM  = 4;
const int PIN_LED_PM  = 5;
const int PIN_BUZZ_12 = 12;
const int PIN_BUZZ_13 = 13; // Also LED_BUILTIN on Arduino UNO / R4 WiFi

const int IR_PILL_THRESHOLD = 400;
const unsigned long DEBOUNCE_EMPTY_MS     = 3000UL;
const unsigned long HEARTBEAT_INTERVAL_MS = 500UL;  // Fast 0.5s heartbeat for snappy online/offline

String amSchedule = "08:00";
String pmSchedule = "20:00";
String activeDueSlot = "";
String ledState = "IDLE";

bool alarmActive = false;
bool beepPulseActive = false;
unsigned long beepStartMs = 0;
unsigned long lastAlarmTickMs = 0;
int alarmStep = 0;

unsigned long lastHeartbeatMs = 0;
unsigned long emptyStartAmMs = 0;
unsigned long emptyStartPmMs = 0;
bool amTakenSent = false;
bool pmTakenSent = false;
bool lastBtnState = HIGH;

String serialBuffer = "";

// Guaranteed silence across GND, 12, and 13
void silenceBuzzer() {
  noTone(PIN_BUZZ_12);
  noTone(PIN_BUZZ_13);
  digitalWrite(PIN_BUZZ_12, LOW);
  digitalWrite(PIN_BUZZ_13, LOW);
}

// Drive sound compatible with BOTH active & passive buzzers on (GND, 12, 13)
// phase 0: pin 13 HIGH (power) + tone/pulse on pin 12
// phase 1: pin 12 HIGH (power) + tone/pulse on pin 13
// phase 2: both HIGH (loud active-high drive on either pin)
void playBuzzerPhase(int phase, unsigned int freqHz) {
  noTone(PIN_BUZZ_12);
  noTone(PIN_BUZZ_13);
  if (phase == 0) {
    digitalWrite(PIN_BUZZ_13, HIGH);
    tone(PIN_BUZZ_12, freqHz);
  } else if (phase == 1) {
    digitalWrite(PIN_BUZZ_12, HIGH);
    tone(PIN_BUZZ_13, freqHz);
  } else {
    digitalWrite(PIN_BUZZ_12, HIGH);
    digitalWrite(PIN_BUZZ_13, HIGH);
  }
}

void triggerInstantBeep() {
  alarmActive = false;
  beepPulseActive = true;
  beepStartMs = millis();
  ledState = "BUZZING";
  // Start sound IMMEDIATELY before sending serial ACK
  playBuzzerPhase(0, 2400);
}

void updateBuzzerNonBlocking() {
  unsigned long now = millis();

  // Short crisp 480ms chime that works for every (GND, 12, 13) buzzer type
  if (beepPulseActive) {
    unsigned long elapsed = now - beepStartMs;
    if (elapsed < 150) {
      // Phase 0 already active (pin 13 HIGH, pin 12 2400Hz)
    } else if (elapsed < 300) {
      playBuzzerPhase(1, 2800); // pin 12 HIGH, pin 13 2800Hz
    } else if (elapsed < 440) {
      playBuzzerPhase(2, 2400); // solid HIGH on 12 & 13 for active buzzers
    } else {
      silenceBuzzer();
      beepPulseActive = false;
      ledState = "IDLE";
    }
    return;
  }

  // Continuous repeating alarm mode (CMD:BUZZ:ON -> stops instantly on CMD:BUZZ:OFF)
  if (alarmActive) {
    if (now - lastAlarmTickMs >= 160) {
      lastAlarmTickMs = now;
      alarmStep = (alarmStep + 1) % 4;
      if (alarmStep == 0) {
        playBuzzerPhase(0, 2200);
      } else if (alarmStep == 1) {
        playBuzzerPhase(1, 2700);
      } else if (alarmStep == 2) {
        playBuzzerPhase(2, 2200);
      } else {
        silenceBuzzer();
      }
    }
  }
}

void blinkLedOnly(int times, int delayMs) {
  silenceBuzzer();
  for (int i = 0; i < times; i++) {
    digitalWrite(PIN_BUZZ_13, HIGH);
    delay(delayMs);
    digitalWrite(PIN_BUZZ_13, LOW);
    delay(delayMs);
  }
}

void sendHeartbeat() {
  int amIr = ENABLE_FULL_SENSORS ? analogRead(PIN_IR_AM) : 742;
  int pmIr = ENABLE_FULL_SENSORS ? analogRead(PIN_IR_PM) : 768;
  int amPill = (amIr >= IR_PILL_THRESHOLD) ? 1 : 0;
  int pmPill = (pmIr >= IR_PILL_THRESHOLD) ? 1 : 0;
  unsigned long uptimeSec = millis() / 1000UL;

  Serial.print("HB:uptime=");
  Serial.print(uptimeSec);
  Serial.print(",amIr=");
  Serial.print(amIr);
  Serial.print(",pmIr=");
  Serial.print(pmIr);
  Serial.print(",amPill=");
  Serial.print(amPill);
  Serial.print(",pmPill=");
  Serial.print(pmPill);
  Serial.print(",buzz=");
  Serial.print((alarmActive || beepPulseActive) ? 1 : 0);
  Serial.print(",led=");
  Serial.print(ledState);
  Serial.println(",board=" MEDITWIN_BOARD_NAME ",fw=2.1.0");
}

void handleCommand(String cmd) {
  cmd.trim();
  if (cmd.length() == 0) return;

  if (cmd == "CMD:BUZZ") {
    triggerInstantBeep();
    Serial.println("ACK:BUZZ");
    sendHeartbeat();
  } else if (cmd == "CMD:BUZZ:ON") {
    beepPulseActive = false;
    alarmActive = true;
    alarmStep = -1;
    lastAlarmTickMs = 0;
    ledState = "ALARM_ON";
    playBuzzerPhase(0, 2400);
    Serial.println("ACK:BUZZ:ON");
    sendHeartbeat();
  } else if (cmd == "CMD:BUZZ:OFF") {
    alarmActive = false;
    beepPulseActive = false;
    silenceBuzzer();
    ledState = "IDLE";
    Serial.println("ACK:BUZZ:OFF");
    sendHeartbeat();
  } else if (cmd == "CMD:PING") {
    Serial.print("PONG:");
    Serial.println(millis() / 1000UL);
    sendHeartbeat();
  } else if (cmd == "CMD:BLINK") {
    alarmActive = false;
    beepPulseActive = false;
    ledState = "BLINK_TEST";
    blinkLedOnly(3, 100);
    ledState = "IDLE";
    Serial.println("ACK:BLINK");
    sendHeartbeat();
  } else if (cmd.startsWith("CMD:SCHED:")) {
    String times = cmd.substring(10);
    int commaIdx = times.indexOf(',');
    if (commaIdx > 0) {
      amSchedule = times.substring(0, commaIdx);
      pmSchedule = times.substring(commaIdx + 1);
      Serial.print("ACK:SCHED:");
      Serial.print(amSchedule);
      Serial.print(",");
      Serial.println(pmSchedule);
      triggerInstantBeep();
    }
  } else if (cmd.startsWith("CMD:TIME:")) {
    Serial.println("ACK:TIME");
  } else if (cmd == "CMD:DUE:AM" || cmd == "CMD:DUE:PM") {
    activeDueSlot = cmd.substring(8);
    amTakenSent = false;
    pmTakenSent = false;
    ledState = "DUE_" + activeDueSlot;
    if (ENABLE_FULL_SENSORS) {
      digitalWrite(PIN_LED_AM, activeDueSlot == "AM" ? HIGH : LOW);
      digitalWrite(PIN_LED_PM, activeDueSlot == "PM" ? HIGH : LOW);
    }
    triggerInstantBeep();
    Serial.print("EVT:DUE:");
    Serial.println(activeDueSlot);
    sendHeartbeat();
  }
}

void pollSensors() {
  if (!ENABLE_FULL_SENSORS) return;

  bool btn = digitalRead(PIN_BTN);
  if (lastBtnState == HIGH && btn == LOW) {
    delay(35);
    if (digitalRead(PIN_BTN) == LOW) {
      alarmActive = false;
      beepPulseActive = false;
      silenceBuzzer();
      if (activeDueSlot.length() > 0) {
        ledState = "SNOOZED";
        Serial.print("EVT:SNOOZE:");
        Serial.println(activeDueSlot);
      } else {
        Serial.println("EVT:ACK:BTN");
      }
      sendHeartbeat();
    }
  }
  lastBtnState = btn;

  int amIr = analogRead(PIN_IR_AM);
  if (amIr < IR_PILL_THRESHOLD) {
    if (emptyStartAmMs == 0) emptyStartAmMs = millis();
    if (!amTakenSent && (millis() - emptyStartAmMs >= DEBOUNCE_EMPTY_MS)) {
      amTakenSent = true;
      digitalWrite(PIN_LED_AM, LOW);
      alarmActive = false;
      silenceBuzzer();
      if (activeDueSlot == "PM") {
        Serial.println("EVT:WRONG:AM");
      } else {
        ledState = "IDLE";
        activeDueSlot = "";
        Serial.println("EVT:TAKEN:AM");
      }
      sendHeartbeat();
    }
  } else {
    emptyStartAmMs = 0;
  }

  int pmIr = analogRead(PIN_IR_PM);
  if (pmIr < IR_PILL_THRESHOLD) {
    if (emptyStartPmMs == 0) emptyStartPmMs = millis();
    if (!pmTakenSent && (millis() - emptyStartPmMs >= DEBOUNCE_EMPTY_MS)) {
      pmTakenSent = true;
      digitalWrite(PIN_LED_PM, LOW);
      alarmActive = false;
      silenceBuzzer();
      if (activeDueSlot == "AM") {
        Serial.println("EVT:WRONG:PM");
      } else {
        ledState = "IDLE";
        activeDueSlot = "";
        Serial.println("EVT:TAKEN:PM");
      }
      sendHeartbeat();
    }
  } else {
    emptyStartPmMs = 0;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZ_12, OUTPUT);
  pinMode(PIN_BUZZ_13, OUTPUT);
  pinMode(PIN_LED_AM, OUTPUT);
  pinMode(PIN_LED_PM, OUTPUT);
  pinMode(PIN_BTN, INPUT_PULLUP);

  silenceBuzzer();
  digitalWrite(PIN_LED_AM, LOW);
  digitalWrite(PIN_LED_PM, LOW);

  Serial.println("BOOT:MEDITWIN_V2_1");
  sendHeartbeat();
}

void loop() {
  // Instant command processing
  while (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (serialBuffer.length() > 0) {
        handleCommand(serialBuffer);
        serialBuffer = "";
      }
    } else if (serialBuffer.length() < 96) {
      serialBuffer += c;
    }
  }

  updateBuzzerNonBlocking();
  pollSensors();

  // Fast 500ms heartbeat
  if (millis() - lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeatMs = millis();
    sendHeartbeat();
  }
}
