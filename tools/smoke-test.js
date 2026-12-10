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
const qsaMap = {}; /* querySelector 命名元素，用于验证 DOM 显示同步 */
const documentStub = {
  getElementById(id) {
    if (!elements[id]) elements[id] = stubEl();
    return elements[id];
  },
  querySelector(sel) {
    if (!qsaMap[sel]) qsaMap[sel] = stubEl();
    return qsaMap[sel];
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
assert(vm.runInContext('dayView("' + today + '").items.reduce((s,i)=>s+i.kcal,0)', sandbox) === 1247, '默认菜谱合计 1247 kcal（按权威热量密度换算）');

console.log('2. 全部打卡');
for (let i = 0; i < 13; i++) {
  vm.runInContext('toggleItem("' + today + '",' + i + ')', sandbox);
}
day = vm.runInContext('dayView("' + today + '")', sandbox);
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'full', '13 项全勾后状态为 full');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247, '已摄入 1247 kcal');
assert(vm.runInContext('calcStreak()', sandbox) === 1, '连续全勤 = 1 天');

console.log('3. 改实际用量/热量');
vm.runInContext('openEditItem("' + today + '", 0)', sandbox);
documentStub.getElementById('editQty').value = '50g（熟重）';
documentStub.getElementById('editKcal').value = '110';
vm.runInContext('saveEditItem("' + today + '", 0)', sandbox);
day = vm.runInContext('dayView("' + today + '")', sandbox);
assert(day.items[0].actualKcal === 110, '实际热量写入 110');
assert(day.items[0].actualQty === '50g（熟重）', '实际用量写入成功');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1179, '已摄入按实际值计算 = 1179');

console.log('4. 恢复默认');
vm.runInContext('resetEditItem("' + today + '", 0)', sandbox);
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247, '恢复默认后回到 1247');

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

console.log('11. 克重→热量自动换算');
assert(vm.runInContext('parseGrams("80g（熟重）")', sandbox) === 80, 'parseGrams 解析「80g（熟重）」= 80');
assert(vm.runInContext('parseGrams("150 克")', sandbox) === 150, 'parseGrams 解析「150 克」= 150');
assert(vm.runInContext('parseGrams("1个")', sandbox) === 0, 'parseGrams 解析「1个」= 0');
assert(vm.runInContext('calcKcal("150g", 116)', sandbox) === 174, 'calcKcal 150g×116kcal/100g = 174');
assert(vm.runInContext('lookupFood("熟米饭").kcal100', sandbox) === 116, 'lookupFood 熟米饭 = 116 kcal/100g');
assert(vm.runInContext('lookupFood("鸡胸肉（生）").kcal100', sandbox) === 120, 'lookupFood 鸡胸肉 = 120 kcal/100g（生重）');
assert(vm.runInContext('lookupFood("牛肉").kcal100', sandbox) === 140, 'lookupFood 牛肉 = 140 kcal/100g（生重）');
assert(vm.runInContext('lookupFood("虾仁").kcal100', sandbox) === 85, 'lookupFood 虾仁 = 85 kcal/100g（生重）');
assert(vm.runInContext('lookupFood("西兰花") != null', sandbox), 'lookupFood 西兰花可匹配');
assert(vm.runInContext('lookupFood("不存在的食物xyz")', sandbox) === null, '未知食物返回 null');

// 模板改克重自动重算
vm.runInContext('handleTemplateField({dataset:{tfield:"item-qty",item:"m5"},value:"200g"})', sandbox);
const m5 = vm.runInContext('findItem("m5").item', sandbox);
assert(m5.qty === '200g', '模板克重改为 200g');
assert(m5.kcal === 232, '自动换算：200g 熟米饭 = 232 kcal');

// 改热量密度也自动重算
vm.runInContext('handleTemplateField({dataset:{tfield:"item-kcal100",item:"m5"},value:"130"})', sandbox);
assert(vm.runInContext('findItem("m5").item.kcal', sandbox) === 260, '密度改 130 后 200g = 260 kcal');

// 名称匹配自动带出密度
vm.runInContext('handleTemplateField({dataset:{tfield:"item-name",item:"m5"},value:"虾仁"})', sandbox);
assert(vm.runInContext('findItem("m5").item.kcal100', sandbox) === 85, '名称改为虾仁自动带出 85 kcal/100g');
assert(vm.runInContext('findItem("m5").item.kcal', sandbox) === 170, '换算为 200g 虾仁 = 170 kcal');

// 关闭自动换算后不重算
vm.runInContext('handleTemplateField({dataset:{tfield:"auto-kcal"},checked:false})', sandbox);
vm.runInContext('handleTemplateField({dataset:{tfield:"item-qty",item:"m5"},value:"100g"})', sandbox);
assert(vm.runInContext('findItem("m5").item.kcal', sandbox) === 170, '关闭自动换算后 kcal 不变');
vm.runInContext('handleTemplateField({dataset:{tfield:"auto-kcal"},checked:true})', sandbox);

// 界面输入框数字实时同步（回归：换算后 UI 显示不更新的 bug）
const m5row = qsaMap['[data-tfield="item-kcal"][data-item="m5"]'];
const m5row100 = qsaMap['[data-tfield="item-kcal100"][data-item="m5"]'];
vm.runInContext('handleTemplateField({dataset:{tfield:"item-qty",item:"m5"},value:"300g"})', sandbox);
assert(m5row.value === '255', '克重改 300g 后界面 kcal 输入框实时更新为 255（300×85/100）');
assert(m5row100.value === '85', '界面 kcal/100g 输入框同步显示 85');
assert(vm.runInContext('findItem("m5").item.kcal', sandbox) === 255, '数据同步更新为 255');

console.log('12. 运动消耗与热量盈余');
vm.runInContext('ensureDay("' + today + '").exercise = []; saveState()', sandbox);
assert(vm.runInContext('dayBurned(dayView("' + today + '"))', sandbox) === 0, '初始运动消耗 0');
vm.runInContext('saveExercise("' + today + '", null)', sandbox); // 弹窗字段为空 → 名称「运动」kcal 0
assert(vm.runInContext('dayView("' + today + '").exercise.length', sandbox) === 1, '新增运动记录 1 条');
vm.runInContext('openExerciseModal("' + today + '", 0)', sandbox);
documentStub.getElementById('exName').value = '慢跑 30 分钟';
documentStub.getElementById('exKcal').value = '250';
vm.runInContext('saveExercise("' + today + '", 0)', sandbox);
assert(vm.runInContext('dayBurned(dayView("' + today + '"))', sandbox) === 250, '运动消耗 = 250 kcal');
// 摄入 1247（全部打卡）− 目标 1300（步骤5改过）− 250 = -303
assert(vm.runInContext('dayBalance(dayView("' + today + '"))', sandbox) === -303, '热量盈余 = 1247 − 1300 − 250 = −303（缺口）');
vm.runInContext('delExercise("' + today + '", 0)', sandbox);
assert(vm.runInContext('dayBurned(dayView("' + today + '"))', sandbox) === 0, '删除运动后消耗回 0');
assert(vm.runInContext('typeof renderExerciseCard(dayView("' + today + '"), "' + today + '")', sandbox) === 'string', '运动卡片渲染成功');

console.log('13. 新数据结构持久化与迁移');
const saved3 = JSON.parse(storageMap.get('fatLossDiary_v1'));
assert(saved3.template.autoKcal === true, 'autoKcal 已持久化');
assert(saved3.days[today].items[0].kcal100 === 223, '食物热量密度已持久化（馒头 223）');
assert(Array.isArray(saved3.days[today].exercise), 'exercise 数组已持久化');
const migrated = vm.runInContext('migrate({template:{targetKcal:1200,meals:[{id:"x",name:"餐",items:[{id:"y",name:"熟米饭",qty:"100g",kcal:116}]}]},days:{"2026-01-01":{items:[{name:"熟米饭",qty:"100g",kcal:116}],weight:null,note:""}}})', sandbox);
assert(migrated.template.autoKcal === true, '迁移补 autoKcal');
assert(migrated.template.meals[0].items[0].kcal100 === 116, '迁移补 kcal100');
assert(Array.isArray(migrated.days['2026-01-01'].exercise), '迁移补 exercise 数组');

console.log('14. 恢复默认食谱');
// 先把模板改乱
vm.runInContext('state.template.meals = [{id:"z",name:"随便",items:[{id:"z1",name:"xx",qty:"1g",kcal:5,kcal100:500}]}]; state.template.targetKcal = 999; saveState()', sandbox);
let confirmCalled = 0;
sandbox.window.confirm = () => { confirmCalled++; return true; };
vm.runInContext('resetTemplate()', sandbox);
assert(confirmCalled === 0, '恢复默认食谱不弹任何确认框');
assert(vm.runInContext('state.template.meals.length', sandbox) === 4, '恢复为 4 个餐次');
assert(vm.runInContext('state.template.meals.reduce((s,m)=>s+m.items.length,0)', sandbox) === 13, '恢复为 13 项默认食物');
assert(vm.runInContext('state.template.meals[2].items[0].name', sandbox) === '熟米饭', '午餐主食恢复为熟米饭');
assert(vm.runInContext('state.template.targetKcal', sandbox) === 999, '热量目标保留（不被重置）');
const saved4 = JSON.parse(storageMap.get('fatLossDiary_v1'));
assert(saved4.template.meals.length === 4, '恢复结果已自动持久化');

console.log('15. 热量表：扩充 + 查看/修改 + 自动换算');
assert(vm.runInContext('FOOD_DB.length', sandbox) >= 80, '内置热量库扩充至 ' + vm.runInContext('FOOD_DB.length', sandbox) + ' 项（≥80）');
const saved5 = JSON.parse(storageMap.get('fatLossDiary_v1'));
assert(Array.isArray(saved5.foodDb) && saved5.foodDb.length === vm.runInContext('FOOD_DB.length', sandbox), '热量表已初始化并持久化');
assert(vm.runInContext('state.foodDb[0].id', sandbox) === 'f0', '热量表条目带稳定 id');
// 精确匹配优先，避免「脱脂牛奶」误命中「牛奶」
assert(vm.runInContext('lookupFood("脱脂牛奶").kcal100', sandbox) === 34, '脱脂牛奶精确匹配 34 kcal/100g');
assert(vm.runInContext('lookupFood("牛奶").kcal100', sandbox) === 61, '牛奶仍匹配全脂 61 kcal/100g');
assert(vm.runInContext('lookupFood("蓝莓").kcal100', sandbox) === 57, '新增食物可查询：蓝莓 57');
assert(vm.runInContext('lookupFood("薯片").kcal100', sandbox) === 536, '新增食物可查询：薯片 536');
assert(vm.runInContext('lookupFood("熟面条").kcal100', sandbox) === 110, '新增食物可查询：熟面条 110');
// 新增自定义条目
vm.runInContext('openFoodModal(null)', sandbox);
documentStub.getElementById('foodName').value = '荞麦面';
documentStub.getElementById('foodKeys').value = '荞麦面，苦荞面';
documentStub.getElementById('foodKcal100').value = '132';
documentStub.getElementById('foodBasis').value = '熟重';
documentStub.getElementById('foodSrc').value = '自定义测试';
vm.runInContext('saveFood(null)', sandbox);
assert(vm.runInContext('lookupFood("苦荞面").kcal100', sandbox) === 132, '新增条目可被关键词匹配（苦荞面 132）');
// 修改条目 → 自动换算即时用新密度
const foodId = vm.runInContext('state.foodDb.find(f=>f.name==="荞麦面").id', sandbox);
vm.runInContext('openFoodModal("' + foodId + '")', sandbox);
documentStub.getElementById('foodKcal100').value = '150';
vm.runInContext('saveFood("' + foodId + '")', sandbox);
assert(vm.runInContext('lookupFood("荞麦面").kcal100', sandbox) === 150, '修改热量密度生效（150）');
vm.runInContext('handleTemplateField({dataset:{tfield:"item-name",item:"m5"},value:"荞麦面"})', sandbox);
assert(vm.runInContext('findItem("m5").item.kcal100', sandbox) === 150, '菜谱改名自动带出修改后的密度 150');
// 删除条目
vm.runInContext('delFood("' + foodId + '")', sandbox);
assert(vm.runInContext('lookupFood("荞麦面")', sandbox) === null, '删除后不再匹配');
assert(vm.runInContext('state.foodDb.length', sandbox) === vm.runInContext('FOOD_DB.length', sandbox), '删除后条目数回到内置数量');
// 恢复默认热量表（不弹确认）
confirmCalled = 0;
vm.runInContext('state.foodDb = []; resetFoodDb()', sandbox);
assert(confirmCalled === 0, '恢复默认热量表不弹确认框');
assert(vm.runInContext('state.foodDb.length', sandbox) === vm.runInContext('FOOD_DB.length', sandbox), '恢复默认后回到内置全部条目');
assert(vm.runInContext('typeof filterFoodRows', sandbox) === 'function', '热量表搜索函数存在');
// 旧备份迁移补 foodDb
const migrated2 = vm.runInContext('migrate({template:{targetKcal:1000,meals:[]},days:{}})', sandbox);
assert(Array.isArray(migrated2.foodDb) && migrated2.foodDb.length > 0, '旧数据迁移补热量表');
assert(vm.runInContext('typeof renderFoodDbCard()', sandbox) === 'string', '热量表设置卡片渲染成功');

console.log('16. 餐次小计与菜谱合计');
// 回到默认菜谱再验证（早餐 264 / 加餐 120 / 午餐 439 / 晚餐 424 / 合计 1247）
vm.runInContext('resetTemplate()', sandbox);
assert(vm.runInContext('tplMealKcal("breakfast")', sandbox) === 264, '早餐小计 = 264（178+70+16）');
assert(vm.runInContext('tplMealKcal("snack")', sandbox) === 120, '上午加餐小计 = 120');
assert(vm.runInContext('tplMealKcal("lunch")', sandbox) === 439, '午餐小计 = 439（174+120+55+90）');
assert(vm.runInContext('tplMealKcal("dinner")', sandbox) === 424, '晚餐小计 = 424（116+112+51+55+90）');
assert(vm.runInContext('tplTotalKcal()', sandbox) === 1247, '菜谱合计 = 1247');
// 修改单项 → 小计与合计联动
vm.runInContext('handleTemplateField({dataset:{tfield:"item-qty",item:"m5"},value:"200g"})', sandbox);
assert(vm.runInContext('tplMealKcal("lunch")', sandbox) === 497, '改 200g 熟米饭后午餐小计 = 497（232+120+55+90）');
assert(vm.runInContext('tplTotalKcal()', sandbox) === 1305, '菜谱合计联动 = 1305');
// 手动改单项热量也联动
vm.runInContext('handleTemplateField({dataset:{tfield:"item-kcal",item:"m5"},value:"100"})', sandbox);
assert(vm.runInContext('tplMealKcal("lunch")', sandbox) === 365, '手动改 100 kcal 后午餐小计 = 365');
// 就地刷新 DOM 显示（不重渲染不丢焦点）
vm.runInContext('syncTplSums()', sandbox);
assert(documentStub.getElementById('mealSum_lunch').textContent === '小计 365 kcal', '午餐小计行就地更新为 365');
assert(documentStub.getElementById('tplTotal').innerHTML.indexOf('1173') >= 0, '合计行就地更新为 1173');
assert(documentStub.getElementById('tplTotal').innerHTML.indexOf('目标 999') >= 0, '合计行显示热量目标 999（测试14改过）');
// 渲染输出包含小计/合计元素
vm.runInContext('renderSettings()', sandbox);
const settingsHtml = documentStub.getElementById('settingsContent').innerHTML;
assert(settingsHtml.indexOf('mealSum_breakfast') >= 0, '设置页渲染出餐次小计行');
assert(settingsHtml.indexOf('tplTotal') >= 0, '设置页渲染出菜谱合计行');
// 增删食物后 renderAll 自然刷新统计
vm.runInContext('addItem("snack")', sandbox);
assert(vm.runInContext('tplMealKcal("snack")', sandbox) === 220, '加餐添加食物后小计 = 220');
vm.runInContext('delItem(state.template.meals[1].items[state.template.meals[1].items.length-1].id)', sandbox);
assert(vm.runInContext('tplMealKcal("snack")', sandbox) === 120, '删除后小计回 120');
assert(vm.runInContext('tplTotalKcal()', sandbox) === 1173, '合计保持 1173');

console.log('17. 提醒脚本辅助函数（scripts/remind.js）');
const remind = require(path.join(__dirname, '..', 'scripts', 'remind.js'));
assert(remind.parseTime('07:00') === 420, 'parseTime("07:00") = 420');
assert(remind.parseTime('23:59') === 1439, 'parseTime("23:59") = 1439');
assert(remind.parseTime('bad') === null && remind.parseTime('') === null, 'parseTime 非法输入返回 null');
assert(remind.cleanB64Url('  "ABcd-123="\n') === 'ABcd-123', 'cleanB64Url：去引号/空白/结尾等号');
assert(remind.cleanB64Url('ab+/cd==') === 'ab-_cd', 'cleanB64Url：标准 Base64 → base64url');
assert(remind.cleanB64(' abc\nDEF= ') === 'abcDEF=', 'cleanB64：去空白引号但保留填充等号');
const p = JSON.parse(remind.buildPayload({ id: 'lunch', label: '午餐', emoji: '🍱', text: 'x' }));
assert(p.title === '🍱 该吃午餐啦' && p.tag === 'lunch', 'buildPayload：餐次标题带「吃」');
const p2 = JSON.parse(remind.buildPayload({ id: 'w', label: '喝水', text: '' }));
assert(p2.title === '⏰ 该喝水啦' && p2.body === '记得打卡记录哦～', 'buildPayload：非餐次无「吃」+ 默认文案');
const nowCN = remind.beijingNow();
assert(/^\d{4}-\d{2}-\d{2}$/.test(nowCN.date) && nowCN.minutes >= 0 && nowCN.minutes < 1440, 'beijingNow 返回北京时间 date/minutes');

console.log('18. 额外摄入：增 / 改 / 删 + 热量表自动换算');
assert(vm.runInContext('typeof openExtraModal', sandbox) === 'function', 'openExtraModal 函数存在');
assert(vm.runInContext('typeof saveExtra', sandbox) === 'function', 'saveExtra 函数存在');
assert(vm.runInContext('typeof delDayItem', sandbox) === 'function', 'delDayItem 函数存在');
const baseConsumed = vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox);
assert(baseConsumed === 1247, '添加前已摄入 = 1247（全部计划项已打卡）');
// 模拟弹窗输入：名称查热量表 + 克重自动换算
vm.runInContext('openExtraModal("' + today + '", null)', sandbox);
documentStub.getElementById('extraName').value = '薯片';
documentStub.getElementById('extraQty').value = '50g';
vm.runInContext('refreshExtraHint()', sandbox);
assert(documentStub.getElementById('extraKcal').value === '268', '「薯片 50g」自动换算 = 268 kcal（536/100g）');
assert(documentStub.getElementById('extraHint').textContent.indexOf('536') >= 0, '提示回显热量表密度 536 kcal/100g');
documentStub.getElementById('extraTag').value = '下午茶';
vm.runInContext('saveExtra("' + today + '", null)', sandbox);
let day18 = vm.runInContext('dayView("' + today + '")', sandbox);
assert(day18.items.length === 14, '新增后当天共 14 项');
const extra13 = day18.items[13];
assert(extra13.extra === true && extra13.checked === true, '新增条目标记 extra 且默认计入');
assert(extra13.kcal === 268 && extra13.kcal100 === 536 && extra13.tag === '下午茶', '新增条目热量/密度/标签正确');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247 + 268, '已摄入计入额外摄入 = 1515');
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'full', '计划项全勾时仍为 full（额外不影响全勤）');
// 取消勾选额外摄入 → 不计热量，也不影响全勤
vm.runInContext('toggleItem("' + today + '", 13)', sandbox);
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247, '取消勾选后不计额外热量');
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'full', '取消勾选额外摄入仍是 full');
// 修改：名称 + 克重重新自动换算
vm.runInContext('openExtraModal("' + today + '", 13)', sandbox);
documentStub.getElementById('extraName').value = '鸡胸肉';
documentStub.getElementById('extraQty').value = '150g';
vm.runInContext('refreshExtraHint()', sandbox);
assert(documentStub.getElementById('extraKcal').value === '180', '「鸡胸肉 150g」自动换算 = 180 kcal（120/100g）');
vm.runInContext('saveExtra("' + today + '", 13)', sandbox);
day18 = vm.runInContext('dayView("' + today + '")', sandbox);
assert(day18.items[13].name === '鸡胸肉' && day18.items[13].kcal === 180 && day18.items[13].kcal100 === 120, '修改后名称/热量/密度更新');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247, '修改后仍未勾选，不计热量');
vm.runInContext('toggleItem("' + today + '", 13)', sandbox);
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247 + 180, '勾选后计入 180 kcal');
// 渲染：额外摄入卡片出现在今日打卡页
vm.runInContext('renderToday()', sandbox);
const todayHtml = documentStub.getElementById('mealList').innerHTML;
assert(todayHtml.indexOf('额外摄入') >= 0 && todayHtml.indexOf('add-extra') >= 0, '打卡页渲染出额外摄入卡片与添加按钮');
assert(todayHtml.indexOf('extra-tag') >= 0 && todayHtml.indexOf('鸡胸肉') >= 0, '额外条目带「额外」标签渲染');
assert(vm.runInContext('renderExtraCard(dayView("' + today + '"), "' + today + '", "")', sandbox).indexOf('+180 kcal') >= 0, '卡片小计 = +180 kcal');
// 删除额外条目
vm.runInContext('delDayItem("' + today + '", 13)', sandbox);
assert(vm.runInContext('dayView("' + today + '").items.length', sandbox) === 13, '删除额外条目后回到 13 项');
assert(vm.runInContext('dayConsumed(dayView("' + today + '"))', sandbox) === 1247, '删除后已摄入回到 1247');
// 计划内条目也可删除（今天不吃这项）
vm.runInContext('delDayItem("' + today + '", 0)', sandbox);
assert(vm.runInContext('dayView("' + today + '").items.length', sandbox) === 12, '计划内条目删除成功');
assert(vm.runInContext('dayStatus(dayView("' + today + '"))', sandbox) === 'full', '删除已打卡计划项后其余仍全勾 = full');
// 持久化：extra 字段与标签随当日记录存盘
const saved6 = JSON.parse(storageMap.get('fatLossDiary_v1'));
assert(saved6.days[today].items.every((it) => !it.extra), '当前无额外条目（已删除）');
vm.runInContext('openExtraModal("' + today + '", null)', sandbox);
documentStub.getElementById('extraName').value = '神秘零食';
documentStub.getElementById('extraQty').value = '100g';
documentStub.getElementById('extraKcal').value = '300';
vm.runInContext('saveExtra("' + today + '", null)', sandbox);
const saved7 = JSON.parse(storageMap.get('fatLossDiary_v1'));
const persistedExtra = saved7.days[today].items.find((it) => it.extra);
assert(persistedExtra && persistedExtra.name === '神秘零食' && persistedExtra.kcal === 300, '额外条目（未匹配热量表）持久化并保留手填热量');
// 补打卡弹窗同样含额外摄入卡片
vm.runInContext('openDayModal("' + today + '")', sandbox);
assert(documentStub.getElementById('modalCard').innerHTML.indexOf('add-extra') >= 0, '补打卡弹窗含额外摄入添加按钮');
vm.runInContext('closeModal()', sandbox);

console.log('19. 热量表卡片可折叠（设置页，默认收起）');
assert(vm.runInContext('typeof toggleFoodDb', sandbox) === 'function', 'toggleFoodDb 函数存在');
assert(vm.runInContext('foodDbOpen', sandbox) === false, '默认收起（foodDbOpen = false）');
const fdbClosedHtml = vm.runInContext('renderFoodDbCard()', sandbox);
assert(fdbClosedHtml.indexOf('toggle-food-db') >= 0, '收起时渲染折叠头（可点击展开）');
assert(fdbClosedHtml.indexOf('foodSearch') < 0 && fdbClosedHtml.indexOf('fdb-row') < 0, '收起时不渲染搜索框与食物列表');
assert(fdbClosedHtml.indexOf('fdb-collapsed-hint') >= 0, '收起时显示展开提示文案');
// 点击展开
vm.runInContext('toggleFoodDb()', sandbox);
assert(vm.runInContext('foodDbOpen', sandbox) === true, '点击后展开（foodDbOpen = true）');
const fdbOpenHtml = vm.runInContext('renderFoodDbCard()', sandbox);
assert(fdbOpenHtml.indexOf('foodSearch') >= 0 && fdbOpenHtml.indexOf('fdb-row') >= 0, '展开后渲染搜索框与食物列表');
assert(fdbOpenHtml.indexOf('收起') >= 0, '展开后折叠头提示可收起');
// 增删改食物后折叠状态保持（saveFood/delFood → renderAll 不重置模块状态）
vm.runInContext('openFoodModal(null)', sandbox);
documentStub.getElementById('foodName').value = '折叠测试';
documentStub.getElementById('foodKcal100').value = '100';
documentStub.getElementById('foodBasis').value = '100g';
vm.runInContext('saveFood(null)', sandbox);
assert(vm.runInContext('foodDbOpen', sandbox) === true, '保存食物后仍保持展开');
const foldId = vm.runInContext('state.foodDb.find(f=>f.name==="折叠测试").id', sandbox);
vm.runInContext('delFood("' + foldId + '")', sandbox);
assert(vm.runInContext('foodDbOpen', sandbox) === true, '删除食物后仍保持展开');
assert(vm.runInContext('state.foodDb.some(f=>f.name==="折叠测试")', sandbox) === false, '测试条目已清理');
// 再次点击收起；设置页输出含折叠头
vm.runInContext('toggleFoodDb()', sandbox);
assert(vm.runInContext('foodDbOpen', sandbox) === false, '再次点击后收起');
vm.runInContext('renderSettings()', sandbox);
assert(documentStub.getElementById('settingsContent').innerHTML.indexOf('toggle-food-db') >= 0, '设置页渲染含折叠头');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed > 0 ? 1 : 0);
