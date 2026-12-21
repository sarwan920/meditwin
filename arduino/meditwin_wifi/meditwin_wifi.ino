/*
 * MediTwin — Wi-Fi Heartbeat Firmware (Arduino UNO R4 WiFi / ESP32)
 * ------------------------------------------------------------
 * Connects directly to your Wi-Fi network and sends an HTTP POST
 * heartbeat every 3 seconds to your MediTwin Nuxt Dashboard at:
 *   http://<SERVER_HOST>:3000/api/arduino/heartbeat
 *
 * Before uploading:
 *   1. Edit WIFI_SSID and WIFI_PASSWORD below.
 *   2. Edit SERVER_HOST to your computer's local IP address
 *      (run `ipconfig` in Windows PowerShell to find IPv4 Address,
 *       e.g., 192.168.1.42).
 *   3. Make sure the MediTwin dashboard is running with `--host`
 *      so it accepts local Wi-Fi traffic on port 3000.
 */

#if defined(ESP32)
  #include <WiFi.h>
  #include <HTTPClient.h>
  #define BOARD_NAME "ESP32 Wi-Fi"
  #ifndef LED_BUILTIN
    #define LED_BUILTIN 2
  #endif
#else
  // Arduino UNO R4 WiFi (install "Arduino UNO R4 Boards" in Boards Manager)
  #include <WiFiS3.h>
  #define BOARD_NAME "Arduino UNO R4 WiFi"
#endif

// === EDIT THESE 3 LINES ===
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_HOST   = "192.168.1.100"; // Your PC's IPv4 address from `ipconfig`
const int   SERVER_PORT   = 3000;

const unsigned long HEARTBEAT_MS = 3000UL;
unsigned long lastBeatMs = 0;

void blinkLed(int count) {
  for (int i = 0; i < count; i++) {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(150);
    digitalWrite(LED_BUILTIN, LOW);
    delay(150);
  }
}

void connectWiFi() {
  Serial.print("Connecting to Wi-Fi: ");
  Serial.println(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
    delay(400);
    Serial.print(".");
  }

  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("\nWi-Fi Connected!");
  Serial.print("Device IP: ");
  Serial.println(WiFi.localIP());
}

void processServerResponse(const String& resp) {
  if (resp.indexOf("CMD:BLINK") >= 0) {
    Serial.println("Received CMD:BLINK from dashboard!");
    blinkLed(4);
  } else if (resp.indexOf("CMD:PING") >= 0) {
    Serial.println("Received CMD:PING from dashboard!");
    blinkLed(1);
  }
}

void sendWiFiHeartbeat() {
  unsigned long uptimeSec = millis() / 1000UL;
  long rssi = WiFi.RSSI();
  String ipStr = WiFi.localIP().toString();

  String json = "{";
  json += "\"deviceId\":\"meditwin-wifi-01\",";
  json += "\"board\":\"" BOARD_NAME "\",";
  json += "\"mode\":\"WIFI_HTTP\",";
  json += "\"ip\":\"" + ipStr + "\",";
  json += "\"fwVersion\":\"2.0.0\",";
  json += "\"uptimeSec\":" + String(uptimeSec) + ",";
  json += "\"amIr\":742,\"pmIr\":768,";
  json += "\"amPill\":true,\"pmPill\":true,";
  json += "\"ledState\":\"ONLINE\",";
  json += "\"rssi\":" + String(rssi);
  json += "}";

#if defined(ESP32)
  HTTPClient http;
  String url = String("http://") + SERVER_HOST + ":" + String(SERVER_PORT) + "/api/arduino/heartbeat";
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(json);
  if (code > 0) {
    String resp = http.getString();
    Serial.print("Heartbeat HTTP ");
    Serial.println(code);
    processServerResponse(resp);
  } else {
    Serial.print("Heartbeat failed: ");
    Serial.println(http.errorToString(code));
  }
  http.end();
#else
  WiFiClient client;
  if (client.connect(SERVER_HOST, SERVER_PORT)) {
    client.println("POST /api/arduino/heartbeat HTTP/1.1");
    client.print("Host: ");
    client.print(SERVER_HOST);
    client.print(":");
    client.println(SERVER_PORT);
    client.println("Content-Type: application/json");
    client.print("Content-Length: ");
    client.println(json.length());
    client.println("Connection: close");
    client.println();
    client.print(json);

    String response = "";
    unsigned long start = millis();
    while (client.connected() && millis() - start < 2000) {
      while (client.available()) {
        response += (char)client.read();
      }
    }
    client.stop();
    Serial.println("Heartbeat sent over Wi-Fi.");
    processServerResponse(response);
  } else {
    Serial.println("Cannot reach MediTwin dashboard server.");
  }
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  connectWiFi();
  sendWiFiHeartbeat();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }
  if (millis() - lastBeatMs >= HEARTBEAT_MS) {
    lastBeatMs = millis();
    sendWiFiHeartbeat();
  }
}
