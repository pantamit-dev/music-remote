import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const text = process.argv.slice(2).join(' ') || 'เปิดเพลงแสงสุดท้ายให้ครับ';
const TTS_URL = process.env.TTS_URL || 'http://127.0.0.1:3460/speak';

const res = await fetch(TTS_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text }),
});

if (!res.ok) {
  console.error('TTS error:', res.status, await res.text());
  process.exit(1);
}

const contentType = res.headers.get('content-type') || '';
const ext = contentType.includes('wav') ? 'wav' : 'mp3';
const outPath = path.join(__dirname, `sample.${ext}`);
const buf = Buffer.from(await res.arrayBuffer());
await fs.writeFile(outPath, buf);
console.log(`Saved ${buf.length} bytes to ${outPath}`);
