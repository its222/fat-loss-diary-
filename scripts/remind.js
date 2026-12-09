#!/usr/bin/env node
/* 推送发送脚本（GitHub Actions 定时运行）
 * 流程：读取 data/subs/*.json（加密订阅）→ 私钥解密 → 按北京时间匹配提醒时刻 → web-push 发送
 * 去重：data/sent-state.json 记录「日期+设备+提醒」已发送标记，防止重复推送
 * 用法：node scripts/remind.js        定时发送到点的提醒
 *       node scripts/remind.js --test 立即发送一条测试通知 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
let webpush = null; // web-push 仅在实际发送时需要（Actions 运行时安装）

const TZ = 'Asia/Shanghai';
const SUB_DIR = path.join(__dirname, '..', 'data', 'subs');
const STATE_FILE = path.join(__dirname, '..', 'data', 'sent-state.json');
const DUE_WINDOW_MIN = 120; // 提醒时刻后 2 小时内补发（容忍 Actions 延迟），之后放弃
const isTest = process.argv.includes('--test');

/* ---------- 时间（北京时间） ---------- */
function beijingNow() {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false
  }).format(now);
  const [h, m] = hm.split(':').map(Number);
  return { date, minutes: h * 60 + m };
}

function parseTime(t) {
  const p = String(t || '').split(':').map(Number);
  if (p.length < 2 || isNaN(p[0]) || isNaN(p[1])) return null;
  return p[0] * 60 + p[1];
}

/* ---------- 解密订阅（与 app.js encryptSubscription 对应） ---------- */
function decryptRecord(rec) {
  const priv = crypto.createPrivateKey({
    key: Buffer.from(process.env.PUSH_RSA_PRIVATE_KEY, 'base64'),
    format: 'der', type: 'pkcs8'
  });
  const aesKey = crypto.privateDecrypt(
    { key: priv, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(rec.k, 'base64')
  );
  const ct = Buffer.from(rec.ct, 'base64');
  const tag = ct.subarray(ct.length - 16);
  const body = ct.subarray(0, ct.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', aesKey, Buffer.from(rec.iv, 'base64'));
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString('utf8'));
}

function loadSubs() {
  if (!fs.existsSync(SUB_DIR)) return [];
  return fs.readdirSync(SUB_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return decryptRecord(JSON.parse(fs.readFileSync(path.join(SUB_DIR, f), 'utf8')));
      } catch (e) {
        console.error('解密失败，跳过 ' + f + ': ' + e.message);
        return null;
      }
    })
    .filter(Boolean);
}

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch (e) { return {}; }
}

function saveState(st) {
  // 只保留当天标记，文件不会膨胀
  const today = beijingNow().date;
  const out = {};
  for (const k of Object.keys(st)) if (k.indexOf(today) === 0) out[k] = st[k];
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(out, null, 2));
}

/* ---------- 发送 ---------- */
async function main() {
  webpush = require('web-push');
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.PUSH_RSA_PRIVATE_KEY) {
    console.error('缺少 Secrets：VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / PUSH_RSA_PRIVATE_KEY');
    process.exit(1);
  }
  webpush.setVapidDetails(
    'mailto:fat-loss-diary@users.noreply.github.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const subs = loadSubs();
  if (subs.length === 0) { console.log('data/subs 目录为空，暂无订阅。'); return; }

  const now = beijingNow();
  const sent = loadState();
  let sentCount = 0;

  for (const rec of subs) {
    const reminders = (rec.reminders || []).filter((r) => r && r.enabled !== false);
    const due = [];
    if (isTest) {
      due.push({ id: 'test', label: '测试', emoji: '✅', text: '这是一条测试通知，每日提醒已配置成功！' });
    } else {
      for (const r of reminders) {
        const t = parseTime(r.time);
        if (t == null) continue;
        const key = now.date + '|' + rec.deviceId + '|' + r.id;
        if (sent[key]) continue;
        if (now.minutes >= t && now.minutes < t + DUE_WINDOW_MIN) due.push(r);
      }
    }
    if (due.length === 0) continue;

    for (const r of due) {
      const payload = JSON.stringify({
        title: (r.emoji || '⏰') + ' 该' + (/餐|加餐/.test(r.label) ? '吃' : '') + r.label + '啦',
        body: r.text || '记得打卡记录哦～',
        url: './index.html',
        tag: r.id
      });
      try {
        await webpush.sendNotification(rec.subscription, payload, {
          TTL: 3600,
          urgency: 'normal'
        });
        sentCount++;
        sent[now.date + '|' + rec.deviceId + '|' + r.id] = true;
        console.log('已发送 [' + r.label + '] → ' + rec.deviceId);
      } catch (e) {
        const code = e && e.statusCode;
        if (code === 404 || code === 410) {
          console.log('订阅已失效（' + code + '），设备 ' + rec.deviceId + '，请在 App 里重新开启提醒。');
        } else {
          console.error('发送失败 [' + r.label + ']: ' + (e && e.message ? e.message : e));
        }
      }
    }
  }

  saveState(sent);
  console.log('本次运行发送 ' + sentCount + ' 条通知（北京时间 ' + now.date + '）');
}

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { decryptRecord, beijingNow, parseTime };