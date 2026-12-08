const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';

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
    return { action: 'skipAd', reply: 'ข้ามโฆษณาให้ครับ', source: 'rule', raw: text };
  }

  // 2. Play / Pause / Toggle
  if (/^(หยุด|หยุดเล่น|พัก|พอ|พอก่อน|pause|stop)(\s*(เพลง|วิดีโอ|ก่อน|หน่อย|ที))?$/i.test(text)) {
    return { action: 'pause', reply: 'หยุดเล่นให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เล่นต่อ|เล่น|เปิดต่อ|resume|unpause)(\s*(เพลง|วิดีโอ|หน่อย|ที))?$/i.test(text)) {
    return { action: 'resume', reply: 'เล่นต่อให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เล่น\s*\/\s*หยุด|toggle)$/i.test(text)) {
    return { action: 'toggle', reply: 'สลับการเล่นให้ครับ', source: 'rule', raw: text };
  }

  // 3. Next / Previous
  if (/^(ช่วย)?(กด)?(เปลี่ยนเพลง|เพลงถัดไป|ถัดไป|ข้ามเพลง|เล่นเพลงถัดไป|next(\s*song|\s*track)?)(หน่อย|ที)?$/i.test(text)) {
    return { action: 'next', reply: 'เปลี่ยนเป็นเพลงถัดไปให้ครับ', source: 'rule', raw: text };
  }
  if (/^(ช่วย)?(กด)?(เพลงก่อนหน้า|ก่อนหน้า|ย้อนเพลง|กลับไปเพลงก่อน|previous|prev)(หน่อย|ที)?$/i.test(text)) {
    return { action: 'prev', reply: 'กลับไปเพลงก่อนหน้าให้ครับ', source: 'rule', raw: text };
  }

  // 4. Volume & Mute (including "เปิดวอลลุ่ม 50%", "ตั้งเสียง 75%")
  const setVolMatch = text.match(/^(?:เปิด|ตั้ง|ปรับ)?\s*(?:วอลลุ่ม|วอลุ่ม|เสียง|volume)\s*(?:เป็น|ที่|สัก)?\s*(\d{1,3})\s*%?(?:\s*เปอร์เซ็นต์)?$/i);
  if (setVolMatch) {
    const vol = Math.max(0, Math.min(100, Number(setVolMatch[1])));
    return { action: 'setVolume', value: vol, reply: `ตั้งระดับเสียง ${vol} เปอร์เซ็นต์ครับ`, source: 'rule', raw: text };
  }
  if (/^(ปิดเสียง|เงียบ|mute)$/i.test(text)) {
    return { action: 'mute', value: true, reply: 'ปิดเสียงให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เปิดเสียง|เลิกเงียบ|unmute)$/i.test(text)) {
    return { action: 'mute', value: false, reply: 'เปิดเสียงให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เพิ่มเสียง|เร่งเสียง|ดังขึ้น|ดังอีก|volume\s*up)(\s*(หน่อย|อีก))?$/i.test(text)) {
    return { action: 'volUp', reply: 'เพิ่มเสียงให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เบาเสียง|ลดเสียง|หรี่เสียง|เบาลง|volume\s*down)(\s*(หน่อย|อีก))?$/i.test(text)) {
    return { action: 'volDown', reply: 'ลดเสียงให้ครับ', source: 'rule', raw: text };
  }

  // 5. Seek forward / backward (including "เลื่อนไปด้านหน้า 15 วินาที", "ถอยหลัง 20 วินาที")
  const seekFwdMatch = text.match(/^(?:เลื่อนไปด้านหน้า|เลื่อนไปข้างหน้า|เลื่อนไป|กรอไปข้างหน้า|กรอไป|เดินหน้า|ข้ามไป|forward|seek\s*forward)\s*(\d+)?\s*(?:วิ|วินาที|sec|s)?$/i);
  if (seekFwdMatch) {
    const sec = seekFwdMatch[1] ? Number(seekFwdMatch[1]) : 10;
    return { action: 'seek', value: Math.abs(sec), reply: `เลื่อนไปข้างหน้า ${Math.abs(sec)} วินาทีครับ`, source: 'rule', raw: text };
  }
  const seekBackMatch = text.match(/^(?:เลื่อนถอยหลัง|กรอกลับ|ย้อนกลับ|ถอยหลัง|rewind|seek\s*back)\s*(\d+)?\s*(?:วิ|วินาที|sec|s)?$/i);
  if (seekBackMatch) {
    const sec = seekBackMatch[1] ? Number(seekBackMatch[1]) : 10;
    return { action: 'seek', value: -Math.abs(sec), reply: `ถอยหลัง ${Math.abs(sec)} วินาทีครับ`, source: 'rule', raw: text };
  }

  // 6. Fullscreen & Captions & Speed
  if (/^(เต็มจอ|ขยายเต็มจอ|ออกจากเต็มจอ|fullscreen)$/i.test(text)) {
    return { action: 'fullscreen', reply: 'สลับโหมดเต็มจอให้ครับ', source: 'rule', raw: text };
  }
  if (/^(เปิดคำบรรยาย|ปิดคำบรรยาย|คำบรรยาย|ซับไตเติล|captions|subtitles)$/i.test(text)) {
    return { action: 'captions', reply: 'สลับคำบรรยายให้ครับ', source: 'rule', raw: text };
  }
  const speedMatch = text.match(/^(?:ความเร็ว|speed)\s*(\d+(?:\.\d+)?)\s*x?$/i);
  if (speedMatch) {
    const spd = Number(speedMatch[1]);
    return { action: 'speed', value: spd, reply: `ตั้งความเร็ว ${spd} เท่าครับ`, source: 'rule', raw: text };
  }

  // 7. Search only (show list to pick) vs Search & Play immediately
  const searchOnlyMatch = text.match(/^(?:ช่วย)?(?:ค้นหาเพลง|ค้นหา|หาเพลง|หา|ลิสต์เพลง|search(?:\s+for)?)\s+(.+)$/i);
  if (searchOnlyMatch && !/(แล้วเล่นเลย|เล่นเลย|ทันที)$/i.test(text)) {
    const query = searchOnlyMatch[1].trim();
    return { action: 'search', query, reply: `ค้นหาเพลง ${query} ให้ครับ`, source: 'rule', raw: text };
  }

  const playMatch = text.match(/^(?:ช่วย)?(?:เปิดเพลง|เล่นเพลง|อยากฟังเพลง|อยากฟัง|ขอเพลง|เปิด|เล่น|play|ค้นหา(?:เพลง)?\s+(.+?)\s*(?:แล้วเล่นเลย|เล่นเลย|ทันที))\s*(.+)?$/i);
  if (playMatch) {
    const query = (playMatch[1] || playMatch[2] || '').replace(/(แล้วเล่นเลย|เล่นเลย|ทันที|หน่อย|ที)$/i, '').trim();
    if (query) {
      return { action: 'play', query, reply: `เปิดเพลง ${query} ให้ครับ`, source: 'rule', raw: text };
    }
  }

  return null;
}

const AI_SYSTEM_PROMPT = `You are a YouTube remote command parser for Thai and English voice commands.
Convert the user's utterance into ONE JSON object with:
- "action": one of ["play", "search", "pause", "resume", "toggle", "next", "prev", "skipAd", "volUp", "volDown", "setVolume", "mute", "seek", "fullscreen", "captions", "speed"]
- "query": string (required for "play" or "search" — turn mood/vibe requests into a concise YouTube search query)
- "value": number or boolean (for "setVolume" 0-100, "seek" seconds +/-, "mute" boolean, "speed" 0.25-2)
- "reply": short Thai confirmation phrase

Examples:
- "อยากฟังอะไรชิลๆ ตอนฝนตก" -> {"action":"play","query":"เพลงชิลๆ ฟังตอนฝนตก","reply":"เปิดเพลงชิลๆ ฟังตอนฝนตกให้ครับ"}
- "ค้นหาเพลงของ Bodyslam ให้เลือกหน่อย" -> {"action":"search","query":"Bodyslam","reply":"ค้นหาเพลงของ Bodyslam ให้ครับ"}
- "เสียงเบาไปหน่อย" -> {"action":"volUp","reply":"เพิ่มเสียงให้ครับ"}
- "เปิดวอลลุ่มสัก 50%" -> {"action":"setVolume","value":50,"reply":"ตั้งเสียง 50% ให้ครับ"}`;

async function parseWithOllama(rawText) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      format: 'json',
      options: { temperature: 0.1 },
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
        temperature: 0.1,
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

  try {
    return await parseWithOllama(rawText);
  } catch (ollamaErr) {
    if (GEMINI_API_KEY) {
      try {
        return await parseWithGemini(rawText);
      } catch (geminiErr) {
        return {
          action: 'play',
          query: rawText.trim(),
          source: 'fallback-direct',
          error: `${ollamaErr.message}; ${geminiErr.message}`,
          raw: rawText,
        };
      }
    }
    return {
      action: 'play',
      query: rawText.trim(),
      source: 'fallback-direct',
      error: ollamaErr.message,
      raw: rawText,
    };
  }
}
