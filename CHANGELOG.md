# SurgeForge 更新日志（Changelog）

本仓库长期维护线上配置、分流规则、模块与脚本，所有重要变更均记录于此。

## [1.0.0] - 2026-12-31

### 新增
- **Surge 6 Pro 主配置模板**（`surge/Conf/Surge6-Pro.conf`）：
  - 50 个分组清晰的策略组（General / AI / Media / Services / Nodes），覆盖 6 大常用地区的三层架构（`Auto` / `Manual` / `Fallback`）与 `World Manual`。
  - 零抢流分流规则顺序：Sub-Store 冷启动防死锁、精准白名单先于广告拦截、AI 与 `Auth & Voice` 独立分流、单站流媒体先于 `GlobalMedia`、GitHub 先于 Amazon S3、PayPal 美区锁区、Steam 下载 CDN 直连、PikPak 先于国内 IP 收口。
  - 双厂商 DoH 容灾、Tailscale 原生 `[Tailscale]` 兼容与负向 MITM 豁免列表。
- **三大即装即用 Surge 6 远程模块**（全 ASCII URL 友好文件名）：
  - `App-AdBlock-Bundle.sgmodule`（显示名：**自用去广告（综合无冲突）**）：30 合 1 / **1,562 条**有效指令（含 16 项零 JS 原生模块、B 站 77 条 PCDN 屏蔽、YouTube Tailnet 适配、644 个 MITM 域名精聚合）。
  - `Node-Audit-Pro.sgmodule` + `surge/Script/node-audit-surge.js`：两阶段锁定出口 IP 深度体检，脚本直连本库 Raw 地址，支持 `http://purity.test/report` 免 MITM 离线报告。
  - `Kill-Active-MCP.sgmodule`：基于 Surge 6 内置 MCP 的切网死连接清理与手动面板（放行 Tailscale / 本机 MCP / Apple 推送 / iCloud）。
- **文档与自动 CI**：
  - 完整文档体系（`README.md`、`docs/architecture.md`、`docs/modules.md`、`docs/faq.md`）与 MIT `LICENSE`。
  - GitHub Actions CI（`.github/workflows/ci.yml` + `.github/scripts/ci-check.mjs`）：每次 Push/PR 自动校验隐私脱敏、UTF-8 无 BOM / LF 编码、Raw URL、正则合法性、JS 语法与 SVG XML。
