# Mochi, a virtual pet on an ESP32

First step of a handheld pet: a chat over Wi-Fi between an ESP32 and a language model, with a short memory of the last four exchanges.

**[Try the memory demo](https://uchiha05134.github.io/Uchiha05134/projects/mochi.html)**

1. Open `esp32-ai-pet.ino` in the Arduino IDE and install the ESP32 boards package and ArduinoJson v7.
2. Fill in your Wi-Fi name, password and API key at the top. Keep your own copy private and never commit real values.
3. Choose OpenAI or Claude with `USE_OPENAI`, then set `MODEL` to match.
4. Upload, open the Serial Monitor at 115200 baud, and type a message.

The sketch skips TLS certificate checks, which is fine for a prototype on your own network but not for a finished device.
