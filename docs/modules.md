# 模块与参数参考手册

仓库内 3 个 `.sgmodule` 均采用 URL 友好的 ASCII 文件名，导入 Surge 后会自动显示对应的中文名称。

---

## 1. 自用去广告（综合无冲突）（`App-AdBlock-Bundle.sgmodule`）

- **模块名**：`自用去广告（综合无冲突）`
- **规模统计**：共 **`1,562`** 条有效指令 — `Rule` **399** 条 · `Map Local` **620** 条 · `URL Rewrite` **323** 条 · 原生 JQ `Body Rewrite` **64** 条 · `Script` **152** 条 · `Header Rewrite` **2** 条 · `Panel` **2** 个；精确聚合 MITM 域名 **644** 个。
- **架构亮点**：
  - **16 项纯零 JS 原生运行**：B 站 PCDN 屏蔽（77 条 `REJECT-NO-DROP`）、番茄小说（58 条，含 52 条阅读页弹窗前置拦截）、红果短剧、抖音瘦身、汽水音乐、芒果 TV、优酷、酷狗、皮皮虾、夸克、迅雷、微信公众号、微信小程序（58 条 Map Local）、微信图片外链修复、滴滴出行、跳过代理检测全部由 Surge 原生引擎处理，零 JS 内存开销。
  - **防冲突与防误杀调优**：保留 B 站弹幕不拦截（`sponsorBlock` 默认关闭）；适配 YouTube Tailnet（`100.64.0.0/10`）入站流量；通过 `skip-proxy` / `always-real-ip` 放行主流银行与运营商免密登录接口，并统一去重合并 `[MITM]` 列表。
- **分项覆盖清单**：
  - 视频与长短视频：哔哩哔哩合集（39 条）+ B 站 PCDN 屏蔽（77 条）+ B 漫（12 条）、YouTube（6 条）、Hey 腾讯视频（37 条）、芒果 TV（28 条）、优酷（18 条）、红果短剧（12 条）、抖音瘦身（12 条）、皮皮虾（5 条）
  - 音乐与阅读：网易云音乐（16 条，12 项 UI 开关）、汽水音乐（55 条）、酷狗音乐（24 条）、番茄小说（58 条）、七猫小说（41 条）
  - 社交与微信生态：小红书（22 条，QUIC + JQ + 去水印）、微信小程序（86 条）、微信公众号（3 条）、微信图片外链修复（1 条）
  - 生活、出行与电商：美团（43 条，8 维净化）、Hey 闲鱼（36 条）、滴滴出行（17 条）、京东比价（3 条）、夸克（3 条）、迅雷（2 条）、外链中转直跳（1 条）、跳过代理检测（1 条）
  - 启动页兜底与面板：APP 启动页去广告 Ultra 精简版（900 条，覆盖知乎 / 酷安 / 什么值得买 / 12306 / 航旅纵横 / 顺丰 / 菜鸟 / 彩云天气 / 喜马拉雅 / 起点 / 爱奇艺 / 贴吧 / Pixiv / Reddit / 车来了 / Keep / 123 云盘 / IT 之家等）、机场流量面板（最多 6 家）、DNS 缓存清理面板

### 可选参数（`#!arguments`）

| 分组 | 参数 | 默认值 | 说明 |
| --- | --- | --- | --- |
| 机场流量面板 | `机场name1~6` / `订阅URL1~6` / `重置日1~6` | `填写机场名` / `填写URL` / `填写重置日` | 留空或保持默认即不启用对应槽位 |
| YouTube 增强 | `屏蔽上传按钮` / `屏蔽选段按钮` / `屏蔽Shorts按钮` | `true` / `true` / `false` | 控制底部按钮显隐 |
| YouTube 翻译 | `字幕翻译语言` / `歌词翻译语言` | `zh-Hans` / `zh-Hans` | 可填 `zh-Hant`、`en`、`ja` 或 `off` |
| 哔哩哔哩 | `displayUpList` / `purifyComment` / `Home.*` / `Bottom` | 见模块 UI | 动态最常访问、评论区置顶广告、Biliverse 首页/底栏自定义 |
| 网易云音乐 | `MY` / `DT` / `FX` / `PRGG` / `PRDRD` 等 | 见模块 UI | `true` 隐藏对应栏目，`false` 保留 |

> **注意**：`App-AdBlock-Bundle.sgmodule` 包含部分 HTTPS 改写规则，需在 Surge 开启 MITM 并信任自己生成的 CA 证书后方可完整生效。

---

## 2. 全能节点深度体检 Pro（`Node-Audit-Pro.sgmodule`）

- **模块名**：`全能节点深度体检 Pro`
- **依赖脚本**：`surge/Script/node-audit-surge.js`（已直连本仓库 Raw 地址，远程安装即用，无需手动传 JS）
- **特色**：**零 MITM、零第三方依赖**。通过 `force-http-engine-hosts = %APPEND% purity.test` + `DOMAIN,purity.test,DIRECT` 将完整 HTML 报告托管在本地虚拟地址 `http://purity.test/report`。

### 参数说明（`#!arguments`）

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `Policy` | `"IP Check"` | 指定要体检的策略组名（建议独立不绑定分流规则） |
| `Mode` | `"full"` | `full` 全维度深度体检 / `fast` 极速纯净度体检 |
| `MaskIP` | `"false"` | 是否对出口 IP 打码（方便截图分享） |
| `CheckDNSBL` | `"true"` | 开关 20 项经 RFC 5782 验证的 DoH DNSBL 黑名单检测 |
| `CheckUnlock` | `"true"` | 开关 23 项 AI / 流媒体 / 社交真实解锁探测 |
| `CheckLatency` | `"true"` | 开关链路延迟与抖动采样 |
| `CheckSpeed` | `"true"` | 开关 Cloudflare 下载测速（2–4 MB 自适应，适配 Surge 4 MB 响应上限） |
| `NotifyReport` | `"true"` | 检测完成后发通知，点击直达 `http://purity.test/report` |
| `AbuseIPDBKey` | `""` | 可选填入 AbuseIPDB API Key 增强维度；留空不影响全部免费接口 |

---

## 3. 打断连接 MCP（`Kill-Active-MCP.sgmodule`）

- **模块名**：`打断连接 (MCP)`
- **原理**：基于 Surge 6 内置 MCP 接口管理残留长连接（需在主配置启用 `http-api` 与 `http-api-mcp = true`）。
- **调优要点**：已移除原版每 30 分钟全量误杀定时任务、移除每 10 分钟唤醒探测与 `kill.local` MITM，默认仅在 **Wi-Fi 断开切蜂窝 5G** 时清理残留死连接，并自动放行 Tailscale、`127.0.0.1`、Apple 推送与 iCloud。

### 参数说明（`#!arguments`）

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `EVENT_MODE` | `offline` | `offline`（仅切蜂窝触发，推荐）/ `change` / `wifi` / `off` |
| `EVENT_COOLDOWN` | `60` | 两次自动触发的最小冷却秒数 |
| `EXCLUDE` | Tailscale / 本机 / APNs / iCloud 正则 | 白名单，匹配连接不会被断掉（正则内勿含 `&` 或 `=`） |
| `KILL_ALL` | `0` | `0` 按白名单逐条断 TCP（推荐）/ `1` 全量断开（含 UDP/QUIC） |
| `DRY` | `0` | `0` 正常执行 / `1` 仅统计试跑不实际断开 |
| `MAX` | `200` | 单次最大打断条数 |
| `NOTIFY_EVENT` / `NOTIFY_PANEL` | `1` / `0` | 自动切网通知 / 面板手动点击通知开关 |
