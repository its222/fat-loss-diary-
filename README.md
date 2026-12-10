# 减脂打卡日记（iOS PWA）

记录每日减脂菜谱打卡的手机应用。纯 HTML/CSS/JS 实现，零依赖、零构建，数据全部保存在手机本地，不上传任何服务器。

## 内置菜谱（默认每日 1247 kcal）

| 餐次 | 食物 | 热量 |
|---|---|---|
| 早餐 | 馒头 80g（熟重）178 / 水煮蛋 1个 70 / 黄瓜番茄 100g 16 | 264 kcal |
| 上午加餐 | 原味杏仁/核桃 20g | 120 kcal |
| 午餐 | 熟米饭 150g 174 / 鸡胸肉 100g（生重）120 / 青菜西兰花 250g 55 / 烹调油 10g 90 | 439 kcal |
| 晚餐 | 熟米饭 100g 116 / 瘦牛肉 80g（生重）112 / 虾仁 60g（生重）51 / 蔬菜 250g 55 / 烹调油 10g 90 | 424 kcal |

菜谱模板、每日热量目标均可在「设置」中修改。模板编辑页实时显示**每个餐次小计**与**菜谱合计热量**（改任何一项即自动联动更新）。

## 食物热量数据库（自动换算）

内置权威食物热量数据（每 100g 可食部），计量约定：**米饭/蔬菜按熟重，肉类按生重**：

| 食物 | kcal/100g | 计量 | 来源 |
|---|---|---|---|
| 熟米饭 | 116 | 熟重 | 中国食物成分表·蒸米饭（USDA 约 130） |
| 馒头 | 223 | 熟重 | 中国食物成分表 |
| 鸡胸肉 | 120 | **生重** | USDA SR Legacy（501kJ ≈ 120kcal） |
| 瘦牛肉 | 140 | **生重** | USDA 牛里脊纯瘦（584kJ ≈ 140kcal） |
| 虾仁 | 85 | **生重** | USDA（shrimp, raw） |
| 三文鱼 | 208 | 生重 | USDA |
| 西兰花 | 35 | 熟重 | USDA（broccoli, boiled） |
| 青菜（绿叶菜） | 23 | 熟重 | USDA（spinach, boiled） |
| 鸡蛋 | 155 | 熟重 | USDA（egg, boiled） |
| 杏仁 / 核桃 | 579 / 654 | — | USDA |
| 烹调油 | 899 | — | 中国食物成分表 |

另有糙米饭、全麦面包、燕麦片、红薯、土豆、玉米、紫薯、藜麦、山药、鸡腿肉、猪里脊、羊肉、金枪鱼、鳕鱼、蛋清、豆腐干、胡萝卜、蘑菇、蓝莓、葡萄、猕猴桃、草莓、花生、腰果、奶酪、薯片、可乐、冰淇淋等 **80 项**（见 `app.js` 中 `FOOD_DB`）。

**热量表设置**：「设置 → 热量表」可随时**查看、搜索、修改、添加、删除**任意食物的热量密度（kcal/100g）、匹配关键词、计量口径和来源，也可一键「恢复默认热量表」（自动保存，无需确认）。修改后菜谱自动换算即时按新密度计算；旧数据/旧备份导入会自动补全热量表字段。

**自动换算**：设置页开启「克重→热量自动换算」后，在菜谱模板里改克重（如 `150g`）或 `kcal/100g` 密度即自动重算热量；食物名称能匹配热量表时自动带出热量密度（可手动覆盖，精确匹配优先，避免「脱脂牛奶」误命中「牛奶」）。「改」实际用量弹窗中输入克重同样自动换算。

## 功能

- **今日打卡**：逐项勾选食物打卡，实时显示已摄入/剩余热量进度环；可记录当日实际用量与热量（如米饭只吃了 100g），原菜谱不变
- **额外摄入**：计划外加餐/意外摄入随手记（**增 / 删 / 改**），输入食物名称自动查**热量表**匹配热量密度、输入克重自动换算热量（可手改，可加「下午茶 / 聚餐」等标签）；计入当日摄入，但不影响打卡完成度（全勤只看计划内条目）；计划内条目也可「删除这项」（当天不吃）
- **运动消耗**：记录每日运动（内置快走/慢跑/力量/骑行/游泳/跳绳/球类/瑜伽预设），计入总消耗
- **热量盈余**：盈余 = 已摄入 − 热量目标 − 运动消耗，正数（盈余）红色提示、负数（缺口）绿色，方便控制热量平衡
- **日历**：月视图显示每天完成度（全部完成 / 部分完成 / 未打卡），点任意日期可查看当天详情并补打卡
- **统计**：连续全勤天数、近 7 天 / 本月完成率、近 30 天日均摄入、体重趋势图
- **体重与备注**：每日可记录体重（kg）和备注
- **每日提醒**：早餐 07:00 / 午餐 11:30 / 晚餐 17:30 系统推送提醒（可自定义时间、逐条开关），锁屏弹出通知、点击直达打卡页
- **设置**：编辑菜谱模板、热量目标（**餐次小计 + 菜谱合计热量实时联动**）；**热量表**（80+ 常见食物热量密度，可查看/搜索/修改/增删，自动换算即时生效；**卡片可折叠，默认收起**）；**一键恢复默认食谱**（自动保存，无需确认）；导出 / 导入 JSON 备份；清空数据；自动跟随 iOS 深色模式

## 部署到 GitHub Pages

1. 仓库：`its222/fat-loss-diary-`（GitHub Pages 地址 `https://its222.github.io/fat-loss-diary-/`）。
2. 仓库 Settings → Pages → Source 选 **Deploy from a branch**，Branch 选 `main` / `/ (root)`。
3. 推送代码后等待 1 分钟左右，Safari 打开上述地址 → **分享 → 添加到主屏幕**。

> ⚠️ **从局域网迁移数据**：localStorage 按「域名」隔离，从 `http://192.168.x.x:8080` 换到 GitHub Pages 后旧数据不会自动跟过来。请先在旧地址的「设置 → 导出数据」保存 JSON，再在新地址「设置 → 导入数据」恢复。

## 每日提醒设置（Web Push）

iOS 主屏 PWA 的定时提醒需要「App 订阅 + 外部定时发送器」两部分：

1. **生成密钥**（已生成，若要重来）：`node tools/gen-push-keys.js`，密钥存于 `tools/push-keys.local.json`（已 gitignore）。
2. **配置 Secrets**：仓库 Settings → Secrets and variables → Actions，添加三个 Secrets：
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `PUSH_RSA_PRIVATE_KEY`

   （值见 `tools/push-keys.local.json`。**粘贴时确保是原值**：不要带引号、首尾空格或换行；脚本会自动清洗标准 Base64 的 `=` 填充与 `+/` 字符，但值本身不能被截断或复制错位。）
3. **生成 GitHub 令牌**（App 端用，把订阅写回仓库）：
   - Fine-grained token：仅勾选仓库 `fat-loss-diary-`，权限 **Contents: Read and write**（如需 App 自己部署 Pages 再加 Workflows: Read and write）；
   - 或 Classic token：勾选 `repo`。
4. **App 内开启**：设置 → 每日提醒 → 粘贴令牌并保存 → 点「开启每日提醒」→ 允许通知。
5. **发送原理**：GitHub Actions 每 30 分钟运行 `scripts/remind.js`（北京时间匹配提醒时刻，4 小时内补发容忍延迟——GitHub 免费计划的定时任务实际常延迟 1~2 小时），读取 `data/subs/` 下加密订阅（AES-GCM + RSA-OAEP，私钥只在 Actions Secrets），用 `web-push` 发送。仓库 Actions 页点「每日提醒推送 → Run workflow」可发一条测试通知验证链路。

### 推送故障排查

- **收到的是 GitHub 的「workflow 失败」邮件、手机没有系统通知**：那是 Actions 的失败通知邮件，不是提醒本身。点邮件里的链接或仓库 Actions 页看日志。
  - 日志出现 `Vapid private key must be a URL safe Base 64`：`VAPID_PRIVATE_KEY` Secret 值格式不对（常见于粘贴时带引号/换行，或复制成了公钥）。重新粘贴 `tools/push-keys.local.json` 里的 `VAPID_PRIVATE_KEY` 原值。
  - 日志出现 `缺少 Secrets` 或 `VAPID 密钥无效` 的 `::error::`/`::warning::` 注释：按提示检查三个 Secrets 是否齐全、值是否对应同一套密钥（三个值必须来自**同一次** `gen-push-keys.js` 生成的文件）。
  - 日志出现 `订阅已失效（404/410）`：推送端点过期，在 App 里关掉再重开「每日提醒」。
- **验证链路**：仓库 Actions 页 →「每日提醒推送」→ Run workflow → 勾选 test → Run。手机收到「🔧 该测试啦」即链路正常（推送经 Apple/FCM 服务器，网络差时可能延迟几分钟）。
- **本地调试**：`node tools/push-keys.local.json` 里的密钥导出为环境变量后运行 `node scripts/remind.js --test`（订阅文件是密文，必须有 `PUSH_RSA_PRIVATE_KEY` 才能解密发送）。

## 数据与备份

- 数据保存在浏览器 localStorage 中（键名 `fatLossDiary_v1`），仅本机可见。
- 提醒订阅经加密后存于仓库 `data/subs/<设备ID>.json`（不含打卡内容，仅推送端点与提醒时间）。
- 建议定期在「设置 → 导出数据」生成 JSON 备份；换机或清理浏览器数据前，先导入恢复。

## 开发与测试

```bash
node tools/gen-icons.js       # 重新生成 App 图标
node tools/smoke-test.js      # 冒烟测试（149 项断言）
node tools/test-push-crypto.js # 推送加解密往返测试（5 项断言，需先生成密钥）
```

## 文件结构

```
index.html                   页面骨架
styles.css                   样式（含深色模式、刘海/底部安全区适配）
app.js                       全部业务逻辑（含提醒/推送前端）
manifest.webmanifest         PWA 清单
sw.js                        Service Worker（离线缓存 + 推送通知）
icons/                       App 图标（180/192/512）
data/subs/                   加密推送订阅（App 自动提交）
scripts/remind.js            推送发送脚本（Actions 定时运行）
.github/workflows/remind.yml 定时推送工作流
tools/gen-icons.js           图标生成脚本
tools/gen-push-keys.js       推送密钥生成脚本
tools/smoke-test.js          冒烟测试
tools/test-push-crypto.js    推送加解密往返测试
```
