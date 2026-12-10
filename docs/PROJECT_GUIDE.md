# คู่มือโปรเจกต์ Music Remote (Brave YouTube Remote)

## 1. สิ่งที่ระบบต้องการ (System Requirements)

### กรณีรันด้วย Docker Compose (แนะนำ)
- **Docker Desktop** (Windows/macOS) หรือ Docker Engine + Compose Plugin (Linux)
- **Brave Browser** บนเครื่องโฮสต์ที่ต้องการเปิดเสียง YouTube
- **RAM:** แนะนำอย่างน้อย 8 GB (สำหรับ Ollama `qwen2.5:3b` ~2 GB + TTS + Node.js)
- **พื้นที่ดิสก์:** ~4–5 GB (สำหรับ Docker images และโมเดล `qwen2.5:3b` + `mms-tts-tha`)

### กรณีรันตรงบนเครื่อง (Local Windows/Linux)
- **Node.js 22+** (ใช้ `fetch` และ `WebSocket` ในตัว โดยไม่ต้องลง `node_modules`)
- **Python 3.11+** (แนะนำ 3.11 สำหรับ `torch`/`transformers`; Python 3.15 ใช้ `edge-tts`, `segno`, `pyttsx3` ได้)
- **Ollama** พร้อมโมเดล `qwen2.5:3b` (`ollama pull qwen2.5:3b`)
- **Brave Browser** เปิดด้วย `--remote-debugging-port=9222`
- **Cloudflared** (สำหรับสร้างลิงก์ `https://*.trycloudflare.com` เพื่อปลดล็อกไมค์บนมือถือ)

---

## 2. สถาปัตยกรรมและการทำงาน (Architecture & Data Flow)

```mermaid
flowchart LR
    M["มือถือ / PC (public/index.html)"] -->|"HTTPS (Cloudflare Tunnel / Local)"| APP["server.mjs (Node.js :3456)"]
    APP -->|"WebSocket (CDP :9222)"| BR["Brave Browser (YouTube Tab)"]
    APP -->|"Regex Fast-Path"| IP["intent-parser.mjs"]
    IP -->|"Natural / Mood Fallback"| OL["Ollama (:11434 qwen2.5:3b)"]
    APP -->|"POST /speak & GET /qr"| TTS["tts-local/tts_service.py (:3460)"]
    APP -->|"Persist JSON"| DATA["config.json & playlists.json"]
```

### ส่วนประกอบหลัก
1. **`server.mjs` (พอร์ต `3456` HTTP / `3443` HTTPS):** เซิร์ฟเวอร์หลัก Zero-dependency ทำหน้าที่เสิร์ฟหน้าเว็บ, เชื่อมต่อ Brave ผ่าน Chrome DevTools Protocol (CDP), รัน Auto-Skip Ad เบื้องหลังทุก 1.5 วินาที, จัดเก็บ `config.json` และ `playlists.json` ใน `DATA_DIR`
2. **`intent-parser.mjs`:** แปลงคำสั่งเสียงภาษาไทย/อังกฤษเป็น Action JSON โดยเช็ค Regex ก่อน (ตอบสนอง <10ms) และส่งประโยคอิสระให้ Ollama (`qwen2.5:3b`) หรือ Gemini API (ถ้าตั้ง `GEMINI_API_KEY`)
3. **`tts-local/tts_service.py` (พอร์ต `3460`):**
   - `POST /speak`: สังเคราะห์เสียงไทยด้วย `edge-tts` (`th-TH-NiwatNeural` / `th-TH-PremwadeeNeural`) และสลับไป `facebook/mms-tts-tha` (ออฟไลน์) หรือ `pyttsx3` อัตโนมัติเมื่อออฟไลน์
   - `GET /qr?url=...`: สร้างภาพ QR Code แบบ SVG (`viewBox` เต็มภาพด้วย `segno`)
4. **`public/index.html`:** หน้าเว็บ GlassPulse Remote รองรับ Dark/Light Mode, Floating Banner Header, Floating Dock Menu, Modal จัดการเพลย์ลิสต์, Modal ตั้งค่า และ Popover แสดง QR Code

---

## 3. ขั้นตอนการติดตั้งและรันระบบ

### ขั้นตอนที่ 1: เปิด Brave ในโหมด Remote Debugging
> **สำคัญ:** Brave/Chromium รุ่น 136+ บล็อก `--remote-debugging-port` บนโฟลเดอร์ `User Data` หลัก จำเป็นต้องระบุ `--user-data-dir` แยกเสมอ
```powershell
& "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe" `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote"
```

### ขั้นตอนที่ 2A: รันด้วย Docker Compose (เลือกได้ 2 โหมด)
- **โหมด Hybrid (แนะนำ — เร็วสุดด้วย GPU บนเครื่อง):** ดับเบิลคลิก `scripts/start-music-remote.bat` หรือรัน `docker compose up -d` (ชี้ `OLLAMA_URL=http://host.docker.internal:11434` ไปยัง Host Ollama)
- **โหมด All-in-Docker (เครื่องเปล่า ไม่ต้องลง Ollama):**
```bash
cp .env.example .env
docker compose --profile docker-ollama up -d --build
```
- **ลิงก์ HTTPS มือถืออัตโนมัติ:** `music-remote-tunnel` เปิด `--metrics 0.0.0.0:20241` ให้ `server.mjs` อ่านผ่าน `TUNNEL_METRICS_URL=http://tunnel:20241/quicktunnel` ทำให้ปุ่ม **⚙️ ตั้งค่า → QR Code** บน `http://localhost:3456` อัปเดตเป็นลิงก์ Cloudflare ล่าสุดอัตโนมัติหลังรีสตาร์ททุกครั้ง
- ข้อมูล `config.json` และ `playlists.json` ถูกเก็บถาวรใน Docker volume `app_data`

### ขั้นตอนที่ 2B: รันแบบ Local บนเครื่อง
```powershell
# ติดตั้งแพ็กเกจ Python สำหรับ TTS & QR
python -m pip install -r tts-local/requirements.txt

# รัน Ollama + TTS + Web Server + Cloudflare Tunnel
ollama serve
python tts-local/tts_service.py
cloudflared tunnel --url http://127.0.0.1:3456 --no-autoupdate
$env:PUBLIC_URL = "https://<your-tunnel>.trycloudflare.com"
node server.mjs
```

---

## 4. API Reference (`server.mjs`)

| Method | Endpoint | หน้าที่ |
| :--- | :--- | :--- |
| `GET` | `/` | หน้าเว็บ `public/index.html` |
| `GET` | `/api/status` | สถานะ Brave, ชื่อเพลง, เวลา, ระดับเสียง, โฆษณา |
| `GET` | `/api/search?q=...` | ค้นหาวิดีโอ YouTube (สูงสุด 8 รายการ) |
| `POST` | `/api/play` | ค้นหาและเล่นวิดีโอแรกทันที (`{ query }`) |
| `POST` | `/api/watch` | เปิด URL YouTube โดยตรง (`{ url }` — ตรวจ `http:`/`https:` เท่านั้น) |
| `POST` | `/api/control` | ควบคุมเครื่องเล่น (`toggle`, `pause`, `resume`, `next`, `prev`, `skipAd`, `mute`, `volUp`, `volDown`, `setVolume`, `seek`, `seekTo`, `fullscreen`, `captions`, `speed`) |
| `POST` | `/api/voice` | วิเคราะห์ข้อความเสียงผ่าน Regex + Ollama และสั่งงาน (`{ text, baseVolume? }` — คำสั่งค้นหาเพลงจะเปิดเล่นทันที) |
| `GET` | `/api/ptt/events` | SSE stream ส่งสัญญาณ Global Push-to-Talk (`down`/`up`) จาก Windows Helper ไปยังหน้าเว็บ |
| `POST` | `/api/ptt/signal` | รับสัญญาณคีย์ลัด Global PTT (`{ type: "down"\|"up", hotkey }`) จาก `scripts/brave-window-helper.ps1` |
| `POST` | `/api/tts` | แปลงข้อความเป็นเสียงพูด (`{ text, engine, voice }` — มี LRU Cache ในหน่วยความจำ) |
| `GET` | `/api/qr` | สร้าง QR Code SVG สำหรับลิงก์มือถือ (`?url=...` optional) |
| `GET`/`POST` | `/api/settings` | อ่าน/บันทึกค่าตั้งค่า (`config.json`) |
| `GET`/`POST`/`DELETE` | `/api/playlists` | อ่าน/สร้าง/ลบเพลย์ลิสต์ (`playlists.json`) |
| `POST` | `/api/playlists/add` | เพิ่มเพลงลงเพลย์ลิสต์ (ถ้าไม่ส่ง `url` จะดึงเพลงที่กำลังเล่นบน Brave) |
| `POST` | `/api/playlists/reorder` | เลื่อนลำดับเพลง (`{ playlistId, fromIndex, toIndex }`) |
| `POST` | `/api/playlists/remove` | ลบเพลงตาม `index` |
| `POST` | `/api/playlists/clear` | ล้างเพลงทั้งหมดในเพลย์ลิสต์ |

---

## 5. ตัวอย่างคำสั่งเสียงที่รองรับ
- **ค้นหาแล้วเปิดเล่นทันที:** `"เปิดเพลงแสงสุดท้าย"`, `"ค้นหาเพลง Bodyslam"`, `"หาเพลง ความเชื่อ"`, `"เปลี่ยนเป็นเพลง ..."` *(คำสั่งเสียงทุกแบบจะค้นหาและเปิดเล่นทันที หากต้องการดูรายการเลือกเองให้ใช้ปุ่ม "ค้นหาเพื่อเลือก" บนหน้าเว็บ)*
- **ควบคุมเวลา/การเล่น:** `"หยุด"`, `"เล่นต่อ"`, `"เพลงถัดไป"`, `"ก่อนหน้า"`, `"เลื่อนไปด้านหน้า 15 วินาที"`, `"ถอยหลัง 20 วินาที"`
- **เสียง/โฆษณา:** `"เปิดวอลลุ่ม 50%"`, `"ปรับเสียงเพลงเป็น 65%"`, `"ปรับเพิ่มเสียงเพลงหน่อย"`, `"ลดเสียงเพลงลงหน่อย"`, `"ปิดเสียง"`, `"ข้ามโฆษณา"`, `"เต็มจอ"`, `"คำบรรยาย"`
- **ประโยคอิสระ (Ollama `qwen2.5:3b`):** `"เสียงเบาไปหน่อยนะ"`, `"อยากฟังอะไรชิลๆ ตอนฝนตก"`
- **คีย์ลัด Push-to-Talk บนเดสก์ท็อป:** ค่าเริ่มต้น `F9` (โหมดกดค้างพูด) ตั้งค่าเปลี่ยนปุ่มและสลับโหมด Hold / Toggle ได้เองใน **⚙️ ตั้งค่า**

---

## 6. การแก้ปัญหาที่พบบ่อย (Troubleshooting)
- **เปิดไมค์บนมือถือไม่ได้:** ต้องเข้าผ่านลิงก์ `https://` (Cloudflare Tunnel) เพราะเบราว์เซอร์มือถือบล็อก Web Speech API บน `http://192.168.x.x`
- **ไม่พบ Brave (พอร์ต `9222`):** รัน `scripts/stop-music-remote.bat` แล้วเปิดใหม่ด้วย `scripts/start-music-remote.bat` (จะเปิด Brave พร้อม flag ป้องกันการแช่แข็งแท็บพื้นหลังและซ่อนลงพื้นหลังให้อัตโนมัติ)
- **Docker เชื่อม Brave บนเครื่องโฮสต์ไม่ได้:** ตรวจสอบว่า `CDP_URL=http://host.docker.internal:9222`, `BRAVE_WINDOW_HELPER_URL=http://host.docker.internal:9223` และ Windows Firewall อนุญาตการเชื่อมต่อภายใน
