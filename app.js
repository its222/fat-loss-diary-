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

/* ---------- 食物热量库（每 100g 可食部，kcal） ----------
   来源：USDA FoodData Central（SR Legacy）、《中国食物成分表》。
   计量约定：米饭/蔬菜按熟重，肉类按生重。
   keys 用于按名称自动匹配热量密度（kcal/100g）。 */
const FOOD_DB = [
  // 主食（熟重）
  { name: '熟米饭',   keys: ['熟米饭', '米饭', '白米饭', '大米饭'], kcal100: 116, basis: '熟重', src: '中国食物成分表·蒸米饭（USDA 约 130）' },
  { name: '糙米饭',   keys: ['糙米饭', '糙米'],                    kcal100: 123, basis: '熟重', src: 'USDA（brown rice, cooked）' },
  { name: '馒头',     keys: ['馒头'],                             kcal100: 223, basis: '熟重', src: '中国食物成分表' },
  { name: '全麦面包', keys: ['全麦面包', '面包', '吐司'],           kcal100: 246, basis: '即食', src: 'USDA（bread, whole-wheat）' },
  { name: '燕麦片',   keys: ['燕麦', '麦片'],                      kcal100: 377, basis: '干重', src: 'USDA（oats, dry）' },
  { name: '红薯',     keys: ['红薯', '地瓜'],                      kcal100: 90,  basis: '熟重', src: 'USDA（sweet potato, baked）' },
  { name: '土豆',     keys: ['土豆', '马铃薯'],                    kcal100: 87,  basis: '熟重', src: 'USDA（potato, boiled）' },
  { name: '玉米',     keys: ['玉米'],                             kcal100: 96,  basis: '熟重', src: 'USDA（sweet corn, boiled）' },

  { name: '熟面条',   keys: ['面条', '挂面', '拉面', '汤面', '拌面', '煮面'], kcal100: 110, basis: '熟重', src: '中国食物成分表（面条，煮）' },
  { name: '白面包',   keys: ['白面包', '白吐司'],                    kcal100: 265, basis: '即食', src: 'USDA（bread, white）' },
  { name: '小米粥',   keys: ['小米粥'],                             kcal100: 46,  basis: '熟重', src: '中国食物成分表' },
  { name: '白米粥',   keys: ['白米粥', '白粥', '稀饭', '大米粥'],     kcal100: 46,  basis: '熟重', src: '中国食物成分表（约）' },
  { name: '紫薯',     keys: ['紫薯'],                               kcal100: 86,  basis: '熟重', src: '约（与红薯相近）' },
  { name: '山药',     keys: ['山药'],                               kcal100: 57,  basis: '熟重', src: '中国食物成分表（蒸山药）' },
  { name: '南瓜',     keys: ['南瓜'],                               kcal100: 26,  basis: '熟重', src: 'USDA（pumpkin, boiled）' },
  { name: '藜麦',     keys: ['藜麦'],                               kcal100: 120, basis: '熟重', src: 'USDA（quinoa, cooked）' },

  // 蛋白质（肉类按生重）
  { name: '鸡胸肉',   keys: ['鸡胸肉', '鸡胸', '鸡胸脯肉'],         kcal100: 120, basis: '生重', src: 'USDA SR Legacy（501kJ ≈ 120kcal）' },
  { name: '瘦牛肉',   keys: ['瘦牛肉', '牛肉', '牛里脊'],           kcal100: 140, basis: '生重', src: 'USDA 牛里脊纯瘦（584kJ ≈ 140kcal）' },
  { name: '虾仁',     keys: ['虾仁', '基围虾', '对虾', '虾'],       kcal100: 85,  basis: '生重', src: 'USDA（shrimp, raw，蛋白 20.1g）' },
  { name: '三文鱼',   keys: ['三文鱼', '鲑鱼'],                    kcal100: 208, basis: '生重', src: 'USDA（salmon, raw）' },
  { name: '鸡蛋',     keys: ['水煮蛋', '煮蛋', '鸡蛋', '蛋'],       kcal100: 155, basis: '熟重', src: 'USDA（egg, boiled；1 个约 50g）' },
  { name: '北豆腐',   keys: ['北豆腐', '豆腐'],                    kcal100: 116, basis: '—',   src: '中国食物成分表' },

  { name: '鸡腿肉',   keys: ['鸡腿肉', '去皮鸡腿'],                 kcal100: 121, basis: '生重', src: 'USDA（chicken thigh, meat only, raw）' },
  { name: '猪里脊',   keys: ['猪里脊', '瘦猪肉', '里脊'],            kcal100: 122, basis: '生重', src: 'USDA（pork tenderloin, raw）' },
  { name: '羊肉',     keys: ['羊肉', '羊里脊'],                     kcal100: 118, basis: '生重', src: '中国食物成分表（羊肉，瘦）' },
  { name: '金枪鱼',   keys: ['金枪鱼', '吞拿鱼'],                   kcal100: 116, basis: '—',   src: 'USDA（tuna, canned in water）' },
  { name: '鳕鱼',     keys: ['鳕鱼'],                               kcal100: 88,  basis: '生重', src: 'USDA（cod, raw）' },
  { name: '蛋清',     keys: ['蛋清', '蛋白'],                       kcal100: 52,  basis: '—',   src: 'USDA（egg white）' },
  { name: '无糖豆浆', keys: ['豆浆', '豆奶'],                       kcal100: 33,  basis: '—',   src: 'USDA（soy milk, unsweetened）' },
  { name: '豆腐干',   keys: ['豆腐干', '豆干', '香干'],              kcal100: 140, basis: '—',   src: '中国食物成分表' },
  { name: '南豆腐',   keys: ['南豆腐', '嫩豆腐', '内酯豆腐'],        kcal100: 57,  basis: '—',   src: '中国食物成分表' },

  // 蔬菜水果
  { name: '西兰花',   keys: ['西兰花'],                           kcal100: 35,  basis: '熟重', src: 'USDA（broccoli, boiled）' },
  { name: '青菜',     keys: ['青菜', '菠菜', '油菜', '上海青', '绿叶菜'], kcal100: 23, basis: '熟重', src: 'USDA（spinach, boiled；熟绿叶菜 20~35）' },
  { name: '熟蔬菜',   keys: ['蔬菜', '混合蔬菜'],                  kcal100: 25,  basis: '熟重', src: '熟蔬菜常见范围 20~35，取 25' },
  { name: '黄瓜',     keys: ['黄瓜'],                             kcal100: 15,  basis: '生',   src: 'USDA' },
  { name: '番茄',     keys: ['番茄', '西红柿'],                    kcal100: 18,  basis: '生',   src: 'USDA' },
  { name: '生菜',     keys: ['生菜', '沙拉菜'],                    kcal100: 15,  basis: '生',   src: 'USDA' },
  { name: '苹果',     keys: ['苹果'],                             kcal100: 52,  basis: '生',   src: 'USDA' },
  { name: '香蕉',     keys: ['香蕉'],                             kcal100: 89,  basis: '生',   src: 'USDA' },

  { name: '胡萝卜',   keys: ['胡萝卜'],                             kcal100: 41,  basis: '生',   src: 'USDA（carrot, raw）' },
  { name: '芹菜',     keys: ['芹菜'],                               kcal100: 14,  basis: '生',   src: 'USDA（celery, raw）' },
  { name: '绿豆芽',   keys: ['豆芽', '绿豆芽', '黄豆芽'],            kcal100: 31,  basis: '生',   src: 'USDA（mung bean sprouts, raw）' },
  { name: '鲜蘑菇',   keys: ['蘑菇', '口蘑', '白蘑菇', '香菇', '杏鲍菇', '蟹味菇'], kcal100: 22, basis: '生', src: 'USDA（mushroom, raw；干香菇另计）' },
  { name: '洋葱',     keys: ['洋葱'],                               kcal100: 40,  basis: '生',   src: 'USDA（onion, raw）' },
  { name: '芦笋',     keys: ['芦笋'],                               kcal100: 20,  basis: '熟重', src: 'USDA（asparagus, boiled）' },
  { name: '冬瓜',     keys: ['冬瓜'],                               kcal100: 12,  basis: '熟重', src: '中国食物成分表' },
  { name: '莲藕',     keys: ['莲藕', '藕'],                         kcal100: 73,  basis: '熟重', src: '中国食物成分表（熟藕约）' },
  { name: '白菜',     keys: ['白菜', '大白菜', '娃娃菜'],            kcal100: 17,  basis: '生',   src: '中国食物成分表' },
  { name: '圆白菜',   keys: ['圆白菜', '卷心菜', '包菜'],            kcal100: 25,  basis: '生',   src: 'USDA（cabbage, raw）' },
  { name: '韭菜',     keys: ['韭菜'],                               kcal100: 26,  basis: '生',   src: '中国食物成分表' },
  { name: '蓝莓',     keys: ['蓝莓'],                               kcal100: 57,  basis: '生',   src: 'USDA（blueberries）' },
  { name: '葡萄',     keys: ['葡萄', '提子'],                       kcal100: 67,  basis: '生',   src: 'USDA（grapes）' },
  { name: '橙子',     keys: ['橙子', '脐橙'],                       kcal100: 47,  basis: '生',   src: 'USDA（orange, raw）' },
  { name: '梨',       keys: ['梨', '雪梨', '鸭梨', '梨子'],          kcal100: 57,  basis: '生',   src: 'USDA（pear, raw）' },
  { name: '猕猴桃',   keys: ['猕猴桃', '奇异果'],                   kcal100: 61,  basis: '生',   src: 'USDA（kiwifruit）' },
  { name: '西瓜',     keys: ['西瓜'],                               kcal100: 30,  basis: '生',   src: 'USDA（watermelon）' },
  { name: '草莓',     keys: ['草莓'],                               kcal100: 32,  basis: '生',   src: 'USDA（strawberries）' },
  { name: '桃子',     keys: ['桃子', '水蜜桃', '黄桃'],              kcal100: 39,  basis: '生',   src: 'USDA（peach, raw）' },
  { name: '火龙果',   keys: ['火龙果'],                             kcal100: 55,  basis: '生',   src: '约' },
  { name: '芒果',     keys: ['芒果'],                               kcal100: 60,  basis: '生',   src: 'USDA（mango, raw）' },
  { name: '樱桃',     keys: ['樱桃', '车厘子'],                     kcal100: 63,  basis: '生',   src: 'USDA（sweet cherries）' },
  { name: '柚子',     keys: ['柚子', '西柚'],                       kcal100: 42,  basis: '生',   src: '中国食物成分表' },

  // 坚果 / 乳制品 / 油脂
  { name: '杏仁',     keys: ['杏仁', '巴旦木'],                    kcal100: 579, basis: '—',   src: 'USDA（almonds）' },
  { name: '核桃',     keys: ['核桃'],                             kcal100: 654, basis: '—',   src: 'USDA（walnuts）' },
  { name: '全脂牛奶', keys: ['全脂牛奶', '牛奶'],                  kcal100: 61,  basis: '—',   src: 'USDA（milk, whole）' },
  { name: '无糖酸奶', keys: ['无糖酸奶', '酸奶'],                  kcal100: 60,  basis: '—',   src: 'USDA（yogurt, plain）' },
  { name: '烹调油',   keys: ['烹调油', '食用油', '橄榄油', '油'],   kcal100: 899, basis: '—',   src: '中国食物成分表（约 900）' },
  { name: '花生',     keys: ['花生', '花生米'],                     kcal100: 567, basis: '—',   src: 'USDA（peanuts）' },
  { name: '腰果',     keys: ['腰果'],                               kcal100: 553, basis: '—',   src: 'USDA（cashews）' },
  { name: '开心果',   keys: ['开心果'],                             kcal100: 560, basis: '—',   src: 'USDA（pistachios）' },
  { name: '奶酪',     keys: ['奶酪', '芝士'],                       kcal100: 403, basis: '—',   src: 'USDA（cheddar cheese）' },
  { name: '低脂牛奶', keys: ['低脂牛奶', '低脂奶'],                 kcal100: 50,  basis: '—',   src: 'USDA（milk, 2% fat）' },
  { name: '脱脂牛奶', keys: ['脱脂牛奶', '脱脂奶'],                 kcal100: 34,  basis: '—',   src: 'USDA（milk, skim）' },
  { name: '黑巧克力', keys: ['黑巧克力', '巧克力'],                 kcal100: 598, basis: '—',   src: 'USDA（dark chocolate 70-85%）' },
  { name: '蜂蜜',     keys: ['蜂蜜'],                               kcal100: 304, basis: '—',   src: 'USDA（honey）' },
  { name: '薯片',     keys: ['薯片'],                               kcal100: 536, basis: '—',   src: 'USDA（potato chips）' },
  { name: '薯条',     keys: ['薯条', '炸薯条'],                     kcal100: 312, basis: '—',   src: 'USDA（french fries）' },
  { name: '可乐',     keys: ['可乐', '汽水', '碳酸饮料'],            kcal100: 43,  basis: '100ml', src: 'USDA（cola）' },
  { name: '橙汁',     keys: ['橙汁', '果汁'],                       kcal100: 45,  basis: '100ml', src: 'USDA（orange juice）' },
  { name: '冰淇淋',   keys: ['冰淇淋', '冰激凌', '雪糕'],            kcal100: 207, basis: '—',   src: 'USDA（ice cream, vanilla）' }
];

/* kcal100 = 每 100g 热量密度（权威数据）；autoKcal 开启后改克重自动重算 kcal */
const DEFAULT_TEMPLATE = {
  targetKcal: 1247,
  autoKcal: true,
  meals: [
    {
      id: 'breakfast', name: '早餐',
      items: [
        { id: 'm1', name: '馒头', qty: '80g（熟重）', kcal: 178, kcal100: 223 },
        { id: 'm2', name: '水煮蛋', qty: '1个', kcal: 70, kcal100: 155 },
        { id: 'm3', name: '黄瓜/番茄', qty: '100g', kcal: 16, kcal100: 16 }
      ]
    },
    {
      id: 'snack', name: '上午加餐',
      items: [
        { id: 'm4', name: '原味杏仁/核桃', qty: '20g', kcal: 120, kcal100: 600 }
      ]
    },
    {
      id: 'lunch', name: '午餐',
      items: [
        { id: 'm5', name: '熟米饭', qty: '150g', kcal: 174, kcal100: 116 },
        { id: 'm6', name: '鸡胸肉', qty: '100g（生重）', kcal: 120, kcal100: 120 },
        { id: 'm7', name: '青菜/西兰花', qty: '250g', kcal: 55, kcal100: 22 },
        { id: 'm8', name: '烹调油', qty: '10g', kcal: 90, kcal100: 899 }
      ]
    },
    {
      id: 'dinner', name: '晚餐',
      items: [
        { id: 'm9', name: '熟米饭', qty: '100g', kcal: 116, kcal100: 116 },
        { id: 'm10', name: '瘦牛肉', qty: '80g（生重）', kcal: 112, kcal100: 140 },
        { id: 'm11', name: '虾仁', qty: '60g（生重）', kcal: 51, kcal100: 85 },
        { id: 'm12', name: '蔬菜', qty: '250g', kcal: 55, kcal100: 22 },
        { id: 'm13', name: '烹调油', qty: '10g', kcal: 90, kcal100: 899 }
      ]
    }
  ]
};

/* ---------- 状态 ---------- */
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

/** 从内置库生成热量表初始数据（固定 id，恢复默认时保持稳定） */
function seedFoodDb() {
  return clone(FOOD_DB).map((f, i) => Object.assign({ id: 'f' + i }, f));
}

/** 旧数据迁移：补 kcal100 / autoKcal / exercise / foodDb 字段 */
function migrate(s) {
  if (s.template.autoKcal == null) s.template.autoKcal = true;
  if (!Array.isArray(s.foodDb) || !s.foodDb.length) s.foodDb = seedFoodDb();
  for (const meal of s.template.meals) {
    for (const it of meal.items) {
      if (it.kcal100 == null) {
        const g = parseGrams(it.qty);
        it.kcal100 = g ? Math.round((it.kcal / g) * 100) : 0;
      }
    }
  }
  for (const key of Object.keys(s.days)) {
    const day = s.days[key];
    if (!Array.isArray(day.exercise)) day.exercise = [];
    for (const it of day.items) {
      if (it.kcal100 == null) {
        const g = parseGrams(it.qty);
        it.kcal100 = g ? Math.round((it.kcal / g) * 100) : 0;
      }
    }
  }
  return s;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.template && Array.isArray(s.template.meals) && s.days) {
        if (!Array.isArray(s.reminders)) s.reminders = clone(DEFAULT_REMINDERS);
        if (!s.deviceId) s.deviceId = uid();
        return migrate(s);
      }
    }
  } catch (e) { /* 忽略损坏数据 */ }
  return { template: clone(DEFAULT_TEMPLATE), days: {}, reminders: clone(DEFAULT_REMINDERS), foodDb: seedFoodDb(), deviceId: uid(), pushEnabled: false };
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

/* ---------- 克重 → 热量自动换算 ---------- */
/** 从「80g（熟重）」「150 克」等文本中解析克数；解析不到返回 0 */
function parseGrams(qty) {
  const m = String(qty || '').match(/(\d+(?:\.\d+)?)\s*(?:g|G|克)/);
  return m ? parseFloat(m[1]) : 0;
}

/** 按名称匹配热量密度（kcal/100g）；匹配不到返回 null。
    优先精确匹配名称/关键词，再做包含匹配，避免「脱脂牛奶」误命中「牛奶」。 */
function lookupFood(name) {
  const n = String(name || '').trim();
  if (!n) return null;
  const db = (state && Array.isArray(state.foodDb) && state.foodDb.length) ? state.foodDb : FOOD_DB;
  for (const f of db) {
    if (n === f.name) return f;
    for (const k of f.keys) {
      if (n === k) return f;
    }
  }
  for (const f of db) {
    for (const k of f.keys) {
      if (k && n.indexOf(k) >= 0) return f;
    }
    if (n.indexOf(f.name) >= 0) return f;
  }
  return null;
}

/** 克重 × 热量密度 → kcal（四舍五入） */
function calcKcal(qtyText, kcal100) {
  const g = parseGrams(qtyText);
  if (!g || !kcal100) return null;
  return Math.max(0, Math.round((g * kcal100) / 100));
}

/* ---------- 每日记录 ---------- */
function snapshotItems() {
  const out = [];
  for (const meal of state.template.meals) {
    for (const it of meal.items) {
      out.push({
        id: it.id, mealId: meal.id, mealName: meal.name,
        name: it.name, qty: it.qty, kcal: it.kcal, kcal100: it.kcal100 || 0,
        checked: false, actualQty: null, actualKcal: null
      });
    }
  }
  return out;
}

/** 判断是否为「额外摄入」条目（计划外的加餐/意外摄入） */
function isExtra(it) { return !!(it && it.extra); }

function blankDay() {
  return { items: snapshotItems(), weight: null, note: '', exercise: [] };
}

/** 返回某天的记录；不存在时返回临时快照（不落盘），用于纯展示 */
function dayView(key) {
  return state.days[key] || blankDay();
}

/** 返回某天的记录；不存在时创建并落盘（用于写入操作） */
function ensureDay(key) {
  if (!state.days[key]) {
    state.days[key] = blankDay();
  }
  const day = state.days[key];
  if (!Array.isArray(day.exercise)) day.exercise = [];
  return day;
}

/** 当日运动消耗合计（kcal） */
function dayBurned(day) {
  return (day.exercise || []).reduce((s, e) => s + (e.kcal || 0), 0);
}

/** 热量盈余 = 已摄入 − 热量目标 − 运动消耗（正数=盈余，负数=缺口） */
function dayBalance(day) {
  return dayConsumed(day) - (state.template.targetKcal || 0) - dayBurned(day);
}

function effKcal(it) { return it.actualKcal != null ? it.actualKcal : it.kcal; }
function effQty(it) { return it.actualQty != null ? it.actualQty : it.qty; }

function dayConsumed(day) {
  return day.items.reduce((s, it) => s + (it.checked ? effKcal(it) : 0), 0);
}

function dayStatus(day) {
  if (!day || !day.items.length) return 'none';
  /* 打卡完成度只看计划内条目；额外摄入（计划外）不影响全勤判断 */
  const planned = day.items.filter((it) => !isExtra(it));
  if (!planned.length) return 'none';
  const done = planned.filter((it) => it.checked).length;
  if (done === 0) return 'none';
  return done === planned.length ? 'full' : 'partial';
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
  const burned = dayBurned(day);
  const balance = dayBalance(day);
  const budget = target + burned;
  const pct = budget > 0 ? Math.min(1, consumed / budget) : 0;
  const C = 326.73;

  $('kcalRingFg').style.strokeDasharray = String(C);
  $('kcalRingFg').style.strokeDashoffset = String(C * (1 - pct));
  $('ringKcal').textContent = String(consumed);
  $('targetKcalLabel').textContent = String(target);
  $('burnedKcalLabel').textContent = String(burned);
  $('remainKcalLabel').textContent = String(Math.max(0, budget - consumed));
  $('balanceKcalLabel').textContent = (balance > 0 ? '+' : '') + balance + ' kcal';
  $('balanceKcalLabel').className = balance > 0 ? 'bal-pos' : 'bal-neg';
  $('doneCountLabel').textContent = day.items.filter((it) => it.checked && !isExtra(it)).length + '/' + day.items.filter((it) => !isExtra(it)).length + ' 项';

  $('mealList').innerHTML = renderMealGroups(day, currentKey, '') + renderExtraCard(day, currentKey, '');
  $('exerciseCard').innerHTML = renderExerciseCard(day, currentKey);

  $('weightInput').value = day.weight != null ? String(day.weight) : '';
  $('noteInput').value = day.note || '';
}

/** 把一天的食物按餐次分组渲染；key 为日期，prefix 用于区分不同列表的 data 属性。
    额外摄入（计划外）条目不在此分组，由 renderExtraCard 单独渲染。 */
function renderMealGroups(day, key, prefix) {
  const groups = [];
  const byMeal = new Map();
  day.items.forEach((it, idx) => {
    if (isExtra(it)) return;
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
  const editAct = isExtra(it) ? prefix + 'edit-extra' : prefix + 'edit-item';
  return '' +
    '<div class="item-row' + (it.checked ? ' checked' : '') + (isExtra(it) ? ' extra-row' : '') + '" data-act="' + prefix + 'toggle-item" data-key="' + key + '" data-index="' + idx + '">' +
      '<div class="check">' +
        '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</div>' +
      '<div class="item-info">' +
        '<div class="item-name">' + esc(it.name) +
          (isExtra(it) ? '<span class="extra-tag">额外</span>' : '') +
          (it.tag && isExtra(it) ? '<span class="extra-tag tag-soft">' + esc(it.tag) + '</span>' : '') +
        '</div>' +
        '<div class="item-qty">' + esc(effQty(it)) + (edited ? '（实际）' : '') + '</div>' +
      '</div>' +
      '<div class="item-kcal' + (edited ? '' : '') + '">' +
        (edited ? '<span class="edited">' + effKcal(it) + '</span>' : effKcal(it)) + ' kcal' +
      '</div>' +
      '<button class="item-edit" data-act="' + editAct + '" data-key="' + key + '" data-index="' + idx + '" aria-label="' + (isExtra(it) ? '修改额外摄入' : '修改实际用量') + '">改</button>' +
    '</div>';
}

/** 额外摄入卡片（计划外加餐/意外摄入）；key 为日期，prefix 同 renderMealGroups */
function renderExtraCard(day, key, prefix) {
  const rows = [];
  day.items.forEach((it, idx) => {
    if (isExtra(it)) rows.push({ it, idx });
  });
  const kcalSum = rows.reduce((s, x) => s + (x.it.checked ? effKcal(x.it) : 0), 0);
  return '' +
    '<div class="card meal-card extra-card">' +
      '<div class="meal-head">' +
        '<div class="meal-title">额外摄入</div>' +
        '<div class="meal-badge">+' + kcalSum + ' kcal</div>' +
      '</div>' +
      '<div class="meal-sub">计划外的加餐/意外摄入，勾选后计入今日热量；名称自动查热量表换算。</div>' +
      rows.map((x) => renderItemRow(x.it, x.idx, key, prefix)).join('') +
      '<button class="btn btn-ghost" data-act="' + prefix + 'add-extra" data-key="' + key + '">＋ 添加食物</button>' +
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

/* ---------- 运动消耗 ---------- */
const EX_PRESETS = [
  { name: '快走 30 分钟', kcal: 120 },
  { name: '慢跑 30 分钟', kcal: 250 },
  { name: '力量训练 40 分钟', kcal: 180 },
  { name: '骑行 30 分钟', kcal: 200 },
  { name: '游泳 30 分钟', kcal: 250 },
  { name: '跳绳 15 分钟', kcal: 150 },
  { name: '球类 45 分钟', kcal: 280 },
  { name: '瑜伽 30 分钟', kcal: 100 }
];

function renderExerciseCard(day, key) {
  const list = day.exercise || [];
  const burned = dayBurned(day);
  return '' +
    '<div class="meal-head">' +
      '<div class="meal-title">运动消耗</div>' +
      '<div class="meal-badge">−' + burned + ' kcal</div>' +
    '</div>' +
    (list.length
      ? list.map((e, idx) => '' +
          '<div class="item-row ex-row">' +
            '<div class="item-info">' +
              '<div class=\"item-name\">' + esc(e.name) + '</div>' +
            '</div>' +
            '<div class="item-kcal">−' + (e.kcal || 0) + ' kcal</div>' +
            '<button class="item-edit" data-act="edit-ex" data-key="' + key + '" data-index="' + idx + '" aria-label="修改运动">改</button>' +
          '</div>').join('')
      : '<div class="muted" style="padding:4px 2px 10px">没有运动时消耗为 0；有运动可以记进来，方便算热量盈余。</div>') +
    '<button class="btn btn-ghost" data-act="add-ex" data-key="' + key + '">＋ 添加运动</button>';
}

/** 添加/编辑运动消耗弹窗；idx 为 null 表示新增 */
function openExerciseModal(key, idx) {
  const day = ensureDay(key);
  const ex = idx != null ? day.exercise[idx] : null;
  editReturnDayKey = currentDayModalKey;

  openModal('' +
    '<div class="modal-title">' + (ex ? '修改运动' : '添加运动') + '</div>' +
    '<div class="muted" style="margin-bottom:12px">运动会增加总消耗，热量盈余 = 已摄入 − 目标 − 运动消耗。</div>' +
    '<div class="field-col"><label>运动项目</label>' +
      '<input type="text" id="exName" value="' + esc(ex ? ex.name : '') + '" placeholder="例如：慢跑 30 分钟"></div>' +
    '<div class="field-col"><label>消耗热量（kcal）</label>' +
      '<input type="number" id="exKcal" inputmode="numeric" value="' + (ex ? ex.kcal : '') + '" placeholder="例如：250"></div>' +
    '<div class="ex-presets">' +
      EX_PRESETS.map((p, i) => '<button class="ex-preset" data-act="ex-preset" data-preset="' + i + '">' + esc(p.name) + ' ' + p.kcal + '</button>').join('') +
    '</div>' +
    '<div class="modal-actions">' +
      (ex ? '<button class="btn btn-danger" data-act="del-ex" data-key="' + key + '" data-index="' + idx + '">删除</button>' : '') +
      '<button class="btn btn-primary" data-act="save-ex" data-key="' + key + '" data-index="' + (idx != null ? idx : '') + '">保存</button>' +
    '</div>');
}

function saveExercise(key, idx) {
  const day = ensureDay(key);
  const name = $('exName').value.trim() || '运动';
  const kcal = Math.max(0, Math.round(Number($('exKcal').value) || 0));
  if (idx != null && day.exercise[idx]) {
    day.exercise[idx].name = name;
    day.exercise[idx].kcal = kcal;
  } else {
    day.exercise.push({ id: uid(), name: name, kcal: kcal });
  }
  const returnKey = editReturnDayKey;
  saveState();
  closeModal();
  renderAll();
  if (returnKey) openDayModal(returnKey);
}

function delExercise(key, idx) {
  const day = ensureDay(key);
  if (!day.exercise[idx]) return;
  day.exercise.splice(idx, 1);
  const returnKey = editReturnDayKey;
  saveState();
  closeModal();
  renderAll();
  if (returnKey) openDayModal(returnKey);
}

/* 修改某项的实际用量/热量 */
let editCtx = null; /* 记录当前编辑的食物项，用于克重自动换算 */

function openEditItem(key, idx) {
  const day = ensureDay(key);
  const it = day.items[idx];
  if (!it) return;
  editReturnDayKey = currentDayModalKey;
  editCtx = { key: key, idx: idx };

  openModal('' +
    '<div class="modal-title">' + esc(it.name) + '</div>' +
    '<div class="muted" style="margin-bottom:12px">默认：' + esc(it.qty) + ' · ' + it.kcal + ' kcal。填写实际吃的量，留空表示按默认。' +
      (it.kcal100 ? '热量密度 ' + it.kcal100 + ' kcal/100g，输入克重自动换算。' : '') + '</div>' +
    '<div class="field-col"><label>实际用量</label>' +
      '<input type="text" id="editQty" value="' + esc(it.actualQty != null ? it.actualQty : '') + '" placeholder="' + esc(it.qty) + '"></div>' +
    '<div class="field-col"><label>实际热量（kcal）</label>' +
      '<input type="number" id="editKcal" inputmode="numeric" value="' + (it.actualKcal != null ? it.actualKcal : '') + '" placeholder="' + it.kcal + '"></div>' +
    '<div class="modal-actions">' +
      '<button class="btn btn-danger" data-act="del-day-item" data-key="' + key + '" data-index="' + idx + '">删除这项</button>' +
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

/* ---------- 额外摄入（计划外加餐/意外摄入）：增 / 改 / 删 ---------- */
/** 添加/编辑额外摄入弹窗；idx 为 null 表示新增。
    输入名称自动查热量表匹配热量密度，输入克重自动换算热量。 */
function openExtraModal(key, idx) {
  const day = ensureDay(key);
  const it = idx != null ? day.items[idx] : null;
  editReturnDayKey = currentDayModalKey;
  editCtx = { key: key, idx: idx != null ? idx : null, extra: true };

  const hint = it && it.kcal100
    ? '热量密度 ' + it.kcal100 + ' kcal/100g，输入克重自动换算。'
    : '输入食物名称自动查热量表匹配热量密度，输入克重自动换算热量。';

  openModal('' +
    '<div class="modal-title">' + (it ? '修改食物' : '添加食物') + '</div>' +
    '<div class="muted" style="margin-bottom:12px">' + hint + '</div>' +
    '<div class="field-col"><label>食物名称</label>' +
      '<input type="text" id="extraName" value="' + esc(it ? it.name : '') + '" placeholder="例如：一块蛋糕"></div>' +
    '<div class="field-col"><label>用量</label>' +
      '<input type="text" id="extraQty" value="' + esc(it ? it.qty : '') + '" placeholder="例如：150g"></div>' +
    '<div class="field-col"><label>热量（kcal）</label>' +
      '<input type="number" id="extraKcal" inputmode="numeric" value="' + (it ? effKcal(it) : '') + '" placeholder="自动换算，可手改"></div>' +
    '<div class="field-col"><label>标签（选填）</label>' +
      '<input type="text" id="extraTag" value="' + esc(it && it.tag ? it.tag : '') + '" placeholder="例如：下午茶 / 聚餐"></div>' +
    '<div class="muted" id="extraHint" style="margin:4px 0 8px"></div>' +
    '<div class="modal-actions">' +
      (it ? '<button class="btn btn-danger" data-act="del-extra" data-key="' + key + '" data-index="' + idx + '">删除</button>' : '') +
      '<button class="btn btn-primary" data-act="save-extra" data-key="' + key + '" data-index="' + (idx != null ? idx : '') + '">保存</button>' +
    '</div>');

  refreshExtraHint();
}

/** 根据弹窗里的名称匹配热量表，回显密度并自动换算热量 */
function refreshExtraHint() {
  const nameEl = $('extraName');
  if (!nameEl) return;
  const food = lookupFood(nameEl.value);
  const hintEl = $('extraHint');
  const qtyEl = $('extraQty');
  const kcalEl = $('extraKcal');
  if (food) {
    if (hintEl) hintEl.textContent = '热量表：' + food.name + ' · ' + food.kcal100 + ' kcal/100g' + (food.basis && food.basis !== '—' ? '（' + food.basis + '）' : '');
    if (qtyEl && kcalEl) {
      const kcal = calcKcal(qtyEl.value, food.kcal100);
      if (kcal != null) kcalEl.value = String(kcal);
    }
  } else {
    if (hintEl) hintEl.textContent = nameEl.value.trim() ? '热量表未匹配到该食物，请手动填写热量。' : '';
  }
}

/** 保存额外摄入（idx 为 null 表示新增） */
function saveExtra(key, idx) {
  const day = ensureDay(key);
  const name = $('extraName').value.trim();
  if (!name) {
    window.alert('请填写食物名称。');
    return;
  }
  const qty = $('extraQty').value.trim() || '1 份';
  const kcal = Math.max(0, Math.round(Number($('extraKcal').value) || 0));
  const tag = $('extraTag').value.trim();
  const food = lookupFood(name);
  const kcal100 = food ? food.kcal100 : 0;

  if (idx != null && day.items[idx]) {
    const it = day.items[idx];
    it.name = name;
    it.qty = qty;
    it.kcal = kcal;
    it.kcal100 = kcal100;
    it.tag = tag || null;
    it.actualQty = null;
    it.actualKcal = null;
  } else {
    day.items.push({
      id: uid(), mealId: 'extra', mealName: '额外摄入',
      name: name, qty: qty, kcal: kcal, kcal100: kcal100,
      checked: true, actualQty: null, actualKcal: null,
      extra: true, tag: tag || null
    });
  }
  const returnKey = editReturnDayKey;
  saveState();
  closeModal();
  renderAll();
  if (returnKey) openDayModal(returnKey);
}

/** 删除当天的某个食物条目（额外摄入或计划内条目均可） */
function delDayItem(key, idx) {
  const day = ensureDay(key);
  if (!day.items[idx]) return;
  day.items.splice(idx, 1);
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
    '<div class="center muted" style="margin-bottom:12px">已摄入 ' + consumed + ' / ' + target + ' kcal' +
      (dayBurned(day) ? ' · 运动 −' + dayBurned(day) + ' kcal' : '') +
      ' · 盈余 ' + (dayBalance(day) > 0 ? '+' : '') + dayBalance(day) + ' kcal</div>' +
    '<div id="dayModalList">' + renderMealGroups(day, key, 'day-') + renderExtraCard(day, key, 'day-') + '</div>' +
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
/* ---------- 热量表卡片（可折叠，默认收起） ---------- */
let foodDbOpen = false;

function toggleFoodDb() {
  foodDbOpen = !foodDbOpen;
  renderSettings();
}

/** 热量表卡片：折叠头（点击展开/收起）+ 搜索 + 列表（点行编辑）+ 增删/恢复默认 */
function renderFoodDbCard() {
  const db = state.foodDb || [];
  return '' +
    '<div class="section-title">热量表（' + db.length + ' 项 · 每 100g 可食部）</div>' +
    '<div class="card">' +
      '<div class="fdb-head' + (foodDbOpen ? ' open' : '') + '" data-act="toggle-food-db">' +
        '<div class="fdb-title">' + (foodDbOpen ? '收起热量表 ▲' : '展开热量表（查看 / 搜索 / 修改 / 增删）▼') + '</div>' +
      '</div>' +
      (foodDbOpen
        ? '<div class="fdb-body">' +
            '<div class="muted" style="margin-bottom:10px">随时查看、修改食物热量密度；菜谱自动换算会按这里的数据计算。点任意一行可修改或删除。</div>' +
            '<input type="search" id="foodSearch" placeholder="搜索食物 / 关键词，如：牛奶" style="width:100%;margin-bottom:10px">' +
            db.map((f) => '' +
              '<div class="item-row fdb-row" data-act="edit-food" data-fid="' + f.id + '" data-search="' + esc((f.name + ' ' + (f.keys || []).join(' ')).toLowerCase()) + '">' +
                '<div class="item-info">' +
                  '<div class="item-name">' + esc(f.name) + '</div>' +
                  '<div class="item-qty">' + esc(f.basis || '—') + (f.src ? ' · ' + esc(f.src) : '') + '</div>' +
                '</div>' +
                '<div class="item-kcal">' + f.kcal100 + ' <small>kcal/100g</small></div>' +
              '</div>').join('') +
            '<button class="btn btn-ghost" data-act="add-food">＋ 添加食物</button>' +
            '<button class="btn btn-ghost" data-act="reset-food-db">恢复默认热量表</button>' +
          '</div>'
        : '<div class="muted fdb-collapsed-hint">点上方展开管理热量表；菜谱自动换算按热量表数据计算。</div>') +
    '</div>';
}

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
    '<div class="section-title">菜谱模板（新一天自动套用）</div>' +
    '<div class="card">' +
      '<div class="field-row">' +
        '<label>克重→热量自动换算</label>' +
        '<input type="checkbox" class="switch" data-tfield="auto-kcal"' + (tpl.autoKcal !== false ? ' checked' : '') + '>' +
      '</div>' +
      '<div class="muted">开启后修改克重或「kcal/100g」会自动重算热量；食物名称能匹配食物库时自动带出热量密度（米饭/蔬菜按熟重，肉类按生重）。</div>' +
    '</div>';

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
            '<input type="text" data-tfield="item-qty" data-item="' + it.id + '" value="' + esc(it.qty) + '" placeholder="用量（如 150g）">' +
            '<input type="number" class="kcal100" data-tfield="item-kcal100" data-item="' + it.id + '" inputmode="decimal" value="' + (it.kcal100 || 0) + '" placeholder="kcal/100g">' +
            '<input type="number" class="kcal" data-tfield="item-kcal" data-item="' + it.id + '" inputmode="numeric" value="' + it.kcal + '" placeholder="kcal">' +
            '<button class="tpl-del" data-act="del-item" data-item="' + it.id + '" aria-label="删除">×</button>' +
          '</div>').join('') +
        '<div class="meal-sum" id="mealSum_' + meal.id + '">小计 ' + tplMealKcal(meal.id) + ' kcal</div>' +
        '<button class="btn btn-ghost" data-act="add-item" data-meal="' + meal.id + '">＋ 添加食物</button>' +
        (tpl.meals.length > 1
          ? '<button class="btn btn-danger" data-act="del-meal" data-meal="' + meal.id + '">删除「' + esc(meal.name) + '」</button>'
          : '') +
      '</div>';
  }).join('');

  html += '' +
    '<div class="tpl-total" id="tplTotal">菜谱合计 <b>' + tplTotalKcal() + '</b> kcal（目标 ' + (tpl.targetKcal || 0) + ' kcal）</div>' +
    '<button class="btn btn-ghost" data-act="add-meal">＋ 添加餐次</button>' +
    '<button class="btn btn-ghost" data-act="reset-template">恢复默认食谱</button>' +
    renderFoodDbCard() +
    renderReminderCard() +
    '<div class="card" style="margin-top:14px">' +
      '<div class="section-title">数据管理</div>' +
      '<button class="btn btn-ghost" data-act="export">导出数据（JSON 备份）</button>' +
      '<button class="btn btn-ghost" data-act="import">导入数据（恢复备份）</button>' +
      '<input type="file" id="importFile" accept="application/json,.json" style="display:none">' +
      '<button class="btn btn-danger" data-act="clear">清空所有数据</button>' +
    '</div>' +
    '<div class="about">减脂打卡日记 v5.3<br>所有数据仅保存在这台设备的浏览器中，不上传服务器。<br>建议定期「导出数据」备份。</div>';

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
  } else if (f === 'auto-kcal') {
    state.template.autoKcal = !!input.checked;
  } else if (f === 'meal-name') {
    const meal = findMeal(input.dataset.meal);
    if (meal) meal.name = input.value.trim() || '餐次';
  } else if (f === 'item-name') {
    const found = findItem(input.dataset.item);
    if (found) {
      found.item.name = input.value.trim() || '食物';
      // 名称匹配到食物库时自动带出热量密度
      const food = lookupFood(found.item.name);
      if (food) found.item.kcal100 = food.kcal100;
      recalcItem(found.item);
      syncTplRow(found.item, input);
    }
  } else if (f === 'item-qty') {
    const found = findItem(input.dataset.item);
    if (found) {
      found.item.qty = input.value.trim();
      recalcItem(found.item);
      syncTplRow(found.item, input);
    }
  } else if (f === 'item-kcal100') {
    const found = findItem(input.dataset.item);
    if (found) {
      found.item.kcal100 = Math.max(0, Math.round(Number(input.value) || 0));
      recalcItem(found.item);
      syncTplRow(found.item, input);
    }
  } else if (f === 'item-kcal') {
    const found = findItem(input.dataset.item);
    if (found) found.item.kcal = Math.max(0, Math.round(Number(input.value) || 0));
  } else {
    return;
  }
  saveState();
  syncTplSums();
  renderToday();
  renderStats();
}

/** 换算后就地同步模板行的输入框显示（不整页重渲染，避免输入框丢焦点） */
function syncTplRow(item, srcInput) {
  if (!document.querySelector) return;
  const kcal100El = document.querySelector('[data-tfield="item-kcal100"][data-item="' + item.id + '"]');
  const kcalEl = document.querySelector('[data-tfield="item-kcal"][data-item="' + item.id + '"]');
  if (kcal100El && kcal100El !== srcInput) kcal100El.value = String(item.kcal100 || 0);
  if (kcalEl && kcalEl !== srcInput) kcalEl.value = String(item.kcal);
}

/** 单个餐次小计热量 */
function tplMealKcal(mealId) {
  const meal = findMeal(mealId);
  if (!meal) return 0;
  return meal.items.reduce((s, it) => s + (Number(it.kcal) || 0), 0);
}

/** 菜谱模板总热量 */
function tplTotalKcal() {
  return state.template.meals.reduce((s, m) => s + tplMealKcal(m.id), 0);
}

/** 就地刷新各餐次小计与菜谱合计显示（不整页重渲染，避免输入框丢焦点） */
function syncTplSums() {
  if (!state.template || !state.template.meals) return;
  for (const meal of state.template.meals) {
    const el = typeof $ === 'function' ? $('mealSum_' + meal.id) : null;
    if (el) el.textContent = '小计 ' + tplMealKcal(meal.id) + ' kcal';
  }
  const totalEl = typeof $ === 'function' ? $('tplTotal') : null;
  if (totalEl) {
    totalEl.innerHTML = '菜谱合计 <b>' + tplTotalKcal() + '</b> kcal（目标 ' + (state.template.targetKcal || 0) + ' kcal）';
  }
}

/** 自动换算开启时按「克重 × kcal/100g」重算该项热量 */
function recalcItem(item) {
  if (!state.template.autoKcal) return;
  const kcal = calcKcal(item.qty, item.kcal100);
  if (kcal != null) item.kcal = kcal;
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
  meal.items.push({ id: uid(), name: '新食物', qty: '100g', kcal: 100, kcal100: 100 });
  saveState();
  renderAll();
}

/** 恢复内置默认食谱（食物清单），自动保存不弹确认；热量目标/自动换算开关保留 */
function resetTemplate() {
  const def = clone(DEFAULT_TEMPLATE);
  state.template.meals = def.meals;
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

/* ---------- 热量表（可查看 / 修改 / 增删） ---------- */
function findFood(fid) {
  return (state.foodDb || []).find((f) => f.id === fid) || null;
}

/** 热量表条目弹窗；fid 为 null 表示新增 */
function openFoodModal(fid) {
  const f = fid != null ? findFood(fid) : null;
  openModal('' +
    '<div class=\"modal-title\">' + (f ? '修改食物热量' : '添加食物热量') + '</div>' +
    '<div class=\"muted\" style=\"margin-bottom:12px\">热量表用于「克重→热量」自动换算：菜谱里名称能匹配到本表时自动带出热量密度。</div>' +
    '<div class=\"field-col\"><label>食物名称</label>' +
      '<input type=\"text\" id=\"foodName\" value=\"' + esc(f ? f.name : '') + '\" placeholder=\"例如：荞麦面\"></div>' +
    '<div class=\"field-col\"><label>匹配关键词（逗号分隔，可空）</label>' +
      '<input type=\"text\" id=\"foodKeys\" value=\"' + esc(f ? (f.keys || []).join('，') : '') + '\" placeholder=\"留空则按名称匹配\"></div>' +
    '<div class=\"field-col\"><label>热量密度（kcal/100g）</label>' +
      '<input type=\"number\" id=\"foodKcal100\" inputmode=\"decimal\" value=\"' + (f ? f.kcal100 : '') + '\" placeholder=\"例如：130\"></div>' +
    '<div class=\"field-col\"><label>计量口径</label>' +
      '<input type=\"text\" id=\"foodBasis\" value=\"' + esc(f ? f.basis : '') + '\" placeholder=\"熟重 / 生重 / 100ml / —\"></div>' +
    '<div class=\"field-col\"><label>来源（可空）</label>' +
      '<input type=\"text\" id=\"foodSrc\" value=\"' + esc(f ? (f.src || '') : '') + '\" placeholder=\"例如：中国食物成分表\"></div>' +
    '<div class=\"modal-actions\">' +
      (f ? '<button class=\"btn btn-danger\" data-act=\"del-food\" data-fid=\"' + f.id + '\">删除</button>' : '') +
      '<button class=\"btn btn-primary\" data-act=\"save-food\" data-fid=\"' + (f ? f.id : '') + '\">保存</button>' +
    '</div>');
}

function saveFood(fid) {
  const name = $('foodName').value.trim() || '食物';
  const keysRaw = $('foodKeys').value.trim();
  const keys = keysRaw
    ? keysRaw.split(/[,，、;；\/\s]+/).filter(Boolean)
    : [name];
  const kcal100 = Math.max(0, Math.round(Number($('foodKcal100').value) || 0));
  const basis = $('foodBasis').value.trim() || '—';
  const src = $('foodSrc').value.trim();

  const f = fid != null ? findFood(fid) : null;
  if (f) {
    f.name = name; f.keys = keys; f.kcal100 = kcal100; f.basis = basis; f.src = src;
  } else {
    state.foodDb.push({ id: uid(), name: name, keys: keys, kcal100: kcal100, basis: basis, src: src });
  }
  saveState();
  closeModal();
  renderAll();
}

function delFood(fid) {
  const f = findFood(fid);
  if (!f) return;
  state.foodDb = state.foodDb.filter((x) => x.id !== fid);
  saveState();
  closeModal();
  renderAll();
}

/** 恢复内置默认热量表，自动保存不弹确认 */
function resetFoodDb() {
  state.foodDb = seedFoodDb();
  saveState();
  renderAll();
}

/** 热量表搜索：就地过滤行显示（不重渲染，避免搜索框丢焦点） */
function filterFoodRows(q) {
  if (!document.querySelectorAll) return;
  const query = String(q || '').trim().toLowerCase();
  const rows = document.querySelectorAll('.fdb-row');
  for (const row of rows) {
    const hay = (row.dataset && row.dataset.search) ? row.dataset.search : '';
    row.style.display = (!query || hay.indexOf(query) >= 0) ? '' : 'none';
  }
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
      state = migrate(data);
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
  state = {
    template: clone(DEFAULT_TEMPLATE), days: {},
    reminders: clone(DEFAULT_REMINDERS), foodDb: state.foodDb && state.foodDb.length ? state.foodDb : seedFoodDb(),
    deviceId: state.deviceId, pushEnabled: false
  };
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

    case 'add-extra':
    case 'day-add-extra':
      openExtraModal(el.dataset.key || currentKey, null);
      break;

    case 'edit-extra':
    case 'day-edit-extra': {
      openExtraModal(el.dataset.key || currentKey, Number(el.dataset.index));
      break;
    }

    case 'save-extra': {
      const idx = el.dataset.index === '' ? null : Number(el.dataset.index);
      saveExtra(el.dataset.key || currentKey, idx);
      break;
    }

    case 'del-extra':
    case 'del-day-item':
      if (window.confirm('删除这项食物？')) delDayItem(el.dataset.key || currentKey, Number(el.dataset.index));
      break;

    case 'edit-save':
      saveEditItem(el.dataset.key, Number(el.dataset.index));
      break;

    case 'edit-reset':
      resetEditItem(el.dataset.key, Number(el.dataset.index));
      break;

    case 'add-ex':
      openExerciseModal(el.dataset.key || currentKey, null);
      break;

    case 'edit-ex':
      openExerciseModal(el.dataset.key || currentKey, Number(el.dataset.index));
      break;

    case 'save-ex': {
      const idx = el.dataset.index === '' ? null : Number(el.dataset.index);
      saveExercise(el.dataset.key || currentKey, idx);
      break;
    }

    case 'del-ex':
      if (window.confirm('删除这条运动记录？')) delExercise(el.dataset.key || currentKey, Number(el.dataset.index));
      break;

    case 'ex-preset': {
      const p = EX_PRESETS[Number(el.dataset.preset)];
      if (p) {
        $('exName').value = p.name;
        $('exKcal').value = String(p.kcal);
      }
      break;
    }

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

    case 'reset-template':
      resetTemplate();
      break;

    case 'edit-food':
      openFoodModal(el.dataset.fid || null);
      break;

    case 'add-food':
      openFoodModal(null);
      break;

    case 'save-food':
      saveFood(el.dataset.fid || null);
      break;

    case 'del-food':
      delFood(el.dataset.fid);
      break;

    case 'reset-food-db':
      resetFoodDb();
      break;

    case 'toggle-food-db':
      toggleFoodDb();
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

/* 输入即时保存（体重 / 备注）+ 实际用量克重自动换算 + 模板克重即时换算 */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'editQty' && editCtx) {
    const day = state.days[editCtx.key];
    const it = day && day.items[editCtx.idx];
    if (it && it.kcal100) {
      const kcal = calcKcal(t.value, it.kcal100);
      if (kcal != null) $('editKcal').value = String(kcal);
    }
    return;
  }
  // 额外摄入弹窗：名称/用量输入即时查热量表 + 自动换算热量
  if (t.id === 'extraName' || t.id === 'extraQty') {
    refreshExtraHint();
    return;
  }
  // 模板编辑：克重/密度/名称边输入边换算（target/auto-kcal 等留到 change 处理）
  if (t.dataset && t.dataset.tfield && /^(item-qty|item-kcal100|item-name)$/.test(t.dataset.tfield)) {
    handleTemplateField(t);
    return;
  }
  // 热量表搜索：就地过滤行（不重渲染，保持搜索框焦点）
  if (t.id === 'foodSearch') {
    filterFoodRows(t.value);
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






