# Music Remote (Brave YouTube Remote)

เว็บแอปแบบ Mobile-First Responsive (GlassPulse Remote Design System) สำหรับควบคุมการเล่น YouTube บน **Brave Browser** จากมือถือหรือ PC พร้อมระบบสั่งงานด้วยเสียงภาษาไทย/อังกฤษ, Local AI (Ollama), Local TTS, จัดการเพลย์ลิสต์, Auto-Duck, Auto-Skip Ad และ QR Code สำหรับเปิดบนมือถือผ่าน HTTPS

## ฟีเจอร์หลัก
- **ควบคุม YouTube แบบเรียลไทม์ผ่าน CDP (`9222`):** เล่น/หยุด, ถัดไป/ก่อนหน้า, กรอเวลา (`5s`/`10s`/`15s` หรือแตะ Progress Bar), ปรับระดับเสียง, ปิดเสียง, ซับไตเติล, เต็มจอ และข้ามโฆษณาอัตโนมัติ (Auto-Skip Ad)
- **สั่งงานด้วยเสียง (Voice Command):** ใช้ Regex จับคำสั่งพื้นฐานทันที และส่งประโยคอิสระให้ **Ollama (`qwen2.5:3b`)** วิเคราะห์แบบออฟไลน์
- **Auto-Duck & Local TTS:** ลดเสียงเพลงบน Brave ชั่วคราวตอนกดไมค์ และอ่านคำยืนยันด้วยเสียงภาษาไทย (`edge-tts` เป็นหลัก + `facebook/mms-tts-tha` สำรองออฟไลน์)
- **จัดการเพลย์ลิสต์ (Modal Pop-up):** สร้าง/ลบ/ล้างเพลย์ลิสต์, เพิ่มเพลงที่กำลังเล่น, เลื่อนลำดับขึ้น-ลง และแตะเพื่อเล่นทันที
- **Mobile HTTPS & QR Code:** รองรับ Cloudflare Tunnel พร้อมปุ่ม QR Code Popover ในหน้า Settings เพื่อสแกนเปิดบนมือถือทันที
- **Dark / Light Mode:** รองรับการสลับธีมมืดและสว่างพร้อม Floating Banner Header และ Floating Dock Menu

## เริ่มต้นใช้งานเร็ว (Quickstart)

### 1. เปิด Brave ด้วย Remote Debugging (บนเครื่องที่เล่น YouTube)
```powershell
& "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe" `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\User Data Remote"
```

### 2. รันด้วย Docker Compose (แนะนำสำหรับย้ายเครื่อง)
```bash
cp .env.example .env
docker compose up -d --build
docker logs -f music-remote-tunnel   # ดูลิงก์ https://*.trycloudflare.com สำหรับมือถือ
```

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
