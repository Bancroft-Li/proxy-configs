# 多端配置与参数手册（Loon / Egern / Stash / QX / Clash iOS / FlClash Win11）

本文档说明仓库内除 Surge 6 外的 6 个客户端配置、必填占位符、关键开关与已知避坑点。Surge 6 详见 [architecture.md](architecture.md) 与 [modules.md](modules.md)。

---

## 1. Loon 3.5+（`loon/Conf/`、`loon/Plugin/`、`loon/Script/`）

- **文件**：
  - `Loon-Full.conf`：48 策略组 + 309 条本地规则 + 53 条远程规则 + **26 套远程直链插件**（23 个托管于 `loon/Plugin/` + 3 个官方活仓直链）。
  - `Loon-Lite.conf`：相同分流与 DNS 架构，不含插件，适合极简环境或自行挑选插件。
- **导入必做**：
  1. 在 `[Remote Proxy]` 中把 `https://example.com/REPLACE_WITH_SUBSCRIPTION_URL` 替换为真实订阅，并将 `enabled=false` 改为 `enabled=true`。
  2. 顶部运行模式选择 **「自动分流（Filter）」**。
  3. 代理侧 QUIC 通过节点参数 `block-quic=true` 拦截，国内直连保留 HTTP/3。
- **DNS 与 Tailscale**：
  - 默认纯 IP 双阿里加密 DoQ（`quic://223.5.5.5,quic://223.6.6.6`），无引导解析与 HTTP 429 限流。
  - `[Proxy]` 已预置 `Tailscale` 节点定义，如需远程接入 MCP，开启 VPN 后在「节点 → Tailscale」完成网页授权登录。
- **全能节点深度体检 Pro（`23-NodeAudit-Pro.lpx`）**：
  - 长按任意节点即可触发；脚本已托管在 `loon/Script/node-audit-loon.js`，零本地文件依赖。
  - 内置 8 个 UI 开关：`enabled` / `maskIP` / `checkDNSBL` / `checkUnlock` / `checkLatency` / `checkSpeed` / `notify` / `abuseKey`。

---

## 2. Egern 2.22+（`egern/Conf/Egern-Pro.yaml`）

- **规模**：51 策略组（6 区 `Smart` / `Manual` / `Fallback` 三件套 + `World Manual`）+ 396 条规则。
- **导入必做**：
  1. 将 `policy_groups` → `Subscription` → `urls` 中的 `REPLACE_WITH_SUBSCRIPTION_URL` 替换为真实订阅链接（支持 Egern YAML / Surge / Clash）。
  2. 保持 `mitm.ca_p12` / `mitm.ca_passphrase` 为空，如需解密请在 App 内自行生成并信任根证书。
- **Tailscale 避坑**：
  - Egern 2.22 正式版未公开 Tailscale YAML 字段，**不要手写 `- tailscale:`**；请在 App「工具 → 代理 → + → Tailscale」中添加。
  - `prev_hop`（前置代理）建议留空直连；切换「接受入站」后手动重启一次 VPN。
- **功能分级提醒**：基础代理（含 Tailscale）、MITM 与抓包免费；DNS 流量控制、模块、重写与脚本需要 **Egern Pro**。
- **模块扩展**：配置末尾 `modules: []` 已注释好 `自用去广告（综合无冲突）`（本库 Surge 模块）、`Sub-Store`、`Script-Hub`、`BoxJs` 示例，按需取消注释即可。

---

## 3. Quantumult X iOS 1.9.1+（`quantumultx/Conf/QuantumultX-iOS.conf`）

- **规模**：严格按官方 `sample.conf` 12 区块顺序，50 策略组 + 331 条本地规则 + 51 条远程原生 QX 规则。
- **导入必做**：
  1. 在 `[server_remote]` 中替换 `https://example.com/REPLACE_WITH_QX_SUBSCRIPTION`，并将 `enabled=false` 改为 `enabled=true`。
  2. 原生 QX 订阅保持 `opt-parser=false`；Clash / Shadowrocket / V2Ray 订阅改为 `opt-parser=true`（已内置 `KOP-XIAO` 资源解析器）。
  3. 在 QX「设置 → 配置文件 → 语法检测」中核验通过后再使用。
- **语法注意**：
  - 主代理手选组命名为 **`Proxy Select`**（避免与 QX 内置保留名 `proxy` 冲突）。
  - 所有 `server-tag-regex` 均不含英文逗号 `,`（已纳入 CI 自动校验）。
  - 当前 iOS 正式版 1.9.1 暂未内置 Tailscale / MCP（等待 1.10.0 正式上架后可启用）。

---

## 4. Clash for Apple iOS（`clash/iOS/Clash-iOS-Override.js`）

- **形态**：JavaScript 覆写脚本（入口 `main(config)`），适配 Clash for Apple 1.0.21+ / mihomo v1.19.35+，在「节点来源合并后」执行，**不是可直接导入的 YAML**。
- **规模**：44 策略组 + 23 个 rule-provider（以 `.mrs` 二进制格式为主，降低 iOS Network Extension 内存压力）+ 476 条规则（含模拟节点测试）。
- **常用顶层开关（`OPT`）**：
  - `keepRegions`：默认 `["HK", "TW", "JP", "SG", "US", "KR", "UK"]`
  - `compactGroups`：`false`（独立成组）/ `true`（合并少数组）
  - `dnsIPv6`：默认 `false`（遇部分站点转圈保持关闭）
  - `blockAds` / `blockTrackers` / `blockProgramAds`：默认仅开启 `blockAds`
  - `tailscaleHostname` / `tailscaleAuthKey` / `tailscaleDialerProxy`：默认留空网页登录且直连打洞

---

## 5. FlClash Windows 11（`clash/Windows/FlClash-Win11-Override.js`）

- **形态**：QuickJS (`rquickjs`) 覆写脚本，入口函数 `main(config)`，适配 FlClash Windows 11 v0.9.6+。
- **规模**：40 策略组（附 Qure Color 彩色图标）+ 22 个 `blackmatrix7` Classical 规则集 + 144 条规则（含模拟节点测试）。
- **Windows 11 专项优化**：
  - 不覆写 FlClash GUI 托管字段（`mixed-port`、`allow-lan`、`external-controller`、`secret`、`interface-name`、`tun.enable`、`tun.stack`）。
  - 自动清理废弃的 `global-client-fingerprint`，改为按支持的协议写入单节点 `client-fingerprint: chrome`。
  - 合并配置 Win11 TUN 稳定性参数：`auto-detect-interface`、`strict-route`、`mtu: 1500`，排除 WSL2 / Hyper-V / `100.64.0.0/10` / mDNS / SSDP 网段。
  - 修复 Windows 11 24H2/25H2 TUN 缺少 `fake-ip-range6` 导致的超时问题，内置国内外 DoH 静态 Bootstrap IP 防抢答污染。
- **常用顶层开关（`OPTIONS`）**：
  - `enableIPv6`：默认 `false`
  - `blockProxyQuic`：默认 `true`（拦截 YouTube / Google UDP 443，防止 Chrome/Edge QUIC 断流）
  - `useSmartGroup`：默认 `false`（沿用 `url-test`；可切换 `smart`）
  - `ruleBaseUrl` / `iconBaseUrl`：默认 `raw.githubusercontent.com` / jsDelivr，可按网络状况切换镜像

---

## 6. Stash 5.1+（`stash/Conf/Stash-iOS.yaml`）

- **形态**：完整 YAML 配置文件（非覆写），要求 Stash for iOS ≥ 5.1（使用 `exclude-filter`、MRS 规则集与 `proxy-server-nameserver`）。
- **规模**：46 个策略组 / 19 个 MRS 规则集 / 448 条规则；2 个自动测速组（`🌐 全球自动` 与非港自动组）已前置 `REJECT-DROP`，空组自动 fail-closed 防回落直连。
- **导入必做**：将 `proxy-providers.subscription.url` 中的 `https://example.com/REPLACE_WITH_SUBSCRIPTION_URL` 替换为 **YAML 格式**订阅链接（不能填 Base64 订阅）。
- **低内存与筛选特性**：
  - 19 个二进制 `.mrs` 规则集统一经 `fastly.jsdelivr.net` 加载，适配 iOS Network Extension 内存限制。
  - 通过 `&regionExclude` / `*regionExclude` YAML 锚点复用公告与假节点排除正则，并严格区分倍率（保留 `<=3x`，排除 `>3x`）。
  - 顶层不写 `mixed-port` / `tun`，由 Stash 客户端原生接管；`dns.default-nameserver` 保留 `system` 作为国内 DoH 引导兜底。
