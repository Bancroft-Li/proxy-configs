# Surge 6 配置与模块说明

## 下载与安装

| 资源 | 客户端显示名 | 国内加速 (jsDelivr) | GitHub Raw | Egern 导入 | 说明 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `Surge.conf` | Surge 6 主配置模板 | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Surge/Surge.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Surge.conf) | — | 50 策略组 / 626 本地规则，需替换 4 个占位符 |
| `AdBlock-Bundle.sgmodule` | 自用去广告（综合无冲突） | [模块](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Surge/Modules/AdBlock-Bundle.sgmodule) | [模块](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Modules/AdBlock-Bundle.sgmodule) | [导入](https://egernapp.com/modules/new?name=%E8%87%AA%E7%94%A8%E5%8E%BB%E5%B9%BF%E5%91%8A&url=https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Modules/AdBlock-Bundle.sgmodule) | 30 合 1 / 1,562 条指令（部分需 MITM） |
| `NodeAudit.sgmodule` | 全能节点深度体检 Pro | [模块](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Surge/Modules/NodeAudit.sgmodule) | [模块](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Modules/NodeAudit.sgmodule) | — | 零 MITM · 直连 `Surge/Scripts/node-audit.js` |
| `KillActive-MCP.sgmodule` | 打断连接 (MCP) | [模块](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Surge/Modules/KillActive-MCP.sgmodule) | [模块](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Modules/KillActive-MCP.sgmodule) | — | 仅切蜂窝清理死连接，需开启 `http-api-mcp` |

---

## 一、`Surge.conf` 架构概览

### 策略组（50 个，按 Surge `category=` 分 5 类）

| 分类 | 策略组 | 说明 |
| :--- | :--- | :--- |
| **常规**（7） | `订阅节点`（隐藏）、`代理选择`、`智能优选`、`网络测速`、`故障转移`、`漏网之鱼`、`节点体检` | `智能优选` 采用 Surge Smart Plan 2（家宽/优秀 `0.95` 优先加权，`2x` 轻度降权 `1.08`，排除 `2.5x`）；`节点体检` 不绑分流规则，专供体检切节点 |
| **AI 服务**（6） | `ChatGPT`、`Gemini`、`AI 工具`、`验证与语音`、`TikTok`、`解锁容灾` | 默认剔除香港；`验证与语音` 独立承载 Turnstile / LiveKit / WorkOS |
| **媒体与社交**（8） | `YouTube`、`国际流媒体`、`PikPak`、`Telegram`、`WhatsApp`、`Instagram`、`Facebook`、`Twitter` | 单站与高频社媒独立分组 |
| **平台与服务**（10） | `Google`、`GitHub`、`Cloudflare`、`Microsoft`、`Apple`、`Amazon`、`全球服务`、`加密货币`、`PayPal`、`Steam` | `Microsoft`/`Apple` 默认 `DIRECT`；`加密货币` 去港；`PayPal` 锁美区；`Steam` 下载 CDN 直连 |
| **地区节点**（19） | `香港` / `台湾` / `日本` / `韩国` / `美国` / `新加坡` 各 `自动` / `手动` / `容灾` + `全球漫游` | 地区 `自动` 全量使用 Surge `smart` 智能选路；`容灾` 前置 `REJECT-DROP`，避免全挂时静默直连 |

### 关键规则顺序与安全边界

1. 局域网 / NTP UDP 123 / `sub.store`（防冷启动死锁）/ 连通性探测 → `DIRECT`
2. 业务放行白名单（字节图片 CDN / 抖音直播等）→ 先于去广告防误杀
3. AI 精确优先与广告硬拦 → 先于 `Google` / `Apple` / `Amazon`
4. 流媒体单站 → 先于 `GlobalMedia` 总表；`GitHub` → 先于 `Amazon`
5. 国内域名 & `GEOIP,CN`（均带 `no-resolve`）→ `DIRECT`，末位 `FINAL,漏网之鱼`
6. **DNS & 测速**：阿里 `223.5.5.5` / `223.6.6.6` + `doh.360.cn` 双厂商并发 DoH；代理测速采用 `http://www.gstatic.com/generate_204`（规避 Cloudflare 对共享出口弹 403 Challenge）
7. **MITM**：主配置不主动解密任何域名，仅维护高危域名负向排除表

### 占位符替换清单

| 配置项 | 占位符 | 说明 |
| :--- | :--- | :--- |
| `http-api` | `REPLACE_WITH_HTTP_API_KEY` | 本机 `127.0.0.1:6166` 控制密钥（MCP 模块需要） |
| `订阅节点` 的 `policy-path` | `REPLACE_WITH_SUBSCRIPTION_URL` | Surge 格式订阅（Clash 订阅先用 Sub-Store 转换） |
| `ca-passphrase` / `ca-p12` | `REPLACE_WITH_CA_...` | 建议直接在 Surge UI「生成新的 CA 证书」 |

不使用 Tailscale 时，删去 `[Proxy]` 中的 `Tailnet` 行及末尾 `[Tailscale home]` 段即可。

---

## 二、`AdBlock-Bundle.sgmodule`（30 合 1 明细）

共 **1,562 条** 有效指令：`Rule` 399 · `Map Local` 620 · `URL Rewrite` 323 · 原生 JQ `Body Rewrite` 64 · `Script` 152 · `Header Rewrite` 2 · `Panel` 2 · 聚合 MITM 域名 644 个。其中 **16 项纯零 JS 原生运行**，保留 B 站弹幕、适配 Tailnet 入站并去重合并 `[MITM]`。

### 视频与长短视频（10 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| :--- | :--- | :--- | :--- |
| 哔哩哔哩合集 | 39 条（Rule 5 / HR 1 / Body 10 / ML 13 / JS 10） | Biliverse 增强 + 净化 | 开屏/首页/动态/评论置顶/直播广告；弹幕不拦截，`sponsorBlock` 默认关 |
| B 站 PCDN 屏蔽 | 77 条 `REJECT-NO-DROP` | 零 JS 纯规则 | 屏蔽常见 PCDN 调度节点，改善高清起播 |
| 哔哩哔哩漫画 | 12 条（ML 10 / JS 2） | Map Local + 脚本 | 精简顶栏、个人中心推广与开屏弹窗 |
| YouTube（Tailnet 适配） | 6 条（Rule 4 / ML 1 / JS 1） | 增强脚本 + ML | 去广告 + 字幕/歌词翻译 + 按钮开关，兼容 `100.64.0.0/10` |
| Hey 腾讯视频 | 37 条（Rule 31 / ML 3 / JS 3） | tRPC/Binary/RDelivery | 开屏、贴片、频道推广与弹窗 |
| 芒果 TV | 28 条（Rule 13 / Body 8 / ML 7） | 零 JS 原生 JQ | 开屏、信息流、暂停贴片与个人页营销 |
| 优酷视频 | 18 条（Rule 16 / Body 2） | 零 JS 原生 JQ | 广告域名、开屏与播放页推广卡片 |
| 红果短剧 | 12 条（Rule 12） | 零 JS 纯规则 | 短剧开屏、激励广告 SDK 与推荐流埋点 |
| 抖音瘦身 | 12 条（Rule 11 / ML 1） | 零 JS 原生 | 精简冗余推荐与入口，不误杀图片/团播 CDN |
| 皮皮虾 | 5 条（Body 2 / ML 3） | 零 JS 原生 JQ | 开屏与社区推广广告 |

### 音乐与阅读（5 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| :--- | :--- | :--- | :--- |
| 网易云音乐 | 16 条（Rule 5 / ML 5 / JS 6） | UI 参数直控 | 去开屏推广，提供 12 项栏目独立开关 |
| 汽水音乐 | 55 条（Rule 46 / URL 3 / Body 4 / ML 2） | 零 JS 原生 JQ | 开屏、推荐流与商业化弹窗 |
| 酷狗音乐 | 24 条（Rule 8 / Body 1 / ML 15） | 零 JS 原生 JQ | 开屏、弹窗、浮层与底部营销横幅 |
| 番茄小说 | 58 条（52 前置拦截 + 6 Rule） | 零 JS 纯规则 | 前置拦截阅读页插页/弹窗与广告 SDK |
| 七猫小说 | 41 条（Rule 27 / URL 5 / ML 8 / JS 1） | 规则 + ML + 脚本 | 开屏、书架推广、弹窗与“我的”页卡片 |

### 社交与微信生态（4 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| :--- | :--- | :--- | :--- |
| 小红书 | 22 条（Rule 1 / Body 5 / ML 6 / JS 10） | QUIC + JQ + 脚本 | 开屏/信息流/详情部件/推荐用户，支持评论区去水印保存 |
| 微信小程序 | 86 条（Rule 4 / URL 18 / Body 6 / ML 58） | 零 JS 原生 | 以 58 条 Map Local 覆盖小程序开屏与横幅广告 |
| 微信公众号 | 3 条（Rule 1 / ML 2） | 零 JS 原生 | 屏蔽文章底部与文中卡片推广 |
| 微信图片外链修复 | 1 条（Header Rewrite 1） | 零 JS 纯改写 | 修复第三方网页引用微信图片防盗链空白 |

### 生活、出行、电商与通用工具（8 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| :--- | :--- | :--- | :--- |
| 美团 App | 43 条（Rule 35 / JS 8） | 8 维净化 | 首页标签、信息流、我的页、搜索热推、助手技能、购物车、开屏 |
| Hey 闲鱼 | 36 条（Rule 33 / ML 1 / JS 2） | 双脚本 + 规则 | 首页推广、信息流与弹窗卡片 |
| 滴滴出行 | 17 条（Rule 3 / Body 9 / ML 5） | 零 JS 原生 JQ | 开屏、弹窗、营销卡片与多余入口 |
| 京东比价 | 3 条（Rule 1 / JS 2） | 令牌捕获 + 脚本 | 商品详情页辅助比价与历史价格查询 |
| 夸克 | 3 条（Body 1 / ML 2） | 零 JS 原生 JQ | 开屏、网盘与首页推广浮层 |
| 迅雷 | 2 条（Body 2） | 零 JS 原生 JQ | 下载页与首页广告推广入口 |
| 外链中转页自动直跳 | 1 条（JS 1） | 请求改写 | 常见社区/App 中转页直跳真实链接 |
| 跳过代理检测列表 | 1 条（Rule 1） | 零 JS 纯规则 | 降低部分 App 代理环境误判 |

### 启动页兜底与效率面板（3 项）

| 子模块 | 规则构成 | 说明 |
| :--- | :--- | :--- |
| APP 启动页去广告 Ultra（精简兜底） | 900 条（Rule 7 / URL 297 / Body 14 / ML 478 / JS 104） | 覆盖知乎、酷安、什么值得买、12306、航旅纵横、顺丰、菜鸟、彩云天气、喜马拉雅、起点、爱奇艺、贴吧、Pixiv、Reddit、车来了、Keep、123 云盘、IT 之家等 |
| 机场流量面板 | 2 条（Panel 1 / JS 1） | 最多监控 6 家订阅流量与重置倒计时 |
| DNS 缓存清理面板 | 2 条（Panel 1 / JS 1） | 首页卡片一键刷新 Surge DNS 缓存 |

---

## 三、模块 UI 参数参考（`#!arguments`）

### `AdBlock-Bundle.sgmodule`

| 分组 | 参数 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| 机场流量面板 | `机场name1~6` / `订阅URL1~6` / `重置日1~6` | `填写机场名` / `填写URL` / `填写重置日` | 保持默认即不启用对应槽位 |
| YouTube | `屏蔽上传按钮` / `屏蔽选段按钮` / `屏蔽Shorts按钮` | `true` / `true` / `false` | 底部按钮显隐 |
| YouTube 翻译 | `字幕翻译语言` / `歌词翻译语言` | `zh-Hans` / `zh-Hans` | 可改 `zh-Hant` / `en` / `ja` / `off` |
| 哔哩哔哩 | `displayUpList` / `purifyComment` / `Home.*` / `Bottom` | 见模块 UI | 动态最常访问、评论区置顶与界面定制 |
| 网易云音乐 | `MY` / `DT` / `FX` / `PRGG` / `PRDRD` 等 | 见模块 UI | `true` 隐藏，`false` 保留 |

### `NodeAudit.sgmodule`

零 MITM，通过 `http://purity.test/report` 查看离线 HTML 报告。

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `Policy` | `"节点体检"` | 体检策略组名（向下兼容旧值 `"IP Check"`） |
| `Mode` | `"full"` | `full` 全维度 / `fast` 极速 |
| `MaskIP` | `"false"` | 出口 IP 打码 |
| `CheckDNSBL` / `CheckUnlock` / `CheckLatency` / `CheckSpeed` | `"true"` | 20 项 DNSBL、23 项解锁、延迟抖动、Cloudflare 测速（2–4 MB） |
| `NotifyReport` | `"true"` | 完成后发通知，点击直达报告页 |
| `AbuseIPDBKey` | `""` | 可选增强 Key，留空不影响全部免费接口 |

### `KillActive-MCP.sgmodule`

需在主配置开启 `http-api` 与 `http-api-mcp = true`。已移除原版定时全杀任务、`kill.local` MITM 与唤醒探测。

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `EVENT_MODE` | `offline` | `offline`（仅切蜂窝触发）/ `change` / `wifi` / `off` |
| `EVENT_COOLDOWN` | `60` | 最小触发冷却秒数 |
| `EXCLUDE` | Tailscale / 本机 / APNs / iCloud | 白名单正则（勿含 `&` 或 `=`） |
| `KILL_ALL` / `DRY` / `MAX` | `0` / `0` / `200` | `0` 逐条断 TCP / `1` 仅试跑统计 / 单次上限 |
| `NOTIFY_EVENT` / `NOTIFY_PANEL` | `1` / `0` | 自动切网通知 / 面板手动通知 |
