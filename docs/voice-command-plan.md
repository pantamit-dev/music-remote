# แผนพัฒนาระบบสั่งการ YouTube บน Brave ด้วยเสียง (Voice Command Plan)

## 1. ภาพรวมและข้อจำกัดปัจจุบัน

ปัจจุบันโปรเจกต์ `brave-yt-remote` มีโครงสร้างพื้นฐานพร้อมใช้งานแล้ว ได้แก่:
- **Backend (`server.mjs`)**: เซิร์ฟเวอร์ Node.js พอร์ต `3456` เชื่อมต่อกับ Brave ผ่าน Chrome DevTools Protocol (CDP) พอร์ต `9222`
- **Frontend (`public/index.html`)**: หน้าเว็บ Responsive สำหรับ PC และมือถือ มีปุ่มควบคุมและ `Web Speech API` เบื้องต้น

### ช่องว่างที่ต้องพัฒนาเพิ่ม
1. **ข้อจำกัดไมโครโฟนบนมือถือ (Secure Context)**: เบราว์เซอร์บนมือถือ (Chrome/Safari) บล็อกการใช้ `SpeechRecognition` และ `getUserMedia` เมื่อเปิดผ่าน `http://192.168.x.x:3456` (ต้องเป็น `https://` หรือ `localhost` เท่านั้น)
2. **การวิเคราะห์คำสั่ง (Intent Parsing)**: ปัจจุบันเช็คเฉพาะคำตรงตัวแบบสั้นๆ ยังไม่รองรับประโยคธรรมชาติภาษาไทย (เช่น *"ช่วยข้ามโฆษณาหน่อย"*, *"เร่งเสียงอีกนิด"*, *"เปิดเพลงร็อกมันส์ๆ"*)
3. **Hands-free Experience**: ยังไม่มีโหมดฟังต่อเนื่อง (Continuous Listening) และเสียง/สถานะตอบรับเมื่อสั่งงานสำเร็จ

---

## 2. สถาปัตยกรรมและ Data Flow เป้าหมาย

```mermaid
flowchart LR
    U["ผู้ใช้พูดคำสั่ง (มือถือ / PC)"] --> M["รับเสียง (Web Speech API / Mic)"]
    M -->|"HTTPS / localhost"| T["ข้อความ (Thai / English Text)"]
    T -->|"POST /api/voice"| P["Intent Parser (Regex + Keyword Rules)"]
    P -->|"Action: play / next / pause / skipAd / vol"| S["server.mjs (Node.js)"]
    S -->|"WebSocket (CDP :9222)"| B["Brave Browser (YouTube Tab)"]
    B -->|"สถานะกลับ"| U
```

---

## 3. แนวทางทางเทคนิค (Technical Options)

### 3.1 การปลดล็อกไมโครโฟนบนมือถือ
| แนวทาง | วิธีการ | ข้อดี | ข้อจำกัด |
| :--- | :--- | :--- | :--- |
| **A. Tailscale HTTPS** *(แนะนำ)* | ใช้ `tailscale serve` หุ้ม `localhost:3456` เป็น `https://...ts.net` | ได้ใบรับรองถูกต้อง ไม่ขึ้นเตือนบนมือถือ | ต้องเปิด Tailscale ทั้ง PC และมือถือ |
| **B. Local HTTPS (`mkcert`)** | สร้าง local CA + cert แล้วรัน `https.createServer` ใน `server.mjs` | ใช้ผ่าน Wi-Fi วงเดียวกันได้เลย ไม่ต้องพึ่งเน็ตนอก | ต้องติดตั้ง Root CA บนมือถือครั้งแรก |
| **C. Self-Signed Cert** | สร้าง cert ด้วย OpenSSL เพื่อรัน HTTPS ทันที | ไม่ต้องลงเครื่องมือเพิ่ม | มือถือจะขึ้นเตือน "ไม่ปลอดภัย" ต้องกดยอมรับก่อน |

### 3.2 ระบบแปลงข้อความเป็นคำสั่ง (Intent Parser)
- **ขั้นพื้นฐาน (ไม่ใช้ AI / ตอบสนอง < 10ms)**: ใช้ Pattern Matching + Regular Expression แยก **Intent** และ **Entity (ชื่อเพลง/ตัวเลข)**
  - `เปิดเพลง <query>` / `เล่น <query>` / `อยากฟัง <query>` → `/api/play`
  - `หยุด` / `พักก่อน` / `เล่นต่อ` → `toggle`
  - `เปลี่ยนเพลง` / `เพลงถัดไป` / `ข้ามเพลง` → `next`
  - `เพลงก่อนหน้า` / `ย้อนกลับ` → `prev`
  - `ข้ามโฆษณา` / `ปิดโฆษณา` → `skipAd`
  - `เพิ่มเสียง` / `ดังขึ้น` / `เบาเสียง` / `ลดเสียง` → `volUp` / `volDown`
  - `กรอไปข้างหน้า` / `ย้อนหลัง` → `seek` (`+10` / `-10`)
- **ขั้นเสริม (Optional AI Fallback)**: กรณีคำสั่งไม่ตรงแพตเทิร์น (เช่น *"ขอเพลงฟังสบายๆ ตอนฝนตก"*) สามารถส่งต่อให้ LLM ช่วยตีความเป็นคำค้นหาเพลงได้

---

## 4. แผนการพัฒนาแบ่งตามระยะ (Phased Roadmap)

### Phase 1: รองรับ HTTPS สำหรับมือถือ
- เพิ่มตัวเลือกเปิด HTTPS (`HTTPS=true`) ใน `server.mjs` โดยอ่านไฟล์ `cert.pem` และ `key.pem`
- อัปเดตสคริปต์สตาร์ทให้แสดงทั้ง URL `http://` และ `https://` สำหรับมือถือ

### Phase 2: แยกโมดูล Voice Intent Parser (`POST /api/voice`)
- สร้างไฟล์ `intent-parser.mjs` สำหรับแปลงข้อความภาษาไทย/อังกฤษเป็นโครงสร้าง `{ action, query, value }`
- เพิ่ม endpoint `POST /api/voice` ใน `server.mjs` เพื่อประมวลผลคำสั่งจากฝั่งเซิร์ฟเวอร์ (ทำให้ทดสอบง่ายและใช้ซ้ำได้ทั้งจากเว็บหรือแอปอื่นในอนาคต)

### Phase 3: ปรับปรุง UI สั่งด้วยเสียงบนหน้าเว็บ (`public/index.html`)
- เพิ่มปุ่ม **Push-to-Talk** ขนาดใหญ่สำหรับนิ้วโป้งบนมือถือ
- เพิ่มสวิตช์ **โหมดฟังต่อเนื่อง (Continuous)** พร้อมแสดงข้อความที่กำลังได้ยินแบบ Real-time (Interim Results)
- เพิ่ม Feedback ยืนยันคำสั่งด้วย Toast + เสียงสั้นๆ หรือ `speechSynthesis` (เปิด/ปิดได้)

### Phase 4: ระบบเสริม (Auto-Skip Ad Watcher)
- เพิ่ม Background Loop ใน `server.mjs` (เปิด/ปิดจากหน้าเว็บได้) เพื่อตรวจจับและกดข้ามโฆษณา YouTube ให้อัตโนมัติ

---

## 5. สิ่งที่ต้องตัดสินใจก่อนเริ่มลงมือพัฒนา
1. **วิธีเข้าใช้งานบนมือถือ (HTTPS)**: ต้องการใช้ **Tailscale HTTPS** (มี IP Tailscale `100.112.51.15` อยู่แล้ว) หรือใช้ **Self-signed / `mkcert`** บน Wi-Fi วงเดียวกัน
2. **ขอบเขตตัววิเคราะห์คำสั่ง**: เริ่มจาก **Rule-based / Regex ล้วน** ก่อน (ฟรีและเร็ว) หรือต้องการเชื่อม **AI Fallback** สำหรับคำสั่งเชิงอารมณ์ด้วย
