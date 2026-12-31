# 架构设计与分流逻辑说明

本文档说明 `surge/Conf/Surge6-Pro.conf` 的核心设计原则，帮助你快速理解每组策略和规则顺序背后的原因，并在自定义修改时避免常见踩坑。

## 一、整体分层（50 个策略组）

配置按用途将策略组划分为 5 个分类（对应 Surge UI 的 `category=` 分组标签）：

| 分类 | 策略组 | 设计意图 |
| --- | --- | --- |
| **General**（7 组） | `Subscription`（隐藏）、`Proxy`、`Smart Auto`、`Speedtest`、`Fallback`、`Final`、`IP Check` | 订阅节点统一注入隐藏组 `Subscription`；`Smart Auto` 作为跨亚洲低延迟默认自动组；`IP Check` 不绑定任何分流规则，专门供节点体检切节点使用 |
| **AI**（6 组） | `ChatGPT`、`Gemini`、`AI Tools`、`Auth & Voice`、`TikTok`、`Unlock Fallback` | **全部默认剔除香港节点**，降低风控与地区不可用概率；`Auth & Voice` 独立承载 Turnstile / LiveKit / WorkOS 验证与语音流量，首项跟随 `ChatGPT` |
| **Media**（8 组） | `YouTube`、`Streaming`、`PikPak`、`Telegram`、`WhatsApp`、`Instagram`、`Facebook`、`Twitter` | 单站与高频社媒独立成组，方便针对不同平台单独切地区 |
| **Services**（10 组） | `Google`、`GitHub`、`Cloudflare`、`Microsoft`、`Apple`、`Amazon`、`Global`、`Crypto`、`PayPal`、`Steam` | `Microsoft` / `Apple` 默认 `DIRECT`；`Crypto` 剔除香港；`PayPal` 默认锁定美区防风控；`Steam` 下载 CDN 直连、商店社区走代理 |
| **Nodes**（19 组） | `HK` / `TW` / `JP` / `KR` / `US` / `SG` 各 `Auto` / `Manual` / `Fallback` + `World Manual` | 6 大主力地区统一三层结构，其余冷门国家自动归入 `World Manual` |

## 二、地区节点三层架构

每个主力地区都拆分出三个互补策略组：

1. **`Manual`（手动全量组）**：从 `Subscription` 与本地 `[Proxy]` 按地区中英文及旗帜匹配节点，自动过滤“剩余流量 / 到期 / 官网”等提示节点和 `Tailnet`，保留全部高倍率与特殊线路供手工挑选。
2. **`Auto`（智能优选组）**：基于 Surge `smart` 策略继承同名 `Manual` 组，自动排除 `>=3x` 高倍率、回国、测试、HY2 / 直连等不稳定线路，并通过 `policy-priority` 给予家宽/优秀线路更高权重。
3. **`Fallback`（故障转移组）**：基于 `fallback` 策略封装 `Auto`，显式前置 `REJECT-DROP`——当地区所有节点全部不可用时安全断开，**避免静默回落直连暴露真实 IP**。

> `Smart Auto` 聚合 `HK / TW / JP / SG Auto`，再额外过滤 `2.5x` 高倍率节点，实现低延迟日常自动选优。

## 三、关键规则顺序（防抢流与防误杀）

Surge 自上而下首条命中即生效。`Surge6-Pro.conf` 的顺序经过严格校验：

1. **局域网与保留地址** + **UDP 123 (NTP)** → `DIRECT`
2. **本地后端防死锁**：`DOMAIN,sub.store,DIRECT` 置顶，避免冷启动无节点时 Sub-Store 走代理死锁
3. **系统连通性探测**（苹果/微软/安卓探测）→ `DIRECT`
4. **国内业务精准放行白名单**（如抖音直播、字节图片 CDN）→ 必须排在广告拦截之前，防止误杀头像、表情包与上传接口
5. **AI 精确优先与广告硬拦** → 必须排在 `Google` / `Apple` / `Amazon` 等宽规则之前
6. **防泄漏检测站点 & APNs 苹果推送** → APNs 排在普通 Apple / iCloud 规则之前
7. **流媒体单站**（YouTube / Netflix / Disney+ / Spotify / Prime Video / TikTok / Twitch）→ 全部排在 `GlobalMedia` 总表之前
8. **AI / 验证基础设施**（OpenAI / Gemini / Claude / Grok / `Auth & Voice`）→ 排在 `Google` 通用规则之前
9. **GitHub / 社交 / 测速** → 排在 `Amazon` 之前，避免 `amazonaws.com` / `cloudfront.net` 抢走 GitHub Release 等 S3 资产
10. **PikPak & 远程规则集兜底** → 排在国内 IP 段之前，防止海外 CDN 被误判国内直连
11. **国内直连收口（`GEOIP,CN,DIRECT` 等）** → 全部 `IP-CIDR` / `GEOIP` 均配合 `no-resolve` 防 fake-ip 污染
12. **最终兜底 `FINAL,Final`**

## 四、DNS 与安全边界

- **国内双厂商 DoH 并发容灾**：`encrypted-dns-server` 同时配置阿里 `223.5.5.5` / `223.6.6.6` 与 `doh.360.cn`，避免单点 UDP 超时。
- **不强制固定 `*.githubusercontent.com`**：防止国内 DNS 污染导致远程规则集与模块更新失败。
- **负向 MITM 豁免策略**：主配置 `[MITM]` **不主动解密任何域名**，仅维护一份高危域名排除列表（如 `google.com`、AI 相关 `googleapis.com` 接口、`paypal.com`、`chatgpt.com`、`claude.ai`、字节上传接口等），模块按需用 `%APPEND%` 追加自身精确域名。
- **内置 Tailscale 兼容**：通过 `[Proxy]` 中的 `Tailnet = tailscale, section-name=home` 与 `[Tailscale home]` 段接入，同时从 `skip-proxy` / `tun-excluded-routes` 移除 `100.64.0.0/10`，使 Surge 能精细接管 Tailnet 流量。
