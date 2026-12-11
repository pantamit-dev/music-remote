const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';

let lastPickedReply = '';

function pickReply(templates, vars = {}) {
  const rendered = templates.map((tpl) =>
    tpl.replace(/\{(\w+)\}/g, (_, key) => (vars[key] !== undefined ? String(vars[key]) : ''))
  );
  const candidates = rendered.length > 1 ? rendered.filter((r) => r !== lastPickedReply) : rendered;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || rendered[0];
  lastPickedReply = chosen;
  return chosen;
}

const DJ_REPLIES = {
  skipAd: [
    'โฆษณามาอีกแล้ว เดี๋ยวดีเจเตะทิ้งให้ครับลูกพี่',
    'ข้ามโฆษณาให้ไวเลย ขัดจังหวะจัด!',
    'จัดให้ครับลูกพี่ กดข้ามโฆษณาให้เรียบร้อย',
  ],
  pause: [
    'เบรกก่อนนะลูกพี่ หยุดเพลงให้แล้ว',
    'จัดให้ครับ พักหูแป๊บ เดี๋ยวพร้อมค่อยเรียกดีเจใหม่',
    'หยุดให้แล้วลูกพี่ ชิลๆ ก่อนได้เลย',
  ],
  resume: [
    'ลุยต่อเลยลูกพี่ ดีเจเปิดเพลงต่อให้แล้ว!',
    'จัดไป อย่าให้ขาดตอน เล่นต่อให้แล้วครับ',
    'ไปกันต่อวัยรุ่น เปิดเพลงต่อให้แล้ว',
  ],
  toggle: [
    'สลับให้แล้วลูกพี่ ตามใจเลย',
    'จัดให้ครับ สลับเล่นหยุดให้เรียบร้อย',
  ],
  next: [
    'เบื่อแล้วอะดิ จัดเพลงถัดไปให้เลยลูกพี่!',
    'ข้ามให้ไวเลยครับ เดี๋ยวดีเจเปลี่ยนเพลงให้',
    'จัดไปวัยรุ่น ไปเพลงถัดไปกันเลย',
  ],
  prev: [
    'ยังติดใจเพลงเมื่อกี้อยู่เหรอ ย้อนกลับให้แล้วลูกพี่',
    'จัดให้ครับ พาย้อนไปเพลงก่อนหน้าแล้ว',
    'จัดไปวัยรุ่น วนกลับมาเพลงเดิมให้แล้ว',
  ],
  setVolume: [
    'จัดเสียง {vol} เปอร์เซ็นต์ให้แล้วลูกพี่ ตึงๆ เลย',
    'ปรับวอลลุ่ม {vol} เปอร์เซ็นต์ให้เรียบร้อยครับวัยรุ่น',
    'รับทราบครับลูกพี่ ตั้งเสียง {vol} เปอร์เซ็นต์ให้แล้ว',
  ],
  muteOn: [
    'ปิดเสียงให้เงียบกริบเลยลูกพี่',
    'ชู่ว์ ปิดเสียงให้แล้วครับ',
    'จัดให้ครับ ปิดเสียงเรียบร้อย เงียบเลยทีนี้',
  ],
  muteOff: [
    'เปิดเสียงกลับมาแล้วลูกพี่ ลุยต่อ!',
    'คืนเสียงให้แล้วครับ ฟังต่อได้เลยวัยรุ่น',
  ],
  volUp: [
    'เร่งเสียงให้ดังสะใจแล้วลูกพี่!',
    'จัดให้ครับ เพิ่มเสียงขึ้นอีกนิดให้มันส์ๆ',
    'เพิ่มเสียงให้แล้ววัยรุ่น ตึงๆ ไปเลย',
  ],
  volDown: [
    'เบาเสียงลงให้แล้วลูกพี่ เกรงใจข้างบ้านหน่อย',
    'หรี่เสียงให้เรียบร้อยครับ ชิลๆ เลย',
    'ลดเสียงให้แล้วครับลูกพี่ กำลังดีเลย',
  ],
  seekFwd: [
    'วาร์ปไปข้างหน้า {sec} วิให้แล้วลูกพี่',
    'กรอไปหน้า {sec} วินาทีให้แล้วครับวัยรุ่น',
    'จัดให้ครับ ข้ามไปข้างหน้า {sec} วินาทีเลย',
  ],
  seekBack: [
    'ย้อนกลับไป {sec} วิให้แล้วลูกพี่ ท่อนนี้เด็ดใช่ปะ',
    'กรอกลับ {sec} วินาทีให้เรียบร้อยครับ',
    'จัดไปวัยรุ่น ย้อนให้ {sec} วิ ฟังท่อนนี้ใหม่เลย',
  ],
  fullscreen: [
    'สลับเต็มจอให้แล้วลูกพี่ ดูกันชัดๆ',
    'จัดให้ครับ ปรับโหมดเต็มจอเรียบร้อย',
  ],
  captions: [
    'สลับซับไตเติลให้แล้วลูกพี่ เผื่ออยากร้องตาม',
    'จัดให้ครับ ปรับคำบรรยายให้เรียบร้อย',
  ],
  speed: [
    'ปรับสปีด {spd} เท่าให้แล้วลูกพี่ ซิ่งเลยทีนี้',
    'ตั้งความเร็ว {spd} เท่าให้เรียบร้อยครับวัยรุ่น',
  ],
  search: [
    'เดี๋ยวดีเจไปคุ้ยหา {query} มาให้เลือกก่อนนะลูกพี่',
    'จัดให้ครับ กำลังหาเพลง {query} มาให้จิ้มเลย',
    'รอสักครู่ลูกพี่ กำลังส่องหา {query} ให้เลย',
  ],
  play: [
    'เดี๋ยวจัดให้ลูกพี่ กำลังเปิด {query} ให้เลย!',
    'รอสักครู่ เดี๋ยวดีเจเปิด {query} ให้ฟังครับวัยรุ่น',
    'กำลังจัดให้ครับลูกพี่ เพลง {query} มาแน่ รอแป๊บ',
    'จัดไปลูกพี่ เดี๋ยวดีเจเปิด {query} ให้แบบตึงๆ เลย',
  ],
};

/**
 * Fast rule-based Thai/English YouTube voice intent parser.
 * Returns null if the utterance doesn't match a direct command rule,
 * allowing Local AI Fallback (Ollama) to interpret natural/mood phrases.
 */
export function parseRuleIntent(rawText) {
  const text = (rawText || '').trim();
  if (!text) return { action: 'noop', source: 'rule', raw: text };

  // 1. Skip Ad
  if (/^(ช่วย)?(กด)?(ข้าม|ปิด)โฆษณา(หน่อย|ที|ให้หน่อย)?$/i.test(text) || /^(skip\s*ad|skip)$/i.test(text)) {
    return { action: 'skipAd', reply: pickReply(DJ_REPLIES.skipAd), source: 'rule', raw: text };
  }

  // 2. Play / Pause / Toggle
  if (/^(หยุด|หยุดเล่น|พัก|พอ|พอก่อน|pause|stop)(\s*(เพลง|วิดีโอ|ก่อน|หน่อย|ที))?$/i.test(text)) {
    return { action: 'pause', reply: pickReply(DJ_REPLIES.pause), source: 'rule', raw: text };
  }
  if (/^(เล่นต่อ|เล่น|เปิดต่อ|resume|unpause)(\s*(เพลง|วิดีโอ|หน่อย|ที))?$/i.test(text)) {
    return { action: 'resume', reply: pickReply(DJ_REPLIES.resume), source: 'rule', raw: text };
  }
  if (/^(เล่น\s*\/\s*หยุด|toggle)$/i.test(text)) {
    return { action: 'toggle', reply: pickReply(DJ_REPLIES.toggle), source: 'rule', raw: text };
  }

  // 3. Next / Previous
  if (/^(ช่วย)?(กด)?(เปลี่ยนเพลง|เพลงถัดไป|ถัดไป|ข้ามเพลง|เล่นเพลงถัดไป|next(\s*song|\s*track)?)(หน่อย|ที)?$/i.test(text)) {
    return { action: 'next', reply: pickReply(DJ_REPLIES.next), source: 'rule', raw: text };
  }
  if (/^(ช่วย)?(กด)?(เพลงก่อนหน้า|ก่อนหน้า|ย้อนเพลง|กลับไปเพลงก่อน|previous|prev)(หน่อย|ที)?$/i.test(text)) {
    return { action: 'prev', reply: pickReply(DJ_REPLIES.prev), source: 'rule', raw: text };
  }

  // 4. Volume & Mute (including "เปิดวอลลุ่ม 50%", "ตั้งเสียง 75%")
  const setVolMatch = text.match(/^(?:เปิด|ตั้ง|ปรับ)?\s*(?:วอลลุ่ม|วอลุ่ม|เสียง|volume)\s*(?:เป็น|ที่|สัก)?\s*(\d{1,3})\s*%?(?:\s*เปอร์เซ็นต์)?$/i);
  if (setVolMatch) {
    const vol = Math.max(0, Math.min(100, Number(setVolMatch[1])));
    return { action: 'setVolume', value: vol, reply: pickReply(DJ_REPLIES.setVolume, { vol }), source: 'rule', raw: text };
  }
  if (/^(ปิดเสียง|เงียบ|mute)$/i.test(text)) {
    return { action: 'mute', value: true, reply: pickReply(DJ_REPLIES.muteOn), source: 'rule', raw: text };
  }
  if (/^(เปิดเสียง|เลิกเงียบ|unmute)$/i.test(text)) {
    return { action: 'mute', value: false, reply: pickReply(DJ_REPLIES.muteOff), source: 'rule', raw: text };
  }
  if (/^(เพิ่มเสียง|เร่งเสียง|ดังขึ้น|ดังอีก|volume\s*up)(\s*(หน่อย|อีก))?$/i.test(text)) {
    return { action: 'volUp', reply: pickReply(DJ_REPLIES.volUp), source: 'rule', raw: text };
  }
  if (/^(เบาเสียง|ลดเสียง|หรี่เสียง|เบาลง|volume\s*down)(\s*(หน่อย|อีก))?$/i.test(text)) {
    return { action: 'volDown', reply: pickReply(DJ_REPLIES.volDown), source: 'rule', raw: text };
  }

  // 5. Seek forward / backward (including "เลื่อนไปด้านหน้า 15 วินาที", "ถอยหลัง 20 วินาที")
  const seekFwdMatch = text.match(/^(?:เลื่อนไปด้านหน้า|เลื่อนไปข้างหน้า|เลื่อนไป|กรอไปข้างหน้า|กรอไป|เดินหน้า|ข้ามไป|forward|seek\s*forward)\s*(\d+)?\s*(?:วิ|วินาที|sec|s)?$/i);
  if (seekFwdMatch) {
    const sec = seekFwdMatch[1] ? Number(seekFwdMatch[1]) : 10;
    return { action: 'seek', value: Math.abs(sec), reply: pickReply(DJ_REPLIES.seekFwd, { sec: Math.abs(sec) }), source: 'rule', raw: text };
  }
  const seekBackMatch = text.match(/^(?:เลื่อนถอยหลัง|กรอกลับ|ย้อนกลับ|ถอยหลัง|rewind|seek\s*back)\s*(\d+)?\s*(?:วิ|วินาที|sec|s)?$/i);
  if (seekBackMatch) {
    const sec = seekBackMatch[1] ? Number(seekBackMatch[1]) : 10;
    return { action: 'seek', value: -Math.abs(sec), reply: pickReply(DJ_REPLIES.seekBack, { sec: Math.abs(sec) }), source: 'rule', raw: text };
  }

  // 6. Fullscreen & Captions & Speed
  if (/^(เต็มจอ|ขยายเต็มจอ|ออกจากเต็มจอ|fullscreen)$/i.test(text)) {
    return { action: 'fullscreen', reply: pickReply(DJ_REPLIES.fullscreen), source: 'rule', raw: text };
  }
  if (/^(เปิดคำบรรยาย|ปิดคำบรรยาย|คำบรรยาย|ซับไตเติล|captions|subtitles)$/i.test(text)) {
    return { action: 'captions', reply: pickReply(DJ_REPLIES.captions), source: 'rule', raw: text };
  }
  const speedMatch = text.match(/^(?:ความเร็ว|speed)\s*(\d+(?:\.\d+)?)\s*x?$/i);
  if (speedMatch) {
    const spd = Number(speedMatch[1]);
    return { action: 'speed', value: spd, reply: pickReply(DJ_REPLIES.speed, { spd }), source: 'rule', raw: text };
  }

  // 7. Search only (show list to pick) vs Search & Play immediately
  const searchOnlyMatch = text.match(/^(?:ช่วย)?(?:ค้นหาเพลง|ค้นหา|หาเพลง|หา|ลิสต์เพลง|search(?:\s+for)?)\s+(.+)$/i);
  if (searchOnlyMatch && !/(แล้วเล่นเลย|เล่นเลย|ทันที)$/i.test(text)) {
    const query = searchOnlyMatch[1].trim();
    return { action: 'search', query, reply: pickReply(DJ_REPLIES.search, { query }), source: 'rule', raw: text };
  }

  const playMatch = text.match(/^(?:ช่วย)?(?:เปิดเพลง|เล่นเพลง|อยากฟังเพลง|อยากฟัง|ขอเพลง|เปิด|เล่น|play|ค้นหา(?:เพลง)?\s+(.+?)\s*(?:แล้วเล่นเลย|เล่นเลย|ทันที))\s*(.+)?$/i);
  if (playMatch) {
    const query = (playMatch[1] || playMatch[2] || '').replace(/(แล้วเล่นเลย|เล่นเลย|ทันที|หน่อย|ที)$/i, '').trim();
    if (query) {
      return { action: 'play', query, reply: pickReply(DJ_REPLIES.play, { query }), source: 'rule', raw: text };
    }
  }

  return null;
}

const AI_SYSTEM_PROMPT = `You are a playful, cheeky Thai teen DJ YouTube remote assistant ("ดีเจวัยรุ่นขี้เล่น กวนๆ เป็นกันเอง").
Convert the user's Thai/English voice utterance into ONE JSON object with:
- "action": one of ["play", "search", "pause", "resume", "toggle", "next", "prev", "skipAd", "volUp", "volDown", "setVolume", "mute", "seek", "fullscreen", "captions", "speed"]
- "query": string (required for "play" or "search" — turn mood/vibe requests into a concise YouTube search query)
- "value": number or boolean (for "setVolume" 0-100, "seek" seconds +/-, "mute" boolean, "speed" 0.25-2)
- "reply": short, natural, playful/cheeky Thai teen DJ confirmation phrase (no emojis, spoken smoothly by TTS). Vary wording naturally using casual teen/DJ phrasing like "เดี๋ยวจัดให้ลูกพี่", "รอสักครู่ เดี๋ยวดีเจเปิดให้", "กำลังจัดให้ครับวัยรุ่น", "จัดไปแบบตึงๆ".

Examples:
- "อยากฟังอะไรชิลๆ ตอนฝนตก" -> {"action":"play","query":"เพลงชิลๆ ฟังตอนฝนตก","reply":"เดี๋ยวจัดให้ลูกพี่ รอสักครู่ ดีเจเปิดเพลงชิลๆ ตอนฝนตกให้เลย"}
- "ค้นหาเพลงของ Bodyslam ให้เลือกหน่อย" -> {"action":"search","query":"Bodyslam","reply":"จัดให้ครับวัยรุ่น เดี๋ยวดีเจไปคุ้ยหาเพลง Bodyslam มาให้จิ้ม"}
- "เสียงเบาไปหน่อย" -> {"action":"volUp","reply":"เบาไปเหรอลูกพี่ เดี๋ยวดีเจเร่งเสียงให้ตึงๆ เลย"}
- "เปิดวอลลุ่มสัก 50%" -> {"action":"setVolume","value":50,"reply":"จัดไปลูกพี่ ปรับวอลลุ่ม 50 เปอร์เซ็นต์ให้แล้ว"}`;

async function parseWithOllama(rawText) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      format: 'json',
      options: { temperature: 0.45 },
      messages: [
        { role: 'system', content: AI_SYSTEM_PROMPT },
        { role: 'user', content: rawText },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = await res.json();
  const content = data?.message?.content;
  if (!content) throw new Error('Empty Ollama response');
  const parsed = JSON.parse(content);
  return {
    ...parsed,
    source: 'ollama-local',
    model: OLLAMA_MODEL,
    raw: rawText,
  };
}

async function parseWithGemini(rawText) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `${AI_SYSTEM_PROMPT}\n\nUser: "${rawText}"` }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.45,
      },
    }),
  });
  if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
  const data = await res.json();
  const jsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) throw new Error('Empty AI response');
  const parsed = JSON.parse(jsonText);
  return {
    ...parsed,
    source: 'gemini-api',
    model: GEMINI_MODEL,
    raw: rawText,
  };
}

export async function parseVoiceCommand(rawText) {
  const ruleResult = parseRuleIntent(rawText);
  if (ruleResult) return ruleResult;

  const fallbackQuery = (rawText || '').trim();
  try {
    return await parseWithOllama(rawText);
  } catch (ollamaErr) {
    if (GEMINI_API_KEY) {
      try {
        return await parseWithGemini(rawText);
      } catch (geminiErr) {
        return {
          action: 'play',
          query: fallbackQuery,
          reply: pickReply(DJ_REPLIES.play, { query: fallbackQuery }),
          source: 'fallback-direct',
          error: `${ollamaErr.message}; ${geminiErr.message}`,
          raw: rawText,
        };
      }
    }
    return {
      action: 'play',
      query: fallbackQuery,
      reply: pickReply(DJ_REPLIES.play, { query: fallbackQuery }),
      source: 'fallback-direct',
      error: ollamaErr.message,
      raw: rawText,
    };
  }
}
