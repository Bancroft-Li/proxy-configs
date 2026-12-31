# 常见问题（FAQ）

## 1. 可以直接用 Raw / jsDelivr 链接远程导入吗？
可以。本仓库已公开，各客户端可直接使用 `jsDelivr` 或 `raw.githubusercontent.com` 免认证远程导入并自动更新。如果你 Fork 为私有仓库或处于离线环境，可在在线站点的「配置工坊」点击「载入本地文件」进行定制并导出。

## 2. Surge：`http://purity.test/report` 提示「暂无检测报告」或打不开？
- **提示暂无报告**：先在「策略」页选好 `IP Check` 节点，再到首页「全能节点深度体检」面板点 `⟳` 运行一次检测。
- **完全打不开**：确认已启用 `Surge/Modules/NodeAudit.sgmodule`，并在 Surge 接管网络时用 `http://`（不是 `https://`）访问。

## 3. Surge：启用 `AdBlock-Bundle.sgmodule` 必须开 MITM 吗？
域名拦截、Map Local 和 PCDN 屏蔽不依赖 MITM；响应体改写需要开启 MITM 并信任**自己设备生成**的 CA 证书。主配置 `Surge/Surge.conf` 中的 `ca-p12` / `ca-passphrase` 为占位符，请直接在 Surge UI 生成。

## 4. Surge：只有 Clash / V2Ray 订阅怎么填 `policy-path`？
使用 [Sub-Store](https://github.com/sub-store-org/Sub-Store) 转换为 Surge 格式后再填入 `policy-path`（配置已将 `DOMAIN,sub.store,DIRECT` 置顶防死锁）。

## 5. Loon：`Loon.conf` 和 `Loon-Lite.conf` 怎么选？
`Loon.conf` 预置 26 套远程直链插件（23 托管 + 3 官方），适合一步到位；`Loon-Lite.conf` 无插件，适合极简或自行按需从 `Loon/Plugins/` 挑选安装。

## 6. Egern：为什么配置里没有写 Tailscale 节点？
Egern 2.22 正式版未公开 Tailscale YAML 字段，手写 `- tailscale:` 会导致导入校验失败。请在 App「工具 → 代理 → `+` → Tailscale」中添加（前置代理保持空/直连；切换「接受入站」后手动重启 VPN）。DNS 流量控制、模块与重写功能需 Egern Pro。

## 7. Stash：订阅报错或拉不到节点？
`Stash/Stash.yaml` 的 `proxy-providers.subscription.url` 必须填 **YAML 格式**订阅链接，不能填 Base64 混合订阅。2 个自动测速组已前置 `REJECT-DROP`，空组会自动 fail-closed 防止泄漏。

## 8. Quantumult X：订阅节点解析失败？
原生 QX 订阅保持 `opt-parser=false`；Clash / Shadowrocket / V2Ray 订阅改为 `opt-parser=true`（已内置 `KOP-XIAO` 资源解析器）。导入后在「设置 → 配置文件 → 语法检测」核验。

## 9. Shadowrocket：怎么启用 Tailscale 与 HTTPS 解密？
- **Tailscale**：在「设置 → Tailscale」开启并填 Auth Key；普通互访不开启「出口节点」，并保持「禁用 STUN」关闭以利 P2P 打洞。
- **HTTPS 解密**：配置内 `[MITM]` 默认 `enable = false`，如需模块改写请在「配置 `ⓘ` → HTTPS 解密」生成并信任 CA 证书后再开启。

## 10. Clash iOS / FlClash Win11 的 `.js` 文件怎么导入？
这两个文件是 JavaScript 覆写脚本（`main(config)`），不是 YAML 订阅。请在客户端的「覆写 / Script」功能中绑定现有订阅使用；开关说明见 [Clash/README.md](../Clash/README.md)。
