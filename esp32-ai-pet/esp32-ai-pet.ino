/*
  AI Pet - Step 1: Chat test (ESP32-WROOM-32, no extra hardware)

  Type a message in the Serial Monitor -> ESP32 sends it to Claude over WiFi
  -> the pet's reply prints back. Proves WiFi + HTTPS + AI all work on the chip.

  Arduino IDE setup:
    - Boards Manager: "esp32 by Espressif Systems" (3.x)
    - Library Manager: "ArduinoJson" by Benoit Blanchon (v7)
    - Tools > Board: "ESP32 Dev Module"
    - Serial Monitor: 115200 baud, line ending = "Newline"
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ---------- YOUR SETTINGS ----------
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
// Pick ONE provider: true = OpenAI (platform.openai.com), false = Claude (console.anthropic.com)
const bool  USE_OPENAI = true;
const char* API_KEY    = "YOUR_API_KEY";
// Claude: "claude-haiku-5-5"   OpenAI: a model listed on your OpenAI account (e.g. a "mini" model)
const char* MODEL      = "gpt-4.1-mini";
const char* SYSTEM_PROMPT =
  "You are Mochi, a tiny playful virtual pet living inside an ESP32 microcontroller. "
  "Stay in character. Reply in 1-2 short sentences. No emojis or markdown.";

// ---------- SHORT-TERM MEMORY ----------
const int MAX_MSGS = 8;          // remembers the last 4 exchanges (must be even)
String roles[MAX_MSGS];
String texts[MAX_MSGS];
int msgCount = 0;

void remember(const char* role, const String& text) {
  if (msgCount == MAX_MSGS) {    // drop the oldest user+assistant pair
    for (int i = 2; i < MAX_MSGS; i++) { roles[i - 2] = roles[i]; texts[i - 2] = texts[i]; }
    msgCount -= 2;
  }
  roles[msgCount] = role;
  texts[msgCount] = text;
  msgCount++;
}

// ---------- CALL CLAUDE ----------
String askClaude(const String& userText) {
  if (WiFi.status() != WL_CONNECTED) return "(no WiFi connection)";

  remember("user", userText);

  WiFiClientSecure client;
  client.setInsecure();          // skips certificate check - fine for prototyping
  HTTPClient http;
  http.setTimeout(20000);

  const char* url = USE_OPENAI ? "https://api.openai.com/v1/chat/completions"
                               : "https://api.anthropic.com/v1/messages";
  if (!http.begin(client, url)) {
    msgCount--;
    return "(couldn't open connection)";
  }
  http.addHeader("content-type", "application/json");

  JsonDocument req;
  req["model"] = MODEL;
  JsonArray msgs = req["messages"].to<JsonArray>();

  if (USE_OPENAI) {
    http.addHeader("Authorization", String("Bearer ") + API_KEY);
    req["max_completion_tokens"] = 150;
    JsonObject sys = msgs.add<JsonObject>();   // OpenAI takes the system prompt as a message
    sys["role"] = "system";
    sys["content"] = SYSTEM_PROMPT;
  } else {
    http.addHeader("x-api-key", API_KEY);
    http.addHeader("anthropic-version", "2023-06-01");
    req["max_tokens"] = 150;
    req["system"] = SYSTEM_PROMPT;
  }

  for (int i = 0; i < msgCount; i++) {
    JsonObject m = msgs.add<JsonObject>();
    m["role"] = roles[i];
    m["content"] = texts[i];
  }
  String body;
  serializeJson(req, body);

  int code = http.POST(body);
  String response = http.getString();
  http.end();

  if (code != 200) {
    msgCount--;                  // forget the failed question
    Serial.printf("[HTTP %d] %s\n", code, response.c_str());
    return "(request failed - see error above)";
  }

  JsonDocument res;
  if (deserializeJson(res, response)) {
    msgCount--;
    return "(couldn't read the reply)";
  }
  String reply = USE_OPENAI ? String(res["choices"][0]["message"]["content"] | "...")
                            : String(res["content"][0]["text"] | "...");
  remember("assistant", reply);
  return reply;
}

// ---------- SETUP / LOOP ----------
void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\nConnecting to WiFi...");
  Serial.print("ESP32 MAC address: ");
  Serial.println(WiFi.macAddress());

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(300);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("\nConnected! IP: ");
    Serial.println(WiFi.localIP());
    Serial.println("Type a message to Mochi and press Enter.\n");
  } else {
    Serial.println("\nWiFi failed - check SSID/password, then press the EN/reset button.");
  }
}

void loop() {
  if (Serial.available()) {
    String msg = Serial.readStringUntil('\n');
    msg.trim();
    if (msg.length() == 0) return;

    Serial.println("You:   " + msg);
    Serial.println("(thinking...)");
    Serial.println("Mochi: " + askClaude(msg) + "\n");
  }
}
