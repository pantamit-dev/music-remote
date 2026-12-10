# Music Remote (Brave YouTube Remote)

เว็บแอปแบบ Mobile-First Responsive (GlassPulse Remote Design System) สำหรับควบคุมการเล่น YouTube บน **Brave Browser** จากมือถือหรือ PC พร้อมระบบสั่งงานด้วยเสียงภาษาไทย/อังกฤษ, Local AI (Ollama), Local TTS, จัดการเพลย์ลิสต์, Auto-Duck, Auto-Skip Ad และ QR Code สำหรับเปิดบนมือถือผ่าน HTTPS

## ฟีเจอร์หลัก
- **ควบคุม YouTube แบบเรียลไทม์ผ่าน CDP (`9222`):** เล่น/หยุด, ถัดไป/ก่อนหน้า, กรอเวลา (`5s`/`10s`/`15s` หรือแตะ Progress Bar), ปรับระดับเสียง (ซิงก์ `#movie_player`), ปิดเสียง, ซับไตเติล, เต็มจอ, ข้ามโฆษณาอัตโนมัติ (Auto-Skip Ad) และกดยืนยันหน้าคำเตือนเนื้อหา YouTube อัตโนมัติ
- **สั่งงานด้วยเสียง (Voice Command + DJ Persona):** ใช้ Regex จับคำสั่งพื้นฐานทันที และส่งประโยคอิสระให้ **Ollama (`qwen2.5:3b`)** วิเคราะห์แบบออฟไลน์ ตอบกลับสไตล์ดีเจวัยรุ่นขี้เล่น โดยคำสั่งค้นหา/เปิดเพลงด้วยเสียงจะเปิดเล่นทันที
- **Desktop Push-to-Talk (Global Hotkey):** กดคีย์ลัดบนคีย์บอร์ดเพื่อพูดได้แม้พับหน้าต่างเบราว์เซอร์หรืออยู่แอปอื่น (ผ่าน `scripts/brave-window-helper.ps1`) เลือกได้ทั้งโหมด **กดค้างพูด (Hold)** และ **กดสลับ (Toggle)** พร้อมตั้งค่าปุ่มคีย์ลัดเองในหน้า Settings (ค่าเริ่มต้น `F9`)
- **ซ่อน/แสดงหน้าต่าง Brave บนพื้นหลัง Windows:** รัน Brave บนพื้นหลังจริง (`SW_HIDE` ไม่มีหน้าต่าง/ไม่อยู่บน Taskbar) พร้อมสวิตช์เปิดแสดงเบื้องหน้าใน Settings โดยเพลงไม่สะดุด
- **Auto-Duck & Local TTS (LRU Cache):** ลดเสียงเพลงบน Brave ชั่วคราวตอนกดไมค์ (คำนวณเพิ่ม/ลดเสียงจาก `baseVolume` ก่อนหรี่) และอ่านคำยืนยันด้วย `edge-tts` (ปรับจังหวะ `+10%`, `+3Hz` + แคชในหน่วยความจำ `< 5 ms`) โดยมี `facebook/mms-tts-tha` สำรองออฟไลน์
- **จัดการเพลย์ลิสต์, Mobile HTTPS QR & 3D Mic UI:** Modal จัดการเพลย์ลิสต์, QR Code Popover อัปเดตลิงก์ Cloudflare อัตโนมัติ, ปุ่มไมโครโฟน 3D Tactile (GlassPulse Dark/Light Mode)

## สคริปต์ใช้งาน (`scripts/`)
- **[scripts/start-music-remote.bat](scripts/start-music-remote.bat):** เปิดระบบโหมด Hybrid คลิกเดียว (Brave พื้นหลัง `9222` + Window/Global PTT Helper `9223` + Ollama GPU + Docker Compose)
- **[scripts/stop-music-remote.bat](scripts/stop-music-remote.bat):** ปิดระบบทั้งหมดและเคลียร์พอร์ต `9222`, `9223`, `3456`, `3443`, `3460` (ไม่กระทบ Brave ส่วนตัวและ Ollama)
- **[scripts/install-and-run.bat](scripts/install-and-run.bat):** ตัวติดตั้งและเปิดระบบแบบ All-in-One สำหรับเครื่องใหม่ (เลือกได้ 3 โหมด)

## เริ่มต้นใช้งานเร็ว (Quickstart)

### 1. เปิด Brave ด้วย Remote Debugging (บนเครื่องที่เล่น YouTube)
```powershell
& "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe" `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote"
```

### 2. รันด้วย Docker Compose (เลือกได้ 2 โหมด)

**โหมด A: Hybrid Mode (แนะนำ — ใช้ GPU บนเครื่องเต็มความเร็ว + Docker)**
- ดับเบิลคลิก **[scripts/start-music-remote.bat](scripts/start-music-remote.bat)** ไฟล์เดียว ระบบจะเปิด Brave (`9222`) แบบซ่อนบนพื้นหลัง, เปิด Window Helper (`9223`), เช็ค Host Ollama GPU (`11434`), รอ Docker Desktop และรัน `docker compose up -d` (`app`, `tts`, `tunnel`) พร้อมแสดงลิงก์ Cloudflare ล่าสุดอัตโนมัติ
- หากต้องการปิดระบบทั้งหมด (Docker, Brave Remote พอร์ต `9222`, Window Helper พอร์ต `9223` และพอร์ตที่เกี่ยวข้อง) ดับเบิลคลิก **[scripts/stop-music-remote.bat](scripts/stop-music-remote.bat)**

**โหมด B: All-in-Docker Mode (ติดตั้งง่ายสุดบนเครื่องเปล่า ไม่ต้องลง Ollama บนเครื่อง)**
```bash
cp .env.example .env
docker compose --profile docker-ollama up -d --build
```
- ลิงก์ HTTPS มือถือ (`https://*.trycloudflare.com`) จะอัปเดตอัตโนมัติในปุ่ม **⚙️ ตั้งค่า → QR Code** บน `http://localhost:3456` ทุกครั้งที่รีสตาร์ท (ดึงจาก `cloudflared --metrics` อัตโนมัติ)

### 3. หรือรันตรงบนเครื่อง (Local)
```powershell
# 1) เปิด Ollama (ถ้ายังไม่รัน)
ollama serve

# 2) เปิด Local TTS & QR service (พอร์ต 3460)
python tts-local/tts_service.py

# 3) เปิด Web App (พอร์ต 3456 / HTTPS 3443)
node server.mjs
```

## เอกสารเพิ่มเติม
- **คู่มือฉบับเต็ม (การติดตั้ง, Data Flow, สเปกที่ต้องการ, API):** [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md)
- **Design System (GlassPulse Remote):** [docs/design-system.md](docs/design-system.md)
- **คู่มือสำหรับ AI Agent:** [AGENTS.md](AGENTS.md)
