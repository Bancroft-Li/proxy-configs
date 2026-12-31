<div align="center">

<img src="assets/banner.svg" alt="SurgeForge — Online Surge Suite" width="100%" />

<p>
  <a href="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml">
    <img src="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Surge-6.x-38BDF8?style=flat-square" alt="Surge 6+" />
  <img src="https://img.shields.io/badge/30--in--1-1%2C562%20Rules-818CF8?style=flat-square" alt="30-in-1 1,562 Rules" />
  <img src="https://img.shields.io/badge/Status-Long--Term%20Maintained-34D399?style=flat-square" alt="Long-Term Maintained" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-64748B?style=flat-square" alt="MIT License" />
  </a>
</p>

<p>
  <strong>SurgeForge</strong> — 长期维护的 Surge 6 线上配置、精调分流、去广告模块与实用脚本库<br/>
  50 策略组零抢流架构 · 1,562 条 <strong>自用去广告（综合无冲突）</strong> · 零 MITM 节点深度体检 · 在线直装持续更新
</p>

<p>
  <a href="#-即装即用raw-直装链接">即装即用</a> ·
  <a href="#-自用去广告综合无冲突全明细">30 合 1 全明细</a> ·
  <a href="#-分流架构图">分流架构</a> ·
  <a href="#-节点深度体检与策略组">体检与策略组</a> ·
  <a href="#-快速上手">快速上手</a> ·
  <a href="docs/modules.md">参数手册</a> ·
  <a href="docs/faq.md">FAQ</a>
</p>

</div>

---

## ✨ 核心特点

| 维度 | 亮点 |
| --- | --- |
| **50 策略组零抢流分流** | 覆盖 General / AI / Media / Services / Nodes 五大分类与 6 大地区三层结构（`Auto` / `Manual` / `Fallback`）；AI 与加密资产默认剔除香港、PayPal 默认锁美区、Steam 下载 CDN 直连、原生兼容 Tailscale。 |
| **1,562 条综合无冲突去广告** | `自用去广告（综合无冲突）` 将 30 项高频净化整合为 **1 个模块**，其中 **16 项零 JS 纯原生运行**，去重合并 MITM 域名，省内存、无冲突、不误杀正常业务。 |
| **零 MITM 节点深度体检** | `全能节点深度体检 Pro` 远程直装即用（脚本已托管本库），两阶段锁定出口 IP + 10 库交叉风控 + 20 项 DNSBL + 23 项 AI/流媒体解锁，`http://purity.test/report` 直出离线报告。 |
| **原生 MCP 断连与长期维护** | `打断连接 (MCP)` 仅在切蜂窝时安全清理残留死连接并放行 Tailscale/APNs/iCloud；所有模块、脚本与配置均走 GitHub Actions 自动校验（隐私脱敏、编码、Raw 链接与正则合法性），长期在线更新。 |

---

## 🚀 即装即用（Raw 直装链接）

> 全站采用 URL 友好的 ASCII 文件名，**点击代码块右上角即可一键复制**。打开 Surge → **模块** → **安装新模块…** → 粘贴链接即可远程安装并自动更新。

| 模块 / 配置 | Surge 内显示名 | 规模 / 依赖 | Raw 直链 |
| --- | --- | --- | --- |
| **`App-AdBlock-Bundle.sgmodule`** | **自用去广告（综合无冲突）** | **1,562 条 · 30 合 1**（部分需 MITM） | [查看 Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/App-AdBlock-Bundle.sgmodule) |
| **`Node-Audit-Pro.sgmodule`** | 全能节点深度体检 Pro | **零 MITM** · 已直连本库 JS | [查看 Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Node-Audit-Pro.sgmodule) |
| **`Kill-Active-MCP.sgmodule`** | 打断连接 (MCP) | 需开启 `http-api-mcp` | [查看 Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Kill-Active-MCP.sgmodule) |
| **`Surge6-Pro.conf`** | Surge 6 Pro 主配置模板 | 4 个占位符 · 支持 Tailscale | [查看 Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Conf/Surge6-Pro.conf) |

**自用去广告（综合无冲突）· 30 合 1 / 1,562 条规则**
```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/App-AdBlock-Bundle.sgmodule
```

**全能节点深度体检 Pro（零 MITM，自带报告页）**
```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Node-Audit-Pro.sgmodule
```

**打断连接 MCP（切蜂窝自动清理残留死连接）**
```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Kill-Active-MCP.sgmodule
```

**Surge 6 Pro 主配置模板（需替换 4 个占位符后使用）**
```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Conf/Surge6-Pro.conf
```

---

## 🛡️ 自用去广告（综合无冲突）全明细

> 不是简单把网上模块硬拼在一起，而是经过**逐条去重、优先级重排、防误杀调优**的 Surge 6 原生整合版。

**实时统计（直接校验自 `surge/Module/App-AdBlock-Bundle.sgmodule`）**：
共 **`1,562`** 条有效指令 — `Rule` **399** 条 · `Map Local` **620** 条 · `URL Rewrite` **323** 条 · 原生 JQ `Body Rewrite` **64** 条 · `Script` **152** 条 · `Header Rewrite` **2** 条 · `Panel` **2** 个 · 精确聚合 MITM 域名 **644** 个。

**为什么比堆叠零散模块更稳？**
- **16 项纯零 JS 原生运行**：番茄小说、红果短剧、抖音瘦身、汽水音乐、芒果 TV、优酷、酷狗、皮皮虾、夸克、迅雷、微信公众号、微信小程序、微信外链修复、滴滴出行、B 站 PCDN 屏蔽、跳过代理检测全部由 Surge 原生引擎处理，零 JS 内存驻留。
- **彻底解决常见冲突与误杀**：保留 B 站弹幕不拦截、适配 YouTube Tailnet 入站流量、放行主流银行与运营商免密登录接口（`skip-proxy` / `always-real-ip`），消除重复 `[MITM]` 与规则抢流。
- **UI 参数直控**：内置机场流量（最多 6 家）、YouTube 按钮/翻译语言、Biliverse 界面定制、网易云 12 项栏目开关，直接在 Surge 模块面板调整。

### 1. 视频与长短视频（10 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| --- | --- | --- | --- |
| **哔哩哔哩合集** | 39 条（Rule 5 / HR 1 / Body 10 / ML 13 / JS 10） | Biliverse 增强 + 净化 | 屏蔽开屏/首页/动态/评论置顶与直播间广告，自定义底栏与顶栏；**弹幕不拦截**，`sponsorBlock` 默认关闭 |
| **B 站 PCDN 屏蔽** | **77 条** `REJECT-NO-DROP` | **零 JS 纯规则** | 屏蔽常见 PCDN 调度节点，改善高清播放起播速度与卡顿 |
| **哔哩哔哩漫画** | 12 条（ML 10 / JS 2） | Map Local + 脚本 | 精简顶部标签、个人中心推广与漫画开屏/弹窗广告 |
| **YouTube（Tailnet 适配）** | 6 条（Rule 4 / ML 1 / JS 1） | 增强脚本 + ML | 去广告 + 字幕/歌词翻译 + 隐藏上传/选段/Shorts 开关，**兼容 Tailscale `100.64.0.0/10` 入站** |
| **Hey 腾讯视频** | 37 条（Rule 31 / ML 3 / JS 3） | tRPC/Binary/RDelivery | 拦截开屏、贴片、频道推广与弹窗，兼容新版 tRPC 二进制协议 |
| **芒果 TV** | 28 条（Rule 13 / Body 8 / ML 7） | **零 JS 原生 JQ** | 净化开屏、信息流、暂停贴片与个人页营销活动 |
| **优酷视频** | 18 条（Rule 16 / Body 2） | **零 JS 原生 JQ** | 拦截广告域名、开屏及播放页/首页推广卡片 |
| **红果短剧** | 12 条（Rule 12） | **零 JS 纯规则** | 拦截短剧开屏、激励广告 SDK 与推荐流埋点请求 |
| **抖音瘦身** | 12 条（Rule 11 / ML 1） | **零 JS 原生** | 精简抖音冗余推荐、推广与干扰入口（不误杀图片/团播 CDN） |
| **皮皮虾** | 5 条（Body 2 / ML 3） | **零 JS 原生 JQ** | 去除皮皮虾开屏与社区推广广告 |

### 2. 音乐与阅读（5 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| --- | --- | --- | --- |
| **网易云音乐** | 16 条（Rule 5 / ML 5 / JS 6） | UI 参数直控 | 去开屏与推广，提供 **12 项独立开关**（漫游/笔记/发现/问候语/每日推荐/雷达/排行榜等） |
| **汽水音乐** | 55 条（Rule 46 / URL 3 / Body 4 / ML 2） | **零 JS 原生 JQ** | 拦截开屏、推荐流与商业化弹窗广告 |
| **酷狗音乐** | 24 条（Rule 8 / Body 1 / ML 15） | **零 JS 原生 JQ** | 净化开屏、弹窗、浮层与底部营销横幅 |
| **番茄小说** | **58 条**（52 条阅读页弹窗前置拦截 + 6 条精简 Rule） | **零 JS 纯规则** | 重点前置拦截阅读页插页/弹窗与广告 SDK，保持正文阅读清爽 |
| **七猫小说** | 41 条（Rule 27 / URL 5 / ML 8 / JS 1） | 规则 + ML + 个人中心 | 屏蔽开屏、书架推广、弹窗与“我的”页营销卡片 |

### 3. 社交与微信生态（4 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| --- | --- | --- | --- |
| **小红书** | 22 条（Rule 1 / Body 5 / ML 6 / JS 10） | QUIC + JQ + 脚本 | 去开屏、关注/发现/视频信息流广告、详情部件与推荐用户；**支持评论区去水印保存** |
| **微信小程序** | **86 条**（Rule 4 / URL 18 / Body 6 / ML 58） | **零 JS 原生** | 以 58 条 Map Local 为主，覆盖高频小程序开屏与激励/横幅广告 |
| **微信公众号** | 3 条（Rule 1 / ML 2） | **零 JS 原生** | 屏蔽公众号文章底部与文中卡片推广 |
| **微信图片外链修复** | 1 条（Header Rewrite 1） | **零 JS 纯改写** | 修复第三方网页引用微信图片时的防盗链空白问题 |

### 4. 生活、出行、电商与通用工具（8 项）

| 子模块 | 规则构成 | 实现方式 | 核心效果 |
| --- | --- | --- | --- |
| **美团 App** | 43 条（Rule 35 / JS 8） | 8 维精细净化 | 覆盖首页标签、信息流、我的页面、搜索默认词/热推、助手技能、购物车入口与开屏图 |
| **Hey 闲鱼** | 36 条（Rule 33 / ML 1 / JS 2） | 双脚本 + 规则 | 净化首页推广、信息流广告与弹窗卡片 |
| **滴滴出行** | 17 条（Rule 3 / Body 9 / ML 5） | **零 JS 原生 JQ** | 拦截打车开屏、弹窗、营销卡片与多余入口 |
| **京东比价** | 3 条（Rule 1 / JS 2） | 令牌捕获 + 脚本 | 商品详情页辅助比价与历史价格查询（无需额外独立装模块） |
| **夸克** | 3 条（Body 1 / ML 2） | **零 JS 原生 JQ** | 去除夸克开屏、网盘与首页推广浮层 |
| **迅雷** | 2 条（Body 2） | **零 JS 原生 JQ** | 去除下载页与首页广告推广入口 |
| **外链中转页自动直跳** | 1 条（JS 1） | 请求改写 | 常见社区/App 中转提示页自动跳转真实目标链接 |
| **跳过代理检测列表** | 1 条（Rule 1） | **零 JS 纯规则** | 降低部分 App 的代理环境误判与风控拦截 |

### 5. 全量启动页 Ultra 兜底 + 效率双面板（3 项）

| 子模块 | 规则构成 | 覆盖代表 / 功能 |
| --- | --- | --- |
| **APP 启动页去广告 Ultra（精简兜底）** | **900 条**（Rule 7 / URL 297 / Body 14 / ML 478 / JS 104） | 覆盖 **知乎、酷安、什么值得买、12306、航旅纵横、顺丰、菜鸟、彩云天气、喜马拉雅、起点读书、爱奇艺、人人视频、百度贴吧、Pixiv、Reddit、车来了、掌上公交、Keep、123 云盘、IT 之家、财新、朴朴超市、平安、农业银行、Stay、Bing、搜图神器** 等常用 App 开屏与弹窗 |
| **机场流量面板** | 2 条（Panel 1 / JS 1） | 最多同时监控 **6 家** 订阅流量与重置倒计时，在模块参数中直接填写即可 |
| **DNS 缓存清理面板** | 2 条（Panel 1 / JS 1） | 首页卡片一键刷新 Surge DNS 缓存，排查换网/改规则后解析异常 |

> 全部 UI 参数默认值与开关说明见 [docs/modules.md](docs/modules.md)。

---

## 🧭 分流架构图

```mermaid
flowchart TD
    REQ["📱 设备流量入口（Surge 6 / Tailnet）"] --> LAN{"内网 / NTP 123 / sub.store / 连通性探测"}
    LAN -->|命中| DIRECT1["DIRECT（防死锁与误判）"]
    LAN -->|未命中| ALLOW{"精准业务放行白名单<br/>抖音直播 / 字节图片 CDN"}
    ALLOW -->|命中| DIRECT2["DIRECT（先于去广告防误杀）"]
    ALLOW -->|未命中| ADS{"广告硬拦与 SukkaW 规则集"}
    ADS -->|命中| REJECT["REJECT / REJECT-NO-DROP"]
    ADS -->|未命中| APNS{"APNs 苹果推送 / 防泄漏探测"}
    APNS -->|推送| APPLE_D["DIRECT / Apple"]
    APNS -->|测漏| PROXY_T["Proxy"]
    APNS -->|未命中| AI{"AI 与验证语音<br/>ChatGPT / Gemini / Claude / Auth & Voice"}
    AI -->|命中| AI_GRP["非香港节点组（Unlock Fallback）"]
    AI -->|未命中| MEDIA{"单站流媒体与社媒<br/>YouTube / Netflix / TikTok / TG / X"}
    MEDIA -->|命中| M_GRP["对应独立策略组"]
    MEDIA -->|未命中| SVC{"专项服务<br/>GitHub / Crypto / PayPal / Steam / PikPak"}
    SVC -->|PayPal| US_LOCK["US Auto（锁区防风控）"]
    SVC -->|Crypto| NO_HK["非香港地区组"]
    SVC -->|Steam CDN| STEAM_D["DIRECT"]
    SVC -->|其他| S_GRP["对应策略组（先于 Amazon / CN IP）"]
    SVC -->|未命中| CN{"国内域名 & GEOIP,CN (no-resolve)"}
    CN -->|命中| DIRECT3["DIRECT"]
    CN -->|未命中| FINAL["Final → Proxy → Smart Auto（HK/TW/JP/SG）"]
```

---

## 🔍 节点深度体检与策略组

<details>
<summary><strong>1. 全能节点深度体检 Pro 完整检测指标（零 MITM，自带报告页）</strong></summary>

<br/>

- **两阶段锁定出口 IP**：先锁定出口 IPv4，再并发查询，杜绝多出口负载均衡“张冠李戴”。
- **10 大风控与地理库交叉核验**：IPPure、IPQuery、Scamalytics、ipapi.is、IP2Location.io、ipwho.is、ip-api.com、IPinfo、DB-IP、ip.sb。
- **BGP / RIR / RDAP 基础设施**：ASN、prefix、RIR 注册国、PTR、原生 vs 广播 IP 与住宅/蜂窝/商业/机房属性判断。
- **20 项经 RFC 5782 验证的 DoH DNSBL 黑名单**：绕开 TUN Fake-IP (`198.18.x.x`) 误报，经 AliDNS + Cloudflare DoH 查询 Spamhaus ZEN、CBL、SpamCop、Barracuda、DroneBL、Tor Exit 等。
- **23 项 AI / 流媒体 / 社交真实解锁**：
  - AI（8）：ChatGPT iOS / Web、Claude、Gemini、Grok、Sora、Perplexity、Google 搜索防验证码
  - 流媒体与社交（15）：Netflix、Disney+、YouTube Premium、Prime Video、Spotify、HBO Max、Hulu、Paramount+、Peacock、Viu、Abema、巴哈动画疯、B 站港澳台、TikTok、Reddit
- **延迟抖动 + Cloudflare 测速 + 5 场景适配评级**：AI 工具、跨境支付/金融、社媒养号、流媒体追剧、日常开发上网。
- **离线可视化报告**：开启通知后点击直达 `http://purity.test/report`（无 MITM、自适应深浅色）。

</details>

<details>
<summary><strong>2. Surge 6 Pro 主配置 50 个策略组总览</strong></summary>

<br/>

- **General（7）**：`Subscription`（隐藏订阅入口）、`Proxy`、`Smart Auto`、`Speedtest`、`Fallback`、`Final`、`IP Check`
- **AI（6）**：`ChatGPT`、`Gemini`、`AI Tools`、`Auth & Voice`、`TikTok`、`Unlock Fallback`
- **Media（8）**：`YouTube`、`Streaming`、`PikPak`、`Telegram`、`WhatsApp`、`Instagram`、`Facebook`、`Twitter`
- **Services（10）**：`Google`、`GitHub`、`Cloudflare`、`Microsoft`、`Apple`、`Amazon`、`Global`、`Crypto`、`PayPal`、`Steam`
- **Nodes（19）**：`HK` / `TW` / `JP` / `KR` / `US` / `SG` 各含 `Auto`（smart）+ `Manual`（select）+ `Fallback`（fallback 前置 `REJECT-DROP`），加 `World Manual`

> 完整规则顺序与 DNS / MITM 策略详见 [docs/architecture.md](docs/architecture.md)。

</details>

---

## ⚡ 快速上手

### 方式 A：直接安装远程模块（推荐，30 秒搞定）
1. 复制上方任意模块的 **Raw 链接**。
2. 打开 Surge → **模块** → **安装新模块…** → 粘贴链接并勾选启用。
3. 启用 `App-AdBlock-Bundle.sgmodule` 需在 Surge 开启 MITM 并信任自己生成的 CA 证书；`Node-Audit-Pro.sgmodule` **无需 MITM**，安装即用。
4. 后续仓库更新后，在 Surge「模块」页长按对应模块选择「更新」即可同步最新版。

### 方式 B：使用完整主配置 `Surge6-Pro.conf`
1. 从上方 Raw 链接导入或下载 `Surge6-Pro.conf` 到 Surge。
2. 替换以下 4 个占位符（`ca-p12` / `ca-passphrase` 建议直接在 Surge UI 点「生成新的 CA 证书」）：

| 配置项 | 占位符 | 说明 |
| --- | --- | --- |
| `http-api` | `REPLACE_WITH_HTTP_API_KEY` | 本机 `127.0.0.1:6166` 控制密钥（MCP 模块需要） |
| `Subscription` 的 `policy-path` | `REPLACE_WITH_SUBSCRIPTION_URL` | Surge 格式订阅链接（Clash 订阅请先用 Sub-Store 转换） |
| `ca-passphrase` | `REPLACE_WITH_CA_PASSPHRASE` | 自己的 MITM CA 证书密码 |
| `ca-p12` | `REPLACE_WITH_CA_P12_BASE64` | 自己的 MITM CA 证书 Base64 |

3. 若不使用 Tailscale，删去 `[Proxy]` 中的 `Tailnet` 行及末尾 `[Tailscale home]` 段即可。

---

## 📂 仓库结构与长期规划

```text
proxy-configs/
├── surge/
│   ├── Conf/
│   │   └── Surge6-Pro.conf              # 50 策略组精调主配置模板
│   ├── Module/
│   │   ├── App-AdBlock-Bundle.sgmodule  # 自用去广告（综合无冲突）· 30 合 1 / 1,562 条
│   │   ├── Node-Audit-Pro.sgmodule      # 全能节点深度体检 Pro（零 MITM）
│   │   └── Kill-Active-MCP.sgmodule     # 打断连接 MCP（安全调优版）
│   └── Script/
│       └── node-audit-surge.js          # 节点深度体检核心脚本
├── docs/                                # 架构说明 / 模块参数手册 / FAQ
├── assets/banner.svg                    # 项目头图
├── .github/                             # 自动 CI 校验与 Issue 模板
├── CHANGELOG.md                         # 长期版本更新记录
└── LICENSE                              # MIT 协议
```

- [x] **Surge 6**：精调主配置 + `自用去广告（综合无冲突）`（1,562 条）+ NodeAudit Pro + MCP 断连模块
- [x] **在线质量保障**：GitHub Actions 自动校验敏感字段、UTF-8 无 BOM / LF 编码、Raw URL 与正则合法性
- [ ] **规则持续跟进**：按上游变更与误杀反馈定期维护去广告、AI 与流媒体分流规则
- [ ] **多端扩展**：陆续上线 **Loon**、**Egern**、**Shadowrocket**、**Quantumult X**、**Clash / mihomo** 线上配置与模块

## 📚 文档与致谢

- 📐 [架构设计与分流逻辑（docs/architecture.md）](docs/architecture.md) · 🧩 [模块与参数参考手册（docs/modules.md）](docs/modules.md) · ❓ [常见问题 FAQ（docs/faq.md）](docs/faq.md) · 📝 [更新日志（CHANGELOG.md）](CHANGELOG.md)

感谢社区各上游规则、图标与脚本原作者的持续维护（包括但不限于 `ruleset.skk.moe` / SukkaW、`blackmatrix7/ios_rule_script`、`Koolson/Qure`、`mickeu` 以及各模块节注中署名的作者们）。本项目以 **[MIT License](LICENSE)** 开源，仅用于网络分流学习、配置分享与合法合规的网络诊断。
