# Clash / FlClash 覆写脚本说明

两个文件均为 **JavaScript 覆写脚本**（入口函数 `main(config)`），**不是可直接导入的 YAML 配置**。请在客户端的「覆写 / Script」功能中绑定现有订阅使用。

| 脚本 | 适用客户端 | 国内加速 (jsDelivr) | GitHub Raw | 规模 |
| :--- | :--- | :---: | :---: | :--- |
| `Clash-iOS.js` | Clash for Apple iOS 1.0.21+（mihomo v1.19.35+） | [JS](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Clash/Clash-iOS.js) | [JS](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Clash/Clash-iOS.js) | 44 组 / 23 规则集（MRS 为主）/ 476 规则 |
| `FlClash-Win11.js` | FlClash Windows 11 v0.9.6+（QuickJS） | [JS](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Clash/FlClash-Win11.js) | [JS](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Clash/FlClash-Win11.js) | 40 组 / 22 Classical 规则集 / 144 规则 |

---

## 1. `Clash-iOS.js`（iOS / iPadOS）

- 采用 `.mrs` 二进制规则集为主，降低 iOS Network Extension 内存压力；内置假节点结构与名称双重过滤。
- 策略组为中文 Emoji 体系（`🚀 节点选择` / `🌐 全球自动` / `🛡️ 兜底策略`），AI / TikTok 等锁区组默认排除香港与俄罗斯。
- 常用顶层开关（文件顶部 `OPT` 对象）：
  - `keepRegions`：默认 `["HK", "TW", "JP", "SG", "US", "KR", "UK"]`
  - `compactGroups`：`false` 独立成组 / `true` 合并少数组
  - `dnsIPv6`：默认 `false`（遇部分站点转圈时保持关闭）
  - `blockAds` / `blockTrackers` / `blockProgramAds`：默认仅开启 `blockAds`
  - `tailscaleHostname` / `tailscaleAuthKey` / `tailscaleDialerProxy`：默认留空网页登录且直连打洞

---

## 2. `FlClash-Win11.js`（Windows 11）

- 适配 FlClash 内置 QuickJS (`rquickjs`) 引擎，不覆写 GUI 托管字段（`mixed-port`、`allow-lan`、`external-controller`、`secret`、`interface-name`、`tun.enable`、`tun.stack`）。
- 自动清理废弃的 `global-client-fingerprint`，改为按协议写入单节点 `client-fingerprint: chrome`。
- 合并配置 Win11 TUN 稳定性参数：`auto-detect-interface`、`strict-route`、`mtu: 1500`，排除 WSL2 / Hyper-V / `100.64.0.0/10` / mDNS / SSDP 网段。
- 修复 Windows 11 24H2/25H2 TUN 缺少 `fake-ip-range6` 导致的超时问题，内置国内外 DoH 静态 Bootstrap IP 防抢答污染。
- 常用顶层开关（文件顶部 `OPTIONS` 对象）：
  - `enableIPv6`：默认 `false`
  - `blockProxyQuic`：默认 `true`（拦截 YouTube / Google UDP 443，防止 Chrome/Edge QUIC 断流）
  - `useSmartGroup`：默认 `false`（沿用 `url-test`；可切换 `smart`）
  - `ruleBaseUrl` / `iconBaseUrl`：默认 GitHub Raw / jsDelivr，可按网络环境切换
