<div align="center">

<h1>proxy-configs</h1>

<p>
  分端代理资源广场 · 自用 8 端审计配置 · 纯本地配置工坊 · 全网精选导航<br />
  <sub>Surge · Loon · Egern · Stash · Quantumult X · Shadowrocket · Clash · FlClash · sing-box · OpenClash</sub>
</p>

<p>
  <a href="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml"><img src="https://github.com/Bancroft-Li/proxy-configs/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/github/last-commit/Bancroft-Li/proxy-configs?style=flat&label=Updated" alt="Updated" />
  <img src="https://img.shields.io/github/repo-size/Bancroft-Li/proxy-configs?style=flat&label=Size" alt="Size" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748B?style=flat" alt="MIT" /></a>
</p>

<p>
  <a href="https://bancroft-li.github.io/proxy-configs/"><strong>打开资源广场</strong></a> ·
  <a href="https://bancroft-li.github.io/proxy-configs/#self">自用 8 端</a> ·
  <a href="https://bancroft-li.github.io/proxy-configs/#builder">配置工坊</a> ·
  <a href="https://bancroft-li.github.io/proxy-configs/#hubs">全网导航</a> ·
  <a href="Surge/README.md">Surge 模块</a> ·
  <a href="Loon/README.md">Loon 插件</a> ·
  <a href="Clash/README.md">Clash 覆写</a> ·
  <a href="docs/FAQ.md">FAQ</a>
</p>

</div>

---

> [!IMPORTANT]
> **在线站点四大独立工作区**：
> - **资源广场**：按 **10 款客户端**独立归档 **7,500+ 唯一开源资源（18,200+ 分端条目）**——聚合 `zhiaon/surge-modules`（Surge 1,940+）、`ShadowStore`（小火箭 1,500+）、`Egern Hub`（1,470+）、`Rule-Hub`（Stash 150+）、`YFamily`（Loon 480+）、`R-Store` + `墨鱼`（QX 720+）、`MultiClientProxyCore`（8 端 1,183 规则集）及 Mihomo / FlClash / sing-box / OpenClash 二进制与覆写精选；全部附带真实更新日期（支持近 30 天筛选与最近更新排序）、真实 App 图标、分类侧栏、收藏、源码抽屉与一键导入。
> - **自用 8 端**：个人审计脱敏的 9 份主配置、Surge 30 合 1 去广告模块与 Loon 26 套无冲突插件。
> - **配置工坊**：纯浏览器本地替换订阅、密钥与 OPT 开关，实时高亮 Diff 对比与文件导出（零上传）。
> - **全网导航**：精选 10 大代理聚合站（墨鱼手记 / YFamily / ShadowStore / Rule-Hub / Lanxu Space / Surge Hub / Egern Hub / 可莉 / 松果库 / SukkaW）、100 个已测活 HTTP 200 上游仓库、图标库与官方 Telegram 社区。

> [!NOTE]
> - 仓库不含任何节点、订阅地址、CA 证书或 API 密钥；所有敏感字段均已替换为 `REPLACE_WITH_...` 占位符，导入后请保存为本地副本，切勿回传含私人订阅的配置。
> - 仓库已公开，支持通过 `jsDelivr`（国内加速）或 `GitHub Raw` 直链一键远程导入与自动更新。

## 配置下载

| 客户端 | 国内加速 (jsDelivr) | GitHub Raw | 节点订阅填写位置 | 说明 |
| :--- | :---: | :---: | :--- | :---: |
| **Surge 6** | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Surge/Surge.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Surge/Surge.conf) | `[Proxy Group] → Subscription → policy-path` | [详情](Surge/README.md) |
| **Loon 3.5+** <sub>完整版</sub> | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Loon.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Loon.conf) | `[Remote Proxy] → Subscription` | [详情](Loon/README.md) |
| **Loon 3.5+** <sub>无插件</sub> | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Loon/Loon-Lite.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Loon/Loon-Lite.conf) | `[Remote Proxy] → Subscription` | [详情](Loon/README.md) |
| **Egern 2.22+** | [YAML](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Egern/Egern.yaml) | [YAML](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Egern/Egern.yaml) | `policy_groups → Subscription → urls` | [FAQ](docs/FAQ.md) |
| **Stash 5.1+** | [YAML](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Stash/Stash.yaml) | [YAML](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Stash/Stash.yaml) | `proxy-providers → subscription → url` | [FAQ](docs/FAQ.md) |
| **Quantumult X** <sub>1.9.1+</sub> | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/QuantumultX/QuantumultX.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/QuantumultX/QuantumultX.conf) | `[server_remote]`（非原生开 `opt-parser=true`） | [FAQ](docs/FAQ.md) |
| **Shadowrocket** <sub>2.2.92+</sub> | [CONF](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Shadowrocket/Shadowrocket.conf) | [CONF](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Shadowrocket/Shadowrocket.conf) | 首页「`+` → Subscribe」添加，正则自动汇总 | [FAQ](docs/FAQ.md) |
| **Clash for Apple** <sub>iOS</sub> | [JS 覆写](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Clash/Clash-iOS.js) | [JS 覆写](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Clash/Clash-iOS.js) | 覆写栏绑定现有订阅（非 YAML） | [详情](Clash/README.md) |
| **FlClash** <sub>Windows 11</sub> | [JS 覆写](https://fastly.jsdelivr.net/gh/Bancroft-Li/proxy-configs@main/Clash/FlClash-Win11.js) | [JS 覆写](https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/Clash/FlClash-Win11.js) | 覆写栏绑定现有订阅（QuickJS `main(config)`） | [详情](Clash/README.md) |

> **扩展资源入口**：[Surge 30 合 1 去广告、节点体检与 MCP 模块](Surge/README.md) · [Loon 26 套原生无冲突插件](Loon/README.md)

## 体系划分

仓库内 8 个客户端按实际规则源与策略组体系划分为三线，便于各自按端调优、不强行拼凑：

| 体系 | 客户端 | 策略组风格 | 主要规则源与特性 |
| :--- | :--- | :--- | :--- |
| **Apple 原生规则线** | Surge 6、Loon 3.5+、Egern 2.22+、Quantumult X、Shadowrocket | 英文分组（`Proxy` / `HK Auto` / `ChatGPT` / `AI Tools` / `Final`） | SukkaW + MultiClientProxyCore + blackmatrix7；AI / Crypto 排除香港，PayPal / Talkatone 锁美区；DoQ / DoH 加密解析与 Tailscale 兼容 |
| **MRS 低内存线** | Stash 5.1+、Clash for Apple iOS | 中文 Emoji 分组（`🚀 节点选择` / `🌐 全球自动` / `🛡️ 兜底策略`） | `kiki-rgb-00/kiki` + MetaCubeX `.mrs` 二进制规则集；适配 iOS Network Extension 低内存；`exclude-filter` 过滤公告与高倍率节点 |
| **Windows 桌面覆写线** | FlClash Windows 11 | 中文无 Emoji 分组（`默认代理` / `流媒体` / `漏网之鱼`） | QuickJS `main(config)` 覆写 + `blackmatrix7` Classical；Win11 TUN/DNS/QUIC 专项适配、DoH 静态 Bootstrap 与假节点过滤 |

## 快速上手

1. **导入配置**：从上表按客户端选择国内加速或 GitHub Raw 链接导入（Clash / FlClash 粘贴到「覆写 / Script」栏绑定订阅）。
2. **填入订阅**：按「节点订阅填写位置」替换占位符，如开启 MITM 请直接在各客户端内生成并信任自己的根证书。
3. **日常维护**：保持节点订阅、远程规则与模块/插件自动更新即可；遇到误杀或规则变更可提 [Issue](https://github.com/Bancroft-Li/proxy-configs/issues)。

## 目录结构

```text
Surge/          主配置、Modules/（30 合 1 去广告 / 节点体检 / MCP 断连）、Scripts/
Loon/           Loon.conf / Loon-Lite.conf、Plugins/（23 个远程直链插件）、Scripts/
Egern/          Egern.yaml（51 组 + DoQ + 负向 MITM，可挂 Surge/Loon 模块）
Stash/          Stash.yaml（46 组 + 19 个 MRS 规则集，需 YAML 订阅）
QuantumultX/    QuantumultX.conf（12 区块标准配置，原生 QX 规则源）
Shadowrocket/   Shadowrocket.conf（49 组 + 410 规则，支持内置 TAILSCALE）
Clash/          Clash-iOS.js 与 FlClash-Win11.js 覆写脚本
docs/           在线全端生态与配置工作台（GitHub Pages: index.html）与 FAQ.md
.github/        CI 自动化校验、docs/data.js 构建与全网生态链接测活（check-ecosystem.mjs）
```

## 致谢与声明

上游规则、插件、图标与脚本的原作者署名详见 [NOTICE.md](NOTICE.md)。本项目以 [MIT License](LICENSE) 发布，仅用于网络分流学习与合法合规的网络诊断，不对任何第三方上游规则或脚本的行为负责。
