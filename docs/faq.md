# 常见问题（FAQ）

## 1. `http://purity.test/report` 打开提示「暂无检测报告」或打不开？
- **提示暂无报告**：报告缓存在 Surge 的 `$persistentStore` 中。先在「策略」页选择 `IP Check` 下的目标节点，再到首页「全能节点深度体检」面板右上角点击 `⟳` 执行一次检测，完成后刷新即可。
- **完全打不开**：确认已启用 `Node-Audit-Pro.sgmodule`（它会写入 `force-http-engine-hosts = %APPEND% purity.test` 和 `DOMAIN,purity.test,DIRECT`），并确保在 Surge 接管网络时访问 `http://`（**不是 `https://`**）。

## 2. 使用 `App-AdBlock-Bundle.sgmodule` 一定要开启 MITM 吗？
是的。域名拦截、部分 Map Local 和 PCDN 屏蔽不依赖 MITM，但响应体改写（如部分 App 信息流/开屏净化、YouTube 增强）需要开启 Surge 的 MITM 功能，并安装、信任**你自己设备生成**的 CA 证书。

> 主配置 `Surge6-Pro.conf` 中的 `ca-p12` 和 `ca-passphrase` 均为占位符，请直接在 Surge 客户端「配置 → MITM → 生成新的 CA 证书」，切勿使用来历不明的第三方证书。

## 3. 我的机场只提供 Clash / V2Ray 订阅，怎么填进 `policy-path`？
Surge 不直接识别 Clash YAML 或 Base64 混合订阅。推荐两种方式：
1. 在机场后台查找「Surge」专用订阅地址。
2. 安装 [Sub-Store](https://github.com/sub-store-org/Sub-Store) 将原订阅转换为 Surge 格式后，再填入 `Subscription = select, policy-path=REPLACE_WITH_SUBSCRIPTION_URL, update-interval=86400`（将占位符替换为你的 Surge 订阅链接；本配置已将 `DOMAIN,sub.store,DIRECT` 置顶，避免冷启动死锁）。

## 4. 不想用 Tailscale 怎么办？
在 `Surge6-Pro.conf` 中直接删掉以下两段即可，不影响其他 50 个策略组和分流规则：
- `[Proxy]` 下的 `Tailnet = tailscale, section-name=home`
- 文件末尾的 `[Tailscale home]` 配置段

## 5. 仓库更新后，Surge 里的远程模块没有拉到最新内容？
GitHub Raw 有短暂 CDN 缓存（通常数分钟）。可以在 Surge「模块」页长按对应模块选择「更新」，或等待下一次自动刷新周期。

## 6. 使用 `Kill-Active-MCP.sgmodule` 报错或没反应？
确认主配置 `[General]` 中同时开启了：
```ini
http-api = REPLACE_WITH_HTTP_API_KEY@127.0.0.1:6166
http-api-mcp = true
```
如果仍无效，先把模块参数 `DRY` 设为 `1` 试跑检查日志，并确认 `EXCLUDE` 正则内没有出现 `&` 或 `=`。

## 7. 怎么跟进长期更新或反馈规则误杀？
- **跟进更新**：远程模块在 Surge 中支持一键更新，重要变更会同步记录在 [CHANGELOG.md](../CHANGELOG.md)。
- **反馈问题**：遇到某个 App 接口误杀、域名分流异常或体检脚本报错时，欢迎提交 [Issue](https://github.com/Bancroft-Li/proxy-configs/issues) 并附上域名和预期策略（提交前请务必去掉个人订阅地址、IP 与密钥）。
