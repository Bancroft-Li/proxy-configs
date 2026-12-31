# Loon 3.5+ 配置与插件说明

## 配置下载

| 文件 | 国内加速 (jsDelivr) | GitHub Raw | 说明 |
| :--- | :---: | :---: | :--- |
| `Loon.conf` | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Loon.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Loon.conf) | 完整版：48 组 / 309 本地 + 53 远程 + **26 套远程直链插件** |
| `Loon-Lite.conf` | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Loon-Lite.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Loon-Lite.conf) | 纯净无插件版：相同分流与 DNS 架构，按需自装插件 |

### 导入要点

1. 在 `[Remote Proxy]` 将 `https://example.com/REPLACE_WITH_SUBSCRIPTION_URL` 替换为真实订阅，并把 `enabled=false` 改为 `enabled=true`。
2. 顶部运行模式选择 **「自动分流（Filter）」**。
3. DNS 使用纯 IP 双阿里加密 DoQ（`quic://223.5.5.5,quic://223.6.6.6`）；代理侧 QUIC 由 `block-quic=true` 拦截，国内直连保留 HTTP/3。
4. `[Proxy]` 已预置 `Tailscale` 节点；如需远程接入 MCP，开启 VPN 后在「节点 → Tailscale」完成网页授权登录。

---

## 插件列表（26 套）

`Loon.conf` 按自上而下优先级挂载 **23 个本库托管原生 `.lpx` 插件**（全部去除序号前缀，避免以后增删影响链接）+ **3 个原作者官方活仓直链**。

| 分类 | 插件 | 国内加速 | GitHub Raw | 规模 / 特性 |
| :--- | :--- | :---: | :---: | :--- |
| 核心效率 | `NodeAudit.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/NodeAudit.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/NodeAudit.lpx) | 8 参数 · 3 脚本（直连 `Loon/Scripts/node-audit.js`） |
| 核心效率 | `Sub-Store.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Sub-Store.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Sub-Store.lpx) | 官方 release 分支 · 默认走 Proxy |
| 核心效率 | `NodeTools-Toolkit.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/NodeTools-Toolkit.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/NodeTools-Toolkit.lpx) | WARP 面板 + 插件仓 + 快捷搜索 |
| 核心效率 | `DirectLink-AntiDetect.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/DirectLink-AntiDetect.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/DirectLink-AntiDetect.lpx) | 外链直跳 + 跳过代理检测 |
| 核心效率 | Script-Hub / BoxJs | — | 官方活仓 | `Loon.conf` 内直接引用上游仓库 |
| 影音短视频 | `YouTube-Enhance.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/YouTube-Enhance.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/YouTube-Enhance.lpx) | 5 参数 · 去广告 + 字幕翻译 |
| 影音短视频 | `Bilibili-Ultimate.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Bilibili-Ultimate.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Bilibili-Ultimate.lpx) | 11 参数 · 86 Rule（含 77 条 PCDN） |
| 影音短视频 | `NetEaseMusic-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/NetEaseMusic-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/NetEaseMusic-Pure.lpx) | 12 项独立开关 |
| 影音短视频 | `SodaMusic-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/SodaMusic-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/SodaMusic-Pure.lpx) | 零 JS · 47 Rule / 9 Rewrite |
| 影音短视频 | `Hongguo-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Hongguo-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Hongguo-Pure.lpx) | 零 JS · 65 纯规则 |
| 影音短视频 | `Douyin-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Douyin-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Douyin-Pure.lpx) | 零 JS · 17 Rule / 1 Rewrite |
| 社交社区 | `WeChat-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/WeChat-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/WeChat-Pure.lpx) | 5 Rule / 85 Rewrite / 1 Script |
| 社交社区 | `Weibo-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Weibo-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Weibo-Pure.lpx) | 10 参数 · 53 Rule / 7 Script |
| 社交社区 | `Xiaohongshu-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Xiaohongshu-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Xiaohongshu-Pure.lpx) | 5 Rule / 7 Rewrite / 12 Script |
| 社交社区 | 贴吧 Lite | — | 官方活仓 | 默认 `enabled=false`，按需开启 |
| 电商生活 | `JD-AllInOne.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/JD-AllInOne.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/JD-AllInOne.lpx) | 39 Rule / 8 Rewrite / 7 Script |
| 电商生活 | `Xianyu-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Xianyu-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Xianyu-Pure.lpx) | 27 Rule / 1 Rewrite / 2 Script |
| 电商生活 | `Taobao-PDD-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Taobao-PDD-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Taobao-PDD-Pure.lpx) | 105 Rule / 16 Rewrite / 5 Script |
| 电商生活 | `DiDi-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/DiDi-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/DiDi-Pure.lpx) | 零 JS · 3 Rule / 20 Rewrite |
| 电商生活 | `Meituan-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Meituan-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Meituan-Pure.lpx) | 纯 JQ + 差旅页净化 |
| 分类合集 | `Maps-Travel-Life.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Maps-Travel-Life.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Maps-Travel-Life.lpx) | 34 Rule / 34 Rewrite / 4 Script |
| 分类合集 | `Video-Audio-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Video-Audio-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Video-Audio-Pure.lpx) | 154 Rule / 59 Rewrite / 29 Script |
| 分类合集 | `Reading-Comics-Pure.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Reading-Comics-Pure.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Reading-Comics-Pure.lpx) | 23 Rule / 30 Rewrite / 4 Script |
| 分类合集 | `Netdisk-Community-Games.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/Netdisk-Community-Games.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/Netdisk-Community-Games.lpx) | 零 JS · 20 Rule / 33 Rewrite |
| 启动页兜底 | `AppSplash-AdBlock.lpx` | [CDN](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Plugins/AppSplash-AdBlock.lpx) | [Raw](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Plugins/AppSplash-AdBlock.lpx) | 7 Rule / 686 Rewrite / 74 Script |

### `NodeAudit.lpx` UI 开关

长按任意节点即可触发，直接弹出自适应深浅色 HTML 报告：

`enabled`（启用）· `maskIP`（打码 IP）· `checkDNSBL`（20 项黑名单）· `checkUnlock`（23 项解锁）· `checkLatency`（延迟抖动）· `checkSpeed`（下载测速）· `notify`（额外系统通知，默认关）· `abuseKey`（可选 AbuseIPDB Key）。
