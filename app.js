/* ================= 减脂打卡日记 · 核心逻辑 ================= */
'use strict';

/* ---------- 常量与默认菜谱 ---------- */
const STORE_KEY = 'fatLossDiary_v1';
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/* ---------- 推送与提醒配置（公钥可公开；私钥只存于 GitHub Actions Secrets） ---------- */
const PUSH_CONFIG = {
  repo: 'its222/fat-loss-diary-',
  vapidPublicKey: 'BB2OpgxYckR6MZedmBj-nlYXShgGsRtZBKfLYXUOQJo-fYRy8LpQ7cuH7eNz0zVlBOOfx1_QkAsq_4xdp-Pp1FU',
  rsaPublicKey: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0aeRdMP/8g5PNCeYiAhU8itCCeffHXjFL1aLOYSlAsDsapDiaCpPRSbu7fuM0jFJYm2EFxmEz2y7QBOJ1g7s2BAY42IpTyQCEiyz9gxLG4M6dnuuOtMABTJc+WB/Lz+h5PtVYmT5jki9IE5Et5e6EAfjJc9QZaCZN6fHBPonfEqEYRvJnmN/uEkeDfU4GBaZBHy9wjg5Y5KkNyg5umFNbxg+DorODiK++DAnp3JkFaH/Lk3jhKA6mpKgMcc4HrD5QpXqCEgphF7hPa6orGfv+HsiX7H/zuBXPcAw59NRvCi9PR2qo3VC5/hcmh51xIi7wondHtgF2Hov8BEneBx6nwIDAQAB',
  tokenStoreKey: 'fatLossDiary_ghToken'
};

const DEFAULT_REMINDERS = [
  { id: 'breakfast', label: '早餐', time: '07:00', enabled: true,  emoji: '🌅', text: '该吃早餐啦，记得打卡～' },
  { id: 'lunch',     label: '午餐', time: '11:30', enabled: true,  emoji: '🍱', text: '午餐时间到，别忘了记录～' },
  { id: 'dinner',    label: '晚餐', time: '17:30', enabled: true,  emoji: '🌙', text: '晚餐时间到，打卡别落下～' }
];

const DEFAULT_TEMPLATE = {
  targetKcal: 1237,
  meals: [
    {
      id: 'breakfast', name: '早餐',
      items: [
        { id: 'm1', name: '馒头', qty: '80g（熟重）', kcal: 176 },
        { id: 'm2', name: '水煮蛋', qty: '1个', kcal: 70 },
        { id: 'm3', name: '黄瓜/番茄', qty: '100g', kcal: 15 }
      ]
    },
    {
      id: 'snack', name: '上午加餐',
      items: [
        { id: 'm4', name: '原味杏仁/核桃', qty: '20g', kcal: 120 }
      ]
    },
    {
      id: 'lunch', name: '午餐',
      items: [
        { id: 'm5', name: '熟米饭', qty: '150g', kcal: 174 },
        { id: 'm6', name: '鸡胸肉', qty: '100g（生重）', kcal: 118 },
        { id: 'm7', name: '青菜/西兰花', qty: '250g', kcal: 55 },
        { id: 'm8', name: '烹调油', qty: '10g', kcal: 90 }
      ]
    },
    {
      id: 'dinner', name: '晚餐',
      items: [
        { id: 'm9', name: '熟米饭', qty: '100g', kcal: 116 },
        { id: 'm10', name: '瘦牛肉', qty: '80g（生重）', kcal: 104 },
        { id: 'm11', name: '虾仁', qty: '60g（生重）', kcal: 54 },
        { id: 'm12', name: '蔬菜', qty: '250g', kcal: 55 },
        { id: 'm13', name: '烹调油', qty: '10g', kcal: 90 }
      ]
    }
  ]
};

/* ---------- 状态 ---------- */
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.template && Array.isArray(s.template.meals) && s.days) {
        if (!Array.isArray(s.reminders)) s.reminders = clone(DEFAULT_REMINDERS);
        if (!s.deviceId) s.deviceId = uid();
        return s;
      }
    }
  } catch (e) { /* 忽略损坏数据 */ }
  return { template: clone(DEFAULT_TEMPLATE), days: {}, reminders: clone(DEFAULT_REMINDERS), deviceId: uid(), pushEnabled: false };
}

function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 存储满时忽略 */ }
}

let state = loadState();

function uid() {
  return 'x' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

/* ---------- 日期工具 ---------- */
function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function parseKey(key) {
  const p = key.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function todayKey() { return dateKey(new Date()); }

function shiftDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

function formatCN(key, withYear) {
  const d = parseKey(key);
  let s = '';
  if (withYear) s += d.getFullYear() + '年';
  s += (d.getMonth() + 1) + '月' + d.getDate() + '日';
  s += ' ' + WEEKDAYS[d.getDay()];
  return s;
}

/* ---------- 工具 ---------- */
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function $(id) { return document.getElementById(id); }

/* ---------- 每日记录 ---------- */
function snapshotItems() {
  const out = [];
  for (const meal of state.template.meals) {
    for (const it of meal.items) {
      out.push({
        id: it.id, mealId: meal.id, mealName: meal.name,
        name: it.name, qty: it.qty, kcal: it.kcal,
        checked: false, actualQty: null, actualKcal: null
      });
    }
  }
  return out;
}

/** 返回某天的记录；不存在时返回临时快照（不落盘），用于纯展示 */
function dayView(key) {
  return state.days[key] || { items: snapshotItems(), weight: null, note: '' };
}

/** 返回某天的记录；不存在时创建并落盘（用于写入操作） */
function ensureDay(key) {
  if (!state.days[key]) {
    state.days[key] = { items: snapshotItems(), weight: null, note: '' };
  }
  return state.days[key];
}

function effKcal(it) { return it.actualKcal != null ? it.actualKcal : it.kcal; }
function effQty(it) { return it.actualQty != null ? it.actualQty : it.qty; }

function dayConsumed(day) {
  return day.items.reduce((s, it) => s + (it.checked ? effKcal(it) : 0), 0);
}

function dayStatus(day) {
  if (!day || !day.items.length) return 'none';
  const done = day.items.filter((it) => it.checked).length;
  if (done === 0) return 'none';
  return done === day.items.length ? 'full' : 'partial';
}

/* ---------- 弹窗 ---------- */
function openModal(html) {
  $('modalCard').innerHTML = html;
  $('modalRoot').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  $('modalRoot').classList.add('hidden');
  $('modalCard').innerHTML = '';
  document.body.style.overflow = '';
  currentDayModalKey = null;
  editReturnDayKey = null;
}

/* ---------- 今日打卡页 ---------- */
let currentKey = todayKey();

function renderToday() {
  const day = dayView(currentKey);
  const isToday = currentKey === todayKey();

  $('todayDateLabel').textContent = (isToday ? '今天 · ' : '') + formatCN(currentKey, true);
  $('nextDayBtn').disabled = isToday;

  const consumed = dayConsumed(day);
  const target = state.template.targetKcal || 0;
  const pct = target > 0 ? Math.min(1, consumed / target) : 0;
  const C = 326.73;

  $('kcalRingFg').style.strokeDasharray = String(C);
  $('kcalRingFg').style.strokeDashoffset = String(C * (1 - pct));
  $('ringKcal').textContent = String(consumed);
  $('targetKcalLabel').textContent = String(target);
  $('remainKcalLabel').textContent = String(Math.max(0, target - consumed));
  $('doneCountLabel').textContent = day.items.filter((it) => it.checked).length + '/' + day.items.length + ' 项';

  $('mealList').innerHTML = renderMealGroups(day, currentKey, '');

  $('weightInput').value = day.weight != null ? String(day.weight) : '';
  $('noteInput').value = day.note || '';
}

/** 把一天的食物按餐次分组渲染；key 为日期，prefix 用于区分不同列表的 data 属性 */
function renderMealGroups(day, key, prefix) {
  const groups = [];
  const byMeal = new Map();
  day.items.forEach((it, idx) => {
    if (!byMeal.has(it.mealId)) {
      const g = { name: it.mealName, items: [] };
      byMeal.set(it.mealId, g);
      groups.push(g);
    }
    byMeal.get(it.mealId).items.push({ it, idx });
  });

  return groups.map((g) => {
    const kcalSum = g.items.reduce((s, x) => s + effKcal(x.it), 0);
    const doneCount = g.items.filter((x) => x.it.checked).length;
    const allDone = doneCount === g.items.length;
    return '' +
      '<div class="card meal-card">' +
        '<div class="meal-head">' +
          '<div class="meal-title">' + esc(g.name) + '</div>' +
          '<div class="meal-badge' + (allDone ? ' done' : '') + '">' +
            (allDone ? '已完成 ✓' : doneCount + '/' + g.items.length + ' 项') +
          '</div>' +
        '</div>' +
        '<div class="meal-sub">本餐合计约 ' + kcalSum + ' kcal</div>' +
        g.items.map((x) => renderItemRow(x.it, x.idx, key, prefix)).join('') +
      '</div>';
  }).join('');
}

function renderItemRow(it, idx, key, prefix) {
  const edited = it.actualKcal != null || it.actualQty != null;
  return '' +
    '<div class="item-row' + (it.checked ? ' checked' : '') + '" data-act="' + prefix + 'toggle-item" data-key="' + key + '" data-index="' + idx + '">' +
      '<div class="check">' +
        '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</div>' +
      '<div class="item-info">' +
        '<div class="item-name">' + esc(it.name) + '</div>' +
        '<div class="item-qty">' + esc(effQty(it)) + (edited ? '（实际）' : '') + '</div>' +
      '</div>' +
      '<div class="item-kcal' + (edited ? '' : '') + '">' +
        (edited ? '<span class="edited">' + effKcal(it) + '</span>' : effKcal(it)) + ' kcal' +
      '</div>' +
      '<button class="item-edit" data-act="' + prefix + 'edit-item" data-key="' + key + '" data-index="' + idx + '" aria-label="修改实际用量">改</button>' +
    '</div>';
}

function toggleItem(key, idx) {
  const day = ensureDay(key);
  if (!day.items[idx]) return;
  day.items[idx].checked = !day.items[idx].checked;
  saveState();
  renderToday();
  renderCalendar();
  renderStats();
}

/* 修改某项的实际用量/热量 */
function openEditItem(key, idx) {
  const day = ensureDay(key);
  const it = day.items[idx];
  if (!it) return;
  editReturnDayKey = currentDayModalKey;

  openModal('' +
    '<div class="modal-title">' + esc(it.name) + '</div>' +
    '<div class="muted" style="margin-bottom:12px">默认：' + esc(it.qty) + ' · ' + it.kcal + ' kcal。填写实际吃的量，留空表示按默认。</div>' +
    '<div class="field-col"><label>实际用量</label>' +
      '<input type="text" id="editQty" value="' + esc(it.actualQty != null ? it.actualQty : '') + '" placeholder="' + esc(it.qty) + '"></div>' +
    '<div class="field-col"><label>实际热量（kcal）</label>' +
      '<input type="number" id="editKcal" inputmode="numeric" value="' + (it.actualKcal != null ? it.actualKcal : '') + '" placeholder="' + it.kcal + '"></div>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-ghost" data-act="edit-reset" data-key="' + key + '" data-index="' + idx + '">恢复默认</button>' +
      '<button class="btn btn-primary" data-act="edit-save" data-key="' + key + '" data-index="' + idx + '">保存</button>' +
    '</div>');
}

function saveEditItem(key, idx) {
  const day = ensureDay(key);
  const it = day.items[idx];
  if (!it) return;

  const qtyVal = $('editQty').value.trim();
  const kcalVal = $('editKcal').value.trim();
  it.actualQty = qtyVal === '' ? null : qtyVal;
  it.actualKcal = kcalVal === '' ? null : Math.max(0, Math.round(Number(kcalVal) || 0));
  const returnKey = editReturnDayKey;
  saveState();
  closeModal();
  renderAll();
  if (returnKey) openDayModal(returnKey);
}

function resetEditItem(key, idx) {
  const day = ensureDay(key);
  const it = day.items[idx];
  if (!it) return;
  it.actualQty = null;
  it.actualKcal = null;
  const returnKey = editReturnDayKey;
  saveState();
  closeModal();
  renderAll();
  if (returnKey) openDayModal(returnKey);
}

/* ---------- 日历页 ---------- */
let calCursor = parseKey(todayKey());

function renderCalendar() {
  const y = calCursor.getFullYear();
  const m = calCursor.getMonth();
  $('calTitle').textContent = y + '年' + (m + 1) + '月';
  $('calWeekdays').innerHTML = WEEKDAYS.map((w) => '<div>' + w.slice(1) + '</div>').join('');

  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const tKey = todayKey();

  let cells = '';
  for (let i = 0; i < firstDay; i++) cells += '<div class="cal-cell blank"></div>';

  for (let d = 1; d <= daysInMonth; d++) {
    const key = dateKey(new Date(y, m, d));
    const day = dayView(key);
    const status = dayStatus(day);
    const isToday = key === tKey;
    const isFuture = parseKey(key) > parseKey(tKey);
    cells += '' +
      '<div class="cal-cell' + (isToday ? ' today' : '') + (isFuture ? ' future' : '') + '"' +
        ' data-act="open-day" data-key="' + key + '">' +
        '<i class="dot dot-' + status + '"></i>' +
        '<span>' + d + '</span>' +
      '</div>';
  }

  $('calGrid').innerHTML = cells;
}

let currentDayModalKey = null;
let editReturnDayKey = null;

/** 打开某天的详情/补打卡弹窗 */
function openDayModal(key) {
  currentDayModalKey = key;
  const day = dayView(key);
  const consumed = dayConsumed(day);
  const target = state.template.targetKcal || 0;

  openModal('' +
    '<div class="modal-title">' + formatCN(key, true) + '</div>' +
    '<div class="center muted" style="margin-bottom:12px">已摄入 ' + consumed + ' / ' + target + ' kcal</div>' +
    '<div id="dayModalList">' + renderMealGroups(day, key, 'day-') + '</div>' +
    '<div class="card" style="margin-top:14px">' +
      '<div class="field-row">' +
        '<label>体重（kg）</label>' +
        '<input type="number" data-dfield="weight" data-key="' + key + '" inputmode="decimal" step="0.1" value="' + (day.weight != null ? day.weight : '') + '" placeholder="选填">' +
      '</div>' +
      '<div class="field-col"><label>备注</label>' +
        '<textarea data-dfield="note" data-key="' + key + '" rows="2" placeholder="选填">' + esc(day.note || '') + '</textarea></div>' +
    '</div>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-primary" data-act="modal-close">完成</button>' +
    '</div>');
}

function refreshDayModal(key) {
  if ($('modalRoot').classList.contains('hidden')) return;
  openDayModal(key);
}

/* ---------- 统计页 ---------- */
function calcStreak() {
  let k = todayKey();
  if (dayStatus(dayView(k)) !== 'full') k = shiftDays(k, -1);
  let streak = 0;
  while (dayStatus(dayView(k)) === 'full') {
    streak++;
    k = shiftDays(k, -1);
  }
  return streak;
}

function renderStats() {
  const streak = calcStreak();

  // 近 7 天完成情况
  let weekFull = 0;
  for (let i = 0; i < 7; i++) {
    if (dayStatus(dayView(shiftDays(todayKey(), -i))) === 'full') weekFull++;
  }

  // 本月完成情况
  const now = new Date();
  let monthFull = 0;
  for (let d = 1; d <= now.getDate(); d++) {
    const key = dateKey(new Date(now.getFullYear(), now.getMonth(), d));
    if (dayStatus(dayView(key)) === 'full') monthFull++;
  }

  // 近 30 天有记录的平均摄入
  let sum = 0, count = 0;
  for (let i = 0; i < 30; i++) {
    const day = state.days[shiftDays(todayKey(), -i)];
    if (day && day.items.some((it) => it.checked)) {
      sum += dayConsumed(day);
      count++;
    }
  }
  const avg = count > 0 ? Math.round(sum / count) : null;

  // 体重数据（时间正序）
  const weights = Object.keys(state.days)
    .filter((k) => state.days[k].weight != null)
    .sort()
    .slice(-30)
    .map((k) => ({ key: k, value: state.days[k].weight }));

  $('statsContent').innerHTML = '' +
    '<div class="stat-grid">' +
      '<div class="stat-card"><div class="stat-label">🔥 连续全勤</div><div class="stat-value">' + streak + '<small>天</small></div></div>' +
      '<div class="stat-card"><div class="stat-label">近 7 天完成</div><div class="stat-value">' + weekFull + '<small>/ 7 天</small></div></div>' +
      '<div class="stat-card"><div class="stat-label">本月完成</div><div class="stat-value">' + monthFull + '<small>/ ' + now.getDate() + ' 天</small></div></div>' +
      '<div class="stat-card"><div class="stat-label">近 30 天日均摄入</div><div class="stat-value">' + (avg != null ? avg : '—') + '<small>kcal</small></div></div>' +
    '</div>' +
    '<div class="card">' +
      '<div class="section-title">体重趋势（最近 ' + weights.length + ' 次记录）</div>' +
      (weights.length >= 2
        ? '<canvas id="weightChart"></canvas>'
        : '<div class="chart-empty">记录 2 次体重后这里会显示趋势图</div>') +
    '</div>' +
    '<div class="muted center">全天目标 ' + state.template.targetKcal + ' kcal · 数据仅保存在本机</div>';

  if (weights.length >= 2) drawWeightChart(weights);
}

function drawWeightChart(weights) {
  const canvas = $('weightChart');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = rect.width, H = rect.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const values = weights.map((w) => w.value);
  let min = Math.min.apply(null, values);
  let max = Math.max.apply(null, values);
  if (max - min < 1) { max += 0.5; min -= 0.5; }
  const padX = 16, padY = 22;
  const xStep = (W - padX * 2) / (weights.length - 1);
  const yOf = (v) => padY + (H - padY * 2) * (1 - (v - min) / (max - min));

  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue('--accent').trim() || '#16a34a';
  const sub = styles.getPropertyValue('--sub').trim() || '#6f7f75';
  const line = styles.getPropertyValue('--line').trim() || '#e5eae7';

  // 网格线
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 2; i++) {
    const y = padY + (H - padY * 2) * (i / 2);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(W - padX, y);
    ctx.stroke();
  }

  // 面积填充
  ctx.beginPath();
  ctx.moveTo(padX, yOf(weights[0].value));
  weights.forEach((w, i) => ctx.lineTo(padX + i * xStep, yOf(w.value)));
  ctx.lineTo(padX + (weights.length - 1) * xStep, H - padY);
  ctx.lineTo(padX, H - padY);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, accent + '44');
  grad.addColorStop(1, accent + '00');
  ctx.fillStyle = grad;
  ctx.fill();

  // 折线
  ctx.beginPath();
  weights.forEach((w, i) => {
    const x = padX + i * xStep, y = yOf(w.value);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 数据点
  weights.forEach((w, i) => {
    const x = padX + i * xStep, y = yOf(w.value);
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  });

  // 首尾数值与日期
  ctx.fillStyle = sub;
  ctx.font = '11px -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(weights[0].value + 'kg · ' + weights[0].key.slice(5), padX, H - 4);
  ctx.textAlign = 'right';
  const last = weights[weights.length - 1];
  ctx.fillText(last.value + 'kg · ' + last.key.slice(5), W - padX, H - 4);
  ctx.textAlign = 'left';
  ctx.fillText(max.toFixed(1), padX, padY - 8);
}

/* ---------- 设置页 ---------- */
function renderSettings() {
  const tpl = state.template;
  let html = '' +
    '<div class="card">' +
      '<div class="section-title">每日热量目标</div>' +
      '<div class="field-row">' +
        '<label>目标（kcal）</label>' +
        '<input type="number" data-tfield="target" inputmode="numeric" value="' + (tpl.targetKcal || 0) + '">' +
      '</div>' +
    '</div>' +
    '<div class="section-title">菜谱模板（新一天自动套用）</div>';

  html += tpl.meals.map((meal, mi) => {
    return '' +
      '<div class="card tpl-meal">' +
        '<div class="field-row">' +
          '<label>餐次 ' + (mi + 1) + '</label>' +
          '<input type="text" data-tfield="meal-name" data-meal="' + meal.id + '" value="' + esc(meal.name) + '" style="width:180px;text-align:right">' +
        '</div>' +
        meal.items.map((it) => '' +
          '<div class="tpl-item">' +
            '<input type="text" data-tfield="item-name" data-item="' + it.id + '" value="' + esc(it.name) + '" placeholder="食物">' +
            '<input type="text" data-tfield="item-qty" data-item="' + it.id + '" value="' + esc(it.qty) + '" placeholder="用量">' +
            '<input type="number" class="kcal" data-tfield="item-kcal" data-item="' + it.id + '" inputmode="numeric" value="' + it.kcal + '" placeholder="kcal">' +
            '<button class="tpl-del" data-act="del-item" data-item="' + it.id + '" aria-label="删除">×</button>' +
          '</div>').join('') +
        '<button class="btn btn-ghost" data-act="add-item" data-meal="' + meal.id + '">＋ 添加食物</button>' +
        (tpl.meals.length > 1
          ? '<button class="btn btn-danger" data-act="del-meal" data-meal="' + meal.id + '">删除「' + esc(meal.name) + '」</button>'
          : '') +
      '</div>';
  }).join('');

  html += '' +
    '<button class="btn btn-ghost" data-act="add-meal">＋ 添加餐次</button>' +
    renderReminderCard() +
    '<div class="card" style="margin-top:14px">' +
      '<div class="section-title">数据管理</div>' +
      '<button class="btn btn-ghost" data-act="export">导出数据（JSON 备份）</button>' +
      '<button class="btn btn-ghost" data-act="import">导入数据（恢复备份）</button>' +
      '<input type="file" id="importFile" accept="application/json,.json" style="display:none">' +
      '<button class="btn btn-danger" data-act="clear">清空所有数据</button>' +
    '</div>' +
    '<div class="about">减脂打卡日记 v1.0<br>所有数据仅保存在这台设备的浏览器中，不上传服务器。<br>建议定期「导出数据」备份。</div>';

  $('settingsContent').innerHTML = html;
}

function findMeal(mealId) {
  return state.template.meals.find((m) => m.id === mealId);
}

function findItem(itemId) {
  for (const meal of state.template.meals) {
    const it = meal.items.find((x) => x.id === itemId);
    if (it) return { meal, item: it };
  }
  return null;
}

function handleTemplateField(input) {
  const f = input.dataset.tfield;
  if (f === 'target') {
    state.template.targetKcal = Math.max(0, Math.round(Number(input.value) || 0));
  } else if (f === 'meal-name') {
    const meal = findMeal(input.dataset.meal);
    if (meal) meal.name = input.value.trim() || '餐次';
  } else if (f === 'item-name') {
    const found = findItem(input.dataset.item);
    if (found) found.item.name = input.value.trim() || '食物';
  } else if (f === 'item-qty') {
    const found = findItem(input.dataset.item);
    if (found) found.item.qty = input.value.trim();
  } else if (f === 'item-kcal') {
    const found = findItem(input.dataset.item);
    if (found) found.item.kcal = Math.max(0, Math.round(Number(input.value) || 0));
  } else {
    return;
  }
  saveState();
  renderToday();
  renderStats();
}

function addMeal() {
  state.template.meals.push({
    id: uid(),
    name: '新餐次',
    items: [{ id: uid(), name: '新食物', qty: '100g', kcal: 100 }]
  });
  saveState();
  renderAll();
}

function delMeal(mealId) {
  const meal = findMeal(mealId);
  if (!meal) return;
  if (!window.confirm('删除「' + meal.name + '」及其所有食物？（历史记录不受影响）')) return;
  state.template.meals = state.template.meals.filter((m) => m.id !== mealId);
  saveState();
  renderAll();
}

function addItem(mealId) {
  const meal = findMeal(mealId);
  if (!meal) return;
  meal.items.push({ id: uid(), name: '新食物', qty: '100g', kcal: 100 });
  saveState();
  renderAll();
}

function delItem(itemId) {
  const found = findItem(itemId);
  if (!found) return;
  found.meal.items = found.meal.items.filter((x) => x.id !== itemId);
  saveState();
  renderAll();
}

/* ---------- 数据导出 / 导入 / 清空 ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '减脂打卡备份-' + todayKey() + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function handleImport(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || !data.template || !Array.isArray(data.template.meals) || !data.days) {
        window.alert('文件格式不正确，无法导入。');
        return;
      }
      if (!window.confirm('导入将覆盖当前所有数据，确定继续？')) return;
      state = data;
      saveState();
      currentKey = todayKey();
      renderAll();
      window.alert('导入成功。');
    } catch (e) {
      window.alert('文件解析失败，请选择正确的备份文件。');
    }
  };
  reader.readAsText(file);
}

function clearAll() {
  if (!window.confirm('确定清空所有打卡记录、体重和菜谱模板？此操作不可恢复！')) return;
  if (!window.confirm('再次确认：真的要清空全部数据吗？')) return;
  state = { template: clone(DEFAULT_TEMPLATE), days: {} };
  saveState();
  currentKey = todayKey();
  renderAll();
}

/* ---------- 每日提醒（Web Push 系统推送） ---------- */
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/* VAPID 公钥是 base64url，先转成标准 base64 再解码 */
function b64urlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  return b64ToBytes(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
}

function ghToken() { return (localStorage.getItem(PUSH_CONFIG.tokenStoreKey) || '').trim(); }

/* 混合加密：AES-256-GCM 加密订阅内容，RSA-OAEP-SHA256 包裹 AES 密钥（私钥只存 Actions Secrets） */
async function encryptSubscription(record) {
  const plain = new TextEncoder().encode(JSON.stringify(record));
  const aesKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await crypto.subtle.importKey('raw', aesKey, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aes, plain));
  const rsaPub = await crypto.subtle.importKey(
    'spki', b64ToBytes(PUSH_CONFIG.rsaPublicKey),
    { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']
  );
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsaPub, aesKey));
  return { v: 1, k: bytesToB64(wrapped), iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

async function ghCommit(path, contentB64, message) {
  const token = ghToken();
  if (!token) throw new Error('请先在设置页保存 GitHub 令牌');
  const url = 'https://api.github.com/repos/' + PUSH_CONFIG.repo + '/contents/' + path;
  const headers = {
    'Authorization': 'Bearer ' + token,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
  let sha = null;
  const getRes = await fetch(url, { headers: headers });
  if (getRes.ok) sha = (await getRes.json()).sha;
  const body = { message: message, content: contentB64, branch: 'main' };
  if (sha) body.sha = sha;
  const res = await fetch(url, { method: 'PUT', headers: headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('提交订阅到仓库失败（HTTP ' + res.status + '）');
}

async function ghDelete(path) {
  const token = ghToken();
  if (!token) return false;
  const url = 'https://api.github.com/repos/' + PUSH_CONFIG.repo + '/contents/' + path;
  const headers = {
    'Authorization': 'Bearer ' + token,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const getRes = await fetch(url, { headers: headers });
  if (!getRes.ok) return true;
  const sha = (await getRes.json()).sha;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: Object.assign({}, headers, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ message: '移除推送订阅', sha: sha, branch: 'main' })
  });
  return res.ok;
}

function subFilePath() { return 'data/subs/' + state.deviceId + '.json'; }

async function syncSubscription() {
  if (!state.pushEnabled) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) { state.pushEnabled = false; saveState(); return; }
    const record = {
      subscription: sub.toJSON(),
      reminders: state.reminders,
      deviceId: state.deviceId,
      updatedAt: new Date().toISOString()
    };
    const enc = await encryptSubscription(record);
    await ghCommit(subFilePath(), bytesToB64(new TextEncoder().encode(JSON.stringify(enc))), '更新推送订阅');
  } catch (e) {
    console.warn('订阅同步失败:', e && e.message ? e.message : e);
  }
}

async function enablePush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      window.alert('当前环境不支持系统推送。请用 Safari 打开本站并「分享 → 添加到主屏幕」，再从桌面图标打开后重试。');
      return;
    }
    if (!ghToken()) {
      window.alert('请先在下方「GitHub 令牌」框粘贴令牌并保存（用于把订阅存入仓库），然后再开启提醒。');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      window.alert('未获得通知权限。可到 系统设置 → 通知 → 减脂打卡 中允许通知后重试。');
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64urlToBytes(PUSH_CONFIG.vapidPublicKey)
      });
    }
    state.pushEnabled = true;
    saveState();
    await syncSubscription();
    renderSettings();
    window.alert('每日提醒已开启 🎉 到点会在锁屏弹出通知，点击直达打卡页。');
  } catch (e) {
    window.alert('开启失败：' + (e && e.message ? e.message : e));
  }
}

async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
    const removed = await ghDelete(subFilePath());
    state.pushEnabled = false;
    saveState();
    renderSettings();
    window.alert(removed ? '已停止每日提醒。' : '已停止每日提醒（仓库中的订阅文件未能删除，不影响使用）。');
  } catch (e) {
    window.alert('停止失败：' + (e && e.message ? e.message : e));
  }
}

function renderReminderCard() {
  const supported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
  const perm = supported ? Notification.permission : 'unsupported';
  const standalone = (window.navigator && window.navigator.standalone === true) ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || false;
  let status;
  if (perm === 'unsupported') status = '⚠️ 当前环境不支持推送，请用 Safari 打开';
  else if (!standalone) status = '⚠️ 请先「分享 → 添加到主屏幕」，再从桌面图标打开（iOS 系统要求）';
  else if (perm === 'denied') status = '❌ 通知权限被拒绝，请到 系统设置 → 通知 中允许';
  else if (state.pushEnabled) status = '✅ 已开启每日提醒，到点锁屏弹出通知';
  else if (perm === 'granted') status = '已获得授权，点下方按钮开启提醒';
  else status = '点下方按钮开启（系统会弹出授权询问）';

  const rows = (state.reminders || []).map((r) => '' +
    '<div class="field-row">' +
      '<label>' + esc(r.emoji + ' ' + r.label) + '</label>' +
      '<span class="rem-ctrl">' +
        '<input type="time" data-rtime="' + r.id + '" value="' + r.time + '">' +
        '<input type="checkbox" data-rfield="rem-enabled" data-rid="' + r.id + '"' + (r.enabled ? ' checked' : '') + '>' +
      '</span>' +
    '</div>').join('');

  return '' +
    '<div class="card" style="margin-top:14px">' +
      '<div class="section-title">每日提醒（系统推送）</div>' +
      '<div class="hint">' + status + '</div>' +
      rows +
      (state.pushEnabled
        ? '<button class="btn btn-danger" data-act="disable-push">停止每日提醒</button>'
        : '<button class="btn btn-primary" data-act="enable-push">开启每日提醒</button>') +
      '<div class="field-row" style="margin-top:10px">' +
        '<label>GitHub 令牌</label>' +
        '<input type="password" id="ghTokenInput" placeholder="' + (ghToken() ? '已保存，重新输入可替换' : 'github_pat_…') + '" style="width:180px;text-align:right">' +
      '</div>' +
      '<button class="btn btn-ghost" data-act="save-token">保存令牌</button>' +
      '<div class="hint">令牌仅保存在本设备，用于把加密后的提醒订阅写入你自己的仓库。</div>' +
    '</div>';
}

/* ---------- 视图切换 ---------- */
const VIEW_TITLES = {
  today: '今日打卡',
  calendar: '打卡日历',
  stats: '统计',
  settings: '设置'
};

function switchView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const view = $('view-' + name);
  if (view) view.classList.add('active');
  document.querySelectorAll('.tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.view === name);
  });
  $('pageTitle').textContent = VIEW_TITLES[name] || '减脂打卡';
  if (name === 'calendar') renderCalendar();
  if (name === 'stats') renderStats();
  if (name === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

function renderAll() {
  renderToday();
  renderCalendar();
  renderStats();
  renderSettings();
}

/* ---------- 事件 ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;

  switch (act) {
    case 'tab':
      switchView(el.dataset.view);
      break;

    case 'prev-day':
      currentKey = shiftDays(currentKey, -1);
      renderToday();
      break;

    case 'next-day':
      if (currentKey < todayKey()) {
        currentKey = shiftDays(currentKey, 1);
        renderToday();
      }
      break;

    case 'toggle-item':
    case 'day-toggle-item': {
      const key = el.dataset.key || currentKey;
      toggleItem(key, Number(el.dataset.index));
      refreshDayModal(key);
      break;
    }

    case 'edit-item':
    case 'day-edit-item': {
      openEditItem(el.dataset.key || currentKey, Number(el.dataset.index));
      break;
    }

    case 'edit-save':
      saveEditItem(el.dataset.key, Number(el.dataset.index));
      break;

    case 'edit-reset':
      resetEditItem(el.dataset.key, Number(el.dataset.index));
      break;

    case 'open-day':
      openDayModal(el.dataset.key);
      break;

    case 'month-prev':
      calCursor.setMonth(calCursor.getMonth() - 1);
      renderCalendar();
      break;

    case 'month-next':
      calCursor.setMonth(calCursor.getMonth() + 1);
      renderCalendar();
      break;

    case 'modal-close':
      closeModal();
      renderAll();
      break;

    case 'add-meal':
      addMeal();
      break;

    case 'del-meal':
      delMeal(el.dataset.meal);
      break;

    case 'add-item':
      addItem(el.dataset.meal);
      break;

    case 'del-item':
      delItem(el.dataset.item);
      break;

    case 'export':
      exportData();
      break;

    case 'import': {
      const input = $('importFile');
      if (input) input.click();
      break;
    }

    case 'clear':
      clearAll();
      break;

    case 'enable-push':
      enablePush();
      break;

    case 'disable-push':
      if (window.confirm('停止每日提醒？之后可在设置里重新开启。')) disablePush();
      break;

    case 'save-token': {
      const inp = $('ghTokenInput');
      const v = inp ? inp.value.trim() : '';
      if (!v) {
        window.alert('请先粘贴令牌内容（github_pat_… 或 ghp_…）。');
        break;
      }
      try {
        localStorage.setItem(PUSH_CONFIG.tokenStoreKey, v);
        window.alert('令牌已保存到本设备。');
        renderSettings();
      } catch (e) {
        window.alert('保存失败：' + (e && e.message ? e.message : e));
      }
      break;
    }
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.tfield) {
    handleTemplateField(t);
    return;
  }
  if (t.id === 'importFile') {
    handleImport(t.files && t.files[0]);
    t.value = '';
    return;
  }
  if (t.dataset && t.dataset.rfield === 'rem-enabled') {
    const r = (state.reminders || []).find((x) => x.id === t.dataset.rid);
    if (r) {
      r.enabled = t.checked;
      saveState();
      syncSubscription();
    }
    return;
  }
  if (t.dataset && t.dataset.rtime) {
    const r = (state.reminders || []).find((x) => x.id === t.dataset.rtime);
    if (r) {
      r.time = t.value || r.time;
      saveState();
      syncSubscription();
    }
    return;
  }
  if (t.dataset && t.dataset.dfield) {
    const key = t.dataset.key || currentKey;
    const day = ensureDay(key);
    if (t.dataset.dfield === 'weight') {
      const v = t.value.trim();
      day.weight = v === '' ? null : Math.round((Number(v) || 0) * 10) / 10;
    } else if (t.dataset.dfield === 'note') {
      day.note = t.value;
    }
    saveState();
    renderCalendar();
    renderStats();
    if (key === currentKey) renderToday();
  }
});

/* 输入即时保存（体重 / 备注） */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.dfield) {
    const key = t.dataset.key || currentKey;
    const day = ensureDay(key);
    if (t.dataset.dfield === 'weight') {
      const v = t.value.trim();
      day.weight = v === '' ? null : Math.round((Number(v) || 0) * 10) / 10;
    } else if (t.dataset.dfield === 'note') {
      day.note = t.value;
    }
    saveState();
  }
});

/* ---------- 初始化 ---------- */
function init() {
  currentKey = todayKey();
  calCursor = parseKey(currentKey);
  renderAll();
  switchView('today');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {
        // 非 HTTPS 环境（如局域网 IP 访问）下 SW 不可用，不影响正常使用
      });
    });
  }
}

init();






