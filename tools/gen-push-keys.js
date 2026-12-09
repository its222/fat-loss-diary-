#!/usr/bin/env node
/* 生成 Web Push 推送密钥（VAPID / ECDSA P-256）与订阅加密密钥（RSA-2048）
 * 用法：node tools/gen-push-keys.js
 * 输出：GitHub Secrets 待粘贴项 + app.js 待嵌入公钥；同时写入 tools/push-keys.local.json（已 gitignore） */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function b64(buf) { return Buffer.from(buf).toString('base64'); }
function b64url(buf) { return Buffer.from(buf).toString('base64url'); }

/* ---- VAPID：ECDSA P-256（web-push 标准格式：公钥=未压缩点 65 字节，私钥=d 32 字节） ---- */
const ec = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pubJwk = ec.publicKey.export({ format: 'jwk' });
const privJwk = ec.privateKey.export({ format: 'jwk' });
const vapidPublic = b64url(Buffer.concat([
  Buffer.from([4]),
  Buffer.from(pubJwk.x, 'base64url'),
  Buffer.from(pubJwk.y, 'base64url')
]));
const vapidPrivate = b64url(Buffer.from(privJwk.d, 'base64url'));

/* ---- RSA-2048：加密推送订阅（公钥嵌入 App，私钥只存 Actions Secrets） ---- */
const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const rsaPubB64 = rsa.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const rsaPrivB64 = rsa.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');

const local = {
  VAPID_PUBLIC_KEY: vapidPublic,
  VAPID_PRIVATE_KEY: vapidPrivate,
  PUSH_RSA_PUBLIC_KEY: rsaPubB64,
  PUSH_RSA_PRIVATE_KEY: rsaPrivB64
};
const outFile = path.join(__dirname, 'push-keys.local.json');
fs.writeFileSync(outFile, JSON.stringify(local, null, 2), { mode: 0o600 });

console.log('=== 1) 待粘贴到 GitHub 仓库 Settings → Secrets and variables → Actions ===');
console.log('VAPID_PUBLIC_KEY =', vapidPublic);
console.log('VAPID_PRIVATE_KEY =', vapidPrivate);
console.log('PUSH_RSA_PRIVATE_KEY =', rsaPrivB64);
console.log('');
console.log('=== 2) 待嵌入 app.js 的 PUSH_CONFIG（公钥，可公开） ===');
console.log("  vapidPublicKey: '" + vapidPublic + "',");
console.log("  rsaPublicKey: '" + rsaPubB64 + "'");
console.log('');
console.log('密钥已保存到：' + outFile + '（勿提交到仓库）');