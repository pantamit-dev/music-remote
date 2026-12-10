import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRuleIntent } from '../intent-parser.mjs';

test('parseRuleIntent matches natural Thai volume phrasings immediately via rule', () => {
  const up = parseRuleIntent('ปรับเพิ่มเสียงเพลงหน่อย');
  assert.equal(up?.action, 'volUp');
  assert.equal(up?.source, 'rule');

  const down = parseRuleIntent('ลดเสียงเพลงลงหน่อย');
  assert.equal(down?.action, 'volDown');
  assert.equal(down?.source, 'rule');

  const exact = parseRuleIntent('ปรับเสียงเพลงเป็น 65%');
  assert.equal(exact?.action, 'setVolume');
  assert.equal(exact?.value, 65);
  assert.equal(exact?.source, 'rule');

  const play = parseRuleIntent('ค้นหาเพลง แสงสุดท้าย');
  assert.equal(play?.action, 'play');
  assert.equal(play?.query, 'แสงสุดท้าย');
});

test('POST /api/voice volUp/volDown respects pre-duck baseVolume instead of ducked 10%', async () => {
  const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3456';
  const getStatus = async () => (await fetch(`${baseUrl}/api/status`)).json();
  const control = async (action, value) =>
    (await fetch(`${baseUrl}/api/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, value }),
    })).json();
  const voice = async (text, baseVolume) =>
    (await fetch(`${baseUrl}/api/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, baseVolume }),
    })).json();

  const initial = await getStatus();
  if (!initial.braveConnected || !initial.hasVideo) {
    return; // Skip live Brave integration check if Brave is not open
  }

  // Simulate Auto-Duck: real volume was 50%, ducked down to 10%
  await control('setVolume', 10);
  const upRes = await voice('เพิ่มเสียงเพลง', 50);
  assert.equal(upRes.parsed?.action, 'volUp');
  assert.equal(upRes.result?.volume, 60, `Expected 60% from baseVolume=50, got ${upRes.result?.volume}`);

  // Simulate Auto-Duck again: real volume was 60%, ducked down to 10%
  await control('setVolume', 10);
  const downRes = await voice('ลดเสียงเพลง', 60);
  assert.equal(downRes.parsed?.action, 'volDown');
  assert.equal(downRes.result?.volume, 50, `Expected 50% from baseVolume=60, got ${downRes.result?.volume}`);
});
