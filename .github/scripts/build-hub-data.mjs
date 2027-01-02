import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(process.cwd());
const OUT_FILE = path.join(ROOT, "docs", "data.js");
const INDEX_FILE = path.join(ROOT, "docs", "index.html");
const STYLES_FILE = path.join(ROOT, "docs", "styles.css");
const QR_FILE = path.join(ROOT, "docs", "qr.js");
const APP_FILE = path.join(ROOT, "docs", "app.js");
const CHECK_MODE = process.argv.includes("--check");
const REPO_OWNER = "Bancroft-Li";
const REPO_NAME = "proxy-configs";
const REPO_BRANCH = "main";
const REPO_PAGES_URL = `https://${REPO_OWNER.toLowerCase()}.github.io/${REPO_NAME}/`;

function shortHash(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);
}

function getGitDate(relPath) {
  try {
    const args = relPath
      ? ["log", "-1", "--format=%cs", "--", relPath]
      : ["log", "-1", "--format=%cs"];
    const out = execFileSync("git", args, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch {
    // Fallback when running outside git history
  }
  return "2026-12-31";
}

function readUtf8(relPath) {
  const full = path.join(ROOT, relPath);
  const buf = fs.readFileSync(full);
  return {
    buf,
    text: buf.toString("utf8"),
    sizeKB: +(buf.length / 1024).toFixed(1)
  };
}

function parseMetaHeaders(text) {
  const meta = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const m = rawLine.match(/^#!([a-zA-Z0-9_-]+)\s*=\s*(.+)$/);
    if (m) {
      const k = m[1].toLowerCase();
      if (!(k in meta)) meta[k] = m[2].trim();
    } else if (/^\[[A-Za-z]/.test(rawLine.trim())) {
      break;
    }
  }
  return meta;
}

function inspectFile(relPath) {
  const { text, sizeKB } = readUtf8(relPath);
  const lines = text.split("\n").length;
  const activePlaceholders = new Set();
  for (const rawLine of text.split(/\r?\n/)) {
    const t = rawLine.trim();
    if (!t || t.startsWith("#") || t.startsWith(";")) continue;
    const matches = t.match(/REPLACE_WITH_[A-Z0-9_]+/g);
    if (matches) matches.forEach((p) => activePlaceholders.add(p));
  }
  return {
    sizeKB,
    lines,
    updatedAt: getGitDate(relPath),
    activePlaceholders: [...activePlaceholders]
  };
}

function inspectSurgeModule(relPath) {
  const { text, sizeKB } = readUtf8(relPath);
  const meta = parseMetaHeaders(text);
  const rawLines = text.split(/\r?\n/);
  let section = "";
  let requiresMitm = false;
  let directives = 0;

  for (const raw of rawLines) {
    const t = raw.trim();
    if (!t || t.startsWith("#")) continue;
    const sm = t.match(/^\[([^\]]+)\]\s*$/);
    if (sm) {
      section = sm[1].trim().toLowerCase();
      continue;
    }
    directives++;
    if (section === "mitm" && /^hostname\s*=/i.test(t)) {
      requiresMitm = true;
    }
  }

  return {
    sizeKB,
    lines: text.split("\n").length,
    updatedAt: getGitDate(relPath),
    version: meta.version || "",
    author: meta.author || "Bancroft-Li",
    category: meta.category || "",
    requiresMitm,
    directives
  };
}

function inspectLoonPlugin(relPath) {
  const { text, sizeKB } = readUtf8(relPath);
  const meta = parseMetaHeaders(text);
  const rawLines = text.split(/\r?\n/);
  let section = "";
  let rules = 0;
  let rewrites = 0;
  let scripts = 0;
  let args = 0;

  if (meta.arguments) {
    args = meta.arguments.split(",").filter((x) => x.trim()).length;
  }

  for (const raw of rawLines) {
    const t = raw.trim();
    if (!t || t.startsWith("#")) continue;
    const sm = t.match(/^\[([^\]]+)\]\s*$/);
    if (sm) {
      section = sm[1].trim().toLowerCase();
      continue;
    }
    if (section === "rule") rules++;
    else if (section === "rewrite") rewrites++;
    else if (section === "script") scripts++;
    else if (section === "argument") args++;
  }

  const parts = [];
  if (args > 0) parts.push(`${args} 参数`);
  if (rules > 0) parts.push(`${rules} Rule`);
  if (rewrites > 0) parts.push(`${rewrites} Rewrite`);
  if (scripts > 0) parts.push(`${scripts} Script`);

  return {
    sizeKB,
    lines: text.split("\n").length,
    updatedAt: getGitDate(relPath),
    date: meta.date || getGitDate(relPath),
    author: meta.author || "Bancroft-Li",
    icon: meta.icon || null,
    rules,
    rewrites,
    scripts,
    args,
    zeroJs: scripts === 0,
    liveCounts: parts.join(" / ") || "工具插件"
  };
}

const TRACKS = [
  {
    id: "apple",
    title: "Apple 原生规则线",
    count: "5 份 · 5 端",
    summary:
      "Surge 6（中文分组 + Smart Plan 2）与 Loon、Egern、Quantumult X、Shadowrocket（英文分组）共享 SukkaW + MultiClientProxyCore + blackmatrix7 规则体系；AI 与加密服务默认剔除香港，PayPal 与 Talkatone 锁美区。"
  },
  {
    id: "mrs",
    title: "MRS 低内存线",
    count: "2 份 · 2 端",
    summary:
      "Stash 5.1+ 与 Clash for Apple iOS 采用中文 Emoji 分组与 .mrs 二进制规则集，降低 iOS Network Extension 内存开销，并内置公告与高倍率假节点过滤。"
  },
  {
    id: "win",
    title: "Windows 桌面覆写线",
    count: "1 份 · 1 端",
    summary:
      "FlClash Windows 11 使用 QuickJS main(config) 覆写脚本与 blackmatrix7 Classical 规则集，专项处理 Win11 TUN、fake-ip-range6、DoH Bootstrap 与 YouTube QUIC。"
  }
];

const CLIENTS_BASE = [
  {
    id: "surge",
    name: "Surge 6",
    shortName: "Surge",
    platform: "iOS / macOS",
    track: "apple",
    accent: "#38bdf8",
    fileName: "Surge.conf",
    path: "Surge/Surge.conf",
    format: "CONF",
    groups: 50,
    rules: "626 本地",
    dns: "双厂商 DoH 并发",
    tailscale: "内置 Tailnet",
    schemeLabel: "导入 Surge",
    schemePrefix: "surge:///install-config?url=",
    subLocation: "[Proxy Group] → 订阅节点 → policy-path",
    placeholders: [
      { key: "http-api", value: "REPLACE_WITH_HTTP_API_KEY", note: "本机 127.0.0.1:6166 控制密钥（MCP 断连模块需要）" },
      { key: "policy-path", value: "REPLACE_WITH_SUBSCRIPTION_URL", note: "Surge 格式订阅（Clash 订阅先用 Sub-Store 转换）" },
      { key: "ca-passphrase", value: "REPLACE_WITH_CA_PASSPHRASE", note: "建议直接在 Surge UI 重新生成 CA 证书" },
      { key: "ca-p12", value: "REPLACE_WITH_CA_P12_BASE64", note: "与证书密码配套，切勿使用第三方证书" }
    ],
    steps: [
      "点击「导入 Surge」或使用「配置工坊」填入订阅与密钥后下载副本。",
      "若不使用 Tailscale，可在工坊勾选移除 Tailnet 行与末尾 [Tailscale home] 段。",
      "按需前往「自用 8 端 → Surge 模块」一键安装 30 合 1 去广告、节点深度体检或 MCP 断连模块。"
    ],
    notes: "主配置默认不解密任何域名，仅维护高危域名负向排除表；采用 50 个中文策略组 + gstatic 204 测速 + Smart Plan 2；「节点体检」策略组不绑分流规则，专供体检切节点使用。"
  },
  {
    id: "loon",
    name: "Loon 3.5+（完整版）",
    shortName: "Loon",
    platform: "iOS / iPadOS",
    track: "apple",
    accent: "#818cf8",
    fileName: "Loon.conf",
    path: "Loon/Loon.conf",
    format: "CONF",
    groups: 48,
    rules: "309 本地 + 53 远程",
    dns: "纯 IP 双阿里 DoQ",
    tailscale: "内置 + MCP",
    schemeLabel: "导入 Loon",
    schemePrefix: "loon://import?sub=",
    subLocation: "[Remote Proxy] → Subscription",
    placeholders: [
      { key: "Subscription", value: "https://example.com/REPLACE_WITH_SUBSCRIPTION_URL", note: "替换为真实订阅链接，并把 enabled=false 改为 enabled=true" }
    ],
    steps: [
      "点击「导入 Loon」拉起客户端导入，或用「配置工坊」一键生成启用订阅的配置文件。",
      "支持并排添加多家机场自动合并，顶部运行模式选择「自动分流（Filter）」。",
      "如需远程 MCP，在「节点 → Tailscale」完成网页授权。"
    ],
    notes: "完整版自动挂载 26 套远程直链插件（23 个本库托管 + 3 个官方活仓），导入即用。"
  },
  {
    id: "egern",
    name: "Egern 2.22+",
    shortName: "Egern",
    platform: "iOS / macOS",
    track: "apple",
    accent: "#c084fc",
    fileName: "Egern.yaml",
    path: "Egern/Egern.yaml",
    format: "YAML",
    groups: 51,
    rules: "396 规则",
    dns: "纯 IP 双阿里 DoQ",
    tailscale: "App UI 添加",
    schemeLabel: "导入 Egern",
    schemePrefix: "egern:/profiles/new?name=Egern&url=",
    subLocation: "policy_groups → Subscription → urls",
    placeholders: [
      { key: "Subscription.urls", value: "REPLACE_WITH_SUBSCRIPTION_URL", note: "支持 Egern YAML / Surge / Clash 格式订阅" }
    ],
    steps: [
      "点击「导入 Egern」或使用「配置工坊」替换订阅 URL 后导入。",
      "Tailscale 请在 App「工具 → 代理 → + → Tailscale」中添加（勿手写 YAML）。",
      "切换接受入站后重启一次 VPN。"
    ],
    notes: "基础代理、Tailscale 与抓包免费；DNS 流量控制、模块、重写与脚本需要 Egern Pro。可直接导入本库 Surge 去广告模块。"
  },
  {
    id: "stash",
    name: "Stash 5.1+",
    shortName: "Stash",
    platform: "iOS / macOS",
    track: "mrs",
    accent: "#f472b6",
    fileName: "Stash.yaml",
    path: "Stash/Stash.yaml",
    format: "YAML",
    groups: 46,
    rules: "19 MRS + 448 规则",
    dns: "国内 DoH + system",
    tailscale: "—",
    schemeLabel: "导入 Stash",
    schemePrefix: "stash://install-config?url=",
    subLocation: "proxy-providers → subscription → url",
    placeholders: [
      { key: "subscription.url", value: "https://example.com/REPLACE_WITH_SUBSCRIPTION_URL", note: "必须为 YAML 格式订阅，不能填 Base64 混合订阅" }
    ],
    steps: [
      "点击「导入 Stash」拉起安装（要求 Stash for iOS ≥ 5.1）。",
      "将 proxy-providers.subscription.url 替换为 YAML 格式订阅地址。",
      "两个自动测速组已前置 REJECT-DROP，空组默认 fail-closed 防回落直连。"
    ],
    notes: "19 个二进制 .mrs 规则集经 fastly.jsdelivr.net 加载，通过 exclude-filter 排除公告与 >3x 高倍率假节点。"
  },
  {
    id: "qx",
    name: "Quantumult X",
    shortName: "QX",
    platform: "iOS 1.9.1+",
    track: "apple",
    accent: "#60a5fa",
    fileName: "QuantumultX.conf",
    path: "QuantumultX/QuantumultX.conf",
    format: "CONF",
    groups: 50,
    rules: "331 本地 + 51 远程",
    dns: "纯 IP 双阿里 DoQ",
    tailscale: "1.10 TF 内测",
    schemeLabel: "",
    schemePrefix: "",
    subLocation: "[server_remote]（非原生开 opt-parser=true）",
    placeholders: [
      { key: "server_remote", value: "https://example.com/REPLACE_WITH_QX_SUBSCRIPTION", note: "替换为订阅链接并把 enabled=false 改为 enabled=true" }
    ],
    steps: [
      "复制链接或通过「配置工坊」生成配置后导入 QX「设置 → 配置文件」。",
      "非 QX 原生订阅（如 Clash / V2Ray）请在工坊勾选开启 opt-parser=true。",
      "导入后点击「语法检测」核验，确认运行模式为「规则分流（Filter）」。"
    ],
    notes: "主手选组命名为 Proxy Select（避免撞保留字 proxy）；全部 server-tag-regex 已通过无逗号与编译校验。"
  },
  {
    id: "shadowrocket",
    name: "Shadowrocket",
    shortName: "Rocket",
    platform: "iOS 2.2.92+",
    track: "apple",
    accent: "#fbbf24",
    fileName: "Shadowrocket.conf",
    path: "Shadowrocket/Shadowrocket.conf",
    format: "CONF",
    groups: 49,
    rules: "410 规则（52 远程）",
    dns: "双阿里 DoQ + DoH",
    tailscale: "内置 TAILSCALE",
    schemeLabel: "",
    schemePrefix: "",
    subLocation: "首页「+ → Subscribe」添加，正则自动汇总",
    placeholders: [
      { key: "首页订阅", value: "无需改配置文件占位符", note: "直接在 App 首页添加机场订阅，策略组自动跨订阅筛选" }
    ],
    steps: [
      "复制配置链接，在 Shadowrocket「配置 → +」粘贴下载并点击「使用配置」。",
      "首页添加订阅，顶部「全局路由」选「配置」，「设置 → 延迟测试方法」选「CONNECT」。",
      "如需 Tailscale，在「设置 → Tailscale」填入 Auth Key（普通互访不开出口节点）。"
    ],
    notes: "配置内 [MITM] 默认关闭（enable = false），避免未生成证书时报错；如需模块重写，可在工坊切换或生成证书后开启。"
  },
  {
    id: "clash-ios",
    name: "Clash for Apple",
    shortName: "Clash iOS",
    platform: "iOS / iPadOS",
    track: "mrs",
    accent: "#34d399",
    fileName: "Clash-iOS.js",
    path: "Clash/Clash-iOS.js",
    format: "JS 覆写",
    groups: 44,
    rules: "23 规则集 + 476 规则",
    dns: "境外 DoH 防污染",
    tailscale: "OPT 可选开关",
    schemeLabel: "",
    schemePrefix: "",
    subLocation: "覆写栏绑定现有订阅（不是 YAML）",
    placeholders: [
      { key: "OPT.tailscaleAuthKey", value: "留空即可（网页登录）", note: "如使用免手登重装可自填，切勿提交到公开仓库" }
    ],
    steps: [
      "复制 Clash-iOS.js 链接或源码，在 Clash for Apple「覆写 / Script」新建并绑定订阅。",
      "可在「配置工坊」可视化调整 compactGroups、dnsIPv6、blockAds 等 OPT 开关。",
      "重新更新配置合并节点后生效（适配 mihomo v1.19.35+）。"
    ],
    notes: "以 .mrs 二进制规则集为主，降低 iOS Network Extension 内存压力；内置假节点结构与名称双重过滤。"
  },
  {
    id: "flclash",
    name: "FlClash",
    shortName: "FlClash",
    platform: "Windows 11",
    track: "win",
    accent: "#2dd4bf",
    fileName: "FlClash-Win11.js",
    path: "Clash/FlClash-Win11.js",
    format: "JS 覆写",
    groups: 40,
    rules: "22 规则集 + 144 规则",
    dns: "分流 DoH + Bootstrap",
    tailscale: "排除 100.64.0.0/10",
    schemeLabel: "",
    schemePrefix: "",
    subLocation: "覆写栏绑定现有订阅（QuickJS）",
    placeholders: [
      { key: "OPTIONS", value: "免改即用", note: "可在工坊一键切换 enableIPv6 / useSmartGroup / ruleBaseUrl 镜像" }
    ],
    steps: [
      "复制 FlClash-Win11.js 或通过「配置工坊」定制 OPTIONS 后粘贴到「覆写 / Script」。",
      "把覆写绑定到现有订阅，确认不冲突后启用 TUN 模式（不覆盖 GUI 托管的端口与控制器字段）。",
      "国内环境建议在工坊把 ruleBaseUrl 切换至 jsDelivr 镜像。"
    ],
    notes: "修复 Win11 24H2/25H2 TUN 缺少 fake-ip-range6 的超时问题，拦截 YouTube / Google UDP 443 防止 Chrome/Edge QUIC 断流。"
  }
];

const SURGE_MODULES_BASE = [
  {
    id: "adblock-bundle",
    name: "自用去广告（综合无冲突）",
    fileName: "AdBlock-Bundle.sgmodule",
    path: "Surge/Modules/AdBlock-Bundle.sgmodule",
    icon: "assets/icons/bancroft-adblock.svg",
    badge: "30 合 1 · 1,562 条",
    summary:
      "整合 30 项高频去广告与效率面板，其中 16 项零 JS 原生运行，去重合并 644 个 MITM 域名，保留 B 站弹幕并适配 Tailnet 入站。",
    egernName: "自用去广告"
  },
  {
    id: "node-audit",
    name: "全能节点深度体检 Pro",
    fileName: "NodeAudit.sgmodule",
    path: "Surge/Modules/NodeAudit.sgmodule",
    icon: "assets/icons/bancroft-node-audit.svg",
    badge: "远程直连脚本",
    summary:
      "两阶段锁定出口 IP + 10 大风控库 + 20 项 DoH DNSBL + 23 项 AI/流媒体解锁 + 延迟抖动与 Cloudflare 测速，报告页 http://purity.test/report。",
    egernName: ""
  },
  {
    id: "kill-mcp",
    name: "打断连接 (MCP)",
    fileName: "KillActive-MCP.sgmodule",
    path: "Surge/Modules/KillActive-MCP.sgmodule",
    icon: "assets/icons/bancroft-kill-mcp.svg",
    badge: "需 http-api-mcp",
    summary:
      "仅在 Wi-Fi 断开切蜂窝 5G 时清理残留死连接，自动放行 Tailscale、本机 MCP、APNs 与 iCloud；已移除定时全杀任务。",
    egernName: ""
  }
];

const SURGE_BUNDLE_ITEMS = [
  { name: "哔哩哔哩合集", keywords: "B站 bilibili", category: "视频与短视频", counts: "39 条（Rule 5 / HR 1 / Body 10 / ML 13 / JS 10）", zeroJs: false, summary: "开屏/首页/动态/评论置顶与直播广告，弹幕不拦截，sponsorBlock 默认关" },
  { name: "B 站 PCDN 屏蔽", category: "视频与短视频", counts: "77 条 REJECT-NO-DROP", zeroJs: true, summary: "屏蔽常见 PCDN 调度节点，改善高清起播速度" },
  { name: "哔哩哔哩漫画", keywords: "B站 bilibili", category: "视频与短视频", counts: "12 条（ML 10 / JS 2）", zeroJs: false, summary: "精简顶栏、个人中心推广与开屏弹窗" },
  { name: "YouTube（Tailnet 适配）", category: "视频与短视频", counts: "6 条（Rule 4 / ML 1 / JS 1）", zeroJs: false, summary: "去广告 + 字幕/歌词翻译 + 按钮开关，兼容 100.64.0.0/10 入站" },
  { name: "Hey 腾讯视频", category: "视频与短视频", counts: "37 条（Rule 31 / ML 3 / JS 3）", zeroJs: false, summary: "拦截开屏、贴片、频道推广与弹窗，兼容 tRPC 二进制协议" },
  { name: "芒果 TV", category: "视频与短视频", counts: "28 条（Rule 13 / Body 8 / ML 7）", zeroJs: true, summary: "原生 JQ 净化开屏、信息流、暂停贴片与个人页营销" },
  { name: "优酷视频", category: "视频与短视频", counts: "18 条（Rule 16 / Body 2）", zeroJs: true, summary: "拦截广告域名、开屏与播放页推广卡片" },
  { name: "红果短剧", category: "视频与短视频", counts: "12 条 Rule", zeroJs: true, summary: "拦截短剧开屏、激励广告 SDK 与推荐流埋点" },
  { name: "抖音瘦身", category: "视频与短视频", counts: "12 条（Rule 11 / ML 1）", zeroJs: true, summary: "精简冗余推荐与入口，不误杀图片/团播 CDN" },
  { name: "皮皮虾", category: "视频与短视频", counts: "5 条（Body 2 / ML 3）", zeroJs: true, summary: "去除开屏与社区推广广告" },
  { name: "网易云音乐", category: "音乐与阅读", counts: "16 条（Rule 5 / ML 5 / JS 6）", zeroJs: false, summary: "去开屏推广，内置 12 项栏目独立开关" },
  { name: "汽水音乐", category: "音乐与阅读", counts: "55 条（Rule 46 / URL 3 / Body 4 / ML 2）", zeroJs: true, summary: "原生 JQ 拦截开屏、推荐流与商业化弹窗" },
  { name: "酷狗音乐", category: "音乐与阅读", counts: "24 条（Rule 8 / Body 1 / ML 15）", zeroJs: true, summary: "净化开屏、弹窗、浮层与底部营销横幅" },
  { name: "番茄小说", category: "音乐与阅读", counts: "58 条（52 前置拦截 + 6 Rule）", zeroJs: true, summary: "前置拦截阅读页插页/弹窗与广告 SDK" },
  { name: "七猫小说", category: "音乐与阅读", counts: "41 条（Rule 27 / URL 5 / ML 8 / JS 1）", zeroJs: false, summary: "屏蔽开屏、书架推广、弹窗与个人页营销卡片" },
  { name: "小红书", category: "社交与微信", counts: "22 条（Rule 1 / Body 5 / ML 6 / JS 10）", zeroJs: false, summary: "去开屏/信息流/详情部件/推荐用户，支持评论区去水印保存" },
  { name: "微信小程序", category: "社交与微信", counts: "86 条（Rule 4 / URL 18 / Body 6 / ML 58）", zeroJs: true, summary: "以 58 条 Map Local 覆盖小程序开屏与横幅广告" },
  { name: "微信公众号", category: "社交与微信", counts: "3 条（Rule 1 / ML 2）", zeroJs: true, summary: "屏蔽文章底部与文中卡片推广" },
  { name: "微信图片外链修复", category: "社交与微信", counts: "1 条 Header Rewrite", zeroJs: true, summary: "修复第三方网页引用微信图片防盗链空白" },
  { name: "美团 App", category: "生活与电商", counts: "43 条（Rule 35 / JS 8）", zeroJs: false, summary: "首页标签、信息流、我的页、搜索热推、助手技能、购物车与开屏" },
  { name: "Hey 闲鱼", category: "生活与电商", counts: "36 条（Rule 33 / ML 1 / JS 2）", zeroJs: false, summary: "双脚本 + 规则净化首页推广、信息流与弹窗" },
  { name: "滴滴出行", category: "生活与电商", counts: "17 条（Rule 3 / Body 9 / ML 5）", zeroJs: true, summary: "原生 JQ 拦截开屏、弹窗、营销卡片与多余入口" },
  { name: "京东比价", category: "生活与电商", counts: "3 条（Rule 1 / JS 2）", zeroJs: false, summary: "商品详情页辅助比价与历史价格查询" },
  { name: "夸克", category: "生活与电商", counts: "3 条（Body 1 / ML 2）", zeroJs: true, summary: "去除开屏、网盘与首页推广浮层" },
  { name: "迅雷", category: "生活与电商", counts: "2 条 Body Rewrite", zeroJs: true, summary: "去除下载页与首页广告推广入口" },
  { name: "外链中转页自动直跳", category: "生活与电商", counts: "1 条 Script", zeroJs: false, summary: "常见社区/App 中转提示页自动跳转真实目标链接" },
  { name: "跳过代理检测列表", category: "生活与电商", counts: "1 条 Rule", zeroJs: true, summary: "降低部分 App 代理环境误判与风控拦截" },
  { name: "APP 启动页去广告 Ultra（兜底）", category: "启动页与面板", counts: "900 条（Rule 7 / URL 297 / Body 14 / ML 478 / JS 104）", zeroJs: false, summary: "覆盖知乎、酷安、12306、顺丰、菜鸟、喜马拉雅、起点、爱奇艺、贴吧、Pixiv、Reddit 等" },
  { name: "机场流量面板", category: "启动页与面板", counts: "2 条（Panel 1 / JS 1）", zeroJs: false, summary: "最多同时监控 6 家订阅流量与重置倒计时" },
  { name: "DNS 缓存清理面板", category: "启动页与面板", counts: "2 条（Panel 1 / JS 1）", zeroJs: false, summary: "首页卡片一键刷新 Surge DNS 缓存" }
];

const LOON_PLUGINS_BASE = [
  { name: "全能节点深度体检 Pro", file: "NodeAudit.lpx", path: "Loon/Plugins/NodeAudit.lpx", brandIcon: "assets/icons/bancroft-node-audit.svg", category: "核心效率", summary: "直连 Loon/Scripts/node-audit.js，长按节点弹出深浅色 HTML 报告" },
  { name: "Sub-Store 官方直链版", file: "Sub-Store.lpx", path: "Loon/Plugins/Sub-Store.lpx", brandIcon: "assets/icons/bancroft-sub-store.svg", category: "核心效率", summary: "直连 Sub-Store release 分支，默认走 Proxy 策略" },
  { name: "效率工具箱", file: "NodeTools-Toolkit.lpx", path: "Loon/Plugins/NodeTools-Toolkit.lpx", brandIcon: "assets/icons/bancroft-toolkit.svg", category: "核心效率", summary: "WARP 面板 + Loon 插件仓库 + Safari 快捷搜索" },
  { name: "外链直跳与跳过代理检测", file: "DirectLink-AntiDetect.lpx", path: "Loon/Plugins/DirectLink-AntiDetect.lpx", brandIcon: "assets/icons/bancroft-direct-link.svg", category: "核心效率", summary: "常见外链中转页自动直跳 + 跳过代理检测" },
  { name: "Script-Hub", file: "script-hub.loon.plugin", externalUrl: "https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.loon.plugin", repo: "Script-Hub-Org/Script-Hub", icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Script.png", author: "Script-Hub-Org", category: "核心效率", zeroJs: false, counts: "官方活仓", summary: "跨端重写/规则转换工具（随上游自动更新）" },
  { name: "BoxJs", file: "boxjs.rewrite.loon.plugin", externalUrl: "https://raw.githubusercontent.com/chavyleung/scripts/master/box/rewrite/boxjs.rewrite.loon.plugin", repo: "chavyleung/scripts", icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Lab.png", author: "chavyleung", category: "核心效率", zeroJs: false, counts: "官方活仓", summary: "脚本数据与配置管理面板（随上游自动更新）" },
  { name: "YouTube 增强去广告", file: "YouTube-Enhance.lpx", path: "Loon/Plugins/YouTube-Enhance.lpx", brandIcon: "assets/icons/bancroft-youtube.svg", category: "影音短视频", summary: "去广告 + 字幕/歌词翻译 + 底部按钮显隐开关" },
  { name: "哔哩哔哩终极增强", keywords: "B站 bilibili", file: "Bilibili-Ultimate.lpx", path: "Loon/Plugins/Bilibili-Ultimate.lpx", brandIcon: "assets/icons/bancroft-bilibili.svg", category: "影音短视频", summary: "原生增强去广告 + 空降助手 + 77 条 PCDN 屏蔽" },
  { name: "网易云音乐去广告与精简", file: "NetEaseMusic-Pure.lpx", path: "Loon/Plugins/NetEaseMusic-Pure.lpx", brandIcon: "assets/icons/bancroft-netease.svg", category: "影音短视频", summary: "去开屏推广，提供 12 项栏目独立开关" },
  { name: "汽水音乐去广告", file: "SodaMusic-Pure.lpx", path: "Loon/Plugins/SodaMusic-Pure.lpx", brandIcon: "assets/icons/bancroft-soda.svg", category: "影音短视频", summary: "零 JS 拦截开屏、推荐流与商业化弹窗" },
  { name: "红果短剧去广告", file: "Hongguo-Pure.lpx", path: "Loon/Plugins/Hongguo-Pure.lpx", brandIcon: "assets/icons/bancroft-hongguo.svg", category: "影音短视频", summary: "零 JS 纯规则拦截短剧开屏与广告 SDK" },
  { name: "抖音瘦身去广告", file: "Douyin-Pure.lpx", path: "Loon/Plugins/Douyin-Pure.lpx", brandIcon: "assets/icons/bancroft-douyin.svg", category: "影音短视频", summary: "零 JS 精简抖音冗余推荐与推广入口" },
  { name: "微信全家桶净化", file: "WeChat-Pure.lpx", path: "Loon/Plugins/WeChat-Pure.lpx", brandIcon: "assets/icons/bancroft-wechat.svg", category: "社交社区", summary: "覆盖公众号、小程序与图片外链防盗链修复" },
  { name: "微博深度净化", file: "Weibo-Pure.lpx", path: "Loon/Plugins/Weibo-Pure.lpx", brandIcon: "assets/icons/bancroft-weibo.svg", category: "社交社区", summary: "适配主版与轻享版，支持隐藏顶栏推荐与投票卡片" },
  { name: "小红书深度净化", file: "Xiaohongshu-Pure.lpx", path: "Loon/Plugins/Xiaohongshu-Pure.lpx", brandIcon: "assets/icons/bancroft-xiaohongshu.svg", category: "社交社区", summary: "净化开屏与信息流，支持去水印保存" },
  { name: "贴吧 Lite", file: "Tieba.Lite.lpx", externalUrl: "https://raw.githubusercontent.com/nekosayax/TiebaLite/main/Tieba.Lite.lpx", date: "2026-12-29", icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Tieba.png", author: "nekosayax", category: "社交社区", zeroJs: false, counts: "官方活仓（默认关）", summary: "百度贴吧 Lite 版净化插件，按需启用" },
  { name: "京东去广告与历史比价", file: "JD-AllInOne.lpx", path: "Loon/Plugins/JD-AllInOne.lpx", brandIcon: "assets/icons/bancroft-jd.svg", category: "电商生活", summary: "去开屏推广与详情页辅助比价" },
  { name: "Hey 闲鱼净化 v10", file: "Xianyu-Pure.lpx", path: "Loon/Plugins/Xianyu-Pure.lpx", brandIcon: "assets/icons/bancroft-xianyu.svg", category: "电商生活", summary: "净化首页、消息页与信息流广告" },
  { name: "淘宝与拼多多净化", file: "Taobao-PDD-Pure.lpx", path: "Loon/Plugins/Taobao-PDD-Pure.lpx", brandIcon: "assets/icons/bancroft-taobao.svg", category: "电商生活", summary: "拦截开屏、弹窗与营销推广" },
  { name: "滴滴出行去广告", file: "DiDi-Pure.lpx", path: "Loon/Plugins/DiDi-Pure.lpx", brandIcon: "assets/icons/bancroft-didi.svg", category: "电商生活", summary: "零 JS 拦截打车开屏、弹窗与多余入口" },
  { name: "美团 App 去广告", file: "Meituan-Pure.lpx", path: "Loon/Plugins/Meituan-Pure.lpx", brandIcon: "assets/icons/bancroft-meituan.svg", category: "电商生活", summary: "纯 JQ 精简首页/搜索/我的页 + 差旅页净化" },
  { name: "地图出行与生活净化", file: "Maps-Travel-Life.lpx", path: "Loon/Plugins/Maps-Travel-Life.lpx", brandIcon: "assets/icons/bancroft-maps.svg", category: "分类合集", summary: "高德/出行与常用生活服务净化合集" },
  { name: "影音与直播净化合集", file: "Video-Audio-Pure.lpx", path: "Loon/Plugins/Video-Audio-Pure.lpx", brandIcon: "assets/icons/bancroft-video-audio.svg", category: "分类合集", summary: "长短视频、音乐与直播平台合集净化" },
  { name: "小说与漫画净化合集", file: "Reading-Comics-Pure.lpx", path: "Loon/Plugins/Reading-Comics-Pure.lpx", brandIcon: "assets/icons/bancroft-reading.svg", category: "分类合集", summary: "常见阅读与漫画应用去广告" },
  { name: "网盘社区与游戏净化合集", file: "Netdisk-Community-Games.lpx", path: "Loon/Plugins/Netdisk-Community-Games.lpx", brandIcon: "assets/icons/bancroft-netdisk.svg", category: "分类合集", summary: "零 JS 网盘、社区与游戏工具净化" },
  { name: "APP 启动页与常用应用去广告兜底", file: "AppSplash-AdBlock.lpx", path: "Loon/Plugins/AppSplash-AdBlock.lpx", brandIcon: "assets/icons/bancroft-appsplash.svg", category: "启动页兜底", summary: "垫底覆盖知乎、酷安、12306、顺丰、菜鸟、喜马拉雅、起点、爱奇艺、Reddit 等" }
];

const STASH_OVERRIDES = [
  {
    id: "stash-node-audit",
    name: "全能节点深度体检 Pro",
    fileName: "NodeAudit.stoverride",
    url: "https://raw.githubusercontent.com/Bancroft-Li/bancroft-modules/main/Stash/Overrides/NodeAudit.stoverride",
    repo: "Bancroft-Li/bancroft-modules",
    icon: "assets/icons/bancroft-node-audit.svg",
    category: "tools",
    requiresMitm: false,
    updatedAt: "2027-01-02",
    summary: "两阶段锁定出口 IP + 10 大风控库 + 20 项 DoH DNSBL + 23 项解锁 + 测速；Stash 5.1+ 首页磁贴动态着色 + http://purity.test/report（零 MITM）。"
  },
  {
    id: "stash-adblock-pure",
    name: "无冲突去广告与净化（零脚本版）",
    fileName: "AdBlock-Pure.stoverride",
    url: "https://raw.githubusercontent.com/Bancroft-Li/bancroft-modules/main/Stash/Overrides/AdBlock-Pure.stoverride",
    repo: "Bancroft-Li/bancroft-modules",
    icon: "assets/icons/bancroft-adblock.svg",
    category: "adblock",
    requiresMitm: true,
    updatedAt: "2027-01-02",
    summary: "零 JS 原生覆写：前置屏蔽 76 条 B 站 PCDN（保留弹幕）、高频广告 SDK/开屏接口拦截、微信图片外链防盗链修复与跳过代理检测。"
  },
  {
    id: "stash-net-opt",
    name: "网络与体验增强（QUIC 防断流 + 外链直跳）",
    fileName: "Network-Optimize.stoverride",
    url: "https://raw.githubusercontent.com/Bancroft-Li/bancroft-modules/main/Stash/Overrides/Network-Optimize.stoverride",
    repo: "Bancroft-Li/bancroft-modules",
    icon: "assets/icons/bancroft-direct-link.svg",
    category: "tools",
    requiresMitm: true,
    updatedAt: "2027-01-02",
    summary: "阻断 YouTube/Google UDP 443 QUIC 防弱网断流，追加 Tailscale 与运营商认证 fake-ip-filter，支持知乎/CSDN/掘金/简书/QQ/微博外链自动直跳。"
  }
];

const FAQS = [
  { q: "可以直接远程导入并自动更新吗？", a: "可以。本仓库已公开，客户端通过 jsDelivr 或 GitHub Raw 链接即可免认证导入；若你维护私有 Fork 或离线环境，可在「配置工坊」点击「载入本地文件」定制并导出。" },
  { q: "「配置工坊」会不会上传我的订阅链接或密钥？", a: "不会。所有占位符替换、随机密钥生成、Diff 计算与文件导出均在当前浏览器内存完成，不发送任何网络请求，关闭或刷新页面后输入立即清空。" },
  { q: "Surge 的 http://purity.test/report 打不开？", a: "确保启用 Surge/Modules/NodeAudit.sgmodule，先在「策略 → 节点体检」选定节点并点首页体检面板 ⟳ 运行一次，再用 http://（非 https://）访问。" },
  { q: "国内加速 (jsDelivr) 与 GitHub Raw 怎么选？", a: "中国大陆直连环境推荐国内加速（fastly.jsdelivr.net），海外或代理环境选 GitHub Raw（更新无 CDN 缓存延迟）。右上角切换后，导入链接、复制地址与插件图标都会同步切换。" },
  { q: "Stash 提示订阅格式错误？", a: "Stash/Stash.yaml 的 proxy-providers.subscription.url 必须填 YAML 格式订阅，不能填 Base64 混合订阅。" },
  { q: "Egern 怎么添加 Tailscale？", a: "Egern 2.22 正式版未公开 Tailscale YAML 字段，请在 App「工具 → 代理 → + → Tailscale」中添加；前置代理留空直连，切换接受入站后手动重启 VPN。" }
];

const clients = CLIENTS_BASE.map((c) => {
  const info = inspectFile(c.path);
  return {
    ...c,
    sizeKB: info.sizeKB,
    lines: info.lines,
    updatedAt: info.updatedAt,
    activePlaceholders: info.activePlaceholders
  };
});

const surgeModules = SURGE_MODULES_BASE.map((m) => {
  const info = inspectSurgeModule(m.path);
  return {
    ...m,
    version: info.version,
    author: info.author,
    sizeKB: info.sizeKB,
    lines: info.lines,
    updatedAt: info.updatedAt,
    requiresMitm: info.requiresMitm,
    directives: info.directives
  };
});

const ecosystemData = JSON.parse(fs.readFileSync(path.join(ROOT, ".github", "scripts", "ecosystem-catalog.json"), "utf8"));
const ecoDateByRepo = new Map(
  (ecosystemData.items || [])
    .filter((i) => i.repo && i.updatedAt)
    .map((i) => [i.repo.toLowerCase(), i.updatedAt])
);

const loonPlugins = LOON_PLUGINS_BASE.map((p) => {
  if (p.path) {
    const info = inspectLoonPlugin(p.path);
    return {
      ...p,
      icon: p.brandIcon || info.icon,
      upstreamIcon: info.icon,
      author: info.author,
      date: info.date,
      sizeKB: info.sizeKB,
      lines: info.lines,
      updatedAt: info.updatedAt,
      zeroJs: info.zeroJs,
      counts: info.liveCounts,
      isExternal: false
    };
  }
  const repoDate = p.repo ? ecoDateByRepo.get(p.repo.toLowerCase()) || "" : "";
  const dt = p.date || repoDate;
  return {
    ...p,
    date: dt,
    sizeKB: null,
    lines: null,
    updatedAt: dt,
    isExternal: true
  };
});

const bancroftIcons = JSON.parse(
  fs.readFileSync(path.join(ROOT, ".github", "scripts", "bancroft-icons-catalog.json"), "utf8")
);

const payload = {
  repo: {
    owner: REPO_OWNER,
    name: REPO_NAME,
    branch: REPO_BRANCH,
    updatedAt: getGitDate(""),
    githubUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}`,
    pagesUrl: REPO_PAGES_URL,
    issuesUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}/issues`,
    sources: {
      cdn: {
        id: "cdn",
        label: "国内加速 (jsDelivr)",
        shortLabel: "jsDelivr",
        baseUrl: `https://fastly.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@${REPO_BRANCH}/`
      },
      raw: {
        id: "raw",
        label: "GitHub Raw",
        shortLabel: "Raw",
        baseUrl: `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/`
      }
    }
  },
  tracks: TRACKS,
  clients,
  surgeModules,
  surgeBundleItems: SURGE_BUNDLE_ITEMS,
  loonPlugins,
  stashOverrides: STASH_OVERRIDES,
  bancroftIcons,
  faqs: FAQS,
  catalogManifest: JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "catalog", "manifest.json"), "utf8")),
  ecosystem: ecosystemData
};

const generated =
  "// Auto-generated by .github/scripts/build-hub-data.mjs — do not edit manually.\n" +
  "window.PROXY_HUB_DATA = " +
  JSON.stringify(payload, null, 2) +
  ";\n";

const cssHash = shortHash(fs.readFileSync(STYLES_FILE, "utf8"));
const qrHash = shortHash(fs.readFileSync(QR_FILE, "utf8"));
const dataHash = shortHash(generated);
const appHash = shortHash(fs.readFileSync(APP_FILE, "utf8"));

const currentIndex = fs.readFileSync(INDEX_FILE, "utf8");
const updatedIndex = currentIndex
  .replace(/href="styles\.css(?:\?v=[a-f0-9]+)?"/, `href="styles.css?v=${cssHash}"`)
  .replace(/src="qr\.js(?:\?v=[a-f0-9]+)?"/, `src="qr.js?v=${qrHash}"`)
  .replace(/src="data\.js(?:\?v=[a-f0-9]+)?"/, `src="data.js?v=${dataHash}"`)
  .replace(/src="app\.js(?:\?v=[a-f0-9]+)?"/, `src="app.js?v=${appHash}"`);

if (CHECK_MODE) {
  if (!fs.existsSync(OUT_FILE)) {
    console.error("[FAIL] docs/data.js does not exist.");
    process.exit(1);
  }
  const current = fs.readFileSync(OUT_FILE, "utf8");
  if (current !== generated) {
    console.error("[FAIL] docs/data.js is out of date. Run: node .github/scripts/build-hub-data.mjs");
    process.exit(1);
  }
  if (currentIndex !== updatedIndex) {
    console.error("[FAIL] docs/index.html asset cache-bust hashes are out of date. Run: node .github/scripts/build-hub-data.mjs");
    process.exit(1);
  }
  console.log("[PASS] docs/data.js and docs/index.html asset hashes are up to date.");
  process.exit(0);
}

fs.writeFileSync(OUT_FILE, generated, "utf8");
if (currentIndex !== updatedIndex) {
  fs.writeFileSync(INDEX_FILE, updatedIndex, "utf8");
}
const localIcons = loonPlugins.filter((p) => p.icon).length;
const zeroJsLoon = loonPlugins.filter((p) => p.zeroJs).length;
console.log(
  `[DONE] Generated docs/data.js (${clients.length} configs, ${surgeModules.length} Surge modules, ${SURGE_BUNDLE_ITEMS.length} bundle items, ${loonPlugins.length} Loon plugins [${localIcons} icons, ${zeroJsLoon} zero-JS]) & synced asset hashes (css=${cssHash}, qr=${qrHash}, data=${dataHash}, app=${appHash}).`
);
