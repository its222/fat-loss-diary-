#!/usr/bin/env node
/* 推送加密往返测试：
 * 1) 用与浏览器相同的 WebCrypto（RSA-OAEP + AES-GCM）按 app.js 的格式加密订阅
 * 2) 用 scripts/remind.js 的 decryptRecord 解密
 * 3) 验证明文一致 —— 保证 Actions 后端能解开 App 提交的订阅文件 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const keys = JSON.parse(fs.readFileSync(path.join(__dirname, 'push-keys.local.json'), 'utf8'));
const { decryptRecord } = require(path.join(__dirname, '..', 'scripts', 'remind.js'));
process.env.PUSH_RSA_PRIVATE_KEY = keys.PUSH_RSA_PRIVATE_KEY;

function b64ToBytes(b64) {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}
function bytesToB64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

/* 与 app.js encryptSubscription 相同的混合加密 */
async function encryptSubscription(record) {
  const plain = new TextEncoder().encode(JSON.stringify(record));
  const aesKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await crypto.subtle.importKey('raw', aesKey, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aes, plain));
  const rsaPub = await crypto.subtle.importKey(
    'spki', b64ToBytes(keys.PUSH_RSA_PUBLIC_KEY),
    { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']
  );
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsaPub, aesKey));
  return { v: 1, k: bytesToB64(wrapped), iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

(async () => {
  let passed = 0, failed = 0;
  const ok = (cond, msg) => {
    if (cond) { passed++; console.log('  ✓', msg); } else { failed++; console.log('  ✗', msg); }
  };

  const record = {
    subscription: {
      endpoint: 'https://web.push.apple.com/TEST-endpoint-1234567890',
      expirationTime: null,
      keys: { p256dh: 'BPtest-public-key', auth: 'auth-secret' }
    },
    reminders: [
      { id: 'breakfast', label: '早餐', time: '07:00', enabled: true, emoji: '🌅', text: '该吃早餐啦' },
      { id: 'lunch', label: '午餐', time: '12:00', enabled: false, emoji: '🍱', text: '午餐时间到' }
    ],
    deviceId: 'xtest123',
    updatedAt: '2026-12-09T00:00:00.000Z'
  };

  console.log('1. 浏览器格式加密');
  const enc = await encryptSubscription(record);
  ok(enc && enc.v === 1 && enc.k && enc.iv && enc.ct, '生成 {v,k,iv,ct} 加密信封');

  console.log('2. remind.js 解密');
  const dec = decryptRecord(enc);
  ok(JSON.stringify(dec) === JSON.stringify(record), '解密后明文完全一致');
  ok(dec.subscription.endpoint === record.subscription.endpoint, 'endpoint 无损还原');
  ok(dec.reminders.length === 2 && dec.reminders[1].enabled === false, '提醒配置无损还原');

  console.log('3. 防篡改');
  const tampered = Object.assign({}, enc, { ct: enc.ct.slice(0, -4) + 'AAAA' });
  let threw = false;
  try { decryptRecord(tampered); } catch (e) { threw = true; }
  ok(threw, '密文被篡改时解密正确报错（GCM 认证失败）');

  console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
  process.exit(failed > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });