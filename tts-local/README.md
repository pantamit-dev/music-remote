# Local TTS Module (`tts-local`)

โมดูลแยกสำหรับสังเคราะห์เสียงพูดภาษาไทย (Text-to-Speech) เพื่อนำไปทดสอบแยกก่อนเชื่อมต่อกับ `server.mjs` และแพ็กใน Docker

## โครงสร้างโฟลเดอร์
- `tts_service.py` — HTTP Microservice (พอร์ต `3460`) รองรับ `POST /speak` (`{ "text": "...", "engine": "auto|edge|pyttsx3" }`) ส่งกลับเป็นไฟล์เสียง (`audio/mpeg` หรือ `audio/wav`)
- `models/` — สำหรับเก็บไฟล์โมเดลเสียงออฟไลน์ (เช่น Piper `.onnx` + `.json`)
- `requirements.txt` — แพ็กเกจ Python ที่ใช้ (`edge-tts`, `pyttsx3`)
- `test_tts.mjs` — สคริปต์ทดสอบเรียกใช้งาน `POST /speak`

## วิธีทดสอบแยก
```powershell
pip install -r requirements.txt
python tts_service.py
```
จากนั้นทดสอบ:
```powershell
node test_tts.mjs "เปิดเพลงแสงสุดท้ายให้ครับ"
```
