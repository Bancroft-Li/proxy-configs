<div align="center">

<img src="assets/banner.svg" alt="ProxyForge — Multi-Client Proxy Suite" width="100%" />

<p>
  <a href="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml">
    <img src="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Surge-6.x-38BDF8?style=flat-square" alt="Surge 6+" />
  <img src="https://img.shields.io/badge/Loon-3.5%2B-818CF8?style=flat-square" alt="Loon 3.5+" />
  <img src="https://img.shields.io/badge/Egern-2.22%2B-A78BFA?style=flat-square" alt="Egern 2.22+" />
  <img src="https://img.shields.io/badge/Stash-5.1%2B-F472B6?style=flat-square" alt="Stash 5.1+" />
  <img src="https://img.shields.io/badge/QX-1.9%2B-60A5FA?style=flat-square" alt="Quantumult X 1.9+" />
  <img src="https://img.shields.io/badge/Clash%20%2F%20FlClash-mihomo-34D399?style=flat-square" alt="Clash & FlClash" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-64748B?style=flat-square" alt="MIT License" />
  </a>
</p>

<p>
  <strong>ProxyForge</strong> — 长期维护的全端线上代理配置、精调分流、去广告模块/插件与智能覆写脚本库<br/>
  <strong>7 大客户端统一架构</strong> · AI / Crypto 默认剔除香港 · PayPal / Talkatone 美区锁区 · <strong>零隐私脱敏 CI 自动校验</strong>
</p>

<p>
  <a href="#-七端总览矩阵">七端总览</a> ·
  <a href="#-即装即用raw-直装链接">Raw 直装链接</a> ·
  <a href="#-surge-30-合-1-去广告全明细">Surge 30 合 1</a> ·
  <a href="#-loon-26-套原生无冲突插件">Loon 26 插件</a> ·
  <a href="#-跨端分流架构图">分流架构</a> ·
  <a href="#-快速上手">快速上手</a> ·
  <a href="docs/clients.md">多端手册</a> ·
  <a href="docs/faq.md">FAQ</a>
</p>

</div>

---

## 🌐 七端总览矩阵

> 全部客户端共用同一套分流理念：内网与白名单置顶 → 广告硬拦 → AI / Crypto 无港锁区 → 单站流媒体与社媒独立分组 → 国内域名 & IP（`no-resolve`）收口。

| 客户端 | 平台 | 核心文件 | 策略组 / 规则规模 | DNS 方案 | Tailscale | 去广告 / 扩展 | 体检脚本 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Surge 6** | iOS / macOS | `Surge6-Pro.conf` | **50 组** / **626** 本地规则 | 双厂商 DoH 并发容灾 | 内置 `[Tailscale home]` | **30 合 1**（1,562 条）+ MCP 断连 | **NodeAudit Pro**（零 MITM） |
| **Loon 3.5+** | iOS / iPadOS | `Loon-Full.conf` / `Loon-Lite.conf` | **48 组** / **309** 本地 + **53** 远程 | 纯 IP 双阿里 DoQ | 内置 `tailscale` + MCP | **26 套插件**（23 托管 + 3 官方） | **NodeAudit Pro**（HTML 报告） |
| **Egern 2.22+** | iOS / macOS | `Egern-Pro.yaml` | **51 组** / **396** 规则 | 纯 IP 双阿里 DoQ + 备用 DoH | App UI 添加（见文档） | 兼容 Surge/Loon 模块 | 可选挂载 |
| **Stash 5.1+** | iOS / macOS | `Stash-iOS.yaml` | **46 组** / **19** MRS + **448** 规则 | 国内 DoH + `system` 引导 | — | 19 项 MRS + `exclude-filter` 假节点过滤 | — |
| **Quantumult X** | iOS（1.9.1+） | `QuantumultX-iOS.conf` | **50 组** / **331** 本地 + **51** 远程 | 纯 IP 双阿里 DoQ | 1.10 TF 内测中 | 原生 QX 规则 + 负向 MITM | — |
| **Clash for Apple** | iOS / iPadOS | `Clash-iOS-Override.js` | **44 组** / **23** MRS + **476** 规则 | 境外 DoH 防污染 | 可选 `Tailnet` 开关 | MRS 轻内存 + 假节点过滤 | — |
| **FlClash** | Windows 11 | `FlClash-Win11-Override.js` | **40 组** / **22** 规则集 + **144** 规则 | 国内/海外分流 DoH + Bootstrap | 排除 `100.64.0.0/10` | Win11 TUN/DNS/QUIC 专项适配 | — |

---

## 🚀 即装即用（Raw 直装链接）

> 全站使用 URL 友好的 ASCII 文件名。**注意**：仓库处于 Private 私有状态时，`raw.githubusercontent.com` 无法免认证直拉；发布为 Public 后所有直链即可在客户端一键安装与自动更新。

### Surge 6

| 资源 | 客户端内显示名 | 说明 | Raw 直链 |
| --- | --- | --- | --- |
| `App-AdBlock-Bundle.sgmodule` | **自用去广告（综合无冲突）** | **1,562 条 · 30 合 1**（部分需 MITM） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/App-AdBlock-Bundle.sgmodule) |
| `Node-Audit-Pro.sgmodule` | 全能节点深度体检 Pro | **零 MITM** · 直连本库 JS | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Node-Audit-Pro.sgmodule) |
| `Kill-Active-MCP.sgmodule` | 打断连接 (MCP) | 切蜂窝清理死连接 | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Kill-Active-MCP.sgmodule) |
| `Surge6-Pro.conf` | Surge 6 Pro 主配置模板 | 4 个占位符 · 支持 Tailscale | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Conf/Surge6-Pro.conf) |

```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/App-AdBlock-Bundle.sgmodule
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Node-Audit-Pro.sgmodule
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Module/Kill-Active-MCP.sgmodule
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Conf/Surge6-Pro.conf
```

### Loon 3.5+

| 资源 | 说明 | Raw 直链 |
| --- | --- | --- |
| `Loon-Full.conf` | 完整版（48 组 + 26 套远程直链插件） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Conf/Loon-Full.conf) |
| `Loon-Lite.conf` | 纯净无插件版（48 组，按需自装插件） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Conf/Loon-Lite.conf) |
| `23-NodeAudit-Pro.lpx` | 全能节点深度体检 Pro（已直连本库 JS） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/23-NodeAudit-Pro.lpx) |

```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Conf/Loon-Full.conf
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Conf/Loon-Lite.conf
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/23-NodeAudit-Pro.lpx
```

### Egern 2.22+ · Stash 5.1+ · Quantumult X 1.9.1+ · Clash iOS · FlClash Win11

| 客户端 | 文件 | 形态 | Raw 直链 |
| --- | --- | --- | --- |
| **Egern 2.22+** | `Egern-Pro.yaml` | 完整 YAML 主配置 | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/egern/Conf/Egern-Pro.yaml) |
| **Stash 5.1+** | `Stash-iOS.yaml` | 完整 YAML 主配置（MRS 低内存） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/stash/Conf/Stash-iOS.yaml) |
| **Quantumult X** | `QuantumultX-iOS.conf` | 12 区块标准配置 | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/quantumultx/Conf/QuantumultX-iOS.conf) |
| **Clash for Apple (iOS)** | `Clash-iOS-Override.js` | JS 覆写脚本（mihomo v1.19.35+） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/clash/iOS/Clash-iOS-Override.js) |
| **FlClash (Windows 11)** | `FlClash-Win11-Override.js` | QuickJS 覆写脚本（`main(config)`） | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/clash/Windows/FlClash-Win11-Override.js) |

```text
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/egern/Conf/Egern-Pro.yaml
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/stash/Conf/Stash-iOS.yaml
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/quantumultx/Conf/QuantumultX-iOS.conf
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/clash/iOS/Clash-iOS-Override.js
https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/clash/Windows/FlClash-Win11-Override.js
```

---

## 🛡️ Surge 30 合 1 去广告全明细

> 对应文件：`surge/Module/App-AdBlock-Bundle.sgmodule`（Surge 内显示名：`自用去广告（综合无冲突）`）

**实时统计**：共 **`1,562`** 条有效指令 — `Rule` **399** 条 · `Map Local` **620** 条 · `URL Rewrite` **323** 条 · 原生 JQ `Body Rewrite` **64** 条 · `Script` **152** 条 · `Header Rewrite` **2** 条 · `Panel` **2** 个 · 精确聚合 MITM 域名 **644** 个。**16 项纯零 JS 原生运行**，保留 B 站弹幕、适配 Tailnet 入站、消除重复 MITM 与误杀。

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
| **京东比价** | 3 条（Rule 1 / JS 2） | 令牌捕获 + 脚本 | 商品详情页辅助比价与历史价格查询 |
| **夸克** | 3 条（Body 1 / ML 2） | **零 JS 原生 JQ** | 去除夸克开屏、网盘与首页推广浮层 |
| **迅雷** | 2 条（Body 2） | **零 JS 原生 JQ** | 去除下载页与首页广告推广入口 |
| **外链中转页自动直跳** | 1 条（JS 1） | 请求改写 | 常见社区/App 中转提示页自动跳转真实目标链接 |
| **跳过代理检测列表** | 1 条（Rule 1） | **零 JS 纯规则** | 降低部分 App 的代理环境误判与风控拦截 |

### 5. 全量启动页 Ultra 兜底 + 效率双面板（3 项）

| 子模块 | 规则构成 | 覆盖代表 / 功能 |
| --- | --- | --- |
| **APP 启动页去广告 Ultra（精简兜底）** | **900 条**（Rule 7 / URL 297 / Body 14 / ML 478 / JS 104） | 覆盖知乎、酷安、什么值得买、12306、航旅纵横、顺丰、菜鸟、彩云天气、喜马拉雅、起点、爱奇艺、人人视频、百度贴吧、Pixiv、Reddit、车来了、Keep、123 云盘、IT 之家等常用 App |
| **机场流量面板** | 2 条（Panel 1 / JS 1） | 最多同时监控 **6 家** 订阅流量与重置倒计时 |
| **DNS 缓存清理面板** | 2 条（Panel 1 / JS 1） | 首页卡片一键刷新 Surge DNS 缓存 |

> Surge 模块 UI 参数默认值见 [docs/modules.md](docs/modules.md)。

---

## 🧩 Loon 26 套原生无冲突插件

> `Loon-Full.conf` 已按 Loon 自上而下优先级自动挂载 **23 个本库托管原生 `.lpx` 插件**（全量 Raw 直链）+ **3 个原作者官方活仓插件**，零本地路径依赖。

<details open>
<summary><strong>点击展开 / 收起 Loon 26 套插件完整清单</strong></summary>

<br/>

| 分类 | 插件文件 / 官方源 | 插件名称 | 规模 / 特性 |
| --- | --- | --- | --- |
| **核心与效率** | [`23-NodeAudit-Pro.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/23-NodeAudit-Pro.lpx) | 全能节点深度体检 Pro | 8 参数 · 3 脚本（直连 `node-audit-loon.js`） |
| **核心与效率** | [`14-Sub-Store.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/14-Sub-Store.lpx) | Sub-Store 官方直链版 | 官方 release 分支 · 默认走 Proxy |
| **核心与效率** | [`15-NodeTools-Toolkit.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/15-NodeTools-Toolkit.lpx) | 效率工具箱 | WARP 面板 + 插件仓 + 快捷搜索 |
| **核心与效率** | [`12-DirectLink-AntiDetect.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/12-DirectLink-AntiDetect.lpx) | 外链直跳与跳过代理检测 | 1 Rule / 8 Rewrite / 1 Script |
| **核心与效率** | 官方活仓直链 | Script-Hub / BoxJs | 跟随上游官方仓库更新 |
| **影音短视频** | [`01-YouTube-Enhance.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/01-YouTube-Enhance.lpx) | YouTube 增强去广告 | 5 参数 · 去广告 + 字幕翻译 |
| **影音短视频** | [`02-Bilibili-Ultimate.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/02-Bilibili-Ultimate.lpx) | 哔哩哔哩终极增强 | 11 参数 · 86 Rule（含 77 条 PCDN） |
| **影音短视频** | [`03-NetEaseMusic-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/03-NetEaseMusic-Pure.lpx) | 网易云音乐去广告与精简 | 12 项独立开关 |
| **影音短视频** | [`04-SodaMusic-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/04-SodaMusic-Pure.lpx) | 汽水音乐去广告 | 零 JS · 47 Rule / 9 Rewrite |
| **影音短视频** | [`05-Hongguo-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/05-Hongguo-Pure.lpx) | 红果短剧去广告 | 零 JS · 65 纯规则 |
| **影音短视频** | [`06-Douyin-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/06-Douyin-Pure.lpx) | 抖音瘦身去广告 | 零 JS · 17 Rule / 1 Rewrite |
| **社交与社区** | [`09-WeChat-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/09-WeChat-Pure.lpx) | 微信全家桶净化 | 5 Rule / 85 Rewrite / 1 Script |
| **社交与社区** | [`16-Weibo-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/16-Weibo-Pure.lpx) | 微博深度净化 | 10 参数 · 53 Rule / 7 Script |
| **社交与社区** | [`17-Xiaohongshu-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/17-Xiaohongshu-Pure.lpx) | 小红书深度净化 | 5 Rule / 7 Rewrite / 12 Script |
| **社交与社区** | 官方活仓直链（默认关） | 贴吧 Lite | `enabled=false`，按需开启 |
| **电商与生活** | [`07-JD-AllInOne.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/07-JD-AllInOne.lpx) | 京东去广告与历史比价 | 39 Rule / 8 Rewrite / 7 Script |
| **电商与生活** | [`08-Xianyu-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/08-Xianyu-Pure.lpx) | Hey 闲鱼净化 v10 | 27 Rule / 1 Rewrite / 2 Script |
| **电商与生活** | [`18-Taobao-PDD-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/18-Taobao-PDD-Pure.lpx) | 淘宝与拼多多净化 | 105 Rule / 16 Rewrite / 5 Script |
| **电商与生活** | [`10-DiDi-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/10-DiDi-Pure.lpx) | 滴滴出行去广告 | 零 JS · 3 Rule / 20 Rewrite |
| **电商与生活** | [`11-Meituan-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/11-Meituan-Pure.lpx) | 美团 App 去广告 | 纯 JQ + 差旅页净化 |
| **分类合集** | [`19-Maps-Travel-Life.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/19-Maps-Travel-Life.lpx) | 地图出行与生活净化 | 34 Rule / 34 Rewrite / 4 Script |
| **分类合集** | [`20-Video-Audio-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/20-Video-Audio-Pure.lpx) | 影音与直播净化合集 | 154 Rule / 59 Rewrite / 29 Script |
| **分类合集** | [`21-Reading-Comics-Pure.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/21-Reading-Comics-Pure.lpx) | 小说与漫画净化合集 | 23 Rule / 30 Rewrite / 4 Script |
| **分类合集** | [`22-Netdisk-Community-Games.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/22-Netdisk-Community-Games.lpx) | 网盘社区与游戏净化合集 | 零 JS · 20 Rule / 33 Rewrite |
| **垫底兜底** | [`13-AppSplash-AdBlock.lpx`](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/loon/Plugin/13-AppSplash-AdBlock.lpx) | APP 启动页与常用应用去广告兜底 | 7 Rule / 686 Rewrite / 74 Script |

</details>

---

## 🧭 跨端分流架构图

```mermaid
flowchart TD
    REQ["📱 全端流量入口（Surge / Loon / Egern / Stash / QX / Clash / FlClash）"] --> LAN{"内网 / NTP 123 / sub.store / 连通性探测"}
    LAN -->|命中| DIRECT1["DIRECT（防死锁与误判）"]
    LAN -->|未命中| ALLOW{"精准业务放行白名单<br/>字节图片 / 银行免密 / 抖音直播"}
    ALLOW -->|命中| DIRECT2["DIRECT（先于去广告防误杀）"]
    ALLOW -->|未命中| ADS{"广告硬拦与分层规则集"}
    ADS -->|命中| REJECT["REJECT / REJECT-NO-DROP"]
    ADS -->|未命中| AI{"AI 与验证语音<br/>ChatGPT / Gemini / Claude / Turnstile"}
    AI -->|命中| AI_GRP["非香港节点组（Unlock Fallback）"]
    AI -->|未命中| MEDIA{"单站流媒体与社媒<br/>YouTube / Netflix / TikTok / TG / X"}
    MEDIA -->|命中| M_GRP["对应独立策略组"]
    MEDIA -->|未命中| SVC{"专项服务<br/>GitHub / Crypto / PayPal / Steam / PikPak"}
    SVC -->|PayPal / Talkatone| US_LOCK["US Auto（美区锁区）"]
    SVC -->|Crypto| NO_HK["非香港地区组"]
    SVC -->|Steam CDN| STEAM_D["DIRECT"]
    SVC -->|其他| S_GRP["对应策略组（先于 Amazon / CN IP）"]
    SVC -->|未命中| CN{"国内域名 & GEOIP,CN (no-resolve)"}
    CN -->|命中| DIRECT3["DIRECT"]
    CN -->|未命中| FINAL["Final → Proxy → Auto（HK/TW/JP/SG）"]
```

<details>
<summary><strong>全能节点深度体检 Pro 检测指标（Surge & Loon 双端）</strong></summary>

<br/>

- **两阶段锁定出口 IP**：先锁定出口 IPv4 再并发检测，避免负载均衡节点张冠李戴。
- **10 大风控与地理库交叉核验**：IPPure、IPQuery、Scamalytics、ipapi.is、IP2Location.io、ipwho.is、ip-api.com、IPinfo、DB-IP、ip.sb。
- **BGP / RIR / RDAP + 20 项 DoH DNSBL 黑名单**：绕开 Fake-IP 误报，交叉查询 Spamhaus ZEN、CBL、SpamCop、Barracuda、DroneBL、Tor Exit 等。
- **23 项 AI / 流媒体 / 社交解锁**：ChatGPT iOS/Web、Claude、Gemini、Grok、Sora、Perplexity、Netflix、Disney+、YouTube Premium、Prime Video、Spotify、HBO Max、TikTok、Reddit 等。
- **延迟抖动 + Cloudflare 测速 + 5 场景适配评级**：Surge 点击通知直达 `http://purity.test/report`；Loon 长按节点直接弹出自适应深浅色 HTML 报告。

</details>

---

## ⚡ 快速上手

| 客户端 | 导入步骤与必须替换项 |
| --- | --- |
| **Surge 6** | 模块可一键远程直装；主配置 `Surge6-Pro.conf` 需替换 `http-api`、`policy-path`、`ca-passphrase`、`ca-p12` 共 4 个占位符（CA 建议在 UI 内新生成）。 |
| **Loon 3.5+** | 导入 `Loon-Full.conf`（含 26 套线上插件）或 `Loon-Lite.conf`；在 `[Remote Proxy]` 替换 `REPLACE_WITH_SUBSCRIPTION_URL` 并改 `enabled=true`，顶部模式选「自动分流（Filter）」。 |
| **Egern 2.22+** | 导入 `Egern-Pro.yaml`；将 `Subscription.urls` 替换为真实订阅；如需 Tailscale 请在 App「工具 → 代理 → + → Tailscale」中添加（勿手写 YAML）。 |
| **Stash 5.1+** | 导入 `Stash-iOS.yaml`；把 `proxy-providers.subscription.url` 替换为 **YAML 订阅地址**（非 Base64），自动组默认 fail-closed 防泄漏。 |
| **Quantumult X** | 导入 `QuantumultX-iOS.conf`；在 `[server_remote]` 替换 `REPLACE_WITH_QX_SUBSCRIPTION` 并改 `enabled=true`（非原生订阅改 `opt-parser=true`）。 |
| **Clash for Apple (iOS)** | 在 App 覆写栏导入 `Clash-iOS-Override.js`；顶部 `OPT` 可按需开关 `blockTrackers` / `dnsIPv6` / `compactGroups` / `tailscaleDialerProxy`。 |
| **FlClash (Windows 11)** | 在覆写（Script）栏导入 `FlClash-Win11-Override.js`（QuickJS `main(config)`）；顶部 `OPTIONS` 可切换 `enableIPv6` / `useSmartGroup` / `ruleBaseUrl` 镜像。 |

> 各端详细参数、坑点排查与进阶调优见 [docs/clients.md](docs/clients.md) 与 [docs/faq.md](docs/faq.md)。

---

## 📂 仓库结构与长期规划

```text
proxy-configs/
├── surge/
│   ├── Conf/Surge6-Pro.conf                 # 50 策略组精调主配置模板
│   ├── Module/                              # 30 合 1 去广告 + NodeAudit Pro + MCP 断连
│   └── Script/node-audit-surge.js           # Surge 节点深度体检脚本
├── loon/
│   ├── Conf/                                # Loon-Full.conf（带 26 插件）+ Loon-Lite.conf
│   ├── Plugin/                              # 23 个托管原生 .lpx 插件（全量 Raw 直链）
│   └── Script/node-audit-loon.js            # Loon 节点深度体检脚本
├── egern/Conf/Egern-Pro.yaml                # Egern 2.22+ 完整 YAML 配置
├── stash/Conf/Stash-iOS.yaml                # Stash 5.1+ 完整 YAML 配置（MRS 低内存）
├── quantumultx/Conf/QuantumultX-iOS.conf    # Quantumult X 1.9.1+ 标准配置
├── clash/
│   ├── iOS/Clash-iOS-Override.js            # Clash for Apple (mihomo v1.19.35+) 覆写
│   └── Windows/FlClash-Win11-Override.js    # FlClash Windows 11 QuickJS 覆写
├── docs/                                    # 架构说明 / 多端手册 / 参数手册 / FAQ
├── assets/banner.svg                        # 项目头图
├── .github/                                 # 七端自动化 CI 校验与 Issue 模板
└── LICENSE                                  # MIT 协议
```

- [x] **Surge 6**：精调主配置 + 30 合 1 去广告（1,562 条）+ NodeAudit Pro + MCP 断连
- [x] **Loon 3.5+**：Full / Lite 双配置 + 23 托管插件 + 3 官方插件 + NodeAudit Pro
- [x] **Egern 2.22+**：完整 YAML 配置（DoQ + 51 组 + 负向 MITM）
- [x] **Stash 5.1+ (iOS)**：完整 YAML 配置（46 组 + 19 MRS + `exclude-filter` 防误杀）
- [x] **Quantumult X 1.9.1+**：12 区块标准配置（原生 QX 规则源 + 零逗号正则）
- [x] **Clash for Apple (iOS)**：mihomo v1.19.35+ 覆写（MRS 轻内存 + 假节点过滤）
- [x] **FlClash (Windows 11)**：QuickJS 覆写（Win11 TUN/DNS/QUIC 专项适配）
- [x] **全端 CI 质量门禁**：自动校验隐私脱敏、UTF-8 无 BOM / LF、Raw URL、正则、政策引用与 Clash 覆写 Dry-Run

## 📚 文档与致谢

- 🌐 [多端配置与参数手册（docs/clients.md）](docs/clients.md) · 📐 [Surge 架构说明（docs/architecture.md）](docs/architecture.md) · 🧩 [Surge 模块参数手册（docs/modules.md）](docs/modules.md) · ❓ [常见问题 FAQ（docs/faq.md）](docs/faq.md)

感谢社区各上游规则、插件、图标与脚本原作者的持续维护（包括但不限于 `ruleset.skk.moe` / SukkaW、`blackmatrix7/ios_rule_script`、`217heidai/adblockfilters`、`TG-Twilight/AWAvenue-Ads-Rule`、`Valiumlove/MultiClientProxyCore`、`Loyalsoldier/surge-rules`、`MetaCubeX/meta-rules-dat`、`Koolson/Qure`、`sub-store-org/Sub-Store`、`kokoryh/Sparkle`、`Hey-sayiwanna`、`fmz200`、`Xiang-0925`、`mickeu` 等）。本项目以 **[MIT License](LICENSE)** 开源，仅用于网络分流学习、配置分享与合法合规的网络诊断。
