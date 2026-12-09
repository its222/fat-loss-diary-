/* 冒烟测试：用 Node 模拟最小 DOM 环境，验证 app.js 核心逻辑 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* ---------- DOM / 浏览器 API 桩 ---------- */
function stubEl() {
  return {
    innerHTML: '', textContent: '', value: '', disabled: false, files: null,
    style: {}, dataset: {}, width: 0, height: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    getBoundingClientRect() { return { width: 340, height: 200 }; },
    getContext() { return ctxStub; },
    click() {}, appendChild() {}, remove() {}
  };
}

const ctxStub = new Proxy({}, {
  get(t, p) {
    if (p === 'canvas') return stubEl();
    return (...args) => ctxStub;
  },
  set() { return true; }
});

const elements = {};
const documentStub = {
  getElementById(id) {
    if (!elements[id]) elements[id] = stubEl();
    return elements[id];
  },
  querySelectorAll() { return []; },
  addEventListener() {},
  createElement() { return stubEl(); },
  body: { style: {}, appendChild() {} },
  documentElement: {}
};

const storageMap = new Map();
const localStorageStub = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k)
};

const sandbox = {
  console,
  document: documentStub,
  localStorage: localStorageStub,
  navigator: {},
  window: {
    confirm: () => true,
    alert() {},
    scrollTo() {},
    addEventListener() {},
    devicePixelRatio: 2
  },
  getComputedStyle: () => ({ getPropertyValue: () => '#16a34a' }),
  Blob: class { constructor() {} },
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
  FileReader: class { readAsText() {} },
  setTimeout,
  Math, Date, JSON, Number, String, Array, Object, Map, Set, Promise, Error
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const code = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
vm.runInContext(code, sandbox, { filename: 'app.js' });

/* ---------- 断言工具 ---------- */
let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; console.log('  ✓', msg); }
  else { failed++; console.log('  ✗', msg); }
}

/* ---------- 用例 ---------- */
const today = vm.runInContext('todayKey()', sandbox);
console.log('1. 初始状态');
let day = vm.runInContext('dayView("' + today + '")', sandbox);
assert(day.items.length === 13, '默认菜谱共 13 项食物');
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'none', '初始为未打卡');
assert(vm.runInContext('dayView("' + today + '").items.reduce((s,i)=>s+i.kcal,0)', sandbox) === 1237, '默认菜谱合计 1237 kcal');

console.log('2. 全部打卡');
for (let i = 0; i < 13; i++) {
  vm.runInContext('toggleItem("' + today + '",' + i + ')', sandbox);
}
day = vm.runInContext('dayView("' + today + '")', sandbox);
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'full', '13 项全勾后状态为 full');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1237, '已摄入 1237 kcal');
assert(vm.runInContext('calcStreak()', sandbox) === 1, '连续全勤 = 1 天');

console.log('3. 改实际用量/热量');
vm.runInContext('openEditItem("' + today + '", 0)', sandbox);
documentStub.getElementById('editQty').value = '50g（熟重）';
documentStub.getElementById('editKcal').value = '110';
vm.runInContext('saveEditItem("' + today + '", 0)', sandbox);
day = vm.runInContext('dayView("' + today + '")', sandbox);
assert(day.items[0].actualKcal === 110, '实际热量写入 110');
assert(day.items[0].actualQty === '50g（熟重）', '实际用量写入成功');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1171, '已摄入按实际值计算 = 1171');

console.log('4. 恢复默认');
vm.runInContext('resetEditItem("' + today + '", 0)', sandbox);
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1237, '恢复默认后回到 1237');

console.log('5. 体重 / 备注 / 模板目标');
const d = vm.runInContext('ensureDay("' + today + '")', sandbox);
d.weight = 65.5;
d.note = '测试备注';
vm.runInContext('saveState()', sandbox);
assert(vm.runInContext('dayView("' + today + '").weight', sandbox) === 65.5, '体重已保存');
vm.runInContext('handleTemplateField({dataset:{tfield:"target"},value:"1300"})', sandbox);
assert(vm.runInContext('state.template.targetKcal', sandbox) === 1300, '热量目标改为 1300');

console.log('6. 渲染不报错');
let renderOK = true;
try {
  vm.runInContext('renderAll(); switchView("calendar"); switchView("stats"); switchView("settings");', sandbox);
} catch (e) {
  renderOK = false;
  console.log('    渲染异常:', e.message);
}
assert(renderOK, '四个页面渲染全部通过');

console.log('7. 补打卡弹窗');
let modalOK = true;
try {
  const yesterday = vm.runInContext('shiftDays(todayKey(), -1)', sandbox);
  vm.runInContext('openDayModal("' + yesterday + '"); toggleItem("' + yesterday + '", 0); refreshDayModal("' + yesterday + '"); closeModal();', sandbox);
  assert(vm.runInContext('dayStatus(dayView(shiftDays(todayKey(),-1)))', sandbox) === 'partial', '补打卡后昨天状态为 partial');
} catch (e) {
  modalOK = false;
  console.log('    弹窗异常:', e.message);
}
assert(modalOK, '补打卡弹窗流程通过');

console.log('8. 持久化');
const saved = JSON.parse(storageMap.get('fatLossDiary_v1') || 'null');
assert(saved && saved.template.targetKcal === 1300, 'localStorage 已持久化（目标 1300）');
assert(saved && Object.keys(saved.days).length >= 2, '至少 2 天记录已持久化');

console.log('9. 提醒与推送配置');
assert(vm.runInContext('state.reminders.length', sandbox) === 3, '默认 3 条提醒（早/午/晚）');
assert(vm.runInContext('state.reminders[0].time', sandbox) === '07:00', '早餐提醒 07:00');
assert(vm.runInContext('state.reminders.every((r) => r.enabled)', sandbox), '默认全部开启');
assert(vm.runInContext('state.pushEnabled', sandbox) === false, '默认未开启推送');
assert(vm.runInContext('PUSH_CONFIG.repo', sandbox) === 'its222/fat-loss-diary-', '推送仓库已配置');
assert(vm.runInContext('typeof renderReminderCard()', sandbox) === 'string', '提醒卡片渲染成功');
assert(vm.runInContext('renderReminderCard()', sandbox).indexOf('每日提醒') >= 0, '提醒卡片含标题');
assert(vm.runInContext('typeof syncSubscription', sandbox) === 'function', 'syncSubscription 已定义');
assert(vm.runInContext('typeof enablePush', sandbox) === 'function' && vm.runInContext('typeof disablePush', sandbox) === 'function', '开关推送函数已定义');

console.log('10. 提醒时间修改持久化');
vm.runInContext('state.reminders[1].time = "12:00"; state.reminders[1].enabled = false; saveState()', sandbox);
const saved2 = JSON.parse(storageMap.get('fatLossDiary_v1'));
assert(saved2.reminders[1].time === '12:00', '提醒时间改动已持久化');
assert(saved2.reminders[1].enabled === false, '提醒开关改动已持久化');
assert(typeof saved2.deviceId === 'string' && saved2.deviceId.length > 0, 'deviceId 已生成并持久化');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed > 0 ? 1 : 0);
