/**
 * Clash for Apple · iOS / iPadOS 智能分流覆写
 * 修正版 v4.3（修复 Tailscale 内网节点与纯 Provider 订阅兼容）· 适配 Clash for Apple 1.0.21+（mihomo v1.19.35+）。
 * 仅检查覆写执行时可见的节点和内联 payload，不抓取远程订阅内容。
 * 建议使用最新正式版；后续版本如有语法变更，须重新核验。
 * 国内直连 · 国外智能选路 · AI / TikTok 按节点名称筛选地区，不验证真实出口。
 *
 * 主要用于 Clash for Apple（https://clash.md/）的 iOS 版（iPhone / iPad），
 * 在「节点来源合并后」作为 JavaScript 覆写运行，不是可直接导入的 YAML。
 * 节点主要来自 config.proxies，proxy-providers 分支为补充。其他客户端不保证兼容。
 *
 * 改动前必读：
 *   1. iOS / tvOS 不支持按进程分流，find-process-mode 强制 off。
 *   2. Apple 平台无效字段（redir-port / tproxy-port / routing-mark / interface-name）
 *      会被剔除；tun、listeners、本地端口等本地入口配置保留，是否生效由 App 与系统决定。
 *      控制器地址与 secret 不在脚本里设置，交给 App 管理。
 *   3. ipv6 与 dns.ipv6 是两件事：顶层 ipv6 控制 Clash 自身是否解析和使用 IPv6
 *      （不写默认 true）；dns.ipv6 控制是否向 App 返回 AAAA（不写默认 false）。隧道
 *      捕获 IPv6 同时需要顶层 ipv6: true、有效的 tun.inet6-address 与可用的系统 IPv6。
 *      本脚本默认 ipv6: true 但保留用户显式设置，dns.ipv6 由 OPT.dnsIPv6 控制；首屏一直转圈时先关它。
 *   4. iOS 内存有限：规则集优先 MRS，大型 classical YAML 可能触发 NE 内存上限。
 *   5. 内核 geosite 缺 geolocation-!cn 类别会让配置直接加载失败（GEOIP 不会）。
 *   6. 策略组解析前会跑 proxyGroupsDagSort 拓扑重排，前向引用不会加载失败；
 *      fallback 组在全部成员不可用时返回首位成员，不会落到末位 REJECT。
 *
 * 常规代理流量进入「🚀 默认代理」手选组，初始首项为「🌐 全球自动」（自动测速择优；关闭测速时落首个地区组）。
 * 未匹配规则的流量（MATCH）进入「🛡️ 兜底策略」手选组，初始首项跟随「🚀 默认代理」，可独立切 DIRECT（白名单模式）而不影响已分流服务。
 * 默认由脚本管理普通分流规则与 DNS；私有解析或自定义规则须在 OPT 中显式开启继承。
 *
 * 结构：OPT 开关 → 常量/工具 → build()（节点/策略组/DNS/规则）→ main() 入口。
 */

// ---------- 可选开关 ----------
const OPT = {
  repository: "kiki-rgb-00/kiki",
  personal: true,          // 地区智能排序 + Apple 直连优化
  providerRegionFilter: true, // Provider 用 use+filter 按地区切分；inline payload 会先做静态校验
  // ⚠️ 关掉后若订阅只有 http provider（无内联节点），地区组无从建立，
  //    AI / TikTok 等锁区组将只剩 REJECT（fail-closed，不泄漏，但也用不了）。
  // 记住手动选择的节点。锁区组（AI / TikTok）的成员里已不含 香港/俄罗斯，
  // 因此旧选择即使被恢复也只会落在安全成员上或回退到首项，不存在误走风险。
  storeSelected: true,
  logLevel: "warning",     // 仅在订阅未带 log-level 时生效（下面用的是 setDefault）；排查问题时可改 "info"
  // 地区组白名单：只建这些地区的自动组，[] = 按 REGION_DEFS 全建。
  // 名单外地区的节点归入 🌍 其他地区，仍可在 🖥️ 全部节点 手动选。
  keepRegions: ["HK", "TW", "JP", "SG", "US", "KR", "UK"],
  // true = 同类服务合并成少数组（同一份节点下实测 40→23 组）；
  // false = 每个服务独立成组，便于单独指定节点。
  compactGroups: false,
  // 是否向 App 返回 AAAA。官方默认 false；开启后节点若没有 IPv6，个别 App 首连会变慢。
  // 遇到「某些站点一直转圈」时，先试这个开关，再考虑关广告拦截。
  dnsIPv6: false,
  preserveUserDNS: false,
  // 是否强制给未声明指纹的 TLS 节点注入 client-fingerprint: "chrome"。默认关闭（保留原订阅设置），
  // 避免部分机场/中转服务端不兼容 uTLS 指纹导致 TLS 握手失败。
  forceClientFingerprint: false,
  // 广告拦截：AdvertisingLite 订阅集 + 内置 18 条广告域名硬拦。默认开启。
  blockAds: true,
  // 隐私追踪拦截（Privacy_Domain，约 4 万条）。误杀功能性域名（统计/推送 SDK）的概率最高，
  // 出现「App 内功能转圈」时优先关掉它。
  blockTrackers: false,
  // 国产 App 内广告拦截（ACL4SSR BanProgramAD）。同样可能误杀功能接口，默认关闭。
  blockProgramAds: false,
  // TLS/HTTP SNI 嗅探：App 用「IP 直连 + SNI」时，靠它才能按域名正确分流。
  // 只读取 SNI 用于匹配，不改写目标（override-destination: false），默认开启。
  sniffer: true,
  // 「国外域名显式走代理」规则（GEOSITE,geolocation-!cn）。默认关闭：
  // 国外域名由 MATCH 兜底，且国外 DNS 走境外 DoH，不会被污染后误直连。
  // ⚠️ 内核 geosite 缺该类别会让配置直接加载失败（GEOIP 不会），报错就改回 false。
  geoForeign: false,
  // 直连优先的服务组（组内仍保留代理，可随时切）；清空数组则全部走代理。
  // iCloud / Outlook / OneDrive 仅 compactGroups:false 时存在，compact 下自动失效。
  directFirst: ["🍏 苹果服务", "☁️ iCloud", "Ⓜ️ 微软服务", "📧 Outlook", "☁️ OneDrive"],
  // rule-provider 下载镜像前缀；"" = 直连 GitHub。
  // ⚠️ ghproxy.net 会掐 Go 客户端 TLS 指纹（规则集全部 EOF），
  // jsdelivr 对 ACL4SSR 的 .mrs 返回 403，两者都不可用。
  // Clash Core downloads providers with Go networking; the configured mirror can fail TLS EOF on iOS.
  // Use GitHub Raw directly by default; users may set a verified mirror explicitly.
  ruleMirror: "",
  // rule-provider 下载所走的策略组（仅在 ruleMirror 为空时生效；留空 "" = DIRECT 直连）。
  // 自动模式避免空配置或仅有远程节点集时依赖尚未就绪的代理。
  // 如直连 GitHub Raw 不稳定，可显式指定可独立连通的出站，或配置已验证的镜像。
  ruleProxy: null, // null = 有独立顶层代理时走默认代理，否则让 App 按直连准备；"" = 不指定出口

  // ---------- 补强开关 ----------
  // 可选：为引用旧名称的订阅保留「🚀 节点选择」兼容入口。
  // gateFirst 只控制这个旧入口；「🚀 默认代理」始终排在「🖥️ 全部节点」之后。
  gateFirst: false,
  keepGate: false,
  // DNS 二次兜底。⚠️ fallback-filter.geoip-code 语义与直觉相反：它是为
  // 「国内 DNS + 境外 fallback」设计的，本脚本 nameserver 已是境外 DoH，
  // 开启只会让每个境外域名多一次解析（多花 RTT），故默认关闭。
  // 开启时只用 ipcidr 过滤（240/4、127/8、0.0.0.0），不改变正常解析结果。
  dnsFallback: false,
  // NTP（UDP 123）直连。走代理的时间同步不会成功；系统时间一漂，全站证书报错。
  ntpDirect: true,
  // Telegram 保留域名和 CIDR 规则。ASN 补充规则需本地 ASN.mmdb，
  // 默认关闭，避免 iOS 冷启动下载不到该数据库时整份配置无法加载。
  telegramAsn: false,
  // 连通性探测域名直连（captive portal / 网络检测）。走代理会拖慢，
  // 个别情况下还会让系统误判「已断网」。
  captiveDirect: true,
  // 关闭后脚本生成的组均为手选，不改变订阅 Provider 自带的健康检查。
  autoTest: true,
  healthCheckUrl: "https://www.gstatic.com/generate_204",
  healthCheckInterval: 600,   // 秒；移动端不宜过密
  healthCheckTolerance: 50,   // 毫秒
  healthCheckTimeout: 5000,   // 毫秒
  healthCheckLazy: true,      // 未使用的组按需检查，省电
  // 严格解锁组用「安全地区跨区故障转移」。⚠️ 内核 fallback 在全部成员不可用时
  // 返回首位成员（不会落到末位 REJECT）；首位自身无节点时才在其内部退化为 REJECT。
  unlockSafeFallback: true,
  // 共享的 Cloudflare Turnstile / LiveKit 域名默认跟随普通代理，可手选与 AI 相同的地区。
  sharedSafeGroup: true,
  // Apple Push：false = DIRECT 优先；true = 代理优先。直连失败时须手选代理。
  applePushProxyFirst: false,
  // 过滤订阅中常见的「剩余流量/套餐到期/官网提示」等非真实代理假节点，
  // 避免污染 🌐 全球自动 与 🌍 其他地区 的 url-test 测速。
  filterInfoNodes: true,
  // 启动自检：悬空策略组/规则集、空组、成员引用、严格解锁组误含 HK/RU。
  // 只告警、不改写配置。
  selfCheck: true,
  // 是否沿用订阅自带策略组。false = 只用本脚本的组，指向订阅组的规则一并丢弃
  // （避免悬空引用）；true = 保留未同名的订阅组。
  preserveUserGroups: false,
  // 若要沿用订阅普通规则及其策略组，同时打开 preserveUserGroups；全模式规则另行校验。
  preserveUserRules: false,

  // ---------- Tailscale 内网选项 ----------
  // ⚠️ 节点名固定为 TAILNET_NODE("Tailnet")，勿改名，否则 iOS 会换 state-dir 导致已登录身份失效。
  tailscaleHostname: "clash-iphone", // Tailscale 后台显示的设备名
  tailscaleAuthKey: "",              // 可选：已有网页登录身份留空即可；重装/免手登可填 tskey-auth-...
  tailscaleControlURL: "",           // 可选：自建 Headscale 控制端地址；官方 Tailscale 留空
  // Tailscale 控制面与 DERP 是否走「🚀 默认代理」出站：
  //   false（默认）= 节点底层直连，优先 P2P 打洞且不消耗机场流量；
  //   true = 经「🚀 默认代理」出站，国内直连控制面超时或频繁掉线时开启（会消耗机场流量）。
  tailscaleDialerProxy: false,
  // 是否接收 Tailnet 发布的子网路由（如访问家里路由器后的 192.168.x.x）；开启后配合下方 tailscaleSubnets 使用。
  tailscaleAcceptRoutes: false,
  // 通过 Tailscale 访问的远端局域网网段，如 ["192.168.50.0/24"]（勿与手机当前 Wi-Fi 网段冲突）。
  tailscaleSubnets: [],
  // 可选：指定 Tailnet 出口节点（机器名 / 100.x / MagicDNS 全名），留空则仅访问内网。
  tailscaleExitNode: "",
  tailscaleExitNodeAllowLan: true    // 仅在配置 tailscaleExitNode 时生效
};

// 规则集 URL：统一经 OPT.ruleMirror 加速（空字符串 = 直连 GitHub）
const R = (url) => (OPT.ruleMirror ? OPT.ruleMirror + url : url);
const repoRoot = repository => "https://raw.githubusercontent.com/" + repository + "/refs/heads/main/";
const REPO_RAW = path => R(repoRoot(OPT.repository) + path);
const META_GEOSITE = (name) => R("https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/" + name + ".mrs");
const REPO_CDN = (p) => "https://fastly.jsdelivr.net/gh/" + OPT.repository + "@main/" + p;
const QURE = (n) => "https://fastly.jsdelivr.net/gh/Koolson/Qure/IconSet/Color/" + n + ".png";
const FLAG = (cc) => "https://flagcdn.com/w160/" + cc + ".png";

// ---------- 地区定义（source 同时用于 JS 预筛与 Mihomo 组内 provider filter） ----------
//   C(code) 允许 US / US01 / US-01 / US_01 / [US] / xxUSxx ... 前后缀任意组合
// 构造原则（不使用 i 标志，让 JS 预筛和 Clash(regexp2) 尽可能一致，避免 "my-node" 被误判为 MY）：
//   1) 2 字母代码：接受「大写形式」（US / US-01 / [US] / 结尾）或「小写但后接数字」（us01 / hk-01）。
//      小写英文词（my- / in- / no- ...）不会命中，宁可漏判也不误判。
//   2) 英文别名：逐字符生成大小写类（ci），CJK 与 emoji 原样保留。
const SEP = "[ _-]*";
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ci = (s) => Array.from(s).map(ch => {
  const l = ch.toLowerCase(), u = ch.toUpperCase();
  return (l !== u) ? "[" + l + u + "]" : escRe(ch);
}).join("");
// 英文别名也必须按 token 匹配：避免 USA 命中 Nusantara，Rome 命中 chrome 等。
const bci = (s) => {
  const tail = /[A-Za-z0-9]$/.test(s) ? "(?=$|[^A-Za-z0-9])" : "(?=$|[^A-Za-z]|\\d)";
  return "(?:^|[^A-Za-z0-9])" + ci(s) + tail;
};
// 多词地名允许直接接节点编号（Hong Kong01），仍拒绝 Hong Konger 等英文子串。
const bal = (...words) => "(?:^|[^A-Za-z0-9])" + words.map(ci).join(SEP) + "(?![A-Za-z])";

// NO / IT / IN 与英文常用词同形：节点名里 "No.1"、"IT 01"、"IN 01" 比国家缩写常见得多。
// 照旧用「大写独立成词」判定时，"IT 01 德国" 会同时命中 意大利 + 德国，被当成多地区节点
// 踢出地区组（掉进 🌍 其他地区），"NO.01 日本" 同理。因此这三个码只认「大写 + 数字/
// 连字符/下划线/右括号」的写法（IT-01、IN01、[IT] 01），空格分隔和「.数字」一律不认。
// 漏判的代价只是该节点留在 🌍 其他地区，仍可手动选择，不会再误伤同名的真实节点。
const WORD_LIKE_CODES = new Set(["NO", "IT", "IN"]);
const CODE = (code) => {
  const wordLike = WORD_LIKE_CODES.has(code);
  // 词形码后面允许的只有数字、结尾，或非字母数字且非空格/点的字符（- _ ] ) 等）。
  // 把点号一起排掉，"NO.1" / "NO.01" / "NO. 01" 三种写法都不会再被读成挪威。
  const upper = code + (wordLike
    ? "(?=\\d|$|[^A-Za-z0-9 .])"
    : "(?=\\d|$|[^A-Za-z0-9])");
  // 小写写法（us01 / hk-01）同样只对非词形码开放，避免 "in-01" 被读成印度。
  const lower = wordLike ? "" : "|" + code.toLowerCase() + "(?=[ _-]?\\d)";
  return "(?:^|[^A-Za-z0-9])(?:" + upper + lower + ")";
};

// 常见机场提示类假节点正则（同时用于 JS 过滤与 Provider exclude-filter）。
// 取舍原则：宁可多删（把可疑名字当占位），也不能让占位节点混进 url-test 拖慢整个组；
// 但真实节点的名字必须放过 ——「到期日本 BGP」「总计专线-香港」「TG频道-日本01」都不能误伤。
// 因此：能独立成词的用裸词（剩余 / 重置 / 拉取 / 过期），
// 会和真实节点撞车的必须收窄（到期[:：]、总计[:：]、群组[:：]、
// 到期日+数字、更新只能是「更新订阅 / 更新于 / 更新：」）。
// 代价是名字里真含「剩余/重置」这类词的节点会被一并删掉 —— 现实中不存在这种命名，
// 取舍偏向「宁可多删，也不让占位节点进 url-test 拖慢整个组」。
const INFO_NODE_SOURCE = [
  // 流量 / 有效期 / 重置
  "剩余", "流量[:：]", "有效期", "重置", "过期", "已到期",
  // 到期：裸「到期」会误伤「到期日本 BGP」，只认带冒号或带后缀的写法。
  // 「到期日」用前瞻要求后面确实跟着数字（「到期日 2027-04-25」），
  // 这样「到期日 BGP」「到期日本 BGP」都不会命中。
  "到期[:：]", "到期时间", "到期日(?=[\\s:：]*\\d)",
  // 官网 / 客服 / 群 / 更新
  // 「TG群」加反向断言排除「TG群组-美国01」这类名字；「群组」只认带冒号的写法。
  "官网地址", "官方网址", "最新网址", "发布页", "售后群", "TG群(?!组)", "电报群", "群组[:：]",
  // 「更新」不裸用：否则「日本-更新版-01」「新加坡-更新节点」会被误删。
  // 只认占位节点的固定写法：更新订阅 / 更新于 / 更新： / 更新 + 空格 + URL 或日期。
  "客服", "更新(?:订阅|于|[:：]|\\s+(?:https?[:：/]|\\d))", "拉取", "永久地址", "备用地址", "防失联", "续费", "请勿",
  // 不用裸词「不优化」：部分机场把普通路由线路命名为「日本-直连不优化」，
  // 那是真实节点而不是公告。公告类文案已由上面的「剩余 / 官网 / 客服 / 请勿 / 续费」覆盖。
  // 冒号或空白都算分隔：机场占位节点的两种常见写法是「官网：https://x」和「官网 https://x」，
  // 只认冒号会漏掉后者。要求必须有分隔符，才不会误伤「官网专线-日本01」这类真实节点。
  "(?:官网|网址)(?:[:：]|\\s)",
  // 不带后缀的裸写法：「剩余：84.66GB / 总计：100GB」；同理由，必须带冒号
  "总计[:：]",
  ci("Traffic") + "[ _-]?(?:" + ci("Left") + "|" + ci("Reset") + "|" + ci("Used") + "|[:：])",
  ci("Expire") + "(?:" + ci("d") + "|[ _-]?" + ci("Date") + "|[ _-]?" + ci("Time") + "|[:：])",
  ci("Total") + "[:：]",
  ci("Reset") + "[:：]",
  ci("Update") + "(?:[:：]|\\s)",
  ci("Website") + "(?:[:：]|\\s)",
  // 裸结尾「香港官网」与「香港频道 @abc」是公告占位；收窄写法放过
  // 「官网专线」「香港频道专线01」这类真实节点。
  "(?:官网|官網)$", "(?:官网|官網)公告", "频道\\s*[@：:]", "頻道\\s*[@：:]",
  // 裸「公告」只认结尾（可带数字后缀）：「香港公告」「香港公告01」是占位，
  // 「香港公告专线01」这类把公告当命名一部分的真实节点放过。
  "公告\\s*\\d*$"
].join("|");
const INFO_NODE_REGEX = new RegExp(INFO_NODE_SOURCE);

const REGION_DEFS = [
  { key: "US", name: "🇺🇸 美国", cc: "us", unlock: true,
    source: [CODE("US"), bci("USA"), bci("U.S."), bal("United", "States"),
      bal("Los", "Angeles"), bal("San", "Jose"), bal("New", "York"), bci("Seattle"), bci("Dallas"), bci("Chicago"), bci("Silicon"),
      bci("Texas"), bci("Hawaii"), bci("Nevada"), bci("Arizona"), bci("Colorado"), bci("Ohio"), bci("Houston"), bci("Miami"), bci("Denver"), bci("Atlanta"), bci("Boston"),
      "美国", "美國", "波特兰", "俄勒冈", "凤凰城", "费利蒙", "拉斯维加斯", "圣克拉拉", "芝加哥", "纽约", "紐約", "洛杉矶", "洛杉磯", "硅谷", "西雅图", "西雅圖", "圣何塞", "聖何塞", "达拉斯", "達拉斯", "德克萨斯", "德克薩斯", "夏威夷", "内华达", "內華達", "亚利桑那", "亞利桑那", "科罗拉多", "科羅拉多", "俄亥俄", "休斯顿", "休斯頓", "迈阿密", "邁阿密", "丹佛", "亚特兰大", "亞特蘭大", "波士顿", "波士頓", "🇺🇸"].join("|") },
  { key: "SG", name: "🇸🇬 新加坡", cc: "sg", unlock: true,
    source: [CODE("SG"), bci("Singapore"), "新加坡", "狮城", "獅城", "坡县", "🇸🇬"].join("|") },
  { key: "JP", name: "🇯🇵 日本", cc: "jp", unlock: true,
    source: [CODE("JP"), bci("Japan"), bci("Tokyo"), bci("Osaka"), bci("Yokohama"), bci("Kawasaki"), bci("Nagoya"), bci("Fukuoka"), bci("Sapporo"), bci("Kyoto"),
      "日本", "川日", "东京", "東京", "大阪", "横滨", "橫濱", "泉日", "埼玉", "沪日", "深日", "川崎", "名古屋", "福冈", "福岡", "札幌", "京都", "🇯🇵"].join("|") },
  { key: "TW", name: "🇹🇼 台湾", cc: "tw", unlock: true,
    source: [CODE("TW"), bci("Taiwan"), bci("Taipei"), bci("Taibei"), bci("Tainan"), bci("Taoyuan"), bci("Hsinchu"), "台湾", "臺灣", "台北", "台中", "高雄", "新北", "台南", "桃园", "桃園", "新竹", "🇹🇼"].join("|") },
  { key: "HK", name: "🇭🇰 香港", cc: "hk", unlock: false,
    source: [CODE("HK"), bal("Hong", "Kong"), "香港", "🇭🇰"].join("|") },
  { key: "MO", name: "🇲🇴 澳门", cc: "mo", unlock: false,
    source: [CODE("MO"), bci("Macau"), bci("Macao"), "澳门", "澳門", "🇲🇴"].join("|") },
  { key: "KR", name: "🇰🇷 韩国", cc: "kr", unlock: true,
    source: [CODE("KR"), bci("Korea"), bal("South", "Korea"), bci("Seoul"), bci("Busan"), bci("Incheon"), bci("Daegu"),
      "韩国", "韓國", "首尔", "首爾", "釜山", "春川", "仁川", "大邱", "🇰🇷"].join("|") },
  { key: "UK", name: "🇬🇧 英国", cc: "gb", unlock: true,
    source: [CODE("UK"), CODE("GB"), bal("United", "Kingdom"), bci("Britain"), bci("England"), bci("London"),
      "英国", "英國", "伦敦", "倫敦", "英格兰", "🇬🇧"].join("|") },
  { key: "DE", name: "🇩🇪 德国", cc: "de", unlock: true,
    source: [CODE("DE"), bci("Germany"), bci("Deutschland"), bci("Frankfurt"), "德国", "德國", "法兰克福", "法蘭克福", "🇩🇪"].join("|") },
  { key: "FR", name: "🇫🇷 法国", cc: "fr", unlock: true,
    source: [CODE("FR"), bci("France"), bci("Paris"), "法国", "法國", "巴黎", "🇫🇷"].join("|") },
  { key: "CA", name: "🇨🇦 加拿大", cc: "ca", unlock: true,
    source: [CODE("CA"), bci("Canada"), bci("Toronto"), bci("Vancouver"), "加拿大", "多伦多", "多倫多", "温哥华", "溫哥華", "🇨🇦"].join("|") },
  { key: "AU", name: "🇦🇺 澳大利亚", cc: "au", unlock: true,
    source: [CODE("AU"), bci("Australia"), bci("Sydney"), bci("Melbourne"), "澳大利亚", "澳大利亞", "澳洲", "悉尼", "墨尔本", "墨爾本", "🇦🇺"].join("|") },
  { key: "MY", name: "🇲🇾 马来西亚", cc: "my", unlock: true,
    source: [CODE("MY"), bci("Malaysia"), bal("Kuala", "Lumpur"), "马来西亚", "馬來西亞", "吉隆坡", "🇲🇾"].join("|") },
  { key: "IN", name: "🇮🇳 印度", cc: "in", unlock: true,
    source: [CODE("IN"), bci("India"), bci("Mumbai"), bal("New", "Delhi"), "印度", "孟买", "孟買", "新德里", "🇮🇳"].join("|") },
  { key: "NL", name: "🇳🇱 荷兰", cc: "nl", unlock: true,
    source: [CODE("NL"), bci("Netherlands"), bci("Dutch"), bci("Amsterdam"), "荷兰", "荷蘭", "阿姆斯特丹", "🇳🇱"].join("|") },
  { key: "IT", name: "🇮🇹 意大利", cc: "it", unlock: true,
    source: [CODE("IT"), bci("Italy"), bci("Italian"), bci("Milan"), bci("Rome"), "意大利", "義大利", "米兰", "米蘭", "罗马", "羅馬", "🇮🇹"].join("|") },
  { key: "ES", name: "🇪🇸 西班牙", cc: "es", unlock: true,
    source: [CODE("ES"), bci("Spain"), bci("Spanish"), bci("Madrid"), "西班牙", "马德里", "馬德里", "🇪🇸"].join("|") },
  { key: "FI", name: "🇫🇮 芬兰", cc: "fi", unlock: true,
    source: [CODE("FI"), bci("Finland"), bci("Finnish"), bci("Helsinki"), "芬兰", "芬蘭", "赫尔辛基", "赫爾辛基", "🇫🇮"].join("|") },
  { key: "NO", name: "🇳🇴 挪威", cc: "no", unlock: true,
    source: [CODE("NO"), bci("Norway"), bci("Norwegian"), bci("Oslo"), "挪威", "奥斯陆", "奧斯陸", "🇳🇴"].join("|") },
  { key: "SE", name: "🇸🇪 瑞典", cc: "se", unlock: true,
    source: [CODE("SE"), bci("Sweden"), bci("Swedish"), bci("Stockholm"), "瑞典", "斯德哥尔摩", "斯德哥爾摩", "🇸🇪"].join("|") },
  { key: "CH", name: "🇨🇭 瑞士", cc: "ch", unlock: true,
    source: [CODE("CH"), bci("Switzerland"), bci("Swiss"), bci("Zurich"), bci("Geneva"), "瑞士", "苏黎世", "蘇黎世", "日内瓦", "日內瓦", "🇨🇭"].join("|") },
  { key: "PL", name: "🇵🇱 波兰", cc: "pl", unlock: true,
    source: [CODE("PL"), bci("Poland"), bci("Polish"), bci("Warsaw"), "波兰", "波蘭", "华沙", "華沙", "🇵🇱"].join("|") },
  { key: "PH", name: "🇵🇭 菲律宾", cc: "ph", unlock: true,
    source: [CODE("PH"), bci("Philippines"), bci("Filipino"), bci("Manila"), "菲律宾", "菲律賓", "马尼拉", "馬尼拉", "🇵🇭"].join("|") },
  { key: "VN", name: "🇻🇳 越南", cc: "vn", unlock: true,
    source: [CODE("VN"), bci("Vietnam"), bci("Vietnamese"), bci("Hanoi"), "越南", "河内", "河內", "胡志明", "🇻🇳"].join("|") },
  { key: "RU", name: "🇷🇺 俄罗斯", cc: "ru", unlock: false,
    source: [CODE("RU"), bci("Russia"), bal("Russian", "Federation"), bci("Moscow"), "俄罗斯", "俄羅斯", "莫斯科", "伯力", "🇷🇺"].join("|") }
];

// 无 flags：全部大小写差异已在 pattern 内显式表达
REGION_DEFS.forEach(r => { r.regex = new RegExp(r.source); });

// ---------- 自动组排除（地区 url-test / 🌐 全球自动 / 🌍 其他地区；🖥️ 全部节点保留） ----------
// 朝鲜：KR 词表含裸 Korea，「North Korea」会误归韩国并进入锁区池，必须整组排除。
// KP 用 CODE 词形边界，避免误伤名字里含 KP 子串的普通节点（如「SKP01」）。
const NORTH_KOREA_SOURCE = [bal("North", "Korea"), CODE("KP"), bci("Pyongyang"), bci("DPRK"),
  "朝鲜", "朝鮮", "平壤", "🇰🇵"].join("|");
// 高倍率（>3 倍）/ 游戏 / 校园：与 Surge/Stash 口径一致。2.5x、Max3.5、3.0x 保留，
// 3.5x、13.5x、3.50x、4.0x、X3.5、3.5X 排除；大小写 x/X/×/倍 都认。
const HIGH_MULTIPLIER = "(?:[4-9](?:\\.[0-9]+)?|[1-9][0-9]+(?:\\.[0-9]+)?|3\\.[0-9]*[1-9]0*)";
const AUTO_EXCLUDE_SOURCE = [
  "游戏", "遊戲", "🎮", "高倍率", "校园", "校園",
  // 前置 x 必须起一个新字段，不能借用 1x 的 x 或把 4K 当数字倍率。
  "(?:^|[^A-Za-z0-9.])[x×X]\\s*" + HIGH_MULTIPLIER + "(?![A-Za-z0-9.])",
  // 空格分开的后置 x 后不能再接数字（US-10 x1 / US-10 x 1 的倍率从 x 开始）。
  "(?:^|[^0-9.])" + HIGH_MULTIPLIER + "(?:[x×X](?![A-Za-z0-9])|\\s+[x×X](?![A-Za-z-]|\\s*[0-9])|\\s*倍)"
].join("|");
// 国内节点：含国内地名/回国/CN 且无境外地区或中转标记才算国内。
// 「上海香港01」「中国移动香港01」「CN-HK01」「广东专线01」带境外/专线标记，保留；
// 「上海01」「回国01」「CN2-01」（纯 CN2 无地区词）退出全球自动与其他地区。
const DOMESTIC_SOURCE = (() => {
  const terms = ["回国", "回國", "国内", "國內", "中国", "中國", "大陆", "大陸", "内地", "內地",
    "广东", "廣東", "江苏", "江蘇", "浙江", "四川", "河北", "河南", "山东", "山東", "湖北", "湖南",
    "安徽", "福建", "江西", "辽宁", "遼寧", "吉林", "黑龙江", "黑龍江", "陕西", "陝西", "山西",
    "云南", "雲南", "贵州", "貴州", "广西", "廣西", "内蒙古", "內蒙古", "新疆", "西藏", "宁夏", "寧夏",
    "青海", "甘肃", "甘肅", "海南", "上海", "北京", "广州", "廣州", "深圳", "成都", "杭州", "南京",
    "武汉", "武漢", "西安", "重庆", "重慶", "天津", "苏州", "蘇州", "长沙", "長沙", "郑州", "鄭州",
    "青岛", "青島", "沈阳", "瀋陽", "大连", "大連", "厦门", "廈門", "昆明", "哈尔滨", "哈爾濱",
    "济南", "濟南", "合肥", "福州", "长春", "長春", "石家庄", "石家莊", "太原", "南昌", "贵阳", "貴陽",
    "南宁", "南寧", "兰州", "蘭州", "海口", "乌鲁木齐", "烏魯木齊", "呼和浩特", "银川", "銀川",
    "西宁", "西寧", "拉萨", "拉薩", "佛山", "东莞", "東莞", "宁波", "寧波", "无锡", "無錫", "珠海",
    "中山", "惠州", "汕头", "汕頭", "温州", "溫州", "嘉兴", "嘉興", "绍兴", "紹興", "金华", "金華",
    "台州", "泉州", "烟台", "煙台", "潍坊", "濰坊", "洛阳", "洛陽", "唐山", "保定", "徐州", "常州",
    "南通", "扬州", "揚州", "盐城", "鹽城", "淮安", "镇江", "鎮江", "泰州", "连云港", "連雲港",
    "芜湖", "蕪湖", "蚌埠", "马鞍山", "馬鞍山", "安庆", "安慶", "黄山", "黃山", "漳州", "莆田",
    "龙岩", "龍岩", "三明", "南平", "宁德", "寧德", "赣州", "贛州", "九江", "上饶", "上饒", "宜春",
    "吉安", "抚州", "撫州", "景德镇", "景德鎮", "萍乡", "萍鄉", "鹰潭", "鷹潭", "淄博", "枣庄", "棗莊",
    "东营", "東營", "济宁", "濟寧", "泰安", "威海", "日照", "临沂", "臨沂", "韩城", "韓城", "新乡", "新鄉",
    "开封", "開封", "新余", "余姚", "慈溪", "义乌", "義烏", "乐清", "樂清", "瑞安", "诸暨", "諸暨",
    "海宁", "海寧", "桐乡", "桐鄉", "江阴", "江陰", "昆山", "张家港", "張家港", "常熟", "太仓", "太倉",
    "宜兴", "宜興", "溧阳", "溧陽", "丹阳", "丹陽", "靖江", "如皋", "海门", "海門", "启东", "啟東",
    "东台", "東台", "高邮", "高郵", "仪征", "儀征", "句容", "扬中", "揚中", "兴化", "興化"];
  // 境外放行词直接复用 REGION_DEFS 全部地区词表（中英文国家/城市、两字母代码、旗帜），
  // 保证能进地区组的入口+落地节点（如「上海 Japan 01」「CN-USA-01」「深圳 hk01」「上海 🇯🇵 01」）
  // 不会被判国内而踢出全球自动 / 其他地区；同时把 bci/bal 的尾边界放宽为允许数字后缀，
  // 让「上海Tokyo01」「上海Japan01」也能放行，且不误伤 Romania/Parisian 或 NO.01/IT 01。
  const foreign = [
    ...REGION_DEFS.map(r => r.source.replace(/\(\?=\$\|\[\^A-Za-z0-9\]\)/g, "(?=$|[^A-Za-z])")),
    "专线", "專線", "中转", "中轉", "入口"
  ];
  return "^(?=.*(?:" + terms.join("|") + "|(?:^|[^A-Za-z])[Cc][Nn](?![A-Za-z])|" + bci("China") +
    "))(?!(?:.*(?:" + foreign.join("|") + ")))";
})();
const NORTH_KOREA_REGEX = new RegExp(NORTH_KOREA_SOURCE);
const AUTO_EXCLUDE_REGEX = new RegExp(AUTO_EXCLUDE_SOURCE);
const DOMESTIC_REGEX = new RegExp(DOMESTIC_SOURCE);
const isAutoExcludedNode = (name) => NORTH_KOREA_REGEX.test(name) || AUTO_EXCLUDE_REGEX.test(name);
const isDomesticNode = (name) => DOMESTIC_REGEX.test(name);

// ---------- 服务策略组定义 ----------
const SERVICE_DEFS = [
  { name: "📹 油管视频", icon: QURE("YouTube") },
  { name: "🎥 奈飞视频", icon: QURE("Netflix") },
  { name: "🏰 迪士尼+",  icon: QURE("Disney%2B") },
  { name: "🍿 Emby媒体", icon: QURE("Emby") },
  { name: "🎵 Spotify",  icon: QURE("Spotify") },
  { name: "📱 TikTok",   icon: QURE("TikTok") },
  { name: "🎮 Twitch",   icon: QURE("Twitch") },
  { name: "🤖 ChatGPT",  icon: REPO_CDN("Ti/ChatGPT.png") },
  { name: "✨ Gemini",   icon: "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/google-gemini.png" },
  { name: "🧠 Claude",   icon: "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/anthropic.png" },
  { name: "🚀 Grok",     icon: "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/grok.png" },
  { name: "🤖 Copilot",  icon: QURE("Microsoft") },
  { name: "Ⓜ️ 微软服务", icon: QURE("Microsoft") },
  { name: "☁️ OneDrive", icon: QURE("OneDrive") },
  { name: "📧 Outlook",  icon: REPO_CDN("Ti/Outlook.png") },
  { name: "🔍 谷歌服务", icon: REPO_CDN("Ti/Google.PNG") },
  { name: "🍏 苹果服务", icon: QURE("Apple_2") },
  { name: "☁️ iCloud",   icon: QURE("iCloud") },
  { name: "📦 亚马逊",   icon: QURE("Amazon") },
  { name: "👥 Meta服务", icon: REPO_CDN("Ti/Meta.png") },
  { name: "🐦 X (推特)", icon: QURE("X") },
  { name: "💬 WhatsApp", icon: REPO_CDN("Ti/WhatsApp.png") },
  { name: "✈️ 电报消息", icon: QURE("Telegram") },
  { name: "🐙 GitHub",   icon: QURE("GitHub") },
  { name: "🎨 Pixiv" },
  { name: "💼 领英",     icon: "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/linkedin.png" },
  { name: "🗂️ PikPak" },
  { name: "⚡ 网络测速", icon: QURE("Speedtest") }
];

// 控制组名称
const FALLBACK_MAIN = "🛡️ 兜底策略";
const GATE_NAME = "🚀 节点选择"; // 可选旧入口
const DEFAULT_PROXY = "🚀 默认代理";
const MANUAL_PROXY_POOL = "🧩 备用节点池";
const ALL_NODES = "🖥️ 全部节点";
const OTHER_REGIONS = "🌍 其他地区";
const HIDDEN_SAFE_REGIONS = "🛡️ 安全地区";
const APPLE_PUSH = "🍎 苹果推送";
const GLOBAL_AUTO = "🌐 全球自动";
const SAFE_UNLOCK = "🔐 解锁安全兜底";
const SHARED_SAFE = "🧩 验证与语音";
const APNS_FALLBACK = "📡 APNs 代理兜底";
const TAILNET_GROUP = "🏠 内网节点";
const TAILNET_NODE = "Tailnet";
const TLS_FP = "chrome";

// 严格锁区按名称排除香港、俄罗斯；名称不能证明出口所在地。
const STRICT_UNLOCK_GROUPS = new Set([
  "🤖 ChatGPT", "✨ Gemini", "🧠 Claude", "🚀 Grok", "🤖 Copilot", "📱 TikTok"
]);

// ---------- 策略组精简 ----------
// 旧组名 → 合并后的组名。规则里的目标组名与组定义都按这张表映射。
const COMPACT_ALIAS = {
  "🤖 ChatGPT": "🤖 AI 服务",
  "✨ Gemini": "🤖 AI 服务",
  "🧠 Claude": "🤖 AI 服务",
  "🚀 Grok": "🤖 AI 服务",
  "🤖 Copilot": "🤖 AI 服务",
  "🎥 奈飞视频": "🎬 流媒体",
  "🏰 迪士尼+": "🎬 流媒体",
  "🍿 Emby媒体": "🎬 流媒体",
  "🎮 Twitch": "🎬 流媒体",
  "🎵 Spotify": "🎬 流媒体",
  // ⚠️ 📱 TikTok 故意不并入 🎬 流媒体：流媒体的地区顺序含 🇭🇰 香港，
  //    并进去等于放弃「TikTok 永不误走香港」这条硬约束。它单独成组，走
  //    STRICT_UNLOCK_GROUPS 的严格锁区分支，成员只可能是 JP/SG/TW/KR/US/MY。
  "👥 Meta服务": "💬 社交媒体",
  "🐦 X (推特)": "💬 社交媒体",
  "💬 WhatsApp": "💬 社交媒体",
  "✈️ 电报消息": "💬 社交媒体",
  "☁️ OneDrive": "Ⓜ️ 微软服务",
  "📧 Outlook": "Ⓜ️ 微软服务",
  "☁️ iCloud": "🍏 苹果服务",
  "🎨 Pixiv": DEFAULT_PROXY,
  "💼 领英": DEFAULT_PROXY,
  // PikPak 与 Emby/Spotify 同类，都是「云端拉流」，并入流媒体组，
  // 避免再新增一个策略组把列表撑长。
  "🗂️ PikPak": "🎬 流媒体"
};
// compact 下仍单独成组、不并入任何合并组的服务
const COMPACT_STANDALONE = new Set(["📱 TikTok"]);
// 合并后的新组：order 决定成员地区顺序
const COMPACT_MERGED = [
  { name: "🤖 AI 服务",  icon: REPO_CDN("Ti/ChatGPT.png"), unlock: true,
    order: ["JP", "SG", "TW", "US", "KR", "UK"] },
  { name: "🎬 流媒体",   icon: QURE("Netflix"),
    order: ["SG", "JP", "TW", "HK", "US"] },
  { name: "💬 社交媒体", icon: QURE("Telegram"),
    order: ["SG", "JP", "TW", "HK", "US"] }
];

// 服务 → 地区优选顺序
const PREFERRED_ORDER = {
  [GATE_NAME]:    ["SG", "JP", "HK", "TW", "US"],
  "📹 油管视频":   ["JP", "SG", "TW", "HK", "MY", "US"],
  "🎥 奈飞视频":   ["SG", "JP", "TW", "HK", "US"],
  "🏰 迪士尼+":    ["SG", "JP", "TW", "HK", "US"],
  "🎵 Spotify":   ["MY", "IN", "JP", "SG", "US"],
  "📱 TikTok":    ["JP", "SG", "TW", "KR", "US", "MY"],
  "🎮 Twitch":    ["JP", "SG", "TW", "US", "HK"],
  "🤖 ChatGPT":   ["JP", "SG", "TW", "US", "KR", "UK"],
  "✨ Gemini":    ["JP", "SG", "TW", "US", "KR", "UK"],
  "🧠 Claude":    ["JP", "SG", "TW", "US", "KR", "UK"],
  "🚀 Grok":      ["JP", "SG", "TW", "US", "KR", "UK"],
  "🤖 Copilot":   ["JP", "SG", "TW", "US", "KR", "UK"],
  "🔍 谷歌服务":   ["JP", "SG", "TW", "HK", "US"],
  "🐙 GitHub":    ["JP", "SG", "HK", "US"],
  "🐦 X (推特)":   ["JP", "TW", "SG", "US"],
  "👥 Meta服务":   ["SG", "JP", "TW", "US"],
  "💬 WhatsApp":  ["SG", "JP", "HK", "US"],
  "✈️ 电报消息":   ["SG", "JP", "HK", "NL", "US"],
  "🎨 Pixiv":     ["JP", "SG", "TW"],
  "💼 领英":       ["SG", "US", "UK", "JP"],
  "🗂️ PikPak":    ["SG", "JP", "TW", "US", "HK"]
};

// ---------- 小工具 ----------
function uniq(arr) {
  const seen = new Set();
  const out = [];
  for (const x of arr) {
    if (x == null || seen.has(x)) continue;
    seen.add(x);
    out.push(x);
  }
  return out;
}

function setDefault(obj, key, value) {
  if (obj[key] === undefined || obj[key] === null) obj[key] = value;
}

// 仅迁移确定能被内核解析的旧 dns.hosts 条目；不修剪或覆盖原顶层 hosts。
function isHostsAddress(value) {
  const isV4 = v => /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(v) &&
    v.split(".").every(octet => Number(octet) <= 255);
  if (isV4(value)) return true;
  if (!value.includes(":")) return false;
  const zone = value.indexOf("%");
  if (zone >= 0) {
    if (!/^[^%\s]+$/.test(value.slice(zone + 1))) return false;
    value = value.slice(0, zone);
  }
  if (value.includes(".")) {
    const i = value.lastIndexOf(":");
    if (!isV4(value.slice(i + 1))) return false;
    value = value.slice(0, i + 1) + "0:0";
  }
  const groups = s => s === "" ? [] : s.split(":");
  const halves = value.split("::");
  const parts = halves.flatMap(groups);
  return parts.every(p => /^[0-9a-f]{1,4}$/i.test(p)) &&
    (halves.length === 1 ? parts.length === 8 : halves.length === 2 && parts.length < 8);
}

function normalizeLegacyHost(value) {
  if (!Array.isArray(value) && typeof value !== "string") return null;
  const items = Array.isArray(value) ? value : [value];
  if (!items.length || !items.every(s => typeof s === "string" && s.trim())) return null;
  const normalized = items.map(s => s.trim());
  if (normalized.length > 1) {
    return normalized.every(isHostsAddress) ? normalized : null;
  }
  const t = normalized[0];
  const domain = /^(?=.{1,253}\.?$)(?![\d.]+\.?$)(?:[\p{L}\p{N}_-]{1,63}\.)+[\p{L}\p{N}_-]{1,63}\.?$/u;
  if (t !== "lan" && !isHostsAddress(t) && !domain.test(t)) return null;
  return Array.isArray(value) ? normalized : t;
}

// tolerance 只属于 url-test：写进 fallback 组是无效字段（内核按结构体解码，直接忽略）。
function healthOptions(withTolerance) {
  const o = {
    url: OPT.healthCheckUrl,
    interval: OPT.healthCheckInterval,
    timeout: OPT.healthCheckTimeout,
    lazy: OPT.healthCheckLazy,
    "max-failed-times": 5
  };
  if (/generate_204(?:[?#]|$)/i.test(String(OPT.healthCheckUrl || ""))) {
    o["expected-status"] = 204;
  }
  if (withTolerance !== false) o.tolerance = OPT.healthCheckTolerance;
  return o;
}

// 兼容常规规则与 AND/OR/NOT 复合规则的目标策略组解析与标准化
const RULE_MODIFIERS = new Set(["no-resolve", "src"]);
const UNKNOWN_RULE_MODIFIERS = new Set(["no-track", "pre-matching"]);
const SPECIAL_RULE_PAYLOAD = new Set(["MATCH", "AND", "OR", "NOT", "SUB-RULE", "DOMAIN-REGEX", "PROCESS-NAME-REGEX", "PROCESS-PATH-REGEX"]);
let normalizedUnknownModifierCount = 0;

function splitRuleParts(rule) {
  return String(rule).split(",").map(x => x.trim());
}

function stripRuleModifiers(rule, targetResolver, track = false) {
  if (typeof rule !== "string") return rule;
  const s = String(rule).trim();
  if (!s) return "";
  const isRegex = /^[A-Z0-9-]*REGEX\s*,/i.test(s);
  const parts = isRegex
    ? s.split(",").map((x, index) => index === 0 ? x.trim() : x)
    : s.split(",").map(x => x.trim());
  const type = (parts[0] || "").toUpperCase();
  const isModifier = value => UNKNOWN_RULE_MODIFIERS.has(value) || RULE_MODIFIERS.has(value);
  const canResolve = value => typeof targetResolver === "function" && Boolean(targetResolver(value));
  if (type === "MATCH") {
    // Hako 的 MATCH 只有 target；兼容某些订阅附加的尾部 no-track/pre-matching。
    if (parts.length > 2 && canResolve(String(parts[1]).trim())) {
      for (let i = parts.length - 1; i >= 2; i--) {
        const value = String(parts[i]).trim().toLowerCase();
        if (!isModifier(value)) break;
        if (track && UNKNOWN_RULE_MODIFIERS.has(value)) normalizedUnknownModifierCount++;
        parts.splice(i, 1);
      }
    }
  } else if (SPECIAL_RULE_PAYLOAD.has(type)) {
    // Hako 把特殊规则的最后一段当作 target。只有当尾段是附加修饰符、
    // 且前一段已确认是有效 target 时才剥离，避免删掉名为 no-track/src 的真实组。
    let targetIndex = parts.length - 1;
    while (targetIndex > 1 && isModifier(String(parts[targetIndex]).trim().toLowerCase())) {
      const current = String(parts[targetIndex]).trim();
      if (canResolve(current)) break;
      const previous = String(parts[targetIndex - 1]).trim();
      if (canResolve(previous)) {
        targetIndex--;
        break;
      }
      targetIndex--;
    }
    if (targetIndex < parts.length - 1 && canResolve(String(parts[targetIndex]).trim())) {
      for (let i = targetIndex + 1; i < parts.length; i++) {
        if (track && UNKNOWN_RULE_MODIFIERS.has(String(parts[i]).trim().toLowerCase())) {
          normalizedUnknownModifierCount++;
        }
      }
      parts.length = targetIndex + 1;
    }
  } else {
    // 普通规则第三段固定为 target，后面的未知 option 不能改变 target。
    for (let i = parts.length - 1; i >= 3; i--) {
      const modifier = String(parts[i]).trim().toLowerCase();
      if (UNKNOWN_RULE_MODIFIERS.has(modifier)) {
        parts.splice(i, 1);
        if (track) normalizedUnknownModifierCount++;
      } else if (RULE_MODIFIERS.has(modifier)) {
        parts[i] = modifier;
      }
    }
  }
  return parts.join(",");
}

function validIPPrefix(value, requiredBits) {
  if (typeof value !== "string" || value.includes("%")) return false;
  const [address, prefix, ...extra] = value.split("/");
  const bits = address.includes(":") ? 128 : 32;
  if (extra.length || (requiredBits && requiredBits !== bits) || !isHostsAddress(address)) return false;
  if (prefix === undefined) return requiredBits !== undefined;
  return /^(0|[1-9]\d{0,2})$/.test(prefix) && Number(prefix) <= bits;
}

function validRulePorts(value) {
  if (typeof value !== "string") return false;
  const parts = value.trim().split("/");
  return parts.some(Boolean) && parts.length <= 28 && parts.every(part => {
    if (!part) return true; // Core skips empty `/` segments.
    const ends = part.split("-").map(endpoint => endpoint.replace(/^[ [\]]+|[ [\]]+$/g, ""));
    return ends.length <= 2 && ends.every(endpoint => /^\d+$/.test(endpoint) && Number(endpoint) <= 65535);
  });
}

const SUPPORTED_IN_TYPES = new Set([
  "HTTP", "HTTPS", "SOCKS", "SOCKS4", "SOCKS5", "SHADOWSOCKS", "SNELL", "VMESS", "VLESS",
  "REDIR", "TPROXY", "TROJAN", "TUNNEL", "TUN", "TUIC", "HYSTERIA2", "ANYTLS", "MIERU",
  "SUDOKU", "TRUSTTUNNEL", "SHADOWQUIC", "INNER"
]);

// regexp2 v1.12.0 使用 Go unicode.Categories、Scripts、Properties（Unicode 15.0）。
const CORE_UNICODE_NAMES = new Set("ASCII_Hex_Digit Adlam Ahom Anatolian_Hieroglyphs Arabic Armenian Avestan Balinese Bamum Bassa_Vah Batak Bengali Bhaiksuki Bidi_Control Bopomofo Brahmi Braille Buginese Buhid C Canadian_Aboriginal Carian Caucasian_Albanian Cc Cf Chakma Cham Cherokee Chorasmian Cn Co Common Coptic Cs Cuneiform Cypriot Cypro_Minoan Cyrillic Dash Deprecated Deseret Devanagari Diacritic Dives_Akuru Dogra Duployan Egyptian_Hieroglyphs Elbasan Elymaic Ethiopic Extender Georgian Glagolitic Gothic Grantha Greek Gujarati Gunjala_Gondi Gurmukhi Han Hangul Hanifi_Rohingya Hanunoo Hatran Hebrew Hex_Digit Hiragana Hyphen IDS_Binary_Operator IDS_Trinary_Operator Ideographic Imperial_Aramaic Inherited Inscriptional_Pahlavi Inscriptional_Parthian Javanese Join_Control Kaithi Kannada Katakana Kawi Kayah_Li Kharoshthi Khitan_Small_Script Khmer Khojki Khudawadi L LC Lao Latin Lepcha Limbu Linear_A Linear_B Lisu Ll Lm Lo Logical_Order_Exception Lt Lu Lycian Lydian M Mahajani Makasar Malayalam Mandaic Manichaean Marchen Masaram_Gondi Mc Me Medefaidrin Meetei_Mayek Mende_Kikakui Meroitic_Cursive Meroitic_Hieroglyphs Miao Mn Modi Mongolian Mro Multani Myanmar N Nabataean Nag_Mundari Nandinagari Nd New_Tai_Lue Newa Nko Nl No Noncharacter_Code_Point Nushu Nyiakeng_Puachue_Hmong Ogham Ol_Chiki Old_Hungarian Old_Italic Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic Old_Uyghur Oriya Osage Osmanya Other_Alphabetic Other_Default_Ignorable_Code_Point Other_Grapheme_Extend Other_ID_Continue Other_ID_Start Other_Lowercase Other_Math Other_Uppercase P Pahawh_Hmong Palmyrene Pattern_Syntax Pattern_White_Space Pau_Cin_Hau Pc Pd Pe Pf Phags_Pa Phoenician Pi Po Prepended_Concatenation_Mark Ps Psalter_Pahlavi Quotation_Mark Radical Regional_Indicator Rejang Runic S STerm Samaritan Saurashtra Sc Sentence_Terminal Sharada Shavian Siddham SignWriting Sinhala Sk Sm So Soft_Dotted Sogdian Sora_Sompeng Soyombo Sundanese Syloti_Nagri Syriac Tagalog Tagbanwa Tai_Le Tai_Tham Tai_Viet Takri Tamil Tangsa Tangut Telugu Terminal_Punctuation Thaana Thai Tibetan Tifinagh Tirhuta Toto Ugaritic Unified_Ideograph Vai Variation_Selector Vithkuqi Wancho Warang_Citi White_Space Yezidi Yi Z Zanabazar_Square Zl Zp Zs".split(" "));
// 只转换供 JS 语法预检的副本，输出仍保留原始 regexp2 表达式。
function regexCheckCopy(text) {
  if (!text.includes("(?#") && !text.includes("(?'") && !text.includes("\\k'")) return text;
  let out = "", classStart = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (classStart < 0 && text.startsWith("(?#", i)) {
      const end = text.indexOf(")", i + 3);
      if (end < 0) return null;
      i = end;
      continue;
    }
    if (classStart < 0 && (text.startsWith("(?'", i) || text.startsWith("\\k'", i))) {
      const end = text.indexOf("'", i + 3);
      if (end < 0) return null;
      out += text.slice(i, i + 2) + "<" + text.slice(i + 3, end) + ">";
      i = end;
      continue;
    }
    out += c;
    if (c === "\\" && i + 1 < text.length) out += text[++i];
    else if (c === "[" && classStart < 0) classStart = i + (text[i + 1] === "^" ? 2 : 1);
    else if (c === "]" && i > classStart) classStart = -1;
  }
  return out;
}
function validDomainRegex(value) {
  if (!value || !value.trim()) return false;
  value = regexCheckCopy(value);
  if (value === null) return false;
  const escapes = value.replace(/\\\\/g, " ");
  if (/\\[ghijlmoqyCEFHIJKLMNOQRTUVXY]/.test(escapes) ||
      /\\x(?![0-9a-fA-F]{2}|\{[0-9a-fA-F]+\})/.test(escapes) ||
      /\\u(?![0-9a-fA-F]{4})/.test(escapes)) return false;
  // JS 的非 Unicode 模式会忽略未知类别；只核对未转义的 \p / \P。
  const property = /\\[pP](?:\{([^}]*)\}|([\s\S])|$)/g;
  let match;
  while ((match = property.exec(escapes)) !== null) {
    if (!CORE_UNICODE_NAMES.has(match[1] || match[2])) return false;
  }
  // 仅转换校验副本，完整 regexp2 语义仍须内核验证。
  const pattern = value.replace(/\\.|\[\^?\]|\(\?>|\(\?[imnsx-]+[:)]/g, token => {
    if (token.startsWith("\\")) return token;
    if (token.startsWith("[")) return token.slice(0, -1) + "\\]";
    return token.endsWith(")") ? "(?:)" : "(?:";
  });
  try {
    new RegExp(pattern);
    return true;
  } catch (_) {
    return false;
  }
}

function validRuleValue(type, value) {
  if (type === "DOMAIN-REGEX") return validDomainRegex(value);
  if (type === "IN-TYPE") return typeof value === "string" &&
    value.split("/").every(part => SUPPORTED_IN_TYPES.has(part.trim().toUpperCase()));
  if (type === "DSCP") {
    if (typeof value !== "string" || !value.trim()) return false;
    if (value.trim() === "*") return true;
    const ranges = value.split("/");
    return ranges.length <= 28 && ranges.every(range => {
      if (!range.trim()) return true;
      const endpoints = range.trim().split("-").map(endpoint => endpoint.replace(/^[ [\]]+|[ [\]]+$/g, ""));
      return endpoints.length <= 2 && endpoints.every(endpoint => /^\d+$/.test(endpoint) && Number(endpoint) <= 63);
    });
  }
  if (/^(?:SRC|DST|IN)-PORT$/.test(type)) return validRulePorts(value);
  if (/^(?:IP-CIDR6?|SRC-IP-CIDR|(?:SRC-)?IP-SUFFIX)$/.test(type)) return validIPPrefix(value);
  return true;
}

// Mirror the Core's outer-parentheses scan; do not parse the contents of regex leaves.
function logicLeaves(type, payload) {
  if (type === "SUB-RULE") payload = "(" + payload + ")";
  if (!payload.startsWith("(") || !payload.endsWith(")")) return null;
  const leaves = [];
  let depth = 0, start = 0;
  for (let i = 0; i < payload.length; i++) {
    if (payload[i] === "(") {
      if (++depth === 2) start = i + 1;
    } else if (payload[i] === ")") {
      if (--depth < 0 || (depth === 0 && i < payload.length - 1)) return null;
      if (depth === 1) leaves.push(payload.slice(start, i));
    }
  }
  // Reject empty conditions even where Core accepts them as an empty logic list.
  if (depth !== 0 || leaves.length === 0) return null;
  return (type === "NOT" || type === "SUB-RULE") && leaves.length !== 1 ? null : leaves;
}

const SUPPORTED_RULE_TYPES = new Set(["DOMAIN","DOMAIN-SUFFIX","DOMAIN-KEYWORD","DOMAIN-REGEX","DOMAIN-WILDCARD","GEOSITE","GEOIP","SRC-GEOIP","IP-ASN","SRC-IP-ASN","IP-CIDR","IP-CIDR6","SRC-IP-CIDR","IP-SUFFIX","SRC-IP-SUFFIX","SRC-PORT","DST-PORT","IN-PORT","DSCP","PROCESS-NAME","PROCESS-PATH","PROCESS-NAME-REGEX","PROCESS-PATH-REGEX","PROCESS-NAME-WILDCARD","PROCESS-PATH-WILDCARD","NETWORK","PROTOCOL","SUBNET","CELLULAR-RADIO","UID","SOURCE-APP-SIGNING-ID","SOURCE-APP-TEAM-ID","IN-TYPE","IN-USER","IN-NAME","REMATCH-NAME","SUB-RULE","AND","OR","NOT","RULE-SET","MATCH"]);

function checkLogic(type, payload, level = 0) {
  if (level > 64) return false;
  const leaves = logicLeaves(type, payload);
  return leaves !== null && leaves.every(leaf => {
    const comma = leaf.indexOf(",");
    const name = (comma < 0 ? leaf : leaf.slice(0, comma)).trim().toUpperCase();
    if (!SUPPORTED_RULE_TYPES.has(name) || name === "MATCH" || name === "SUB-RULE") return false;
    if (comma < 0) return false;
    const value = leaf.slice(comma + 1).trim();
    if (/^(?:AND|OR|NOT)$/.test(name)) return checkLogic(name, value, level + 1);
    return validRuleValue(name, name === "DOMAIN-REGEX" ? value : value.split(",")[0]);
  });
}

function normalizeRule(rule, targetResolver, track = false) {
  if (typeof rule !== "string") return "";
  const normalized = stripRuleModifiers(rule, targetResolver, track);
  const fields = normalized.split(",");
  const type = fields[0].toUpperCase();
  const value = type === "DOMAIN-REGEX"
    ? fields.slice(1, ruleTargetIndex(fields, targetResolver)).join(",") : fields[1];
  const badValue = !validRuleValue(type, value);
  const badLogic = /^(?:AND|OR|NOT|SUB-RULE)$/.test(type) &&
    !checkLogic(type, fields.slice(1, ruleTargetIndex(fields, targetResolver)).join(",").trim());
  if (badValue || badLogic) {
    if (track && typeof console !== "undefined" && console.log) {
      console.log("[fusion-config] 已跳过域名正则、入站类型、DSCP、端口范围、网段或逻辑结构无效的订阅规则（" + type + "）。");
    }
    return "";
  }
  return normalized;
}

function ruleTargetIndex(parts, targetResolver) {
  const type = String(parts[0] || "").trim().toUpperCase();
  if (type === "MATCH") return parts.length > 1 ? 1 : -1;
  if (!SPECIAL_RULE_PAYLOAD.has(type)) return parts.length > 2 ? 2 : -1;
  let i = parts.length - 1;
  const canResolve = value => typeof targetResolver === "function" && Boolean(targetResolver(value));
  if (i > 1 && canResolve(String(parts[i]).trim())) return i;
  while (i > 2 && (RULE_MODIFIERS.has(String(parts[i]).trim().toLowerCase()) ||
      UNKNOWN_RULE_MODIFIERS.has(String(parts[i]).trim().toLowerCase()))) {
    if (canResolve(String(parts[i - 1]).trim())) return i - 1;
    i--;
  }
  return i;
}

function extractRuleTarget(rule, targetResolver) {
  const s = normalizeRule(rule, targetResolver);
  if (!s) return "";
  const parts = splitRuleParts(s);
  const i = ruleTargetIndex(parts, targetResolver);
  return i > 0 && (i === 1 ? parts[0].toUpperCase() === "MATCH" : parts.slice(1, i).join(",").trim())
    ? (parts[i] || "") : "";
}

// 提取规则匹配键，用于跨脚本规则与订阅规则去重。
function extractRuleMatchKey(rule, targetResolver) {
  const s = normalizeRule(rule, targetResolver);
  if (!s) return "";
  const parts = splitRuleParts(s);
  if (parts[0].toUpperCase() === "MATCH") return "MATCH";
  const type = parts[0].toUpperCase();
  if (type === "SUB-RULE") return s;
  const i = ruleTargetIndex(parts, targetResolver);
  if (i <= 1) return s;
  // Only fold domain literals; regexes, compound payloads and named references may be case-sensitive.
  // 内核逐段只去掉 ASCII 空格；正则中的 Tab / 其他 Unicode 空白仍是匹配内容。
  const payload = /-REGEX$/.test(type)
    ? s.split(",").slice(1, i).map(x => x.replace(/^ +| +$/g, "")).join(",")
    : parts.slice(1, i).join(",");
  const key = type + "," + (/^DOMAIN(?:-SUFFIX|-KEYWORD|-WILDCARD)?$/.test(type) ? payload.toLowerCase() : payload);
  const tail = parts.slice(i + 1);
  return key + (tail.includes("src") ? ",src" : "") + (tail.includes("no-resolve") ? ",no-resolve" : "");
}

// 提取规则中引用的 RULE-SET 名称（包含嵌套在 AND/OR/NOT 与 SUB-RULE 条件内部的子规则）
function extractRuleSetNames(rule) {
  if (typeof rule !== "string") return [];
  const names = [];
  const p = rule.split(",");
  if (p[0] && p[0].trim().toUpperCase() === "RULE-SET" && p[1]) {
    names.push(p[1].trim());
  }
  const visit = (type, payload, level = 0) => {
    if (level > 64) return;
    if (type === "RULE-SET") {
      const name = payload.split(",")[0].trim();
      if (name) names.push(name);
    } else if (/^(AND|OR|NOT|SUB-RULE)$/.test(type)) {
      for (const leaf of logicLeaves(type, payload) || []) {
        const i = leaf.indexOf(",");
        if (i > 0) visit(leaf.slice(0, i).trim().toUpperCase(), leaf.slice(i + 1).trim(), level + 1);
      }
    }
  };
  const type = p[0].trim().toUpperCase();
  if (/^(AND|OR|NOT|SUB-RULE)$/.test(type)) visit(type, p.slice(1, -1).join(",").trim());
  return names;
}

function makeUniqueName(baseName, reservedSet, usedSet) {
  let candidate = baseName;
  if (!reservedSet.has(candidate) && !usedSet.has(candidate)) return candidate;
  const badges = ["❶", "❷", "❸", "❹", "❺", "❻", "❼", "❽", "❾", "❿"];
  for (let i = 0; i < badges.length; i++) {
    candidate = baseName + " " + badges[i];
    if (!reservedSet.has(candidate) && !usedSet.has(candidate)) return candidate;
  }
  let idx = 11;
  while (reservedSet.has(baseName + " #" + idx) || usedSet.has(baseName + " #" + idx)) {
    idx++;
  }
  return baseName + " #" + idx;
}

function regionExcludeFilter(region) {
  const parts = REGION_DEFS
    .filter(other => other.key !== region.key)
    .map(other => "(?:" + other.source + ")");
  parts.push("(?:" + NORTH_KOREA_SOURCE + ")", "(?:" + AUTO_EXCLUDE_SOURCE + ")");
  if (OPT.filterInfoNodes) parts.push("(?:" + INFO_NODE_SOURCE + ")");
  return parts.join("|");
}

function classifyRegions(name) {
  return REGION_DEFS.filter(region => region.regex.test(name));
}


// Dec11: 静态 Provider 视图；不把计算出的名称写回 payload。
// Clash v1.19.34-clash.3 使用 regexp2 默认模式（不是 Go RE2）。这里只近似常用子集。
function staticClashRegexp(source, global = false) {
  if (typeof source !== "string") return null;
  const ignoreCase = source.startsWith("(?i)");
  if (ignoreCase) source = source.slice(4);
  if (ignoreCase && /[^\x00-\x7f]/.test(source)) return null;
  let out = "", inClass = false, asciiInput = false;
  const space = "\\p{Z}\\t\\n\\v\\f\\r\\u0085";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\\") {
      const e = source[++i];
      if (!e) return null;
      if (e === "d" || e === "D") out += e === "d" ? "\\p{Nd}" : "\\P{Nd}";
      else if (e === "s") out += inClass ? space : "[" + space + "]";
      else if (e === "S" && !inClass) out += "[^" + space + "]";
      else if ("wWbB".includes(e) && (!inClass || e !== "B")) { out += "\\" + e; asciiInput = true; }
      else if ("tfnrv\\^$.*+?()[]{}|/-".includes(e)) out += "\\" + e;
      else return null;
    } else if (c === "[") {
      if (inClass) return null; // e.g. regexp2 character-class subtraction
      inClass = true;
      out += c;
    } else if (c === "]") {
      inClass = false;
      out += c;
    } else if (!inClass && c === "(" && source[i + 1] === "?" && !":=!".includes(source[i + 2] || "?")) {
      return null; // e.g. scoped flags, named groups, lookbehind, atomic groups
    } else if (!inClass && c === "$") out += "(?=\\n?(?![\\s\\S]))";
    else if (!inClass && c === ".") out += "[^\\n]";
    else out += c;
  }
  try {
    const re = new RegExp(out, "u" + (global ? "g" : "") + (ignoreCase ? "i" : ""));
    // ASCII (?i) 源可匹配含旗帜、汉字等无大小写字符的名字。
    // 非 ASCII 有大小写字符时，两套引擎的折叠可能不同（如 ſ、K、İ），保留未知。
    return { re, accepts: name => typeof name === "string" &&
      (!asciiInput || !/[^\x00-\x7f]/.test(name)) &&
      (!ignoreCase || !/[^\x00-\x7f]/u.test(name.replace(/[^\p{Cased}]/gu, ""))) };
  } catch (_) { return null; }
}

function staticClashFilters() {
  const cache = new Map();
  const matches = (raw, name, empty) => {
    if (raw == null || raw === "") return empty;
    if (typeof raw !== "string" || name === null) return null;
    if (!cache.has(raw)) cache.set(raw, raw.split("`").map(p => staticClashRegexp(p)));
    let unknown = false;
    for (const pattern of cache.get(raw)) {
      if (!pattern || !pattern.accepts(name)) unknown = true;
      else if (pattern.re.test(name)) return true;
    }
    return unknown ? null : false;
  };
  return (owner, rawName, type, explicit = false) => {
    if (typeof owner["exclude-type"] === "string" && type &&
        owner["exclude-type"].toLowerCase().split("|").includes(type)) return false;
    const excluded = matches(owner["exclude-filter"], rawName, false);
    const included = explicit ? true : matches(owner.filter, rawName, true);
    if (excluded === true || included === false) return false;
    return excluded === null || included === null ? null : true;
  };
}

function staticProviderRenamer(override) {
  const affix = value => value == null ? "" : typeof value === "string" ? value : null;
  const prefix = affix(override?.["additional-prefix"]);
  const suffix = affix(override?.["additional-suffix"]);
  const rules = override?.["proxy-name"] ?? [];
  if (!Array.isArray(rules) || prefix === null || suffix === null) return () => null;
  const replacements = rules.map(rule => [staticClashRegexp(rule?.pattern, true), rule?.target]);
  return raw => {
    let name = raw;
    for (const [pattern, target] of replacements) {
      if (!pattern || !pattern.accepts(name) || typeof target !== "string") return null;
      name = name.replace(pattern.re, (...m) => {
        const captures = m.slice(0, -2), offset = m[m.length - 2], input = m[m.length - 1];
        return target.replace(/\$(?:\{(\d+)\}|(\d+)|([$&`'+_]))/g, (token, a, b, special) => {
          if (special === "$") return "$";
          if (special === "&") return captures[0];
          if (special === "`") return input.slice(0, offset);
          if (special === "'") return input.slice(offset + captures[0].length);
          if (special === "_") return input;
          if (special === "+") return captures[captures.length - 1] ?? "";
          const index = Number(a ?? b);
          return index < captures.length ? captures[index] ?? "" : token;
        });
      });
    }
    return prefix + name + suffix;
  };
}

// regexp2 group exclude-type compares the adapter type, not the source protocol alias.
const groupProxyType = type => ({ss: "shadowsocks", ssr: "shadowsocksr", "gost-relay": "gostrelay",
  select: "selector", "url-test": "urltest", "load-balance": "loadbalance"})[type] || type;
const regionAny = defs => defs.map(r => "(?:" + r.source + ")").join("|");
const regionSeen = source => "[\\s\\S]*(?:" + source + ")";
// Detect two distinct region definitions, even when aliases overlap at the same position.
function multipleRegionSource(defs) {
  if (defs.length < 2) return "";
  const mid = defs.length >> 1, a = defs.slice(0, mid), b = defs.slice(mid);
  return ["(?=" + regionSeen(regionAny(a)) + ")(?=" + regionSeen(regionAny(b)) + ")",
    multipleRegionSource(a), multipleRegionSource(b)].filter(Boolean).join("|");
}

function isInlineProvider(provider) {
  return Boolean(
    provider &&
    typeof provider === "object" &&
    !Array.isArray(provider) &&
    String(provider.type).trim().toLowerCase() === "inline" &&
    Array.isArray(provider.payload)
  );
}

// ---------- 节点结构校验 ----------
// 内核解析节点时，type 缺失/未知、以及「需要 server 的类型却缺 server」，都会让
// **整份配置**加载失败（不是跳过该节点）。所以这两类畸形项必须在进配置前剔除。
// 但下面这些类型本来就不写普通代理的 server/port，不能按缺 server 剔除：
//   direct / dns / reject / rematch —— 内置特殊出站（官方模板就会放一个 type: direct 的「直连」）
//   tailscale / zerotier / easytier —— 官方原文「这类出站不填写普通代理的 server 和 port」
//   wireguard —— 多 peer 写法把 server/port 放进 peers 数组，节点层只有 ip + private-key
const NON_PROXY_TYPES = new Set(["direct", "dns", "reject", "rematch"]);
// 交给组上的 exclude-type：provider 节点脚本改不了，只能让内核在筛成员时排掉
// tailscale / zerotier 同理：内网出站无公网出口，进自动组会被测速/兜底误选
const NON_PROXY_EXCLUDE = [...NON_PROXY_TYPES, "easytier", "tailscale", "zerotier"].join("|");
const isInternalNode = node => /^(?:true|t|1)$/i.test(String(node["x-clash-internal"]).trim());
const NO_SERVER_TYPES = new Set([
  ...NON_PROXY_TYPES, "tailscale", "zerotier", "easytier"
]);
// 内核 adapter/parser.go 的实际分支。type 写错或写成未知协议时，内核报
// "unsupport proxy type: xxx"，整份配置直接加载失败，所以未知类型必须剔除。
const SUPPORTED_PROXY_TYPES = new Set([
  "ss", "ssr", "socks5", "http", "vmess", "vless", "snell", "trojan",
  "hysteria", "hysteria2", "wireguard", "tuic", "shadowquic", "gost-relay",
  "direct", "dns", "reject", "rematch", "ssh", "mieru", "anytls", "sudoku",
  "masque", "trusttunnel", "openvpn", "tailscale", "zerotier", "easytier"
]);
function coreInt(value) {
  if (typeof value === "number") return Number.isInteger(value) ? value : NaN;
  if (typeof value !== "string" || !/^[+-]?(?:0[xX][0-9a-fA-F]+|0[oO][0-7]+|0[bB][01]+|0[0-7]*|[1-9][0-9]*)$/.test(value.trim())) return NaN;
  const s = value.trim();
  const unsigned = s.replace(/^[+-]/, "");
  const magnitude = /^0[0-7]*$/.test(unsigned) ? parseInt(unsigned, 8) : Number(unsigned);
  return s[0] === "-" ? -magnitude : magnitude;
}
function validPortValue(value) {
  const n = coreInt(value);
  return Number.isInteger(n) && n >= 1 && n <= 65535;
}

// 范围端点按十进制解析。Mieru 拒绝倒序，Hysteria 的跳端口解析器会交换端点。
function validPortRange(value, allowReverse = false) {
  if (typeof value !== "string" || !value.trim()) return false;
  return value.split(",").every(part => {
    const bits = part.split("-");
    return bits.length <= 2 && bits.every(s => /^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 65535) &&
      (allowReverse || bits.length === 1 || Number(bits[0]) <= Number(bits[1]));
  });
}

function validHysteria2Ports(value) {
  if (typeof value === "number") return validPortValue(value);
  if (typeof value !== "string") return false;
  const parts = value.split(/[\/,]/);
  if (parts.length > 28 || !parts.some(p => p.trim())) return false;
  for (const part of parts) {
    if (!part.trim()) continue;
    const bits = part.trim().split("-");
    if (bits.length > 2 || !bits.every(x => /^\d+$/.test(x.trim()))) return false;
    const a = Number(bits[0]), b = bits.length === 2 ? Number(bits[1]) : a;
    if (a < 1 || b < 1 || a > 65535 || b > 65535) return false;
  }
  return true;
}
function hasValidPort(node, type) {
  const portUnset = node.port == null || node.port === 0 || node.port === "0";
  if (type === "mieru" && node["port-range"] != null && node["port-range"] !== "") {
    const range = node["port-range"];
    return portUnset && typeof range === "string" && /^\d+-\d+$/.test(range) && validPortRange(range);
  }
  if (type === "hysteria2" && node.ports != null && node.ports !== "") {
    const validPorts = validHysteria2Ports(node.ports);
    return validPorts && (portUnset || validPortValue(node.port));
  }
  if (type === "hysteria" && portUnset) return validPortRange(node.ports, true);
  return validPortValue(node.port);
}

function isNonProxyType(type) {
  return NON_PROXY_TYPES.has(type) || type === "easytier" || type === "tailscale" || type === "zerotier";
}

// 这些字段是协议本身要求的：缺了以后内核在构造出站那一刻才报错（ss 的 cipher 未知、
// vmess/vless 的 uuid 解析失败…），而单个节点报错会让整份配置加载失败。订阅里偶尔
// 会有手改残的条目，所以提前剔除。只判「存在且非空」，不校验格式——格式交给内核，
// 避免把冷门但合法的写法误杀。
// Mihomo decoder 的非可选字段缺失时会报 unset fields，整份配置加载失败。
// 认证字段只在内核结构体中确实非可选时校验，避免误删合法的无认证 Hysteria 节点。
const REQUIRED_PROXY_FIELD = {
  ss: ["cipher", "password"],
  ssr: ["cipher", "password", "obfs", "protocol"],
  vmess: ["uuid"],
  vless: ["uuid"],
  snell: ["psk"],
  trojan: ["password"],
  hysteria: ["up", "down"],
  ssh: ["username"],
  mieru: ["transport", "username", "password"],
  anytls: ["password"],
  openvpn: ["ca"],
  sudoku: ["key"],
  masque: ["private-key", "public-key"],
  zerotier: ["network"],
  wireguard: ["private-key"]
};

// Clash v1.19.34-clash.3: 0 = 缺省；5 由内核按 v4 兼容；mode 仅 v6 可用。
function snellVersionNumber(value) {
  if (value == null) return 0;
  if (Number.isInteger(value)) return value;
  if (typeof value !== "string") return NaN;
  const s = value.trim();
  // 接受常见 Go 整数写法，输出数字，避免 YAML/弱类型解码分歧。
  if (/^[+-]?[0-9]+$/.test(s)) return Number(s);
  if (/^[+]?0(?:[xX][0-9a-fA-F]+|[oO][0-7]+|[bB][01]+)$/.test(s)) return Number(s.replace(/^\+/, ""));
  return NaN;
}

function normalizeProxyCompatibility(node) {
  if (node.type === "ss") {
    node.cipher = normalizeSSCipher(node.cipher);
    if (node.cipher === "none" && node.password == null) node.password = "";
  }
  // The Go decoder accepts numeric authentication/bandwidth values. Preserve them
  // as strings on output; never reinterpret cipher, UUID or key material.
  ["password", "psk", "up", "down"].forEach(k => {
    if (typeof node[k] === "number" && Number.isFinite(node[k])) node[k] = String(node[k]);
  });
  if (node.type === "snell" && node.version != null) node.version = snellVersionNumber(node.version);
  if (node.type === "vmess") {
    const keys = Object.keys(node).map(k => k.toLowerCase());
    if (!keys.includes("alterid")) node.alterId = 0;
    if (!keys.includes("cipher")) node.cipher = "auto";
  }
  if (node.type === "ssh" && typeof node.username === "number" && Number.isFinite(node.username)) node.username = String(node.username);
  if (node.type === "mieru" && typeof node.transport === "string") node.transport = node.transport.trim().toUpperCase();
  if (node.type === "hysteria2" && typeof node.ports === "number") node.ports = String(node.ports);
  if (typeof node.port === "string") {
    const parsed = coreInt(node.port);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) node.port = parsed;
  }
  if (node.type === "wireguard" && Array.isArray(node.peers)) {
    // This tested core requires allowed-ips on multi-peer entries. Supply the
    // usual full-tunnel defaults only when omitted; explicit values are preserved.
    node.peers = node.peers.map(peer => {
      const peerPort = coreInt(peer.port);
      const copy = Object.assign({}, peer, { port: Number.isInteger(peerPort) ? peerPort : peer.port });
      if (copy["allowed-ips"] === undefined) copy["allowed-ips"] = ["0.0.0.0/0", "::/0"];
      return copy;
    });
  }
  return node;
}

const SS_CIPHERS = new Set([
  "none", "rc4-md5", "chacha20", "xchacha20", "chacha20-ietf",
  "aes-128-ctr", "aes-192-ctr", "aes-256-ctr", "aes-128-cfb", "aes-192-cfb", "aes-256-cfb",
  "aes-128-gcm", "aes-192-gcm", "aes-256-gcm", "aes-128-ccm", "aes-192-ccm", "aes-256-ccm",
  "aes-128-gcm-siv", "aes-256-gcm-siv", "lea-128-gcm", "lea-192-gcm", "lea-256-gcm",
  "chacha20-ietf-poly1305", "xchacha20-ietf-poly1305", "chacha8-ietf-poly1305", "xchacha8-ietf-poly1305",
  "rabbit128-poly1305", "aegis-128l", "aegis-256", "aez-384", "deoxys-ii-256-128", "ascon128", "ascon128a",
  "2022-blake3-aes-128-gcm", "2022-blake3-aes-256-gcm", "2022-blake3-aes-128-ccm", "2022-blake3-aes-256-ccm",
  "2022-blake3-chacha20-poly1305", "2022-blake3-chacha8-poly1305"
]);

function normalizeSSCipher(value) {
  const cipher = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (cipher === "aead_chacha20_poly1305" || cipher === "chacha20-poly1305") return "chacha20-ietf-poly1305";
  return cipher;
}

function validBase64Key(value, bytes) {
  const pattern = bytes === 16 ? /^[A-Za-z0-9+/]{22}==$/ : /^[A-Za-z0-9+/]{43}=$/;
  return typeof value === "string" && pattern.test(value.replace(/[\r\n]/g, ""));
}

function validAllowedIPs(entries) {
  if (entries === undefined) return true;
  if (!Array.isArray(entries) || !entries.length) return false;
  for (const entry of entries) if (!validIPPrefix(entry)) return false;
  return true;
}

function validReservedBytes(bytes) {
  // 标准 Base64 的三个字节正好对应四个字符，无需填充。顶层和 Peer 均须校验。
  if (typeof bytes === "string") return /^(?:[A-Za-z0-9+/]{4})?$/.test(bytes.replace(/[\r\n]/g, ""));
  return bytes == null || (Array.isArray(bytes) && (bytes.length === 0 || bytes.length === 3) &&
    bytes.every(n => Number.isInteger(n) && n >= 0 && n <= 255));
}
function validWireGuardPeer(peer) {
  const shared = peer["pre-shared-key"];
  return validBase64Key(peer["public-key"], 32) && (shared == null || shared === "" || validBase64Key(shared, 32));
}

// mihomo 的 proxy 解码器优先取原键，再忽略大小写并将下划线视作短横线。
function proxyOption(obj, key) {
  if (!obj || typeof obj !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  const alias = Object.keys(obj).find(k => k.toLowerCase().replace(/_/g, "-") === key);
  return alias === undefined ? undefined : obj[alias];
}

// iOS 脚本上下文不依赖 TextEncoder。两种 Snell 字段都以 255 字节为上限。
function snellByteLength(value) {
  if (value == null) return 0;
  if (typeof value !== "string" && !Number.isFinite(value)) return NaN;
  let bytes = 0;
  for (const ch of String(value)) {
    const cp = ch.codePointAt(0);
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (bytes > 255) break;
  }
  return bytes;
}

function validXHTTPWindows(node) {
  const opts = proxyOption(node, "xhttp-opts");
  if (opts == null) return true;
  // 内核先解码字段，仅在实际使用 xhttp 时检查 HTTP/2 窗口范围。
  const active = proxyOption(node, "network") === "xhttp";
  for (const block of [opts, proxyOption(opts, "download-settings")]) {
    const raw = proxyOption(block, "max-receive-buffer-per-stream");
    if (raw == null) continue;
    let n;
    if (typeof raw === "number") {
      n = Math.trunc(raw); // 与内核 float -> int 的弱类型转换一致
    } else {
      // strconv.ParseInt(base=0) 支持进制前缀和数字分隔符，不接受首尾空白。
      if (typeof raw !== "string" || raw.trim() !== raw ||
          !/^[+-]?(?:0[xX](?:_?[0-9a-fA-F])+|0[oO](?:_?[0-7])+|0[bB](?:_?[01])+|[0-9](?:_?[0-9])*)$/.test(raw)) return false;
      n = coreInt(raw.replace(/_/g, ""));
    }
    if (!Number.isFinite(n) || (active && (n < 0 || n > 2147483647))) return false;
  }
  return true;
}

function isValidProxyNode(node) {
  if (!node || typeof node !== "object" || Array.isArray(node)) return false;
  if (typeof node.name !== "string" || !node.name.trim()) return false;
  if (typeof node.type !== "string" || !node.type.trim()) return false;
  const type = node.type.trim().toLowerCase();
  if (!SUPPORTED_PROXY_TYPES.has(type)) return false;
  const cipher = type === "ss" ? normalizeSSCipher(node.cipher) : "";
  if (type === "ss") {
    if (!SS_CIPHERS.has(cipher)) return false;
    if (cipher.startsWith("2022-")) {
      if (typeof node.password !== "string") return false;
      const keys = node.password.split(":");
      if (cipher.includes("chacha") && keys.length !== 1) return false;
      const bytes = cipher.includes("aes-128-") ? 16 : 32;
      if (!keys.every(key => validBase64Key(key, bytes))) return false;
    }
  }
  const hasServer = typeof node.server === "string" && Boolean(node.server.trim());
  if (type === "vless" && !validXHTTPWindows(node)) return false;
  if (type === "snell") {
    const rawVersion = snellVersionNumber(proxyOption(node, "version"));
    const version = rawVersion === 0 ? 1 : rawVersion;
    if (!Number.isInteger(version) || version < 0 || version > 6) return false;
    const userBytes = snellByteLength(proxyOption(node, "userkey"));
    if (!Number.isFinite(userBytes) || userBytes > 255 || (userBytes > 0 && version !== 6)) return false;
    if (version === 6) {
      const pskBytes = snellByteLength(node.psk);
      if (!(pskBytes >= 12 && pskBytes <= 255)) return false;
    }
    if (node.mode != null && (typeof node.mode !== "string" || (node.mode && version !== 6))) return false;
    if ((version === 1 || version === 2) && node.udp) return false;
  }
  if (type === "hysteria2" && node.obfs) {
    if (!["salamander", "gecko"].includes(node.obfs) || !String(node["obfs-password"] ?? "").length) return false;
  }
  if (type === "mieru" && !["TCP", "UDP"].includes(String(node.transport || "").trim().toUpperCase())) return false;
  if (type === "wireguard") {
    if (!validBase64Key(node["private-key"], 32)) return false;
    // WireGuard 必须有本地隧道地址；多 Peer 写法还要求每个 Peer 都完整。
    if (!node.ip && !node.ipv6) return false;
    if (node.ip != null && node.ip !== "" && !validIPPrefix(node.ip, 32)) return false;
    if (node.ipv6 != null && node.ipv6 !== "" && !validIPPrefix(node.ipv6, 128)) return false;
    if (!validReservedBytes(node.reserved) || !validAllowedIPs(node["allowed-ips"])) return false;
    if (node.peers !== undefined && !Array.isArray(node.peers)) return false;
    const peers = node.peers?.length ? node.peers : null;
    if (peers) {
      const peersOk = peers.every(p => p && typeof p === "object" &&
        typeof p.server === "string" && Boolean(p.server.trim()) && validPortValue(p.port) &&
        validWireGuardPeer(p) && validAllowedIPs(p["allowed-ips"]) &&
        validReservedBytes(p.reserved));
      if (!peersOk) return false;
    } else {
      if (!hasServer || !hasValidPort(node, type)) return false;
      if (!validWireGuardPeer(node)) return false;
    }
  } else if (!NO_SERVER_TYPES.has(type) && (!hasServer || !hasValidPort(node, type))) {
    return false;
  }
  const required = REQUIRED_PROXY_FIELD[type] || [];
  const numericFields = new Set(["password", "psk", "up", "down", "alterId", "username"]);
  const hasField = (k) => {
    const actualKey = type === "vmess" && !Object.prototype.hasOwnProperty.call(node, k)
      ? Object.keys(node).find(key => key.toLowerCase() === k.toLowerCase()) : k;
    if (!actualKey) return false;
    const v = node[actualKey];
    if (cipher === "none" && k === "password" && (v == null || v === "")) return true;
    if (typeof v === "string") return Boolean(v.trim());
    if (numericFields.has(k)) return typeof v === "number" && Number.isFinite(v);
    return typeof v === "string" && Boolean(v.trim());
  };
  return required.every(hasField);
}

function shouldSetClientFingerprint(node) {
  if (!OPT.forceClientFingerprint || !node || node["client-fingerprint"]) return false;
  const type = String(node.type || "").trim().toLowerCase();
  if (!["vless", "vmess", "trojan", "anytls"].includes(type)) return false;
  if (type === "trojan" || type === "anytls") return true;
  return node.tls === true || Boolean(node["reality-opts"]);
}

function providerValidationNode(node, override) {
  if (!node || typeof node !== "object" || !override || typeof override !== "object") return node;
  const effective = Object.assign({}, node);
  // Core applies these structured fields before proxy construction. Keep the override
  // intact in output; only use this view for validation and compatibility normalization.
  ["udp", "up", "down"].forEach(k => {
    if (Object.prototype.hasOwnProperty.call(override, k)) effective[k] = override[k];
  });
  return effective;
}
function cleanProvider(provider, reservedSet, usedNamesSet, renamedMap, allRawNamesSet, filteredInfoList, duplicateSet) {
  if (!provider || typeof provider !== "object" || Array.isArray(provider)) return provider;
  const copy = {};
  Object.keys(provider).forEach(k => { copy[k] = provider[k]; });
  // Mihomo 已提示 HTTP 探测地址不可靠；只升级脚本/常见订阅默认使用的两个地址，
  // 不擅自改写用户配置中的其它自定义健康检查端点。
  copy.type = String(copy.type).trim().toLowerCase();
  // 保留订阅健康检查 URL，避免与生成组的 URL 碰撞而停止注册组探测。
  if (Array.isArray(copy.payload)) {
    const nextPayload = [];
    copy.payload.forEach(node => {
      // 代理集的 `use` 会引入实际 payload；仅从地区计数排除仍会选中内部节点。
      if (!isValidProxyNode(providerValidationNode(node, copy.override)) || isInternalNode(node)) return;
      let n = node.name.trim();
      if (OPT.filterInfoNodes && INFO_NODE_REGEX.test(n)) {
        if (filteredInfoList) filteredInfoList.push(n);
        return;
      }
      const originalName = n;
      if (reservedSet && reservedSet.has(n)) {
        const avoidSet = new Set([
          ...(usedNamesSet || []),
          ...(allRawNamesSet || [])
        ]);
        avoidSet.delete(originalName);
        n = makeUniqueName(n, reservedSet, avoidSet);
      }
      if (usedNamesSet) {
        if (usedNamesSet.has(n)) {
          if (duplicateSet) duplicateSet.add(originalName);
          return;
        }
        usedNamesSet.add(n);
      }
      if (n !== originalName && renamedMap && !renamedMap.has(originalName)) {
        renamedMap.set(originalName, n);
      }
      const next = {};
      Object.keys(node).forEach(k => { next[k] = node[k]; });
      next.name = n;
      // 内核按小写查协议表：type: Trojan 会落到 unsupported 分支，直接让整份配置失败，
      // 所以统一归一到「去空白 + 小写」再交给内核。
      next.type = String(node.type).trim().toLowerCase();
      normalizeProxyCompatibility(next);
      if (shouldSetClientFingerprint(next)) {
        next["client-fingerprint"] = TLS_FP;
      }
      nextPayload.push(next);
    });
    copy.payload = nextPayload;
  }
  return copy;
}

function build(config, disabled, retry) {
  normalizedUnknownModifierCount = 0;
  // 通用流量统一经过手选入口；keepGate 只控制旧入口是否保留。
  const gateTarget = DEFAULT_PROXY;
  // ---------- 0. 在原配置上覆盖，保留未冲突的用户配置 ----------
  const out = {};
  if (config && typeof config === "object" && !Array.isArray(config)) {
    Object.keys(config).forEach(k => { out[k] = config[k]; });
  }

  // ---------- 1. 节点来源：proxies + proxy-providers ----------
  const existingRules = Array.isArray(out.rules) ? out.rules.slice() : [];
  const inputGroups = Array.isArray(out["proxy-groups"]) ? out["proxy-groups"] : [];
  const markerKey = "x-ios-override-generated";
  const marker = out[markerKey];
  const marked = marker?.version === 1 && Array.isArray(marker.groups) && Array.isArray(marker.rules) &&
    marker.groups.every(name => typeof name === "string") && marker.rules.every(rule => typeof rule === "string");
  const previousOutput = marked || existingRules.includes("DOMAIN-SUFFIX,local,DIRECT") &&
    existingRules.includes("MATCH," + FALLBACK_MAIN) &&
    [ALL_NODES, DEFAULT_PROXY, FALLBACK_MAIN].every(name => inputGroups.some(group => group?.name === name));
  const scriptGroupNames = new Set([
    GATE_NAME, DEFAULT_PROXY, MANUAL_PROXY_POOL, FALLBACK_MAIN, ALL_NODES,
    OTHER_REGIONS, APPLE_PUSH, GLOBAL_AUTO, SAFE_UNLOCK, SHARED_SAFE, APNS_FALLBACK,
    ...SERVICE_DEFS.map(service => service.name), ...COMPACT_MERGED.map(service => service.name),
    ...REGION_DEFS.map(region => region.name), HIDDEN_SAFE_REGIONS, TAILNET_GROUP
  ]);
  const previousGroups = marked ? new Set(marker.groups) : scriptGroupNames;
  const existingGroups = previousOutput ? inputGroups.filter(group =>
    !scriptGroupNames.has(group?.name) || !previousGroups.has(group.name)) : inputGroups;
  const existingRuleProviders =
    (out["rule-providers"] && typeof out["rule-providers"] === "object" && !Array.isArray(out["rule-providers"]))
      ? out["rule-providers"] : {};
  let providers =
    (out["proxy-providers"] && typeof out["proxy-providers"] === "object" && !Array.isArray(out["proxy-providers"]))
      ? out["proxy-providers"] : {};
  // 仅保留结构合法的 provider；畸形项（null / 字符串 / 数组 / 未知 type / inline 缺 payload）
  // 会让内核加载失败或让所有 use 组变空，直接剔除
  const PROVIDER_TYPES = new Set(["http", "file", "inline"]);
  let providerNames = Object.keys(providers).filter(k => {
    const v = providers[k];
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    const type = String(v.type || "").trim().toLowerCase();
    if (!PROVIDER_TYPES.has(type)) return false;
    if (type === "inline") return Array.isArray(v.payload);
    if (type === "http") return typeof v.url === "string" && Boolean(v.url.trim());
    return typeof v.path === "string" && Boolean(v.path.trim());
  });
  const malformedProviders = Object.keys(providers).filter(k => providerNames.indexOf(k) === -1);
  let hasProvider = providerNames.length > 0;

  // relay 组在内核里已从「弃用」升级为「解析即报错」：保留订阅组时若原样带进来，
  // 整个配置会加载失败（不是忽略字段）。这里提前剔除，指向它的规则会按悬空引用一并丢弃。
  const isRelayGroup = (g) =>
    String(g.type || "").trim().toLowerCase() === "relay";
  const removedRelayGroupNames = OPT.preserveUserGroups
    ? existingGroups
        .filter(g => g && typeof g === "object" && typeof g.name === "string" &&
          g.name.trim() && isRelayGroup(g))
        .map(g => g.name.trim())
    : [];
  const removedRelayGroupSet = new Set(removedRelayGroupNames);

  // 订阅自带的策略组要过两道内核硬校验，否则整份配置被拒绝加载（不是忽略）：
  //   1) 同名组 —— proxyGroupsDagSort 直接报 "duplicate group name"；
  //   2) 组之间成环 —— 同一函数报 "loop is detected in ProxyGroup"。
  // 这里先按名字保序去重，再用强连通分量只挑出真正在环上的组整组剔除。
  // GLOBAL may be defined explicitly; the built-in outbounds cannot be replaced by groups.
  const builtinOutbounds = ["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE"];
  const subscriptionGroups = OPT.preserveUserGroups ? (() => {
    const seen = new Set(builtinOutbounds);
    const kept = [];
    existingGroups.forEach(g => {
      if (!g || typeof g !== "object" || typeof g.name !== "string" || !g.name.trim()) return;
      const n = g.name.trim();
      if (removedRelayGroupSet.has(n) || seen.has(n)) return;
      seen.add(n);
      kept.push(g);
    });
    return kept;
  })() : [];
  const removedDuplicateGroupNames = OPT.preserveUserGroups ? (() => {
    const seen = new Set();
    const dups = [];
    existingGroups.forEach(g => {
      if (!g || typeof g !== "object" || typeof g.name !== "string" || !g.name.trim()) return;
      const n = g.name.trim();
      if (removedRelayGroupSet.has(n)) return;
      if (seen.has(n)) {
        if (dups.indexOf(n) === -1) dups.push(n);
        return;
      }
      seen.add(n);
    });
    return dups;
  })() : [];
  // 只删环上的节点，不动「依赖了环」的节点：后者剔除引用后往往还能正常用。
  // 用于策略组（proxyGroupsDagSort）和子规则（verifySubRule）——两者成环都会让内核拒绝加载。
  function findCycleNodes(nodes, depsOf) {
    const names = new Set(nodes);
    const adj = new Map();
    names.forEach(n => {
      const deps = new Set();
      (depsOf(n) || []).forEach(d => {
        if (d && d !== n && names.has(d)) deps.add(d);
      });
      adj.set(n, Array.from(deps));
    });
    let counter = 0;
    const index = new Map();
    const low = new Map();
    const onStack = new Set();
    const stack = [];
    const inCycle = new Set();
    const strong = (v) => {
      index.set(v, counter);
      low.set(v, counter);
      counter++;
      stack.push(v);
      onStack.add(v);
      (adj.get(v) || []).forEach(w => {
        if (!index.has(w)) {
          strong(w);
          low.set(v, Math.min(low.get(v), low.get(w)));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), index.get(w)));
        }
      });
      if (low.get(v) === index.get(v)) {
        const comp = [];
        let w = null;
        do {
          w = stack.pop();
          onStack.delete(w);
          comp.push(w);
        } while (w !== v);
        if (comp.length > 1) comp.forEach(x => inCycle.add(x));
      }
    };
    adj.forEach((_, v) => { if (!index.has(v)) strong(v); });
    return Array.from(inCycle);
  }
  // 预留名称：内置 + 全部策略组名（含 preserveUserGroups 开启时的订阅策略组名），
  // 避免内联节点名与任何策略组名冲突导致内核报错
  const preservedUserGroupNames = OPT.preserveUserGroups
    ? subscriptionGroups.map(g => g.name.trim())
    : [];
  const RESERVED = new Set([
    ...builtinOutbounds, "GLOBAL",
    ...scriptGroupNames,
    ...preservedUserGroupNames
  ]);
  // Explicit group members create an internal provider in the same namespace.
  const reservedProviders = new Set([...RESERVED, "default"]);
  const usedProviderNames = new Set(providerNames);
  const renamedProviders = new Map();
  providers = Object.fromEntries(providerNames.map(name => {
    if (!reservedProviders.has(name)) return [name, providers[name]];
    const mapped = makeUniqueName(name, reservedProviders, usedProviderNames);
    renamedProviders.set(name, mapped);
    usedProviderNames.add(mapped);
    return [mapped, providers[name]];
  }));
  providerNames = Object.keys(providers);

  // 先扫描全部原始节点名（含 inline provider payload），确保后续 RESERVED 改名不会撞上后序节点名。
  // 必须与后面真正的清洗用同一套判据（结构校验 + 假节点过滤）：否则一个马上要被丢弃的
  // 废节点/假节点仍会占住名字，让正常节点白白跳过 ❶ 变成 ❷。
  // Tailscale 内网节点：脚本注入，排在订阅节点前，同名订阅节点按重名剔除。
  // x-clash-internal 让它不进全部节点/地区/全球自动，只出现在 🏠 内网节点；
  // 不写 auth-key 时，首次触发后在节点页点「登录」（1.0.22+）或看日志链接网页登录。
  const tailnetNode = {
    name: TAILNET_NODE,
    type: "tailscale",
    hostname: (typeof OPT.tailscaleHostname === "string" && OPT.tailscaleHostname.trim()) || "clash-iphone",
    udp: true,
    "x-clash-internal": true
  };
  if (typeof OPT.tailscaleAuthKey === "string" && OPT.tailscaleAuthKey.trim()) {
    tailnetNode["auth-key"] = OPT.tailscaleAuthKey.trim();
  }
  if (typeof OPT.tailscaleControlURL === "string" && OPT.tailscaleControlURL.trim()) {
    tailnetNode["control-url"] = OPT.tailscaleControlURL.trim();
  }
  if (OPT.tailscaleDialerProxy) {
    tailnetNode["dialer-proxy"] = DEFAULT_PROXY;
  }
  if (OPT.tailscaleAcceptRoutes) {
    tailnetNode["accept-routes"] = true;
  }
  if (typeof OPT.tailscaleExitNode === "string" && OPT.tailscaleExitNode.trim()) {
    tailnetNode["exit-node"] = OPT.tailscaleExitNode.trim();
    tailnetNode["exit-node-allow-lan-access"] = OPT.tailscaleExitNodeAllowLan !== false;
  }
  const existingProxies = (Array.isArray(out.proxies) ? out.proxies : []).filter(p => !(
    previousOutput && p && p.name === TAILNET_NODE &&
    String(p.type || "").trim().toLowerCase() === "tailscale" && isInternalNode(p)
  ));
  const rawProxies = [tailnetNode, ...existingProxies];
  const isRawNameKept = (p) =>
    isValidProxyNode(p) && !(OPT.filterInfoNodes && INFO_NODE_REGEX.test(p.name.trim()));
  const allRawInlineNames = new Set(
    rawProxies.filter(isRawNameKept).map(p => p.name.trim())
  );
  providerNames.forEach(k => {
    const prov = providers[k];
    if (isInlineProvider(prov)) {
      prov.payload.forEach(p => {
        if (isValidProxyNode(providerValidationNode(p, prov.override)) && !(OPT.filterInfoNodes && INFO_NODE_REGEX.test(String(p.name || "").trim())) && !isInternalNode(p)) {
          allRawInlineNames.add(p.name.trim());
        }
      });
    }
  });

  // 去重 + 过滤提示类假节点 + 规避保留名
  const seenNames = new Set();
  const duplicateNodeNames = new Set();
  const filteredInfoNodeNames = [];
  const inlineProxies = [];
  const inlineNames = [];
  // 只记录可在内核顶层引用的节点改名。
  const renamedInline = new Map();
  rawProxies.forEach(p => {
    // 结构不合法的节点（缺 type / 该有 server 却没有）会让内核直接拒绝加载整个配置
    // （表现为隧道起不来），直接剔除。哪些类型不需要 server 见 isValidProxyNode。
    if (!isValidProxyNode(p)) return;
    let n = p.name.trim();
    if (!n) return;
    if (OPT.filterInfoNodes && INFO_NODE_REGEX.test(n)) {
      filteredInfoNodeNames.push(n);
      return;
    }
    const originalName = n;
    if (RESERVED.has(n)) {
      const avoidSet = new Set([...seenNames, ...allRawInlineNames]);
      avoidSet.delete(originalName);
      n = makeUniqueName(n, RESERVED, avoidSet);
    }
    if (seenNames.has(n)) {
      duplicateNodeNames.add(originalName);
      return;
    }
    seenNames.add(n);
    if (n !== originalName) {
      if (!renamedInline.has(originalName)) renamedInline.set(originalName, n);
    }
    const np = {};
    Object.keys(p).forEach(k => { np[k] = p[k]; });
    np.name = n;
    // 同上：type 统一成小写，避免 type: Trojan / TROJAN 让内核报 unsupported proxy type
    np.type = String(p.type).trim().toLowerCase();
    normalizeProxyCompatibility(np);
    inlineProxies.push(np);
    inlineNames.push(n);
  });

  // Filter after assigning names so another pass never reuses a quarantined name.
  for (let i = inlineProxies.length - 1; i >= 0; i--) {
    if (!disabled.has("node:" + inlineProxies[i].name)) continue;
    inlineProxies.splice(i, 1);
    inlineNames.splice(i, 1);
  }
  const hasInline = inlineNames.length > 0;
  // 纯 proxy-providers 订阅原配置没有顶层 proxies 数组，但脚本注入了 Tailnet，必须回写 out.proxies。
  out.proxies = inlineProxies;

  // TLS 指纹伪装（global-client-fingerprint 已被内核移除，须逐节点设置；
  // 仅对支持 uTLS 的 TCP-TLS 协议生效：vless/vmess/trojan/anytls。
  // 注意 tuic / hysteria2 走 QUIC，没有 client-fingerprint 字段，加了也无效，故意不列）
  inlineProxies.forEach(p => {
    if (shouldSetClientFingerprint(p)) {
      p["client-fingerprint"] = TLS_FP;
    }
  });

  // provider：合法项保留；inline payload 补充 TLS 指纹、过滤假节点并规避保留名/重名冲突。
  if (hasProvider) {
    const cleanProviders = {};
    providerNames.forEach(k => {
      // Core 的 provider 各自持有 payload；同名不代表跨来源是同一个出站。
      const providerUsedNames = new Set();
      cleanProviders[k] = cleanProvider(
        providers[k], RESERVED, providerUsedNames, null,
        allRawInlineNames, filteredInfoNodeNames, duplicateNodeNames
      );
      if (disabled.has("provider:" + k)) delete cleanProviders[k];
      else if (isInlineProvider(cleanProviders[k])) {
        cleanProviders[k].payload = cleanProviders[k].payload.filter(p => !disabled.has("member:" + k + "\u0000" + p.name));
      }
    });
    // ★ 清空的内联 provider 必须整条剔除：mihomo 的 NewInlineProvider 会把 payload
    //   重新序列化成 `proxies: []` 再交给解析器，解析器直接报 "file doesn't have any
    //   proxy"，上层再包成 "parse proxy provider xxx error"，结果是**整份配置加载失败**，
    //   而不是只有这个 provider 为空。下面清洗节点时过滤掉「剩余流量/套餐到期」这类假节点，
    //   完全有可能把一个 provider 清到空，所以必须在这里处理。
    Object.keys(cleanProviders).forEach(k => {
      const p = cleanProviders[k];
      if (p && String(p.type).toLowerCase() === "inline" &&
        Array.isArray(p.payload) && p.payload.length === 0) {
        delete cleanProviders[k];
      }
    });
    providerNames = providerNames.filter(k => Object.prototype.hasOwnProperty.call(cleanProviders, k));
    hasProvider = providerNames.length > 0;
    if (hasProvider) {
      out["proxy-providers"] = cleanProviders;
    } else {
      delete out["proxy-providers"];
    }
    if (malformedProviders.length && typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] 已剔除畸形 proxy-providers：" + malformedProviders.join(", "));
    }
    if (!hasProvider && malformedProviders.length === 0 &&
      typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] 内联 provider 清洗后为空，已整条剔除（避免内核在 payload 为空时报错）");
    }
  } else {
    delete out["proxy-providers"];
  }

  const activeProviders = out["proxy-providers"] || {};
  const filterMembership = staticClashFilters();
  const providerMembers = new Map();
  const opaqueProviderOverride = p => p.override?.["override-expr"] != null &&
    (!Array.isArray(p.override["override-expr"]) || p.override["override-expr"].length > 0);
  providerNames = providerNames.filter(k => {
    const p = activeProviders[k];
    if (!isInlineProvider(p)) return true;
    const rename = opaqueProviderOverride(p) ? () => null : staticProviderRenamer(p.override);
    const members = [];
    p.payload.forEach(node => {
      const admission = filterMembership(p, node.name, node.type);
      if (admission !== false) members.push({ node, name: rename(node.name), admission });
    });
    if (!members.length) {
      if (typeof console !== "undefined" && console.log) console.log("[fusion-config] 已跳过过滤后无成员的内联 provider：" + k);
      delete activeProviders[k];
      return false;
    }
    providerMembers.set(k, members);
    return true;
  });
  hasProvider = providerNames.length > 0;
  if (!hasProvider) delete out["proxy-providers"];
  const dynamicProviderNames = providerNames.filter(k => !providerMembers.has(k));
  const hasDynamicProvider = dynamicProviderNames.length > 0;
  const inlineProviderMembers = [...providerMembers.values()].flat();
  const possibleProviderMembers = inlineProviderMembers.filter(n => !OPT.filterInfoNodes ||
    filterMembership({"exclude-filter": INFO_NODE_SOURCE}, n.name) !== false);
  const knownProviderMembers = possibleProviderMembers.filter(n => n.admission === true && n.name !== null);
  const hasEligibleInlineProvider = possibleProviderMembers.some(n => n.name === null || !isNonProxyType(n.node.type));
  const classifyProviderRegions = name => REGION_DEFS.filter(r => filterMembership({filter: r.source}, name) === true);
  const inlineProviderRegionBuckets = new Map();
  REGION_DEFS.forEach(region => inlineProviderRegionBuckets.set(region.key, []));
  const ambiguousProviderNodeNames = [];
  const inlineProviderEligibleNames = uniq(knownProviderMembers.filter(n => !isNonProxyType(n.node.type)).map(n => n.name));
  inlineProviderEligibleNames.forEach(name => {
    if (isAutoExcludedNode(name)) return;
    const matches = classifyProviderRegions(name);
    if (matches.length === 1) inlineProviderRegionBuckets.get(matches[0].key).push(name);
    else if (matches.length > 1) ambiguousProviderNodeNames.push(name);
  });

  // ---------- 2. 基础网络 / DNS / TUN / profile ----------
  // 覆写方案依赖规则分流。global/direct 会绕过全部规则和 AI/TikTok 锁区，
  // 因此这里必须强制 rule，不能只设置默认值。
  out.mode = "rule";
  setDefault(out, "log-level", OPT.logLevel);
  setDefault(out, "unified-delay", true);
  setDefault(out, "tcp-concurrent", true);
  setDefault(out, "keep-alive-idle", 300);
  setDefault(out, "keep-alive-interval", 30);
  // 官网：iOS / tvOS 不支持按进程分流，请用域名、IP、端口或网络类型规则。
  // 这里强制 off（而非仅设默认值），避免订阅里的 strict 被带进来。
  out["find-process-mode"] = "off";

  // 顶层 ipv6 只是「内核是否解析/使用 IPv6」，与 dns.ipv6、隧道是否接管 v6 是不同设置。
  // 官方文档没有要求 iOS 必须为 true，因此只给默认值：用户显式写 false 时保留其选择。
  setDefault(out, "ipv6", true);
  // 只剔除 Apple 平台明确无效或不支持的字段：
  // redir-port / tproxy-port / routing-mark / interface-name 在 iOS 不工作。
  // 保留 tun、listeners、mixed-port 等本地入口配置：Clash 官方 iOS 文档说明这些字段会从配置读取
  // （是否真正开放仍受 App 与系统权限约束），保留其中仍可用的拥塞控制等设置。
  delete out["redir-port"];
  delete out["tproxy-port"];
  delete out["routing-mark"];
  delete out["interface-name"];
  delete out["external-controller"];
  // 控制器还有 unix / pipe / routing-mark 三个变体，同样由 App 管理；
  // 留着只是噪音，其中 unix socket 在桌面端还会额外暴露本地服务。
  delete out["external-controller-unix"];
  delete out["external-controller-pipe"];
  delete out["external-controller-routing-mark"];
  delete out["external-controller-tls"];
  delete out["external-controller-cors"];
  // 内核已移除该字段，留着只会在日志里报一条 Errorln；指纹本来就逐个节点写在 client-fingerprint 上。
  delete out["global-client-fingerprint"];
  delete out["external-ui"];
  delete out["external-ui-name"];
  delete out["external-ui-url"];
  delete out["external-doh-server"];
  // 当前 iOS 仅使用内核自带协议栈；保留其余 TUN 参数。
  if (out.tun && typeof out.tun === "object" && !Array.isArray(out.tun)) {
    out.tun = { ...out.tun };
    delete out.tun.stack;
    // Clash for Apple 1.0.21 起，iPhone / iPad 忽略本机回环地址。
    delete out.tun["loopback-address"];
  } else delete out.tun;
  delete out["secret"];

  const subscriptionDNS =
    (out["dns"] && typeof out["dns"] === "object" && !Array.isArray(out["dns"]))
      ? out["dns"] : {};
  const dnsBase = OPT.preserveUserDNS ? subscriptionDNS : { hosts: subscriptionDNS.hosts };
  // 开启继承时，显式的订阅解析器优先；缺失或结构不合法时才用预设。
  const dnsPoliciesBase =
    (dnsBase["nameserver-policy"] && typeof dnsBase["nameserver-policy"] === "object" &&
      !Array.isArray(dnsBase["nameserver-policy"]))
      ? { ...dnsBase["nameserver-policy"] } : {};
  const dnsFakeFilterBase = Array.isArray(dnsBase["fake-ip-filter"]) ? dnsBase["fake-ip-filter"] : [];
  const mirrorDomains = ["+.githubusercontent.com", "+.jsdelivr.net", "+.ghfast.top", "+.ghproxy.net"];
  const mirrorResolvers = ["223.5.5.5", "119.29.29.29"];
  const dnsPoliciesGenerated = {
    // 苹果服务 / 系统推送走国内公共 DNS：不这样会在 iOS 上出现 DNS 挂死与证书异常
    "+.apple.com": ["223.5.5.5", "119.29.29.29"],
    "+.icloud.com": ["223.5.5.5", "119.29.29.29"],
    // App Store 静态资源与软件更新主域：显式走国内 DNS，跳过规则匹配直接就近取 CDN
    "+.cdn-apple.com": ["223.5.5.5", "119.29.29.29"],
    "+.mzstatic.com": ["223.5.5.5", "119.29.29.29"],
    // 规则集/订阅下载域名走国内 DNS：就近解析 CDN 节点，下载更快更稳
    ...(OPT.ruleMirror ? Object.fromEntries(mirrorDomains.map(domain => [domain, mirrorResolvers.slice()])) : {}),
    // 国内域名走国内 DoH
    "geosite:cn": ["https://dns.alidns.com/dns-query", "https://doh.pub/dns-query"],
    // DoH 服务器自身用纯 IP，跳过 bootstrap（doh.pub 交由 default-nameserver 动态解析，避免固定 IP 偶发重置）
    "dns.cloudflare.com": ["1.1.1.1", "1.0.0.1"],
    "dns.google": ["8.8.8.8", "8.8.4.4"],
    "dns.alidns.com": ["223.5.5.5", "223.6.6.6"]
  };
  const dnsFakeFilterGenerated = [
    // 用 +. 而不是 *.：Clash 的 * 只匹配一级，router.lan 能中，
    // 但 printer.office.local 这类多级 mDNS 名会漏掉、拿到 fake-ip 后连不上。
    "+.lan", "+.local", "+.home.arpa", "localhost",
    // 国内域名返回真实 IP（而不是 fake-ip）：国内 App 大量做 IP 直连/IP 校验，
    // 拿到假地址会表现为「功能一直转圈」。这份 geosite 与规则里的那份共享，不额外占内存
    "geosite:cn",
    "*.msftconnecttest.com", "+.msftncsi.com", "*.msidentity.com",
    "captive.apple.com", "+.push.apple.com", "+.apple-dns.net",
    "stun.*", "+.stun.*.*", "+.stun.*.*.*", "+.stun.*.*.*.*", "+.stun.*.*.*.*.*",
    // TURN 中继（WhatsApp / Telegram / WebRTC 语音视频通话打洞）：与 STUN 同理，
    // 必须拿真实 IP，否则中继地址是 fake-ip，通话建立失败或单向无声
    "turn.*", "+.turn.*.*", "+.turn.*.*.*", "+.turn.*.*.*.*",
    "+.facetime.apple.com",
    "+.wechat.com", "+.qq.com", "+.douyin.com", "+.snssdk.com", "+.amemv.com",
    "+.zijieapi.com", "+.bdurl.net", "+.bytegecko.com",
    // 测速需要真实 IP：拿到 fake-ip 去连测速服务器会失败或结果不准
    "+.speedtest.net", "+.ooklaserver.net", "+.speedtestcustom.com",
    // NTP 时间同步必须拿到真实 IP：返回 fake-ip 会让系统时间失准，
    // 进而引发证书校验失败（HTTPS 全报证书错误）
    "localhost.ptlogin2.qq.com", "localhost.sec.qq.com", "localhost.work.weixin.qq.com",
    "time.apple.com", "time.asia.apple.com", "time.windows.com", "time.android.com",
    "time.nist.gov", "+.ntp.org", "+.pool.ntp.org",
    "ntp.aliyun.com", "ntp.tencent.com", "ntp.ntsc.ac.cn",
    "time1.google.com", "time2.google.com", "time3.google.com",
    "time4.google.com", "time5.google.com", "time6.google.com", "time7.google.com",
    // 规则集/订阅下载域名必须返回真实 IP：内核下载器走自身 DNS，
    // 若被 fake-ip 污染会直连假地址导致全部下载失败（EOF）
    "+.githubusercontent.com", "+.github.com", "+.jsdelivr.net",
    "+.ghfast.top", "+.ghproxy.net"
  ];
  const rawFakeFilterMode = String(dnsBase["fake-ip-filter-mode"] || "blacklist").trim().toLowerCase();
  const fakeFilterMode = ["rule", "whitelist"].includes(rawFakeFilterMode) ? rawFakeFilterMode : "blacklist";
  const dns = {};
  Object.keys(dnsBase).forEach(k => { dns[k] = dnsBase[k]; });
  Object.assign(dns, {
    enable: true,
    // 开关见 OPT.dnsIPv6：关掉后 App 只拿到 A 记录，纯 v4 节点下更稳。
    ipv6: out.ipv6 !== false && OPT.dnsIPv6,
    // 显式写死（内核默认 100ms，防默认值漂移）：纯 IPv4 / 无 NAT64 时
    // AAAA 更快回落到 A。仅影响 DNS 阶段，与顶层 out.ipv6 互不冲突。
    "ipv6-timeout": 100,
    "respect-rules": true,
    "prefer-h3": false,
    "cache-algorithm": "arc",
    "enhanced-mode": "fake-ip",
    "fake-ip-filter-mode": fakeFilterMode,
    "fake-ip-range": "198.18.0.1/16",
    ...(out.ipv6 !== false && OPT.dnsIPv6 ? { "fake-ip-range6": "fdfe:dcba:9876::1/64" } : {}),
    "use-hosts": true,
    // 补强：加一枚 IPv6（AliDNS）bootstrap，纯 v6 / 无 NAT64 的网络也能起步
    "default-nameserver": ["223.5.5.5", "119.29.29.29", "2400:3200::1"],
    "nameserver": ["https://dns.cloudflare.com/dns-query", "https://dns.google/dns-query"],
    // 少数订阅需要私有解析：可在原配置的 dns.proxy-server-nameserver-policy
    // 为指定节点域名填订阅方提供的 DNS，并打开 preserveUserDNS。
    "proxy-server-nameserver": [
      "https://dns.alidns.com/dns-query",
      "https://doh.pub/dns-query"
    ],
    "direct-nameserver": [
      "https://dns.alidns.com/dns-query",
      "https://doh.pub/dns-query",
      "223.5.5.5",
      "119.29.29.29"
    ],
  });

  for (const key of ["default-nameserver", "nameserver", "proxy-server-nameserver", "direct-nameserver"]) {
    const input = dnsBase[key];
    if (Array.isArray(input) && (input.length || key === "direct-nameserver") &&
        input.every(v => typeof v === "string" && v.trim())) dns[key] = input.slice();
  }

  // DNS 二次兜底（默认关闭，见 OPT.dnsFallback 的说明）。
  // 开启后仍然显式写 geoip: false：官方「配置 fallback 后默认启用 fallback-filter、
  // geoip-code 为 cn」，不显式关掉会把所有非 CN 结果当污染，等于全量二次解析。
  if (OPT.dnsFallback) {
    dns.fallback = [
      "https://anycast.uncensoreddns.org/dns-query",
      "https://dns.quad9.net/dns-query"
    ];
    dns["fallback-filter"] = {
      geoip: false,
      ipcidr: ["240.0.0.0/4", "0.0.0.0/32", "127.0.0.0/8", "255.255.255.255/32"]
    };
  }
  // 官网：dns.listen 会额外开放 TCP/UDP DNS 服务，且不受代理 authentication、
  // allow-lan 与控制器 secret 保护，日常配置无需设置；listen-routing-mark 在
  // Apple 版本不生效。订阅里若带这两项，直接剔除。
  if (!dns.ipv6) delete dns["fake-ip-range6"];
  delete dns["listen"];
  delete dns["listen-routing-mark"];
  // 关闭二次兜底时，一并清掉订阅残留的 fallback / fallback-filter，
  // 避免「开关是关的、实际仍在二次解析」。
  if (!OPT.dnsFallback) {
    delete dns["fallback"];
    delete dns["fallback-filter"];
  }
  // mihomo 的 hosts 位于顶层而非 dns 下；若原订阅误放在 dns.hosts，迁回顶层（顶层同名键优先）
  if (dnsBase.hosts && typeof dnsBase.hosts === "object" && !Array.isArray(dnsBase.hosts) &&
    Object.keys(dnsBase.hosts).length > 0) {
    const topHosts = (out.hosts && typeof out.hosts === "object" && !Array.isArray(out.hosts)) ? out.hosts : {};
    const migrated = Object.entries(dnsBase.hosts).flatMap(([key, value]) => {
      const validated = normalizeLegacyHost(value);
      return validated === null ? [] : [[key, validated]];
    });
    const canonical = key => key.replace(/\.+$/, "").toLowerCase();
    const topKeys = new Set(Object.keys(topHosts).map(canonical));
    const candidates = new Map(migrated.filter(([key]) => !topKeys.has(canonical(key)))
      .map(([key, value]) => [canonical(key), [key, value]]));
    const all = new Map([...candidates].map(([key, pair]) => [key, pair[1]]));
    for (const [key, value] of Object.entries(topHosts)) all.set(canonical(key), value);
    const alias = value => {
      const t = Array.isArray(value) && value.length === 1 ? value[0] : value;
      return typeof t === "string" && t !== "lan" && !isHostsAddress(t) ? canonical(t) : null;
    };
    // 避免把原本不会生效的普通域名别名环带入顶层配置。
    const acyclic = new Map();
    for (const name of candidates.keys()) {
      const path = new Set();
      let next = name;
      while (next !== null && all.has(next) && !acyclic.has(next) && !path.has(next)) {
        path.add(next);
        next = alias(all.get(next));
      }
      const ok = !path.has(next) && acyclic.get(next) !== false;
      path.forEach(key => acyclic.set(key, ok));
    }
    const accepted = [...candidates].filter(([key]) => acyclic.get(key)).map(([, pair]) => pair);
    if (accepted.length) out.hosts = Object.fromEntries([...accepted, ...Object.entries(topHosts)]);
  }
  delete dns["hosts"];
  // 内核对带前缀的逗号列表只继承首个前缀。重复或混合前缀先拆开，
  // 避免把第二个前缀当名字；无前缀的普通域名键不改动。
  const splitDnsMatchers = value => {
    if (typeof value !== "string") return [value];
    const parts = value.split(",").map(part => part.trim());
    if (!parts.some(part => /^rule-set:/i.test(part))) return [value];
    let prefix = "";
    return parts.filter(Boolean).map(part => {
      const tagged = /^(rule-set|geosite):(.*)$/i.exec(part);
      if (tagged) {
        prefix = tagged[1].toLowerCase() + ":";
        return prefix + tagged[2].trim();
      }
      return prefix + part;
    });
  };
  const dnsPolicyKeys = ["nameserver-policy", "proxy-server-nameserver-policy"];
  const hasDnsRuleSet = matcher => !/^rule-set:/i.test(matcher) || isDnsRuleProvider(matcher.slice(9));
  // Run only after the generated and subscription providers have been merged.
  const cleanDnsMatchers = () => {
    dnsPolicyKeys.forEach(key => {
      const policy = dns[key];
      if (!policy || typeof policy !== "object" || Array.isArray(policy)) return;
      const ordered = new Map();
      Object.keys(policy).forEach(raw => {
        splitDnsMatchers(raw).forEach(matcher => {
          // 多键展开后重复时保留第一条，维持原先按顺序取首个匹配项的行为。
          if (!hasDnsRuleSet(matcher) || ordered.has(matcher)) return;
          ordered.set(matcher, policy[raw]);
        });
      });
      dns[key] = Object.fromEntries(ordered);
    });
    if (fakeFilterMode !== "rule" && Array.isArray(dns["fake-ip-filter"])) {
      dns["fake-ip-filter"] = uniq(dns["fake-ip-filter"].flatMap(splitDnsMatchers).filter(hasDnsRuleSet));
    }
  };
  out["dns"] = dns;

  // profile 用「合并」而不是整体覆盖：Clash 或订阅可能在 profile 里写过自己的键，
  // 整体替换会把它们静默丢掉（官方 profile 段现有 store-selected / store-fake-ip，
  // 未来新增的键也不会被这里吃掉）。
  {
    const base = (out["profile"] && typeof out["profile"] === "object" && !Array.isArray(out["profile"]))
      ? out["profile"] : {};
    const merged = {};
    Object.keys(base).forEach(k => { merged[k] = base[k]; });
    merged["store-selected"] = OPT.storeSelected;
    setDefault(merged, "store-fake-ip", true);
    out["profile"] = merged;
  }

  // SNI 嗅探：App 用「IP 直连 + TLS SNI」时（国内 App 很常见），
  // 只有嗅探出域名才能命中域名规则；否则只能靠 GEOIP 判断，容易被送进代理导致转圈。
  // override-destination 关闭：只读 SNI 做匹配，不改写连接目标，避免打断 TLS。
  // 订阅原有的 sniffer 列表需要保留，开关开启时合并进内置默认值。
  const userSniffer = (out["sniffer"] && typeof out["sniffer"] === "object" && !Array.isArray(out["sniffer"])) ? out["sniffer"] : null;
  const restoreSniffer = previousOutput && out["x-ios-override-sniffer-disabled"] === true;
  delete out["x-ios-override-sniffer-disabled"];
  if (OPT.sniffer && (restoreSniffer || userSniffer?.enable !== false)) {
    out["sniffer"] = {
      enable: true,
      "force-dns-mapping": true,
      "parse-pure-ip": true,
      "override-destination": false,
      sniff: {
        HTTP: { ports: [80, "8080-8442", "8444-8880"], "override-destination": false },
        TLS: { ports: [443, 8443] },
        QUIC: { ports: [443, 8443] }
      },
      "skip-domain": [
        "+.apple.com", "+.icloud.com", "+.mzstatic.com", "+.push.apple.com",
        "+.wechat.com", "+.qq.com", "+.gtimg.cn",
        "+.alipay.com", "+.alipayobjects.com", "+.taobao.com", "+.tmall.com",
        "+.alicdn.com", "+.aliyun.com", "+.jd.com", "+.360buyimg.com",
        "+.baidu.com", "+.bdstatic.com", "+.amap.com", "+.autonavi.com",
        "+.bilibili.com", "+.hdslb.com", "+.douyin.com", "+.snssdk.com",
        "+.amemv.com", "+.byteimg.com", "+.bytegecko.com", "+.getui.com", "+.igexin.com",
        "+.umeng.com", "+.umengcloud.com",
        // 自有加密协议的 IM：嗅探不到可用域名，跳过可避免偶发的嗅探等待/误判
        "+.whatsapp.net", "+.telegram.org"
      ]
    };
    if (userSniffer) {
      const listKeys = new Set(["skip-domain", "force-domain", "skip-src-address", "skip-dst-address"]);
      for (const [key, value] of Object.entries(userSniffer)) {
        if (key === "sniff") {
          if (value && typeof value === "object" && !Array.isArray(value)) {
            out.sniffer.sniff = { ...out.sniffer.sniff, ...value };
          }
        } else if (!listKeys.has(key) && key !== "enable") out.sniffer[key] = value;
      }
      ["skip-domain", "force-domain", "skip-src-address", "skip-dst-address"].forEach(key => {
        if (!Array.isArray(userSniffer[key])) return;
        const merged = (out["sniffer"][key] || []).slice();
        const seen = new Set(merged);
        userSniffer[key].forEach(v => {
          if (typeof v !== "string" || !v.trim()) return;
          const s = v.trim();
          if (!seen.has(s)) { seen.add(s); merged.push(s); }
        });
        if (merged.length) out["sniffer"][key] = merged;
      });
    }
  } else if (!OPT.sniffer && userSniffer) {
    // 原配置可能已经带 sniffer；不能因为开关关闭就留下 enable:true。
    if (restoreSniffer || userSniffer.enable !== false) out["x-ios-override-sniffer-disabled"] = true;
    out["sniffer"] = Object.assign({}, out["sniffer"], { enable: false });
  }

  // ---------- 3. 组容器 ----------
  const tailnetMembers = inlineNames.includes(TAILNET_NODE) ? [TAILNET_NODE, "DIRECT"] : ["DIRECT"];
  const groups = [{ name: TAILNET_GROUP, type: "select", proxies: tailnetMembers }];
  const regionCodeToGroupName = {};
  const regionalAutos = [];        // 已生成的地区组名
  const verifiedRegions = [];      // 由内联节点或 inline Provider 验证「确有节点」的地区组
  let providerOtherVerified = false;
  const hasAnyProviderNodes = hasDynamicProvider || inlineProviderMembers.length > 0;

  // 内联节点只归入「唯一命中」的地区。HK-US-01 这类多地区名称归入其他地区，
  // 因而不会被任何严格解锁组误用。
  // direct / dns / rematch 不是真正的代理：一旦进了地区组，url-test 会因为它们的延迟
  // 极低而优先选中，而地区组正是严格解锁组的成员 —— 等于把 AI 流量放回真实网络。
  // 所以它们只留在 🖥️ 全部节点 里供手动选择，不参与地区分桶，也不进 🌐 全球自动。
  const nonProxyNames = new Set(
    inlineProxies.filter(p => isNonProxyType(p.type)).map(p => p.name)
  );
  const visibleInlineNames = inlineProxies.filter(p => !isInternalNode(p)).map(p => p.name);
  const regionEligibleNames = visibleInlineNames.filter(n => !nonProxyNames.has(n));
  // 「有节点」和「有可当代理用的节点」是两件事：订阅里只有一个 type: direct 的直连节点时，
  // hasInline 为 true 但可用代理为 0。建组、挂 use 都必须按后者判断，否则会造出空组。
  const hasEligibleInline = regionEligibleNames.length > 0;
  const hasEligibleProviderNodes = hasDynamicProvider || hasEligibleInlineProvider;
  const inlineRegionBuckets = new Map();
  REGION_DEFS.forEach(region => inlineRegionBuckets.set(region.key, []));
  const ambiguousInlineNames = [];
  regionEligibleNames.forEach(name => {
    if (isAutoExcludedNode(name)) return;
    const matches = classifyRegions(name);
    if (matches.length === 1) inlineRegionBuckets.get(matches[0].key).push(name);
    else if (matches.length > 1) ambiguousInlineNames.push(name);
  });

  if (Array.isArray(OPT.keepRegions)) {
    const unknownRegions = OPT.keepRegions.filter(k => !REGION_DEFS.some(r => r.key === k));
    if (unknownRegions.length && typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] OPT.keepRegions 含未知地区 key（已忽略）：" + unknownRegions.join(", "));
    }
  }

  // 先计算地区组（不立即入数组）。
  const regionGroups = [];
  const unlockRegionGroups = [];
  const hiddenUnlockDefs = [];
  const hiddenInlineMatches = [];
  const hiddenProviderMatches = [];
  REGION_DEFS.forEach(r => {
    const whitelisted = !OPT.keepRegions || !OPT.keepRegions.length || OPT.keepRegions.includes(r.key);
    // 白名单外的安全解锁地区仍需给 AI/TikTok 建一个隐藏地区组；否则订阅只有 DE/FR/NL/MY
    // 等地区时，safeRegionGroups 会为空，严格组直接变成 REJECT。隐藏组不进入常规地区导航，
    // 只给严格解锁组使用，兼顾 iOS 组数量与可用性。
    const hiddenUnlock = !whitelisted && r.unlock;
    if (!whitelisted && !hiddenUnlock) return;
    const matched = hasInline ? inlineRegionBuckets.get(r.key).slice() : [];
    const providerMatched = inlineProviderRegionBuckets.get(r.key).slice();
    const useProvider = hasProvider && OPT.providerRegionFilter;
    const providerPotential = useProvider && (hasDynamicProvider || providerMatched.length > 0);
    // inline Provider 可以静态检查 payload；没有命中的地区不制造空组。
    // http/file Provider 内容要启动后才能知道，只能保留 use+filter 供内核筛。
    if (matched.length === 0 && !providerPotential) return;
    if (hiddenUnlock) {
      hiddenUnlockDefs.push(r);
      hiddenInlineMatches.push(...matched);
      hiddenProviderMatches.push(...providerMatched);
      return;
    }

    const g = {
      name: r.name,
      type: OPT.autoTest ? "url-test" : "select",
      proxies: matched,
      // 空组显式 REJECT（内核默认 COMPATIBLE = 直连）：避免静默直连泄漏真实 IP，
      // 让故障显性化。empty-fallback 只接受 proxy 名称，无法回退到策略组。
      "empty-fallback": "REJECT",
      icon: FLAG(r.cc)
    };
    if (OPT.autoTest) Object.assign(g, healthOptions());
    if (useProvider && (hasDynamicProvider || providerMatched.length > 0)) {
      g.use = providerNames.slice();
      g.filter = r.source;
      // 排除其他所有已知地区及假节点，保证 HK-US-01 不会同时在 HK 与 US 组中。
      g["exclude-filter"] = regionExcludeFilter(r);
      // provider 里的直连类节点脚本碰不到，只能让内核筛成员时排掉，
      // 否则它们会以极低延迟赢得 url-test，把严格解锁组的流量放回真实网络。
      g["exclude-type"] = NON_PROXY_EXCLUDE;
    }
    regionGroups.push(g);
    regionalAutos.push(r.name);
    regionCodeToGroupName[r.key] = r.name;
    if (matched.length > 0 || providerMatched.length > 0) {
      verifiedRegions.push(r.name);
    }
  });

  // 白名单之外、未识别和名称含多个地区的节点统一收在 🌍 其他地区。
  let otherGroup = null;
  {
    const keep = new Set(Array.isArray(OPT.keepRegions) ? OPT.keepRegions : []);
    const hasWhitelist = keep.size > 0;
    const assigned = new Set();
    if (hasInline) {
      regionEligibleNames.forEach(name => {
        if (isAutoExcludedNode(name) || isDomesticNode(name)) { assigned.add(name); return; }
        const matches = classifyRegions(name);
        if (matches.length === 1 && (!hasWhitelist || keep.has(matches[0].key))) assigned.add(name);
      });
    }
    const matched = hasInline ? regionEligibleNames.filter(n => !assigned.has(n)) : [];
    const excludeRegionDefs = hasWhitelist ? REGION_DEFS.filter(r => keep.has(r.key)) : REGION_DEFS;
    // Only exclude names with exactly one visible region. Mixed names belong here.
    const visibleRegion = regionAny(excludeRegionDefs);
    const excludeParts = visibleRegion
      ? ["^(?=" + regionSeen(visibleRegion) + ")(?!(?:" + multipleRegionSource(REGION_DEFS) + "))"] : [];
    excludeParts.push("(?:" + NORTH_KOREA_SOURCE + ")", "(?:" + AUTO_EXCLUDE_SOURCE + ")",
      "(?:" + DOMESTIC_SOURCE + ")");
    if (OPT.filterInfoNodes) excludeParts.push("(?:" + INFO_NODE_SOURCE + ")");
    const otherExcludeFilter = excludeParts.join("|");

    const useProvider = hasProvider && OPT.providerRegionFilter;
    // 必须用 eligible（已排除 direct / dns / rematch）：这些节点既进不了地区组，
    // 也会被 exclude-type 挡在 🌍 其他地区 之外，拿它们判断「是否需要建这个组」
    // 只会造出一个运行时 0 成员的组。
    const providerInlineOther = inlineProviderEligibleNames.some(name => {
      if (isAutoExcludedNode(name) || isDomesticNode(name)) return false;
      const matches = classifyProviderRegions(name);
      return !(matches.length === 1 && (!hasWhitelist || keep.has(matches[0].key)));
    });
    const providerOtherPotential = useProvider && (hasDynamicProvider || providerInlineOther);
    if (matched.length > 0 || providerOtherPotential) {
      otherGroup = {
        name: OTHER_REGIONS,
        type: OPT.autoTest ? "url-test" : "select",
        proxies: matched,
        // 同地区组：空组宁可拒绝，也不静默直连（empty-fallback 不支持填策略组）
        "empty-fallback": "REJECT",
        icon: QURE("Available_1")
      };
      if (OPT.autoTest) Object.assign(otherGroup, healthOptions());
      if (useProvider && (hasDynamicProvider || providerInlineOther)) {
        otherGroup.use = providerNames.slice();
        // 不设 filter: anyRegion，仅用 exclude-filter 排除已建组的白名单地区与假节点，
        // 从而把未命名地区（如「专线-01」）或冷门国家的 Provider 节点一并兜底收入 🌍 其他地区。
        if (otherExcludeFilter) otherGroup["exclude-filter"] = otherExcludeFilter;
        otherGroup["exclude-type"] = NON_PROXY_EXCLUDE;
      }
      providerOtherVerified = providerInlineOther;
      // 不加入 verifiedRegions：该组可能含香港/俄罗斯节点，
      // 绝不能进入锁区组的候选池。
    }
  }

  const verifiedSet = new Set(verifiedRegions);

  // 3.1 🖥️ 全部节点
  {
    const g = {
      name: ALL_NODES,
      type: "select",
      // 这里故意不过滤 direct / dns / rematch（要能手动选到它们），因此不能靠 exclude-type
      // 保证有成员：动态 provider 的内容若被 exclude-filter 全判成假节点，组会变成空组。
      // empty-fallback 只在真的筛空时生效，有成员时不影响任何行为。
      "empty-fallback": "REJECT",
      icon: QURE("Server")
    };
    g.proxies = visibleInlineNames.slice();
    if (hasAnyProviderNodes) {
      g.use = providerNames.slice();
      if (OPT.filterInfoNodes) g["exclude-filter"] = INFO_NODE_SOURCE;
    }
    if (g.proxies.length === 0 && !g.use) g.proxies = ["REJECT"];
    groups.push(g);
  }

  // 3.2 🌐 全球自动：对全部节点做延迟测速；不用于任何严格锁区组。
  //     建组与挂 use 都按「排除非代理、国内节点与高倍率/游戏/校园/朝鲜后仍有候选」判断，
  //     避免所有节点均被排除时造出 proxies 空且无 use（或运行时必空）的空策略组。
  const globalEligibleInlineNames = hasEligibleInline
    ? regionEligibleNames.filter(n => !isAutoExcludedNode(n) && !isDomesticNode(n))
    : [];
  const hasGlobalEligibleInline = globalEligibleInlineNames.length > 0;
  const hasGlobalEligibleInlineProvider = possibleProviderMembers.some(
    n => n.name === null || (!isNonProxyType(n.node.type) && !isAutoExcludedNode(n.name) && !isDomesticNode(n.name))
  );
  const hasGlobalEligibleProviderNodes = hasDynamicProvider || hasGlobalEligibleInlineProvider;
  const verifiedGlobalProviderNames = inlineProviderEligibleNames.filter(
    n => !isAutoExcludedNode(n) && !isDomesticNode(n)
  );
  let globalAuto = null;
  if ((hasGlobalEligibleInline || hasGlobalEligibleProviderNodes) && OPT.autoTest) {
    globalAuto = {
      name: GLOBAL_AUTO,
      type: "url-test",
      proxies: globalEligibleInlineNames.slice(),
      // 兜底：即使成员被筛空，也明确拒绝而不是走 COMPATIBLE（=直连）
      "empty-fallback": "REJECT",
      icon: QURE("Auto")
    };
    Object.assign(globalAuto, healthOptions());
    if (hasGlobalEligibleProviderNodes) {
      globalAuto.use = providerNames.slice();
      globalAuto["exclude-filter"] = [NORTH_KOREA_SOURCE, AUTO_EXCLUDE_SOURCE, DOMESTIC_SOURCE,
        ...(OPT.filterInfoNodes ? [INFO_NODE_SOURCE] : [])].map(s => "(?:" + s + ")").join("|");
      globalAuto["exclude-type"] = NON_PROXY_EXCLUDE;
    }
    groups.push(globalAuto);
  }

  if (hiddenUnlockDefs.length > 0) {
    const hiddenKeys = new Set(hiddenUnlockDefs.map(r => r.key));
    const hiddenFilter = hiddenUnlockDefs.map(r => "(?:" + r.source + ")").join("|");
    const hiddenExclude = REGION_DEFS.filter(r => !hiddenKeys.has(r.key)).map(r => "(?:" + r.source + ")");
    const hiddenMultiple = multipleRegionSource(hiddenUnlockDefs);
    if (hiddenMultiple) hiddenExclude.push("^(?:" + hiddenMultiple + ")");
    hiddenExclude.push("(?:" + NORTH_KOREA_SOURCE + ")", "(?:" + AUTO_EXCLUDE_SOURCE + ")");
    if (OPT.filterInfoNodes) hiddenExclude.push("(?:" + INFO_NODE_SOURCE + ")");
    const hiddenGroup = { name: HIDDEN_SAFE_REGIONS, type: OPT.autoTest ? "url-test" : "select", hidden: true, proxies: uniq(hiddenInlineMatches), "empty-fallback": "REJECT", icon: QURE("Available_1") };
    if (OPT.autoTest) Object.assign(hiddenGroup, healthOptions());
    const hiddenUse = hasProvider && OPT.providerRegionFilter && (hasDynamicProvider || hiddenProviderMatches.length > 0);
    if (hiddenUse) { hiddenGroup.use = providerNames.slice(); hiddenGroup.filter = hiddenFilter; hiddenGroup["exclude-filter"] = hiddenExclude.join("|"); hiddenGroup["exclude-type"] = NON_PROXY_EXCLUDE; }
    if (hiddenInlineMatches.length || hiddenProviderMatches.length) {
      verifiedSet.add(HIDDEN_SAFE_REGIONS);
    }
    unlockRegionGroups.push(hiddenGroup);
  }

  // 3.3 地区组（url-test；关闭 OPT.autoTest 时退回 select）
  //     常规白名单组进入导航；隐藏安全组只供严格解锁组引用。
  regionGroups.forEach(g => groups.push(g));
  unlockRegionGroups.forEach(g => groups.push(g));

  // 3.4 🌍 其他地区，同样在控制组之前建好。
  //     白名单外的冷门地区（荷兰/德国/马来西亚…）、未识别和多地区节点都收在这里，
  //     所以要让它出现在总出口里，否则这些节点只能去 🖥️ 全部节点 里找。
  if (otherGroup) groups.push(otherGroup);

  if (otherGroup) regionalAutos.push(OTHER_REGIONS);

  // 手选组没有历史选择时取首项。把可证实有成员的组提到前面，保留各档内的原顺序。
  const isVerifiedRegion = name => verifiedSet.has(name) ||
    (name === OTHER_REGIONS && (otherGroup?.proxies.length > 0 || providerOtherVerified));
  const manualRegionOrder = names => OPT.autoTest ? names : [
    ...names.filter(isVerifiedRegion), ...names.filter(name => !isVerifiedRegion(name))
  ];
  const preferred = uniq((PREFERRED_ORDER[GATE_NAME] || [])
    .map(c => regionCodeToGroupName[c]).filter(name => name && verifiedSet.has(name)));
  // 自动测速关闭且无任何地区组时，保留隐藏备用代理池供默认代理首项使用，
  // 避免普通出口默认落到含 direct / reject 伪节点的 🖥️ 全部节点，也不产生无人引用的孤立组。
  let manualPool = null;
  if (!globalAuto && !preferred.length && !regionalAutos.length &&
      (hasGlobalEligibleInline || hasGlobalEligibleProviderNodes)) {
    manualPool = {
      name: MANUAL_PROXY_POOL, type: "select", hidden: true,
      proxies: globalEligibleInlineNames.slice(), "empty-fallback": "REJECT"
    };
    if (hasGlobalEligibleProviderNodes) {
      manualPool.use = providerNames.slice();
      manualPool["exclude-type"] = NON_PROXY_EXCLUDE;
      manualPool["exclude-filter"] = [NORTH_KOREA_SOURCE, AUTO_EXCLUDE_SOURCE, DOMESTIC_SOURCE,
        ...(OPT.filterInfoNodes ? [INFO_NODE_SOURCE] : [])].map(s => "(?:" + s + ")").join("|");
    }
    groups.push(manualPool);
  }
  // 主出口与兜底解耦：默认代理首项直接指向 🌐 全球自动（延迟择优 + 宕机自动切），
  // 关闭自动测速时落到首个偏好地区组或备用代理池；不再把「🛡️ 兜底策略」放在主出口首位。
  // 无全球自动/偏好地区组/地区组/备用池（空订阅或节点全被排除）时首项放 REJECT，
  // 避免 MATCH 经兜底落到全部节点直连/走国内节点；全部节点仍在成员后部可手动选。
  const hasQualifiedExit = !!(globalAuto || preferred.length || regionalAutos.length || manualPool);
  const defaultRegions = manualRegionOrder(uniq([...preferred, ...regionalAutos]));
  const defaultProxy = {
    name: DEFAULT_PROXY, type: "select", icon: QURE("Proxy"),
    proxies: uniq([
      hasQualifiedExit ? null : "REJECT",
      globalAuto ? GLOBAL_AUTO : null,
      ...defaultRegions,
      manualPool ? MANUAL_PROXY_POOL : null,
      ALL_NODES,
      "DIRECT"
    ])
  };
  groups.splice(groups.findIndex(g => g.name === ALL_NODES) + 1, 0, defaultProxy);
  if (OPT.keepGate) {
    const legacyGate = { name: GATE_NAME, type: "select", icon: QURE("Final"), proxies: [DEFAULT_PROXY] };
    if (OPT.gateFirst) groups.splice(groups.indexOf(defaultProxy) + 1, 0, legacyGate);
    else groups.push(legacyGate);
  }
  const gateMember = DEFAULT_PROXY;

  // 3.6 严格解锁安全池
  //     只引用 unlock=true 的地区组；provider 模式下这些组通过 filter +
  //     exclude-filter 排他筛选，内联模式下只包含唯一地区命中的节点。
  const safePreferredCodes = uniq([
    ...(PREFERRED_ORDER["🤖 AI 服务"] || []),
    ...(PREFERRED_ORDER["🤖 ChatGPT"] || []),
    ...REGION_DEFS.filter(r => r.unlock).map(r => r.key)
  ]);
  const safeRegionGroups = uniq([
    ...safePreferredCodes
      .map(code => regionCodeToGroupName[code])
      .filter(name => name && (verifiedSet.has(name) || hasDynamicProvider)),
    ...(hiddenUnlockDefs.length && (verifiedSet.has(HIDDEN_SAFE_REGIONS) || hasDynamicProvider)
      ? [HIDDEN_SAFE_REGIONS] : [])
  ]);
  // 注意 REJECT 的位置：fallback 组在「所有成员都不可用」时返回首位成员（findAliveProxy），
  // 不会自动落到末位 REJECT。因此 REJECT 只在 safeRegionGroups 为空时可能成为首位
  // （那样整组直接快速拒绝）；safeRegionGroups 非空时，流量会优先尝试这些地区组。
  let safeFallbackGroup = null;
  if (OPT.autoTest && OPT.unlockSafeFallback && safeRegionGroups.length) {
    safeFallbackGroup = {
      name: SAFE_UNLOCK,
      type: "fallback",
      icon: QURE("Final"),
      proxies: uniq([...safeRegionGroups, "REJECT"])
    };
    Object.assign(safeFallbackGroup, healthOptions(false));
    groups.push(safeFallbackGroup);
  }

  // 3.7 共享验证/语音安全组。Turnstile 与 LiveKit 不属于 OpenAI 独占域名，
  //     单列后可避免把第三方站点强行送进 ChatGPT 组。
  let sharedSafeGroup = null;
  // 无安全地区组时不造该组：它只会剩 REJECT，而 Turnstile / LiveKit 是全网
  // 共用的人机验证域名，拦掉会让所有 Cloudflare 站点登录失败。此时退回普通出口。
  if (OPT.sharedSafeGroup && (safeFallbackGroup || safeRegionGroups.length)) {
    sharedSafeGroup = {
      name: SHARED_SAFE,
      type: "select",
      icon: QURE("Available_1"),
      proxies: uniq([
        DEFAULT_PROXY,
        ...(safeFallbackGroup ? [SAFE_UNLOCK] : []),
        ...manualRegionOrder(safeRegionGroups),
        "REJECT"
      ])
    };
    groups.push(sharedSafeGroup);
  }

  // 3.8 服务策略组
  const serviceDefs = OPT.compactGroups
    ? [...SERVICE_DEFS.filter(s => !COMPACT_ALIAS[s.name] || COMPACT_STANDALONE.has(s.name)), ...COMPACT_MERGED]
    : SERVICE_DEFS;
  serviceDefs.forEach(srv => {
    const isStrictUnlock = Boolean(srv.unlock || STRICT_UNLOCK_GROUPS.has(srv.name));
    const preferredAll = ((srv.order || PREFERRED_ORDER[srv.name]) || [])
      .map(c => regionCodeToGroupName[c])
      .filter(name => name && (isStrictUnlock || name !== HIDDEN_SAFE_REGIONS));
    const preferredVerified = preferredAll.filter(n => verifiedSet.has(n));
    const preferredRest = preferredAll.filter(n => !verifiedSet.has(n));

    let proxies;
    // 严格锁区与 OPT.personal 解耦：personal 只控制「常规组的地区排序偏好」，
    // 不能因为关掉排序就把 ChatGPT / TikTok 的锁区保护一起关掉（那会允许落香港）。
    if (isStrictUnlock) {
      // 严格锁区：候选只来自 unlock=true 的地区组。先放安全跨区 fallback，
      // 再按服务偏好列出各安全地区，组内仍可手动固定国家。
      const preferredSafe = preferredAll.filter(n => safeRegionGroups.includes(n));
      const safeOrdered = manualRegionOrder(uniq([...preferredSafe, ...safeRegionGroups]));
      proxies = uniq([
        ...(safeFallbackGroup ? [SAFE_UNLOCK] : []),
        ...safeOrdered,
        "REJECT"
      ]);
    } else if (OPT.personal) {
      // 常规：默认代理 → 全球自动和偏好地区；用户仍可手动覆盖。
      proxies = uniq([
        gateMember,
        ...(globalAuto ? [GLOBAL_AUTO] : []),
        ...manualRegionOrder(uniq([...preferredVerified, ...preferredRest, ...regionalAutos])),
        ALL_NODES,
        "DIRECT"
      ]);
    } else {
      proxies = uniq([
        gateMember,
        ...(globalAuto ? [GLOBAL_AUTO] : []),
        ...manualRegionOrder(regionalAutos),
        ALL_NODES,
        "DIRECT"
      ]);
    }

    // 无论 OPT.personal 是否开启，只要属于 directFirst 的常规服务组都保持 DIRECT 置顶。
    if (!isStrictUnlock && OPT.directFirst.includes(srv.name)) {
      proxies = uniq(["DIRECT", ...proxies]);
    }

    if (proxies.length === 0) proxies = ["DIRECT"];

    const srvGroup = { name: srv.name, type: "select", proxies };
    if (srv.icon) srvGroup.icon = srv.icon;
    groups.push(srvGroup);
  });

  // 3.9 APNs：📡 APNs 代理兜底 负责跨地区自动 fallback；
  //     🍎 苹果推送 使用 select，避免 DIRECT 参与 gstatic.com 测速超时而误切到代理。
  //     当没有任何单地区组但存在其他地区/全球自动时，回退使用它们作为代理候选。
  const visibleSafeRegions = safeRegionGroups.filter(name => name !== HIDDEN_SAFE_REGIONS);
  const apnsRegionCandidates = uniq([
    ...visibleSafeRegions,
    ...regionalAutos.filter(name => name !== OTHER_REGIONS && name !== HIDDEN_SAFE_REGIONS)
  ]);
  const apnsCandidates = apnsRegionCandidates.length
    ? manualRegionOrder(apnsRegionCandidates)
    : uniq([
        ...(otherGroup ? [OTHER_REGIONS] : []),
        ...(globalAuto ? [GLOBAL_AUTO] : [])
      ]);
  let apnsFallback = null;
  if (OPT.autoTest && apnsCandidates.length) {
    apnsFallback = {
      name: APNS_FALLBACK,
      type: "fallback",
      icon: QURE("Apple_2"),
      proxies: apnsCandidates
    };
    Object.assign(apnsFallback, healthOptions(false));
    groups.push(apnsFallback);
  }
  groups.push({
    name: APPLE_PUSH,
    type: "select",
    icon: QURE("Apple_2"),
    proxies: OPT.applePushProxyFirst
      ? uniq([...(apnsFallback ? [APNS_FALLBACK] : []), ...apnsCandidates, "DIRECT",
          ...(gateMember ? [gateMember] : [])])
      : uniq(["DIRECT", ...(apnsFallback ? [APNS_FALLBACK] : []), ...apnsCandidates,
          ...(gateMember ? [gateMember] : [])])
  });

  // 3.10 🛡️ 兜底策略：专职承接规则表末尾的 MATCH（漏网之鱼）。
  // 默认首项跟随 🚀 默认代理（黑名单模式）；需要白名单模式时只需把本组切为 DIRECT，
  // 完全不影响 YouTube / Google / GitHub 等已分流服务；同时省去一层冗余健康探测。
  groups.push({
    name: FALLBACK_MAIN,
    type: "select",
    icon: QURE("Final"),
    proxies: uniq([
      DEFAULT_PROXY,
      "DIRECT",
      globalAuto ? GLOBAL_AUTO : null,
      ...defaultRegions,
      ALL_NODES,
      "REJECT"
    ])
  });

  // 生成策略组优先；只有 OPT.preserveUserGroups=true 时才保留订阅自带的策略组，
  // 并同步清洗其内部成员（映射改名节点、剥离已过滤的假节点或不存在的旧策略组/provider，全空时拒绝）。
  const generatedGroupNames = new Set(groups.map(g => g.name));
  // 判环必须放在这里，而且只对「真正会被保留」的候选组跑：
  // 与脚本生成组同名的订阅组会在下面被顶替丢弃，如果把它算进图里，
  // 「订阅版"🇺🇸 美国" -> MyUSGroup」和「MyUSGroup -> 🇺🇸 美国」就会被拼成一个假环，
  // 把本来能用的 MyUSGroup 连同它的规则一起删掉。脚本生成的组不引用订阅自定义组，
  // 所以它们不可能与订阅组构成环。
  const cycleCandidates = OPT.preserveUserGroups
    ? subscriptionGroups.filter(g =>
        g && typeof g === "object" && typeof g.name === "string" &&
        g.name.trim() && !generatedGroupNames.has(g.name.trim()) &&
        // 缺 type 或类型非法的组会让内核直接拒载（unset fields: type / unsupported type）
        new Set(["select", "url-test", "fallback", "load-balance"]).has(String(g.type || "").trim().toLowerCase())
      )
    : [];
  const cycleDeps = (n) => {
    const g = cycleCandidates.find(x => x.name.trim() === n);
    return Array.isArray(g && g.proxies)
      ? g.proxies.filter(m => typeof m === "string").map(m => m.trim())
      : [];
  };
  // 自环（A -> A）不必在这里判：下面的成员清洗会先把「指向自己的成员」去掉
  // （.filter(m => m !== copy.name)），带节点的自环组会退化成只剩其它成员的可组，
  // 纯自环组退化成 REJECT；整组丢弃反而会连带删掉指向它的规则，得不偿失。
  // 内核的 DagSort 报 loop 只针对长度 > 1 的互环，这里与它保持一致。
  const removedCycleGroupNames = findCycleNodes(cycleCandidates.map(g => g.name.trim()), cycleDeps);
  const removedCycleGroupSet = new Set(removedCycleGroupNames);
  const rawKeptUserGroups = cycleCandidates.filter(g => !removedCycleGroupSet.has(g.name.trim()));
  const loggedRelayGroups = removedRelayGroupNames.filter(n => !generatedGroupNames.has(n));
  const loggedDuplicateGroups = removedDuplicateGroupNames.filter(n => !generatedGroupNames.has(n));
  if (loggedDuplicateGroups.length > 0 &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已剔除订阅中的同名重复策略组（内核会报 duplicate group name 并拒绝加载）：" +
      loggedDuplicateGroups.join(", ") + "；每个名字保留第一份。");
  }
  const loggedCycleGroups = removedCycleGroupNames.filter(n => !generatedGroupNames.has(n));
  if (loggedCycleGroups.length > 0 &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已剔除订阅中互相成环的策略组（内核会报 loop is detected 并拒绝加载）：" +
      loggedCycleGroups.join(", ") + "；指向它们的成员与规则会一并丢弃。");
  }
  if (loggedRelayGroups.length > 0 &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已剔除订阅中的 relay 组（内核已移除该类型，请改用 dialer-proxy）：" +
      Array.from(new Set(loggedRelayGroups)).join(", "));
  }
  const allCandidateGroupNames = new Set([
    ...generatedGroupNames,
    ...rawKeptUserGroups.map(g => g.name.trim())
  ]);
  const validMemberPool = new Set([
    "DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE", "GLOBAL",
    ...inlineNames,
    ...allCandidateGroupNames
  ]);
  const validProviderSet = new Set(providerNames);
  const keptUserGroups = rawKeptUserGroups.map(g => {
    const copy = {};
    Object.keys(g).forEach(k => { copy[k] = g[k]; });
    copy.name = g.name.trim();
    copy.type = String(g.type).trim().toLowerCase();
    const empty = copy["empty-fallback"];
    if (typeof empty === "string" && empty) {
      const target = renamedInline.get(empty) || empty;
      copy["empty-fallback"] = inlineNames.includes(target) ||
        ["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE"].includes(target)
        ? target : "REJECT";
    }
    if (Array.isArray(copy.use)) {
      const cleanedUse = uniq(
        copy.use
          .filter(u => typeof u === "string" && u.trim())
          .map(u => renamedProviders.get(u.trim()) || u.trim())
          .filter(u => validProviderSet.has(u))
      );
      if (cleanedUse.length > 0) copy.use = cleanedUse;
      else delete copy.use;
    }
    const cleanedProxies = Array.isArray(copy.proxies)
      ? uniq(
          copy.proxies
            .filter(m => typeof m === "string" && m.trim())
            .map(m => {
              const trimmed = m.trim();
              return validMemberPool.has(trimmed) ? trimmed : (renamedInline.get(trimmed) || trimmed);
            })
            .filter(m => m !== copy.name && validMemberPool.has(m))
        )
      : [];
    if (copy["include-all-proxies"] && !hasInline) delete copy["include-all-proxies"];
    if (copy["include-all-providers"] && !hasAnyProviderNodes) delete copy["include-all-providers"];
    if (copy["include-all"] && !(hasInline || hasAnyProviderNodes)) delete copy["include-all"];
    const hasEffectiveIncludeAll = Boolean(
      (copy["include-all"] && (hasInline || hasAnyProviderNodes)) ||
      (copy["include-all-proxies"] && hasInline) ||
      (copy["include-all-providers"] && hasAnyProviderNodes)
    );
    const hasEffectiveExternal = Boolean(
      (Array.isArray(copy.use) && copy.use.length > 0) ||
      hasEffectiveIncludeAll
    );
    if (!hasEffectiveExternal && cleanedProxies.length === 0) {
      delete copy["include-all"];
      delete copy["include-all-proxies"];
      delete copy["include-all-providers"];
      copy.proxies = ["REJECT"];
    } else if (Array.isArray(copy.proxies) || cleanedProxies.length > 0) {
      copy.proxies = cleanedProxies;
    }
    return copy;
  });
  out["proxy-groups"] = [...groups, ...keptUserGroups];

  // Only top-level nodes and actual groups are visible as dialer targets.
  // Keep the existing top-level node rename mapping, never remap to a Provider member.
  const remapDialer = obj => {
    const name = obj["dialer-proxy"];
    if (typeof name === "string" && name.trim()) {
      const target = name.trim();
      obj["dialer-proxy"] = validMemberPool.has(target) ? target : (renamedInline.get(target) || target);
    }
  };
  inlineProxies.forEach(remapDialer);
  providerNames.forEach(k => {
    const prov = activeProviders[k];
    remapDialer(prov);
    if (prov.override && typeof prov.override === "object" && !Array.isArray(prov.override)) {
      prov.override = { ...prov.override };
      remapDialer(prov.override);
    }
    if (isInlineProvider(prov)) prov.payload.forEach(remapDialer);
  });

  const resolveDownloadTarget = value => {
    const name = typeof value === "string" ? value.trim() : "";
    const target = validMemberPool.has(name) ? name : renamedInline.get(name);
    return target && validMemberPool.has(target) ? target : "";
  };
  for (const name of providerNames) {
    const p = activeProviders[name];
    if (p.type !== "http" || p.proxy == null || p.proxy === "") continue;
    const target = resolveDownloadTarget(p.proxy);
    if (!target) retry.set("provider:" + name, "节点集 " + name + "：下载出站不存在（不改走直连）");
    else p.proxy = target;
  }
  if (retry.size) return null;

  // 没有显式前置代理的普通订阅，不构建拨号依赖图。
  const hasDialer = value => value != null && value !== "";
  // The override runs after the provider-level dialer and can replace it, even with an empty string.
  const providerDialer = p => p.override?.["dialer-proxy"] ?? p["dialer-proxy"];
  const setsProviderDialer = p => p.override?.["dialer-proxy"] != null || hasDialer(p["dialer-proxy"]);
  if (inlineProxies.some(p => hasDialer(p["dialer-proxy"])) || providerNames.some(k => {
    const p = activeProviders[k];
    if (providerMembers.has(k) && opaqueProviderOverride(p)) return false;
    return hasDialer(providerDialer(p)) || (!setsProviderDialer(p) &&
      providerMembers.get(k)?.some(m => hasDialer(m.node["dialer-proxy"])));
  })) {
    // 按实际生成的组建图，不按可能已被丢弃的输入组建图。
    const deps = new Map();
    const reasons = new Map();
    const topRefs = new Map();
    const nodeIds = inlineNames.map(n => "node:" + n);
    const topTypes = new Map(inlineProxies.map(p => [p.name, groupProxyType(p.type)]));
    out["proxy-groups"].forEach(g => topTypes.set(g.name, groupProxyType(g.type)));
    const memberId = (k, m) => "member:" + k + "\u0000" + m.node.name;
    const terminalDialers = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE"]);
    inlineNames.forEach(n => topRefs.set(n, "node:" + n));
    out["proxy-groups"].forEach(g => topRefs.set(g.name, "group:" + g.name));
    if (!topRefs.has("GLOBAL")) {
      topRefs.set("GLOBAL", "group:GLOBAL");
      deps.set("group:GLOBAL", [...nodeIds, ...out["proxy-groups"].map(g => "group:" + g.name)]);
    }
    const records = new Map();
    const dial = (id, value, label) => {
      records.set(id, label);
      const edges = [];
      if (value !== undefined && value !== null && value !== "") {
        if (typeof value !== "string" || (!terminalDialers.has(value) && !topRefs.has(value))) {
          reasons.set(id, label + "：前置代理不可用");
        } else if (topRefs.has(value)) edges.push(topRefs.get(value));
      }
      deps.set(id, edges);
    };
    inlineProxies.forEach(p => dial("node:" + p.name, p["dialer-proxy"], p.name));
    providerNames.forEach(k => {
      const p = activeProviders[k];
      const members = providerMembers.get(k);
      if (members && opaqueProviderOverride(p)) return; // expression can change name, type and dialer
      const id = "provider:" + k;
      dial(id, providerDialer(p), "Provider " + k);
      if (members && !setsProviderDialer(p)) {
        members.forEach(m => dial(memberId(k, m), m.node["dialer-proxy"], k + "/" + (m.name ?? m.node.name)));
      }
    });
    out["proxy-groups"].forEach(g => {
      // Explicit members bypass the positive filter, but still get name/type exclusions.
      const edges = [];
      const addTop = (n, explicit) => {
        if (topRefs.has(n) && filterMembership(g, n, topTypes.get(n), explicit) !== false) edges.push(topRefs.get(n));
      };
      if (Array.isArray(g.proxies)) g.proxies.forEach(n => addTop(n, true));
      if (g["include-all"] || g["include-all-proxies"]) {
        inlineProxies.forEach(p => { if (!isInternalNode(p)) addTop(p.name, false); });
      }
      const empty = g["empty-fallback"];
      if (typeof empty === "string" && topRefs.has(empty)) edges.push(topRefs.get(empty));
      const uses = g["include-all"] || g["include-all-providers"] ? providerNames : (Array.isArray(g.use) ? g.use : []);
      uses.forEach(k => {
        const p = activeProviders[k];
        if (!p) return;
        const pid = "provider:" + k;
        const members = providerMembers.get(k);
        if (!members) { edges.push(pid); return; }
        if (opaqueProviderOverride(p)) return;
        // A filter we cannot model is not proof that an edge is absent.
        const applicable = members.filter(m => filterMembership(g, m.name, groupProxyType(m.node.type)) !== false);
        if (setsProviderDialer(p)) { if (applicable.length) edges.push(pid); }
        else applicable.forEach(m => edges.push(memberId(k, m)));
      });
      deps.set("group:" + g.name, edges);
    });
    const loops = findCycleNodes(Array.from(deps.keys()), id => deps.get(id));
    loops.concat(nodeIds.filter(id => deps.get(id).includes(id))).forEach(id => {
      if (records.has(id)) reasons.set(id, records.get(id) + "：前置代理链成环");
    });
    if (reasons.size) {
      reasons.forEach((why, id) => retry.set(id, why));
      return null;
    }
  }


  // ---------- 4. Rule Providers（先于规则合并，用于核验订阅 RULE-SET 是否存在） ----------
  const validExistingRuleProviders = Object.fromEntries(Object.entries(existingRuleProviders).flatMap(([name, v]) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return [];
    const type = String(v.type || "").trim().toLowerCase();
    const behavior = String(v.behavior || "").trim().toLowerCase();
    const format = String(v.format || "yaml").trim().toLowerCase();
    if (!PROVIDER_TYPES.has(type) || !["domain", "ipcidr", "classical"].includes(behavior) ||
      !["yaml", "text", "mrs"].includes(format) || (format === "mrs" && behavior === "classical")) return [];
    if (type === "http" && (typeof v.url !== "string" || !v.url.trim())) return [];
    if (type === "file" && (typeof v.path !== "string" || !v.path.trim())) return [];
    if (type === "inline" && !Array.isArray(v.payload)) return [];
    const cleaned = { ...v, type, behavior, format };
    // 内核要求 header 为 map[string][]string；字符串值转为数组，非法值丢弃。
    if ("header" in cleaned) {
      const h = cleaned.header;
      const fixed = {};
      if (h && typeof h === "object" && !Array.isArray(h)) {
        Object.keys(h).forEach(hk => {
          const hv = h[hk];
          const arr = (Array.isArray(hv) ? hv : [hv]).filter(x => typeof x === "string" || typeof x === "number").map(String);
          if (arr.length) fixed[hk] = arr;
        });
      }
      if (Object.keys(fixed).length) cleaned.header = fixed; else delete cleaned.header;
    }
    return [[name, cleaned]];
  }));
  const generatedRuleProviders = {
    Apple_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("apple")
    },
    iCloud: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("icloud")
    },
    AdvertisingLite: {
      type: "http", behavior: "classical", format: "yaml", interval: 86400,
      url: REPO_RAW("Rules/AdvertisingLite.yaml")
    },
    AdvertisingLite_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/AdvertisingLite_Domain.mrs")
    },
    Privacy_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Privacy_Domain.mrs")
    },
    ACL4SSR_BanAD: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: R("https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/mrs/BanAD_domain.mrs")
    },
    ACL4SSR_BanProgramAD: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: R("https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/mrs/BanProgramAD_domain.mrs")
    },
    ACL4SSR_BanProgramAD_IP: {
      type: "http", behavior: "ipcidr", format: "mrs", interval: 86400,
      url: R("https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/mrs/BanProgramAD_ip.mrs")
    },
    ChinaMax_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/ChinaMax_Domain.mrs")
    },
    ChinaMax_IP: {
      type: "http", behavior: "ipcidr", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/ChinaMax_IP.mrs")
    },
    Microsoft: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("microsoft")
    },
    Copilot_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Copilot_Domain.mrs")
    },
    Copilot_IP: {
      type: "http", behavior: "ipcidr", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Copilot_IP.mrs")
    },
    Emby: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Emby_Domain.mrs")
    },
    Pixiv_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Pixiv_Domain.mrs")
    },
    LinkedIn_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/LinkedIn_Domain.mrs")
    },
    // ★ 补强规则集（上游维护，覆盖手写清单的遗漏）
    YouTube_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("youtube")
    },
    Netflix_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("netflix")
    },
    Netflix_IP: {
      type: "http", behavior: "ipcidr", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Netflix_IP.mrs")
    },
    Spotify_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("spotify")
    },
    TikTok_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("tiktok")
    },
    OpenAI_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("openai")
    },
    Gemini_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("google-gemini")
    },
    Anthropic_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("anthropic")
    },
    Grok_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Grok_Domain.mrs")
    },
    Google_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: REPO_RAW("MRS/Google_Domain.mrs")
    },
    Amazon_Domain: {
      type: "http", behavior: "domain", format: "mrs", interval: 86400,
      url: META_GEOSITE("amazon")
    }
  };
  const previousProviders = new Map();
  if (previousOutput) {
    const recorded = marked && Array.isArray(marker.providers) ? new Set(marker.providers) : null;
    const currentRoot = repoRoot(OPT.repository);
    for (const [key, provider] of Object.entries(validExistingRuleProviders)) {
      if (recorded && !recorded.has(key)) continue;
      const name = key.replace(/^__clash_ios_builtin_(.+?)(?:_\d+)?$/, "$1");
      const source = generatedRuleProviders[name];
      if (!source?.url || provider.type !== "http" || provider.behavior !== source.behavior ||
          provider.format !== source.format || provider.interval !== source.interval) continue;
      let origin = source.url.slice(OPT.ruleMirror.length);
      if (origin.startsWith(currentRoot)) {
        const previousRepo = marked && typeof marker.repository === "string" ? marker.repository :
          provider.url.match(/https:\/\/raw\.githubusercontent\.com\/([\w.-]+\/[\w.-]+)\/refs\/heads\/main\//)?.[1];
        if (previousRepo) origin = repoRoot(previousRepo) + origin.slice(currentRoot.length);
      }
      if (!provider.url.endsWith(origin) || Object.keys(provider).some(field =>
          field !== "proxy" && !Object.prototype.hasOwnProperty.call(source, field))) continue;
      previousProviders.set(key, name);
      delete validExistingRuleProviders[key];
    }
  }
  if (!OPT.blockAds) {
    delete generatedRuleProviders.AdvertisingLite;
    delete generatedRuleProviders.AdvertisingLite_Domain;
  }
  if (!OPT.blockTrackers) delete generatedRuleProviders.Privacy_Domain;
  if (!OPT.blockProgramAds) {
    delete generatedRuleProviders.ACL4SSR_BanAD;
    delete generatedRuleProviders.ACL4SSR_BanProgramAD;
    delete generatedRuleProviders.ACL4SSR_BanProgramAD_IP;
  }
  const canBootstrapByProxy = inlineProxies.some(p => !isInternalNode(p) && !isNonProxyType(p.type) &&
    (!p["dialer-proxy"] || p["dialer-proxy"] === "DIRECT"));
  const rawRuleProxy = typeof OPT.ruleProxy === "string" ? OPT.ruleProxy.trim() : "";
  const effectiveRuleProxy = OPT.ruleMirror ? "" : OPT.ruleProxy == null
    ? (hasQualifiedExit && canBootstrapByProxy && !hasDynamicProvider ? DEFAULT_PROXY : "")
    : rawRuleProxy ? (resolveDownloadTarget(rawRuleProxy) || "REJECT") : "";
  if (!OPT.ruleMirror && rawRuleProxy && !resolveDownloadTarget(rawRuleProxy) && typeof console !== "undefined" && console.log) {
    console.log("[fusion-config] OPT.ruleProxy 指向不存在的出站，已阻止下载；请修正名称。");
  }
  Object.entries(validExistingRuleProviders).forEach(([name, p]) => {
    if (p.type !== "http" || p.proxy == null || p.proxy === "") return;
    const target = resolveDownloadTarget(p.proxy);
    if (!target && typeof console !== "undefined" && console.log) {
      console.log("[fusion-config] 规则集 " + name + " 的下载出站不存在，已设为 REJECT（不改走直连）。");
    }
    p.proxy = target || "REJECT";
  });
  if (effectiveRuleProxy) {
    Object.values(generatedRuleProviders).forEach(p => {
      if (p && p.type === "http" && !p.proxy) p.proxy = effectiveRuleProxy;
    });
  }
  // 同名规则集归订阅所有；仅给内置定义和内置引用换名。
  const subscriptionRuleProviderNames = new Set(Object.keys(existingRuleProviders).filter(key => !previousProviders.has(key)));
  const reservedRuleProviderNames = new Set([...subscriptionRuleProviderNames, ...Object.keys(generatedRuleProviders)]);
  const generatedRuleProviderAliases = new Map();
  const namespacedGeneratedRuleProviders = Object.fromEntries(Object.entries(generatedRuleProviders).map(([name, provider]) => {
    const matches = key => {
      const existing = validExistingRuleProviders[key];
      return existing && Object.keys(existing).length === Object.keys(provider).length &&
        Object.keys(provider).every(field => existing[field] === provider[field]);
    };
    if (matches(name) || previousProviders.has(name)) return [name, provider];
    const base = "__clash_ios_builtin_" + name;
    const previous = [...previousProviders.keys()].find(key => previousProviders.get(key) === name) ||
      Object.keys(validExistingRuleProviders).find(key =>
      (key === base || (key.startsWith(base + "_") && /^\d+$/.test(key.slice(base.length + 1)))) && matches(key));
    if (!previous && !subscriptionRuleProviderNames.has(name)) return [name, provider];
    let alias = previous || base;
    for (let i = 2; reservedRuleProviderNames.has(alias) && !matches(alias); i++) alias = base + "_" + i;
    reservedRuleProviderNames.add(alias);
    generatedRuleProviderAliases.set(name, alias);
    return [alias, provider];
  }));
  const mergedRuleProviders = { ...validExistingRuleProviders, ...namespacedGeneratedRuleProviders };
  // 只改写 RULE-SET 操作数，不把普通规则或正则里的字面量当成引用。
  const rewriteGeneratedRuleProviders = rule => {
    if (!generatedRuleProviderAliases.size || typeof rule !== "string") return rule;
    const leaf = /^(\s*RULE-SET\s*,\s*)([^,)]+?)(?=\s*(?:[,)]|$))/i;
    if (leaf.test(rule)) return rule.replace(leaf, (all, prefix, name) =>
      generatedRuleProviderAliases.has(name) ? prefix + generatedRuleProviderAliases.get(name) : all);
    const logic = /^\s*(AND|OR|NOT|SUB-RULE)\s*,\s*\(/i.exec(rule);
    if (!logic) return rule;
    const subRule = logic[1].toUpperCase() === "SUB-RULE";
    let depth = 0, start = logic[0].length, cursor = start;
    let result = rule.slice(0, start);
    for (let i = start; i < rule.length; i++) {
      if (rule[i] === "(") {
        if (depth++ === 0 && !subRule) start = i + 1;
      } else if (rule[i] === ")") {
        if (depth === 0) {
          return subRule
            ? result + rewriteGeneratedRuleProviders(rule.slice(start, i)) + rule.slice(i)
            : result + rule.slice(cursor);
        }
        if (--depth === 0 && !subRule) {
          result += rule.slice(cursor, start) + rewriteGeneratedRuleProviders(rule.slice(start, i));
          cursor = i;
        }
      }
    }
    return rule;
  };
  const availableRuleProviderSet = new Set(Object.keys(mergedRuleProviders));
  const isDnsRuleProvider = name => availableRuleProviderSet.has(name) && mergedRuleProviders[name].behavior !== "ipcidr";
  // 在合并、去重与校验前，只改写内置 DNS 选择器，不触碰订阅侧。
  const namespaceDnsMatcher = matcher => {
    const alias = /^rule-set:/i.test(matcher) && generatedRuleProviderAliases.get(matcher.slice(9));
    return alias ? "rule-set:" + alias : matcher;
  };
  const namespacedDnsMatchers = key => splitDnsMatchers(key).map(namespaceDnsMatcher);
  const namespacedDnsPolicy = Object.fromEntries(Object.entries(dnsPoliciesGenerated).map(([key, value]) => {
    const parts = splitDnsMatchers(key);
    const renamed = parts.map(namespaceDnsMatcher);
    return [renamed.some((part, i) => part !== parts[i]) ? renamed.join(",") : key, value];
  }));
  const priorMirrorDNS = marked && Array.isArray(marker.mirrorDNS) ? marker.mirrorDNS : [];
  for (const domain of mirrorDomains) {
    const servers = dnsPoliciesBase[domain];
    if (priorMirrorDNS.includes(domain) && Array.isArray(servers) && servers.length === mirrorResolvers.length &&
        mirrorResolvers.every((server, index) => servers[index] === server)) delete dnsPoliciesBase[domain];
  }
  const mirrorDNS = mirrorDomains.filter(domain => !Object.prototype.hasOwnProperty.call(dnsPoliciesBase, domain));
  // 同名 key 以订阅/用户配置为准，覆写脚本只补充缺失项。
  dns["nameserver-policy"] = { ...namespacedDnsPolicy, ...dnsPoliciesBase };
  dns["fake-ip-filter"] = fakeFilterMode === "blacklist"
    ? uniq([...dnsFakeFilterBase, ...dnsFakeFilterGenerated.flatMap(namespacedDnsMatchers)]) : dnsFakeFilterBase.slice();
  cleanDnsMatchers();
  if (fakeFilterMode === "rule") {
    const domainTypes = new Set(["DOMAIN", "DOMAIN-SUFFIX", "DOMAIN-KEYWORD", "DOMAIN-REGEX",
      "DOMAIN-WILDCARD", "GEOSITE", "RULE-SET"]);
    const validActions = new Set(["fake-ip", "real-ip"]);
    const valid = dnsFakeFilterBase.flatMap(rule => {
      if (typeof rule !== "string") return [];
      const parts = rule.trim().split(",");
      const type = parts.shift().trim().toUpperCase();
      const action = (type === "DOMAIN-REGEX" ? parts.pop() : parts[type === "MATCH" ? 0 : 1]);
      if (typeof action !== "string" || !validActions.has(action.trim().toLowerCase())) return [];
      const target = action.trim().toLowerCase();
      if (type === "MATCH") return ["MATCH," + target];
      if (!domainTypes.has(type)) return [];
      const payload = type === "DOMAIN-REGEX" ? parts.join(",") : parts[0].trim();
      if (!payload.trim() || (type === "RULE-SET" && !isDnsRuleProvider(payload))) return [];
      if (type === "DOMAIN-REGEX" && !validDomainRegex(payload)) return [];
      return [[type, payload, target, ...(type === "RULE-SET" ? parts.slice(2).map(x => x.trim().toLowerCase()).filter(x => RULE_MODIFIERS.has(x)) : [])].join(",")];
    });
    const dropped = dnsFakeFilterBase.length - valid.length;
    if (dropped && typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] 已清理类型、动作、参数或引用无效的 Fake-IP 规则 " + dropped + " 条。");
    }
    // 只转换语义相同的匹配器；不把 DNS 通配误译成路由通配。
    const defaults = dnsFakeFilterGenerated.flatMap(namespacedDnsMatchers).filter(s => !s.includes("*") && hasDnsRuleSet(s)).map(s =>
      /^rule-set:/i.test(s) ? "RULE-SET," + s.slice(9) + ",real-ip" :
        s.startsWith("geosite:") ? "GEOSITE," + s.slice(8) + ",real-ip" :
          s.startsWith("+.") ? "DOMAIN-SUFFIX," + s.slice(2) + ",real-ip" : "DOMAIN," + s + ",real-ip");
    const end = valid.findIndex(s => s.startsWith("MATCH,"));
    dns["fake-ip-filter"] = uniq(end < 0
      ? [...valid, ...defaults, "MATCH,fake-ip"]
      : [...valid.slice(0, end), ...defaults, ...valid.slice(end)]);
  }

  // ---------- 5. 规则 ----------
  const sharedSafeTarget = sharedSafeGroup ? SHARED_SAFE : gateTarget;
  const statsigTarget = safeFallbackGroup ? SAFE_UNLOCK : (manualRegionOrder(safeRegionGroups)[0] || gateTarget);
  const enabledRules = new Set();
  const disabledRules = new Set();
  const optionalRules = (enabled, rules) => {
    if (enabled) {
      rules.forEach(rule => enabledRules.add(rule));
      return rules;
    }
    if (previousOutput && OPT.preserveUserRules) {
      for (const rule of rules) {
        const [kind, name, target, ...tail] = rule.split(",");
        if (kind === "RULE-SET") {
          for (const [key, original] of previousProviders) {
            if (original === name) disabledRules.add([kind, key, target, ...tail].join(","));
          }
        } else {
          disabledRules.add(rule);
          if (COMPACT_ALIAS[target]) disabledRules.add([kind, name, COMPACT_ALIAS[target], ...tail].join(","));
        }
      }
    }
    return [];
  };
  out.rules = [
    // Tailscale：tailscale.com 走默认代理便于网页登录与控制台访问（节点自身连控制面/DERP
    // 是否走代理由 OPT.tailscaleDialerProxy 控制）；tailnet 域名与地址段交给内网节点。
    // 取舍：蜂窝 CGNAT 同在 100.64/10，冲突时可在 🏠 内网节点 临时切 DIRECT。
    "DOMAIN-SUFFIX,tailscale.com," + DEFAULT_PROXY,
    "DOMAIN-SUFFIX,ts.net," + TAILNET_GROUP,
    "IP-CIDR,100.64.0.0/10," + TAILNET_GROUP + ",no-resolve",
    "IP-CIDR6,fd7a:115c:a1e0::/48," + TAILNET_GROUP + ",no-resolve",
    ...(Array.isArray(OPT.tailscaleSubnets)
      ? OPT.tailscaleSubnets
          .map(s => typeof s === "string" ? s.trim() : "")
          .filter(s => validIPPrefix(s))
          .map(cidr => (cidr.includes(":") ? "IP-CIDR6," : "IP-CIDR,") + cidr + "," + TAILNET_GROUP + ",no-resolve")
      : []),
    // 局域网 / 私网直连（100.64/10 已由上方 Tailnet 接管；含 local/lan/home.arpa）
    "DOMAIN-SUFFIX,local,DIRECT",
    "DOMAIN-SUFFIX,lan,DIRECT",
    "DOMAIN-SUFFIX,home.arpa,DIRECT",
    "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",
    "IP-CIDR,10.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,172.16.0.0/12,DIRECT,no-resolve",
    "IP-CIDR,127.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,169.254.0.0/16,DIRECT,no-resolve",
    "IP-CIDR,224.0.0.0/4,DIRECT,no-resolve",
    "IP-CIDR6,::1/128,DIRECT,no-resolve",
    "IP-CIDR6,fe80::/10,DIRECT,no-resolve",
    "IP-CIDR6,fc00::/7,DIRECT,no-resolve",
    "IP-CIDR6,ff00::/8,DIRECT,no-resolve",
    "GEOIP,LAN,DIRECT,no-resolve",

    // ★ 补强：NTP（UDP 123）直连。时间同步走代理不会成功；系统时间一漂，
    //   全站证书校验失败（表现为「HTTPS 全报证书错误」）。端口规则，不受域名影响。
    ...optionalRules(OPT.ntpDirect, ["AND,((DST-PORT,123),(NETWORK,udp)),DIRECT"]),

    // ★ 补强：连通性探测域名直连。走代理会拖慢，个别情况下还会让系统误判「已断网」。
    ...optionalRules(OPT.captiveDirect, [
      "DOMAIN,captive.apple.com,DIRECT",
      "DOMAIN-SUFFIX,msftconnecttest.com,DIRECT",
      "DOMAIN-SUFFIX,msftncsi.com,DIRECT"
    ]),

    // ★ 补强：DoH 服务器自身直连。开了 respect-rules 之后，DNS 查询本身也要走规则；
    //   阿里/腾讯 DoH 若不显式直连，会命中 MATCH 被送进兜底策略，国内域名白白绕一圈
    //   代理去解析（多一次 RTT，还可能拿到较远的 CDN 节点）。
    "DOMAIN-SUFFIX,alidns.com,DIRECT",
    "DOMAIN-SUFFIX,doh.pub,DIRECT",
    "DOMAIN-SUFFIX,dns.qq.com,DIRECT",

    // 精确放行易被广告规则误杀的业务功能域名。
    // 注意：AdvertisingLite 排在 ChinaMax_Domain / GEOIP 之前，一旦命中就是 REJECT，
    // 「交给 ChinaMax 兜底直连」对已被广告集收录的域名不成立，必须在此前置放行。
    // 上游记录此 Gemini 接口会被广告集误拦；先命中其专用策略。
    "DOMAIN-SUFFIX,geminiweb-pa.clients6.google.com,✨ Gemini",
    "DOMAIN,ynuf.alipay.com,DIRECT",
    "DOMAIN-SUFFIX,sobot.com,DIRECT",
    "DOMAIN,m.suning.com,DIRECT",
    "DOMAIN-SUFFIX,ilce.alicdn.com,DIRECT",
    "DOMAIN,hatch.metaaivm.com,👥 Meta服务",

    // 推送/统计 SDK：广告集里确实收录了 getui.com 的 5 个子域、umeng 关键词，
    // 被拦后表现为 App 收不到推送、初始化卡住（不是广告，是功能链路）。
    "DOMAIN-SUFFIX,getui.com,DIRECT",
    "DOMAIN-SUFFIX,getui.net,DIRECT",
    "DOMAIN-SUFFIX,getui.cn,DIRECT",
    "DOMAIN-SUFFIX,gextui.com,DIRECT",
    "DOMAIN-SUFFIX,igexin.com,DIRECT",
    "DOMAIN-SUFFIX,igexin.net,DIRECT",
    "DOMAIN-SUFFIX,jpush.cn,DIRECT",
    "DOMAIN-SUFFIX,jpush.com,DIRECT",
    "DOMAIN-SUFFIX,jiguang.cn,DIRECT",
    "DOMAIN-SUFFIX,umeng.com,DIRECT",
    "DOMAIN-SUFFIX,umengcloud.com,DIRECT",
    "DOMAIN-SUFFIX,umeng.co,DIRECT",
    "DOMAIN-SUFFIX,hicloud.com,DIRECT",
    "DOMAIN-SUFFIX,dbankcloud.com,DIRECT",
    "DOMAIN-SUFFIX,mipush.com,DIRECT",
    "DOMAIN-SUFFIX,xg.qq.com,DIRECT",

    // 字节系图片/静态 CDN：广告集按子域收录（s1/s2/s3a/p3/a3/dm.pstatp.com、
    // p3-pack/p6-pack.byteimg.com），逐个列容易漏，按整域放行才不会破图。
    "DOMAIN-SUFFIX,pstatp.com,DIRECT",
    "DOMAIN-SUFFIX,byteimg.com,DIRECT",
    "DOMAIN-SUFFIX,bytegecko.com,DIRECT",

  ];
  const adRules = [
    // 广告硬拦：必须排在 Google / Apple / Amazon 等宽规则之前，防止广告域名被代理分流规则抢走。
    // 与 RULE-SET 广告集同受 OPT.blockAds 控制：关掉开关排查问题时，这些域名随广告集一并放行，
    // 否则开关只关掉订阅集、这 18 条仍常驻，会出现「关了广告拦截、推广链接还是打不开」。
      "DOMAIN-SUFFIX,googleadservices.com,REJECT",
      "DOMAIN-SUFFIX,googlesyndication.com,REJECT",
      "DOMAIN-SUFFIX,googletagmanager.com,REJECT",
      "DOMAIN-SUFFIX,googletagservices.com,REJECT",
      "DOMAIN-SUFFIX,doubleclick.net,REJECT",
      "DOMAIN-SUFFIX,adservice.google.com,REJECT",
      "DOMAIN-SUFFIX,amazon-adsystem.com,REJECT",
      "DOMAIN-SUFFIX,iadsdk.apple.com,REJECT",
      "DOMAIN-SUFFIX,iad.apple.com,REJECT",
      "DOMAIN-SUFFIX,ad.zijieapi.com,REJECT",
      "DOMAIN-SUFFIX,pangolin-sdk-toutiao.com,REJECT",
      "DOMAIN-SUFFIX,pangolin-sdk-toutiao-b.com,REJECT",
      "DOMAIN-SUFFIX,pglstatp-toutiao.com,REJECT",
      "DOMAIN-SUFFIX,ads.byteoversea.com,REJECT",
      "DOMAIN,log.snssdk.com,REJECT",
      "DOMAIN,mon.snssdk.com,REJECT",
      "DOMAIN,bds.snssdk.com,REJECT",
      "DOMAIN,extlog.snssdk.com,REJECT"
  ];
  out.rules.push(...optionalRules(OPT.blockAds, adRules));
  out.rules.push(

    // 防泄漏检测站点
    "DOMAIN-SUFFIX,browserleaks.com," + gateTarget,
    "DOMAIN-SUFFIX,browserleaks.net," + gateTarget,
    "DOMAIN,whoami.akamai.net," + gateTarget,
    "DOMAIN,whatismyip.akamai.com," + gateTarget,
    "DOMAIN-SUFFIX,surfshark.com," + gateTarget,

    // 苹果推送 APNs（必须在普通 Apple / iCloud 规则之前）
    "DOMAIN-SUFFIX,push.apple.com," + APPLE_PUSH,
    "DOMAIN-SUFFIX,push-apple.com.akadns.net," + APPLE_PUSH,
    "IP-CIDR,17.249.0.0/16," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR,17.252.0.0/16," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR,17.57.144.0/22," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR,17.188.128.0/18," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR,17.188.20.0/23," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR6,2620:149:a44::/48," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR6,2403:300:a42::/48," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR6,2403:300:a51::/48," + APPLE_PUSH + ",no-resolve",
    "IP-CIDR6,2a01:b740:a42::/48," + APPLE_PUSH + ",no-resolve",

    // 广告拦截与隐私保护（开关见 OPT.blockAds / blockTrackers / blockProgramAds）
    // AdvertisingLite_Domain 是 domain 行为 MRS，免解析先匹配；AdvertisingLite 仍是 classical YAML
    // （约 12KB，只含关键词与 IP-CIDR，文件头的 BM7 统计是原集数量），含 IP 规则所以必须 no-resolve；
    // ACL4SSR 三项来自上游仓库（非自建）。
    ...optionalRules(OPT.blockAds, [
      "RULE-SET,AdvertisingLite_Domain,REJECT",
      "RULE-SET,AdvertisingLite,REJECT,no-resolve"
    ]),
    // ▣ Statsig 是多家 AI 客户端共用的开关/实验配置后端（ChatGPT / Claude 都会请求）。
    //   优先使用安全地区，避免跟随全球自动选中香港；无候选时才跟随默认代理。
    "DOMAIN-SUFFIX,featuregates.org," + statsigTarget,
    "DOMAIN-SUFFIX,statsigapi.net," + statsigTarget,
    "DOMAIN,api.statsig.com," + statsigTarget,
    ...optionalRules(OPT.blockTrackers, [
      "DOMAIN-SUFFIX,statsig.anthropic.com,🧠 Claude",
      "RULE-SET,Privacy_Domain,REJECT"
    ]),
    ...optionalRules(OPT.blockProgramAds, [
      "RULE-SET,ACL4SSR_BanAD,REJECT",
      "RULE-SET,ACL4SSR_BanProgramAD,REJECT",
      "RULE-SET,ACL4SSR_BanProgramAD_IP,REJECT,no-resolve"
    ]),

    // 抖音 / 字节大陆业务直连：TikTok_Domain 上游集合会覆盖 snssdk.com，
    // 从而把 aweme.snssdk.com（抖音 API）误送进 📱 TikTok 的海外锁区组。
    // 放在所有广告规则之后，确保 log/mon/bds/广告域仍按前面的 REJECT 生效；
    // 同时放在 TikTok 规则之前，抖音不再被误送到 TikTok 海外代理。
    "DOMAIN-SUFFIX,snssdk.com,DIRECT",
    "DOMAIN-SUFFIX,amemv.com,DIRECT",
    "DOMAIN-SUFFIX,douyin.com,DIRECT",
    "DOMAIN-SUFFIX,zijieapi.com,DIRECT",
    "DOMAIN-SUFFIX,ixigua.com,DIRECT",

    // 加密货币与 Web3
    "DOMAIN-SUFFIX,aicoin.com," + gateTarget,
    "DOMAIN-SUFFIX,coinbase.com," + gateTarget,
    "DOMAIN-SUFFIX,binance.com," + gateTarget,
    "DOMAIN-SUFFIX,kraken.com," + gateTarget,
    "DOMAIN-SUFFIX,crypto.com," + gateTarget,
    "DOMAIN-SUFFIX,okx.com," + gateTarget,
    "DOMAIN-SUFFIX,bybit.com," + gateTarget,
    "DOMAIN-SUFFIX,bitget.com," + gateTarget,
    "DOMAIN-SUFFIX,gemini.com," + gateTarget,
    "DOMAIN-SUFFIX,metamask.io," + gateTarget,
    "DOMAIN-SUFFIX,phantom.com," + gateTarget,
    "DOMAIN-SUFFIX,trustwallet.com," + gateTarget,
    "DOMAIN-SUFFIX,ledger.com," + gateTarget,

    // Pixiv / 领英（compact 模式下由 COMPACT_ALIAS 自动映射到 🚀 默认代理，
    // 确保 🛡️ 兜底策略切为 DIRECT 白名单模式时仍稳定走代理）
    "RULE-SET,Pixiv_Domain,🎨 Pixiv",
    "RULE-SET,LinkedIn_Domain,💼 领英",

    // YouTube（含国别域：DOMAIN-SUFFIX,youtube.com 并不覆盖 youtube.co.uk 等）
    "DOMAIN-SUFFIX,youtube.com,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.co.uk,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.de,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.fr,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.co.jp,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.com.au,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.ca,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.in,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.com.br,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.co.kr,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.it,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.es,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.nl,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.com.mx,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.com.hk,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.com.tw,📹 油管视频",
    "DOMAIN-SUFFIX,youtu.be,📹 油管视频",
    "DOMAIN-SUFFIX,youtube-nocookie.com,📹 油管视频",
    "DOMAIN-SUFFIX,youtubei.googleapis.com,📹 油管视频",
    "DOMAIN-SUFFIX,youtube.googleapis.com,📹 油管视频",
    "DOMAIN-SUFFIX,ytimg.com,📹 油管视频",
    "DOMAIN-SUFFIX,googlevideo.com,📹 油管视频",
    "DOMAIN-SUFFIX,ggpht.com,📹 油管视频",
    "DOMAIN,yt3.googleusercontent.com,📹 油管视频",
    "DOMAIN-SUFFIX,youtubeembeddedplayer.googleapis.com,📹 油管视频",
    "DOMAIN-SUFFIX,wide-youtube.l.google.com,📹 油管视频",
    "DOMAIN-SUFFIX,youtube-ui.l.google.com,📹 油管视频",
    "DOMAIN-SUFFIX,yt-video-upload.l.google.com,📹 油管视频",
    "DOMAIN-SUFFIX,ytimg.l.google.com,📹 油管视频",
    "DOMAIN-SUFFIX,yt.be,📹 油管视频",
    // 补强（上游 mrs 规则集，180 条，含各国别域）：放在手写清单之后只做补漏
    "RULE-SET,YouTube_Domain,📹 油管视频",

    // Netflix
    "DOMAIN-SUFFIX,netflix.com,🎥 奈飞视频",
    "DOMAIN-SUFFIX,netflix.net,🎥 奈飞视频",
    "DOMAIN-SUFFIX,netflix.ca,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflxext.com,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflximg.com,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflximg.net,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflxsearch.net,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflxso.net,🎥 奈飞视频",
    "DOMAIN-SUFFIX,nflxvideo.net,🎥 奈飞视频",
    // 补强：域名 37 条 + IP 段 1,119 条（我们原先完全没有 Netflix IP 规则）
    "RULE-SET,Netflix_Domain,🎥 奈飞视频",
    "RULE-SET,Netflix_IP,🎥 奈飞视频,no-resolve",
    "DOMAIN-KEYWORD,apiproxy-device-prod-nlb-,🎥 奈飞视频",
    "DOMAIN-KEYWORD,dualstack.apiproxy-,🎥 奈飞视频",
    "DOMAIN-KEYWORD,dualstack.ichnaea-web-,🎥 奈飞视频",
    "DOMAIN-KEYWORD,netflixdnstest,🎥 奈飞视频",
    "DOMAIN-SUFFIX,netflixinvestor.com,🎥 奈飞视频",
    "DOMAIN-SUFFIX,netflixtechblog.com,🎥 奈飞视频",
    "DOMAIN,netflix.com.edgesuite.net,🎥 奈飞视频",

    // Disney+
    "DOMAIN-SUFFIX,disneyplus.com,🏰 迪士尼+",
    "DOMAIN-SUFFIX,disney-plus.net,🏰 迪士尼+",
    "DOMAIN-SUFFIX,dssott.com,🏰 迪士尼+",
    "DOMAIN-SUFFIX,dssedge.com,🏰 迪士尼+",
    "DOMAIN-SUFFIX,bamgrid.com,🏰 迪士尼+",

    // Emby
    "RULE-SET,Emby,🍿 Emby媒体",

    // Spotify（*-spotify-com.akamaized.net 是音频流主 CDN，缺了播放走兜底）
    "DOMAIN-SUFFIX,spotify.com,🎵 Spotify",
    "DOMAIN-SUFFIX,spotifycdn.com,🎵 Spotify",
    "DOMAIN-SUFFIX,spotifycdn.net,🎵 Spotify",
    "DOMAIN-SUFFIX,spotify.link,🎵 Spotify",
    "DOMAIN-SUFFIX,scdn.co,🎵 Spotify",
    "DOMAIN-KEYWORD,spotify-com.akamaized.net,🎵 Spotify",
    "RULE-SET,Spotify_Domain,🎵 Spotify",

    // TikTok（ttwstatic / isnssdk / ttlivecdn 是 App 静态资源与接口主 CDN，缺了会走兜底失去锁区）
    "DOMAIN-SUFFIX,tiktok.com,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokcdn.com,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokcdn-us.com,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokv.com,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokd.org,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokw.us,📱 TikTok",
    "DOMAIN-SUFFIX,tiktokv.us,📱 TikTok",   // ★ 补强：分享/下载短链
    "DOMAIN-SUFFIX,ttwstatic.com,📱 TikTok",
    "DOMAIN-SUFFIX,isnssdk.com,📱 TikTok",
    "DOMAIN-SUFFIX,ttlivecdn.com,📱 TikTok",
    "DOMAIN-SUFFIX,ibytedtos.com,📱 TikTok",
    "DOMAIN-SUFFIX,ibyteimg.com,📱 TikTok",
    "DOMAIN-SUFFIX,byteoversea.com,📱 TikTok",
    "DOMAIN-SUFFIX,muscdn.com,📱 TikTok",
    "DOMAIN-SUFFIX,musical.ly,📱 TikTok",
    "RULE-SET,TikTok_Domain,📱 TikTok",

    // Twitch
    "DOMAIN-SUFFIX,twitch.tv,🎮 Twitch",
    "DOMAIN-SUFFIX,twitchcdn.net,🎮 Twitch",
    "DOMAIN-SUFFIX,jtvnw.net,🎮 Twitch",
    "DOMAIN-SUFFIX,ttvnw.net,🎮 Twitch",
    "DOMAIN-SUFFIX,twitchsvc.net,🎮 Twitch",

    // ChatGPT / OpenAI（已剔除会误伤第三方的宽泛域名）
    "DOMAIN-SUFFIX,chatgpt.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,chat.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,openai.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,openai.org,🤖 ChatGPT",
    "DOMAIN-SUFFIX,sora.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,oaistatic.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,oaiusercontent.com,🤖 ChatGPT",
    "DOMAIN,cdn.openaimerge.com,🤖 ChatGPT",
    "IP-CIDR,64.23.132.171/32,🤖 ChatGPT,no-resolve",
    // WorkOS / SendGrid / Intercom / Datadog 是多家服务共用的基础设施，
    // 只保证安全出口，不把第三方流量强行归入 OpenAI 组。
    "DOMAIN,cdn.workos.com," + sharedSafeTarget,
    "DOMAIN,forwarder.workos.com," + sharedSafeTarget,
    "DOMAIN,images.workoscdn.com," + sharedSafeTarget,
    "DOMAIN,workos.imgix.net," + sharedSafeTarget,
    "DOMAIN,setup.workos.com," + sharedSafeTarget,
    "DOMAIN,ct.sendgrid.net," + sharedSafeTarget,
    "DOMAIN-SUFFIX,oaistatsig.com,🤖 ChatGPT",
    "DOMAIN-SUFFIX,intercomcdn.com," + sharedSafeTarget,
    "DOMAIN,o207216.ingest.sentry.io,🤖 ChatGPT",
    "DOMAIN,o33249.ingest.sentry.io,🤖 ChatGPT",
    "DOMAIN,rum.browser-intake-datadoghq.com," + sharedSafeTarget,
    // ▣ 共享域名：Turnstile 与 LiveKit 不属于 OpenAI 独占。
    //   改走独立安全组，既保留 AI 登录/语音可用性，也不劫持第三方站点。
    "DOMAIN,challenges.cloudflare.com," + sharedSafeTarget,
    "DOMAIN-SUFFIX,livekit.cloud," + sharedSafeTarget,
    // 补强：上游 OpenAI_Domain（32 条）补齐遗漏域名（sora/chat.com 等）
    "RULE-SET,OpenAI_Domain,🤖 ChatGPT",

    // Gemini
    "DOMAIN-SUFFIX,gemini.google.com,✨ Gemini",
    "DOMAIN-SUFFIX,aistudio.google.com,✨ Gemini",
    "DOMAIN-SUFFIX,deepmind.com,✨ Gemini",
    "DOMAIN-SUFFIX,deepmind.google,✨ Gemini",
    "DOMAIN-SUFFIX,gemini.googleusercontent.com,✨ Gemini",
    "DOMAIN-SUFFIX,makersuite.google.com,✨ Gemini",
    // ★ 补强：Gemini 的 API / 企业端 / NotebookLM / Google AI 后端。
    //   这些都在 googleapis.com 之下，不显式收进来就会被下面的
    //   DOMAIN-SUFFIX,googleapis.com 抢走归到「🔍 谷歌服务」（会落香港）。
    "DOMAIN-SUFFIX,generativelanguage.googleapis.com,✨ Gemini",
    "DOMAIN-SUFFIX,aiplatform.googleapis.com,✨ Gemini",
    "DOMAIN-SUFFIX,geller-pa.googleapis.com,✨ Gemini",
    "DOMAIN-SUFFIX,proactivebackend-pa.googleapis.com,✨ Gemini",
    "DOMAIN-SUFFIX,notebooklm.google.com,✨ Gemini",
    "DOMAIN-SUFFIX,notebooklm.google,✨ Gemini",
    "DOMAIN-SUFFIX,labs.google,✨ Gemini",
    // ★ 移动端 Gemini App 的隐藏接口：AI 后端与旧版 Bard 入口。
    //   不显式收进来会落到下面的 googleapis.com / 谷歌服务（可能走香港）。
    "DOMAIN-SUFFIX,alkalimakersuite-pa.clients6.google.com,✨ Gemini",
    "DOMAIN-SUFFIX,bard.google.com,✨ Gemini",
    // Colab 与 Gemini 同为锁区服务：三域名在 googleusercontent / googleapis /
    // google.com 宽后缀之前显式收进 Gemini，避免落谷歌服务组选到香港节点。
    "DOMAIN-SUFFIX,colab.research.google.com,✨ Gemini",
    "DOMAIN-SUFFIX,colab.googleusercontent.com,✨ Gemini",
    "DOMAIN-SUFFIX,developerprofiles-pa.googleapis.com,✨ Gemini",
    "RULE-SET,Gemini_Domain,✨ Gemini",

    // Claude
    "DOMAIN-SUFFIX,claude.ai,🧠 Claude",
    "DOMAIN-SUFFIX,claude.com,🧠 Claude",
    "DOMAIN-SUFFIX,anthropic.com,🧠 Claude",
    "DOMAIN-SUFFIX,anthropic.io,🧠 Claude",
    "DOMAIN-SUFFIX,claudeusercontent.com,🧠 Claude",
    // Cloudflare 前置的附件 CDN：DOMAIN-SUFFIX,claudeusercontent.com 覆盖不到它
    "DOMAIN-SUFFIX,claudeusercontent.com.cdn.cloudflare.net,🧠 Claude",
    "RULE-SET,Anthropic_Domain,🧠 Claude",

    // Grok
    "DOMAIN-SUFFIX,grok.com,🚀 Grok",
    "DOMAIN-SUFFIX,x.ai,🚀 Grok",
    "DOMAIN-SUFFIX,grok.x.com,🚀 Grok",
    "RULE-SET,Grok_Domain,🚀 Grok",

    // Microsoft / Copilot
    // Copilot 独立走安全海外组，不能再落进默认 DIRECT 的微软组。
    "RULE-SET,Copilot_Domain,🤖 Copilot",
    "RULE-SET,Copilot_IP,🤖 Copilot,no-resolve",
    // ★ GitHub Copilot 的补全接口独立域名：必须在通用 Microsoft 规则之前，
    //   否则会落进默认 DIRECT 的微软服务组，Copilot 直接不可用
    "DOMAIN-SUFFIX,githubcopilot.com,🤖 Copilot",
    "DOMAIN-SUFFIX,copilot.microsoft.com,🤖 Copilot",

    // OneDrive
    "DOMAIN-SUFFIX,1drv.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,1drv.ms,☁️ OneDrive",
    "DOMAIN-SUFFIX,livefilestore.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,microsoftpersonalcontent.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,oneclient.sfx.ms,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.co,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.co.uk,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.eu,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.live.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.net,☁️ OneDrive",
    "DOMAIN-SUFFIX,onedrive.org,☁️ OneDrive",
    "DOMAIN-SUFFIX,photos.live.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,skydrive.wns.windows.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,storage.live.com,☁️ OneDrive",
    "DOMAIN-SUFFIX,storage.msn.com,☁️ OneDrive",

    // Outlook
    "DOMAIN-SUFFIX,acompli.com,📧 Outlook",
    "DOMAIN-SUFFIX,acompli.net,📧 Outlook",
    "DOMAIN-SUFFIX,hotmail.com,📧 Outlook",
    "DOMAIN-SUFFIX,hotmail.co,📧 Outlook",
    "DOMAIN-SUFFIX,hotmail.eu,📧 Outlook",
    "DOMAIN-SUFFIX,hotmail.net,📧 Outlook",
    "DOMAIN-SUFFIX,hotmail.org,📧 Outlook",
    "DOMAIN-SUFFIX,outlook.cn,📧 Outlook",
    "DOMAIN-SUFFIX,outlook.com,📧 Outlook",
    "DOMAIN-SUFFIX,outlookgroups.ms,📧 Outlook",
    "DOMAIN-SUFFIX,outlookmobile.com,📧 Outlook",
    "DOMAIN-SUFFIX,microsoftemail.com,📧 Outlook",

    // GitHub 专用规则优先于包含这些域名的 Microsoft 集，保留 Copilot 优先级。
    "DOMAIN-SUFFIX,github.com,🐙 GitHub",
    "DOMAIN-SUFFIX,githubusercontent.com,🐙 GitHub",
    "DOMAIN-SUFFIX,githubassets.com,🐙 GitHub",
    "DOMAIN-SUFFIX,github.io,🐙 GitHub",
    "DOMAIN-SUFFIX,github.dev,🐙 GitHub",
    "DOMAIN-SUFFIX,githubstatus.com,🐙 GitHub",
    // ★ 冷门但常用的 GitHub 域名：容器镜像（ghcr.io）、短链（git.io）、
    //   GitHub App 回调（githubapp.com）。走兜底可能落香港被拒。
    "DOMAIN-SUFFIX,ghcr.io,🐙 GitHub",
    "DOMAIN-SUFFIX,git.io,🐙 GitHub",
    "DOMAIN-SUFFIX,githubapp.com,🐙 GitHub",

    // GitHub Release / 工作流相关的专用 S3 端点，不接管其他 S3 流量。
    "DOMAIN,github-cloud.s3.amazonaws.com,🐙 GitHub",

    // 通用 Microsoft 只能放在 OneDrive / Outlook / Copilot 之后。
    "DOMAIN,res.public.onecdn.static.microsoft,Ⓜ️ 微软服务",
    "RULE-SET,Microsoft,Ⓜ️ 微软服务",

    // iCloud
    "DOMAIN,mask.icloud.com,☁️ iCloud",
    "DOMAIN,mask-h2.icloud.com,☁️ iCloud",
    "DOMAIN,mask-api.icloud.com,☁️ iCloud",
    "DOMAIN,probe.icloud.com,☁️ iCloud",
    "DOMAIN,pong.icloud.com,☁️ iCloud",
    "DOMAIN,metrics.icloud.com,☁️ iCloud",
    "DOMAIN-SUFFIX,apple-dns.net,☁️ iCloud",
    "DOMAIN-KEYWORD,icloud.com.akadns.net,☁️ iCloud",
    "RULE-SET,iCloud,☁️ iCloud",

    // Apple 域名用 MRS。补充项取自 kiki-rgb-00/kiki Rules/Apple.yaml（2026-12-12），不含进程规则。
    "RULE-SET,Apple_Domain,🍏 苹果服务",
    ...["apple-support.akadns.net", "apple.com.akadns.net", "apple.com.edgekey.net",
      "buy.itunes.apple.com", "smp-device", "testflight"].map(keyword => "DOMAIN-KEYWORD," + keyword + ",🍏 苹果服务"),
    ...["139.178.128.0/18", "144.178.0.0/19", "144.178.36.0/22", "144.178.48.0/20",
      "17.0.0.0/8", "192.35.50.0/24", "198.183.17.0/24", "205.180.175.0/24",
      "63.92.224.0/19", "65.199.22.0/23"].map(cidr => "IP-CIDR," + cidr + ",🍏 苹果服务,no-resolve"),
    ...["2403:300::/32", "2620:149::/32", "2a01:b740::/32"].map(cidr => "IP-CIDR6," + cidr + ",🍏 苹果服务,no-resolve"),

    // Amazon
    "DOMAIN-SUFFIX,amazon.com,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.co.uk,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.de,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.fr,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.it,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.es,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.co.jp,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.ca,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.com.au,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.in,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.com.mx,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.com.br,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.nl,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.pl,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.se,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.sg,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.ae,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.sa,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.com.tr,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.eg,📦 亚马逊",
    "DOMAIN-SUFFIX,amazon.co.za,📦 亚马逊",
    "DOMAIN-SUFFIX,images-amazon.com,📦 亚马逊",
    "DOMAIN-SUFFIX,ssl-images-amazon.com,📦 亚马逊",
    "DOMAIN-SUFFIX,media-amazon.com,📦 亚马逊",
    "DOMAIN-SUFFIX,amazonpay.com,📦 亚马逊",
    "DOMAIN-SUFFIX,amazonpay.in,📦 亚马逊",
    "DOMAIN-SUFFIX,amazonpay.com.br,📦 亚马逊",
    "RULE-SET,Amazon_Domain,📦 亚马逊",

    // Google（替代原 DOMAIN-KEYWORD,google）
    "DOMAIN-SUFFIX,gmail.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,googleusercontent.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,gstatic.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,googleapis.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,withgoogle.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.co.jp,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.hk,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.tw,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.co.uk,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.de,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.fr,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.sg,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.au,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.ca,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.co.kr,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.co.in,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.it,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.es,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.nl,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.br,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.mx,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.ch,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.se,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.no,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.fi,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.pl,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.ph,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.vn,🔍 谷歌服务",
    "DOMAIN-SUFFIX,google.com.my,🔍 谷歌服务",
    "DOMAIN-SUFFIX,goo.gl,🔍 谷歌服务",
    "RULE-SET,Google_Domain,🔍 谷歌服务",
    "DOMAIN-SUFFIX,g.co,🔍 谷歌服务",
    "DOMAIN-SUFFIX,android.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,gvt1.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,gvt2.com,🔍 谷歌服务",
    "DOMAIN-SUFFIX,recaptcha.net,🔍 谷歌服务",

    // WhatsApp（graph.facebook.com 已移除，交由 Meta 段）
    "DOMAIN-SUFFIX,whatsapp.com,💬 WhatsApp",
    "DOMAIN-SUFFIX,whatsapp.net,💬 WhatsApp",
    "DOMAIN-SUFFIX,wa.me,💬 WhatsApp",
    "DOMAIN-SUFFIX,whatsapp.org,💬 WhatsApp",
    "DOMAIN-SUFFIX,whatsapp.biz,💬 WhatsApp",
    "DOMAIN-SUFFIX,whatsapp.info,💬 WhatsApp",

    // Meta
    "DOMAIN-SUFFIX,facebook.com,👥 Meta服务",
    "DOMAIN-SUFFIX,facebook.net,👥 Meta服务",
    "DOMAIN-SUFFIX,fbcdn.net,👥 Meta服务",
    "DOMAIN-SUFFIX,fbsbx.com,👥 Meta服务",
    "DOMAIN-SUFFIX,fb.com,👥 Meta服务",
    "DOMAIN-SUFFIX,facebook-hardware.com,👥 Meta服务",
    "DOMAIN-SUFFIX,fb.me,👥 Meta服务",
    "DOMAIN-SUFFIX,fb.gg,👥 Meta服务",
    "DOMAIN-SUFFIX,fbcdn.com,👥 Meta服务",
    "DOMAIN-SUFFIX,instagram.com,👥 Meta服务",
    "DOMAIN-SUFFIX,cdninstagram.com,👥 Meta服务",
    "DOMAIN-SUFFIX,instagram.net,👥 Meta服务",
    "DOMAIN-SUFFIX,ig.me,👥 Meta服务",
    "DOMAIN-SUFFIX,threads.com,👥 Meta服务",
    "DOMAIN-SUFFIX,threads.net,👥 Meta服务",
    "DOMAIN-SUFFIX,threadsusercontent.com,👥 Meta服务",
    "DOMAIN-SUFFIX,messenger.com,👥 Meta服务",
    "DOMAIN-SUFFIX,messengerplatform.com,👥 Meta服务",
    "DOMAIN-SUFFIX,m.me,👥 Meta服务",
    "DOMAIN-SUFFIX,meta.com,👥 Meta服务",
    "DOMAIN-SUFFIX,meta.ai,👥 Meta服务",
    "DOMAIN-SUFFIX,metaaivm.com,👥 Meta服务",
    "DOMAIN-SUFFIX,muse.ai,👥 Meta服务",
    "IP-CIDR,157.240.0.0/16,👥 Meta服务,no-resolve",
    "IP-CIDR,31.13.64.0/18,👥 Meta服务,no-resolve",
    "IP-CIDR,69.171.224.0/19,👥 Meta服务,no-resolve",
    "IP-CIDR,173.252.64.0/18,👥 Meta服务,no-resolve",

    // X (推特)
    "DOMAIN-SUFFIX,x.com,🐦 X (推特)",
    "DOMAIN-SUFFIX,twitter.com,🐦 X (推特)",
    "DOMAIN-SUFFIX,t.co,🐦 X (推特)",
    "DOMAIN-SUFFIX,twimg.com,🐦 X (推特)",
    "DOMAIN-SUFFIX,tweetdeck.com,🐦 X (推特)",
    "DOMAIN-SUFFIX,pscp.tv,🐦 X (推特)",
    "DOMAIN-SUFFIX,periscope.tv,🐦 X (推特)",
    "DOMAIN-SUFFIX,twtrdns.net,🐦 X (推特)",

    // Telegram（telesco.pe 是图片/视频圆消息 CDN）与 LINE，并入电报/社交组
    "DOMAIN-SUFFIX,telegram.org,✈️ 电报消息",
    "DOMAIN-SUFFIX,telegram.me,✈️ 电报消息",
    "DOMAIN-SUFFIX,telegram.space,✈️ 电报消息",
    "DOMAIN-SUFFIX,t.me,✈️ 电报消息",
    "DOMAIN-SUFFIX,tdesktop.com,✈️ 电报消息",
    "DOMAIN-SUFFIX,telegra.ph,✈️ 电报消息",
    "DOMAIN-SUFFIX,telegram.dog,✈️ 电报消息",
    "DOMAIN-SUFFIX,telesco.pe,✈️ 电报消息",
    "DOMAIN-SUFFIX,line.me,✈️ 电报消息",
    "DOMAIN-SUFFIX,line-apps.com,✈️ 电报消息",
    "DOMAIN-SUFFIX,line-scdn.net,✈️ 电报消息",
    "DOMAIN-SUFFIX,line.naver.jp,✈️ 电报消息",
    "DOMAIN-SUFFIX,lin.ee,✈️ 电报消息",
    "DOMAIN-SUFFIX,line.biz,✈️ 电报消息",
    "DOMAIN-SUFFIX,linecorp.com,✈️ 电报消息",
    "DOMAIN-SUFFIX,line-website.com,✈️ 电报消息",
    "DOMAIN-SUFFIX,lineblog.me,✈️ 电报消息",
    "DOMAIN-SUFFIX,linetoday.com,✈️ 电报消息",
    "IP-CIDR,91.108.4.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.108.8.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.108.12.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.108.16.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.108.20.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.108.56.0/22,✈️ 电报消息,no-resolve",
    "IP-CIDR,91.105.192.0/23,✈️ 电报消息,no-resolve",
    "IP-CIDR,149.154.160.0/20,✈️ 电报消息,no-resolve",
    "IP-CIDR,185.76.151.0/24,✈️ 电报消息,no-resolve",
    "IP-CIDR6,2001:b28:f23c::/48,✈️ 电报消息,no-resolve",
    "IP-CIDR6,2001:b28:f23d::/48,✈️ 电报消息,no-resolve",
    "IP-CIDR6,2001:b28:f23f::/48,✈️ 电报消息,no-resolve",
    "IP-CIDR6,2001:67c:4e8::/48,✈️ 电报消息,no-resolve",
    "IP-CIDR6,2a0a:f280::/32,✈️ 电报消息,no-resolve",
    ...optionalRules(OPT.telegramAsn === true, [
      "IP-ASN,62041,✈️ 电报消息,no-resolve",
      "IP-ASN,62014,✈️ 电报消息,no-resolve",
      "IP-ASN,59930,✈️ 电报消息,no-resolve"
    ]),

    // Speedtest
    "DOMAIN-SUFFIX,speedtest.net,⚡ 网络测速",
    "DOMAIN-SUFFIX,speedtest.com,⚡ 网络测速",
    "DOMAIN-SUFFIX,ookla.com,⚡ 网络测速",
    "DOMAIN-SUFFIX,ooklaserver.net,⚡ 网络测速",
    "DOMAIN-SUFFIX,ookla.net,⚡ 网络测速",
    "DOMAIN-SUFFIX,speedtestcustom.com,⚡ 网络测速",

    // PikPak（云端网盘/拉流）：必须排在 ChinaMax_IP 之前，否则它的 CDN IP
    // 一旦落进国内 IP 段就会被判直连（表现为 api-drive / hubciddata 走 DIRECT）。
    "DOMAIN-KEYWORD,mypikpak,🗂️ PikPak",
    "DOMAIN-SUFFIX,pikpak.com,🗂️ PikPak",
    "DOMAIN-SUFFIX,pikpak.me,🗂️ PikPak",
    "DOMAIN-SUFFIX,hubciddata.sandai.net,🗂️ PikPak",
    "DOMAIN-SUFFIX,hub5idx.v6.shub.sandai.net,🗂️ PikPak",
    "DOMAIN-SUFFIX,hub5pn.wap.sandai.net,🗂️ PikPak",
    "DOMAIN-SUFFIX,hub5pnc.sandai.net,🗂️ PikPak",
    "DOMAIN-SUFFIX,hub5pr.v6.phub.sandai.net,🗂️ PikPak",
    "DOMAIN-SUFFIX,dlandroid.rcv.sandai.net,🗂️ PikPak",

    // 中国大陆直连：域名优先，IP 兜底；自建 MRS，与 geosite:cn 互补覆盖长尾站点。
    "GEOSITE,cn,DIRECT",
    "RULE-SET,ChinaMax_Domain,DIRECT",

    // 国外域名显式走代理：必须排在 GEOIP,CN 之前，
    // 否则国外站被解析到国内 IP（CDN/污染）时会被误判为直连而打不开。
    "GEOSITE,geolocation-!cn," + gateTarget,

    "RULE-SET,ChinaMax_IP,DIRECT,no-resolve",
    // 这里不能加 no-resolve：fake-ip 下未命中域名的请求只有解析后才能判断
    // 是否为国内长尾站点，否则会直接落到 MATCH 的代理兜底。
    "GEOIP,CN,DIRECT",

    // 未匹配的流量进入兜底策略（默认跟随 🚀 默认代理，可独立切 DIRECT）。
    "MATCH," + FALLBACK_MAIN
  );
  if (!OPT.geoForeign) {
    // 兜底：内核 geosite 数据缺少 geolocation-!cn 时不引用该类别（由 MATCH 接住）
    out.rules = out.rules.filter(r => !r.startsWith("GEOSITE,geolocation-!cn"));
  } else if (typeof console !== "undefined" && console && console.log) {
    // 这条规则被内核判定为「geosite 分类不存在」时，整份配置会加载失败（不是忽略该规则），
    // 而那已经是脚本返回之后的事，main() 的 catch 看不到。所以在构建阶段先把话说清楚，
    // 否则用户只会看到内核抛出来的一句 geosite 报错，不知道该关哪个开关。
    console.log("[fusion-config] 已开启 OPT.geoForeign：若内核自带 geosite 数据缺少 " +
      "geolocation-!cn 类别，整份配置会加载失败（不是忽略该规则）。" +
      "出现这种情况请把 OPT.geoForeign 改回 false 重试，国外域名会由 MATCH 兜底接住。");
  }
  // 精简模式：把规则里的目标组名映射到合并后的组（组名固定在第 3 段）
  const formatGeneratedRule = rule => {
    if (OPT.compactGroups) {
      const parts = rule.split(",");
      if (parts.length >= 3 && COMPACT_ALIAS[parts[2]] && !COMPACT_STANDALONE.has(parts[2])) parts[2] = COMPACT_ALIAS[parts[2]];
      rule = parts.join(",");
    }
    return normalizeRule(rewriteGeneratedRuleProviders(rule));
  };
  // 生成规则优先，保留用户自定义规则；所有 MATCH 规则统一放到最后。
  const generatedRules = out.rules.map(formatGeneratedRule).filter(Boolean);
  out[markerKey] = {
    version: 1,
    repository: OPT.repository,
    ...(OPT.ruleMirror ? { mirrorDNS } : {}),
    groups: [...generatedGroupNames],
    providers: Object.keys(namespacedGeneratedRuleProviders),
    rules: [...enabledRules].map(formatGeneratedRule).filter(Boolean)
  };
  const generatedNonMatch = generatedRules.filter(r => !String(r).startsWith("MATCH,"));
  const generatedMatch = generatedRules.filter(r => String(r).startsWith("MATCH,"));
  const generatedMatchKeys = new Set(generatedNonMatch.map(r => extractRuleMatchKey(r)));
  // 官网：iOS / tvOS 不支持按进程或 UID 分流，这类规则可能匹配到空身份。
  // 保留订阅规则时把它们剔除，符合 Apple 平台书写规范。
  // 注意 SUB-RULE 不在此列：它是内核的子规则引用，跟进程身份无关，iOS 上可用。
  // Clash for Apple iOS cannot reliably identify process/UID, and does not support
  // app signing or team-ID matching. Match conditions anywhere so compound rules
  // containing an unsupported identity are removed as a whole.
  const IOS_UNSUPPORTED_RULE = /(?:^|(?:\(\s*)+)(PROCESS-NAME|PROCESS-PATH|PROCESS-NAME-REGEX|PROCESS-PATH-REGEX|PROCESS-NAME-WILDCARD|PROCESS-PATH-WILDCARD|UID|SOURCE-APP-SIGNING-ID|SOURCE-APP-TEAM-ID)\s*,/i;
  // NETWORK 只接受 tcp/udp（含复合规则内嵌套），否则内核报 unsupported network type。
  const INVALID_NETWORK_RULE = /(?:^|\()\s*NETWORK\s*,\s*(?!(?:tcp|udp)\s*(?:[,)]|$))/i;
  // 过滤订阅里自带的宽泛 GEOIP/GEOSITE 规则，防止插在脚本的 GEOSITE,geolocation-!cn 之前破坏顺序
  const REDUNDANT_BROAD_RULE = /^(GEOIP,CN,|GEOSITE,cn,|GEOSITE,geolocation-!cn,)/i;
  // 保留订阅规则时，必须确认它指向的策略组和引用的 RULE-SET 都存在：
  // 不保留订阅组（默认）或组名/规则集对不上时，这条规则会变成悬空引用，内核会直接报错。
  const BUILTIN_TARGET = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE", "GLOBAL"]);
  const finalTargetNames = new Set(out["proxy-groups"].map(g => g.name));
  // 规则也可以直接指向节点（mihomo 允许），这类目标同样算有效。
  // 动态 Provider 的节点名无法静态核验，仍按原策略丢弃，避免悬空引用让内核拒绝加载。
  const finalNodeNames = new Set(inlineNames);
  // 节点因保留名冲突被改名时，订阅规则里的旧名字要跟着改，否则会指向不存在的节点。
  const compactRuleTarget = (target) =>
    OPT.compactGroups && COMPACT_ALIAS[target] && !COMPACT_STANDALONE.has(target)
      ? COMPACT_ALIAS[target] : target;
  const resolveRuleTarget = (target) => {
    if (!target) return "";
    target = compactRuleTarget(target);
    if (BUILTIN_TARGET.has(target) || finalTargetNames.has(target) || finalNodeNames.has(target)) return target;
    const renamed = renamedInline.get(target);
    if (renamed && finalNodeNames.has(renamed)) return renamed;
    return "";
  };
  const rewriteRuleTarget = (rule, from, to) => {
    if (!from || !to || from === to) return rule;
    const parts = rule.split(",");
    if (parts[0] && parts[0].trim().toUpperCase() === "MATCH") {
      if (parts.length >= 2) parts[1] = to;
      return parts.join(",");
    }
    const i = ruleTargetIndex(parts, ruleTargetExists);
    if (i <= 1) return rule;
    parts[i] = to;
    return parts.join(",");
  };
  // 同步清洗 `sub-rules` 块（剔除其中的进程规则、非法规则类型、悬空策略组或不存在的 RULE-SET，支持嵌套 SUB-RULE）：
  // 若某个子规则块清洗后变空，则从 sub-rules 中移除，避免主规则表引用空子规则块。
  const droppedUnsupportedRules = [];
  const droppedUnsupportedRuleKeys = new Set();
  const rawSubRules =
    (out["sub-rules"] && typeof out["sub-rules"] === "object" && !Array.isArray(out["sub-rules"]))
      ? out["sub-rules"] : null;
  const subRuleNames = new Set(
    rawSubRules ? Object.keys(rawSubRules).filter(k => Array.isArray(rawSubRules[k])) : []
  );
  const ruleTargetExists = (target) => {
    if (!target) return false;
    const compacted = compactRuleTarget(target);
    return Boolean(resolveRuleTarget(target)) ||
      subRuleNames.has(target) || subRuleNames.has(compacted) ||
      Boolean(rawSubRules && (Object.prototype.hasOwnProperty.call(rawSubRules, target) ||
        Object.prototype.hasOwnProperty.call(rawSubRules, compacted)));
  };
  const cleanedSubRules = {};
  const droppedCyclicSubRules = [];
  if (rawSubRules && OPT.preserveUserRules) {
    Object.keys(rawSubRules).forEach(k => {
      if (Array.isArray(rawSubRules[k])) subRuleNames.add(k);
    });
    // 迭代收敛：先清洗普通子规则，若某个 sub-rule 变空被删，再剔除引用它的外层 SUB-RULE
    const normalizedSubRules = new Map();
    let changed = true;
    while (changed) {
      changed = false;
      Array.from(subRuleNames).forEach(k => {
        const list = rawSubRules[k];
        const kept = [];
        list.forEach((item, itemIndex) => {
          const itemKey = k + "\u0000" + itemIndex;
          let s;
          if (normalizedSubRules.has(itemKey)) {
            s = normalizedSubRules.get(itemKey);
          } else {
            s = normalizeRule(item, ruleTargetExists, true);
            normalizedSubRules.set(itemKey, s);
          }
          if (!s || (IOS_UNSUPPORTED_RULE.test(s) || INVALID_NETWORK_RULE.test(s))) return;
          const subRuleType = s.split(",")[0].trim().toUpperCase();
          if (!SUPPORTED_RULE_TYPES.has(subRuleType)) {
            if (!droppedUnsupportedRuleKeys.has(itemKey)) {
              droppedUnsupportedRuleKeys.add(itemKey);
              droppedUnsupportedRules.push(s);
            }
            return;
          }
          const target = extractRuleTarget(s, ruleTargetExists);
          if (/^SUB-RULE,/i.test(s)) {
            if (!target || target === k || !subRuleNames.has(target)) return;
          } else {
            const resolved = resolveRuleTarget(target);
            if (!resolved) return;
            if (resolved !== target) s = rewriteRuleTarget(s, target, resolved);
          }
          const refSets = extractRuleSetNames(s);
          if (refSets.some(name => !availableRuleProviderSet.has(name))) return;
          kept.push(s);
        });
        if (kept.length > 0) {
          cleanedSubRules[k] = uniq(kept);
        } else {
          delete cleanedSubRules[k];
          subRuleNames.delete(k);
          changed = true;
        }
      });
      // 本轮清洗完成后检查成环：内核 verifySubRule 会报 "circular references" 并拒绝加载。
      // 整块剔除环上的子规则，下一轮会把指向它们的 SUB-RULE 一并清掉。
      const cyclicSubRules = findCycleNodes(
        Array.from(subRuleNames),
        (n) => (cleanedSubRules[n] || [])
          .filter(item => /^SUB-RULE,/i.test(item))
          .map(item => extractRuleTarget(item, ruleTargetExists))
          .filter(Boolean)
      );
      if (cyclicSubRules.length > 0) {
        cyclicSubRules.forEach(n => {
          delete cleanedSubRules[n];
          subRuleNames.delete(n);
        });
        changed = true;
        cyclicSubRules.forEach(n => droppedCyclicSubRules.push(n));
      }
    }
    if (droppedCyclicSubRules.length &&
      typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] 已剔除互相成环的子规则（内核会报 circular references 并拒绝加载）：" +
        Array.from(new Set(droppedCyclicSubRules)).join(", "));
    }
    if (Object.keys(cleanedSubRules).length > 0) {
      out["sub-rules"] = cleanedSubRules;
    } else {
      delete out["sub-rules"];
    }
  } else if (rawSubRules) {
    delete out["sub-rules"];
  }
  const droppedDanglingRules = [];
  // 目标其实存在、只是属于未保留的订阅策略组。单独记账，日志才能说清该开哪个开关。
  const droppedByUnkeptGroup = [];
  const unkeptGroupNames = new Set(
    OPT.preserveUserGroups ? [] : existingGroups
      .filter(g => g && typeof g === "object" && typeof g.name === "string" && g.name.trim())
      .map(g => g.name.trim())
  );
  const existingNonMatch = [];
  const domesticStart = generatedNonMatch.indexOf("GEOSITE,cn,DIRECT");
  const splitAt = domesticStart < 0 ? generatedNonMatch.length : domesticStart;
  const inheritedRules = OPT.preserveUserRules ? existingRules : [];
  const previousRules = marked ? new Set(marker.rules) : disabledRules;
  inheritedRules.forEach(rule => {
    if (disabledRules.has(rule) && previousRules.has(rule)) return;
    let s = normalizeRule(rule, ruleTargetExists, true);
    if (!s || /^MATCH,/i.test(s)) return;
    const ruleType = s.split(",")[0].trim().toUpperCase();
    if (!SUPPORTED_RULE_TYPES.has(ruleType)) { droppedUnsupportedRules.push(s); return; }
    if ((IOS_UNSUPPORTED_RULE.test(s) || INVALID_NETWORK_RULE.test(s)) || REDUNDANT_BROAD_RULE.test(s)) return;
    const matchKey = extractRuleMatchKey(s, ruleTargetExists);
    if (matchKey && generatedMatchKeys.has(matchKey)) return;
    let target = extractRuleTarget(s, ruleTargetExists);
    if (!/^SUB-RULE,/i.test(s)) {
      const compacted = compactRuleTarget(target);
      if (compacted !== target) {
        s = rewriteRuleTarget(s, target, compacted);
        target = compacted;
      }
    }
    if (/^SUB-RULE,/i.test(s)) {
      if (!target || !subRuleNames.has(target)) {
        droppedDanglingRules.push(s);
        return;
      }
    } else {
      const resolved = resolveRuleTarget(target);
      if (!resolved) {
        if (unkeptGroupNames.has(target)) droppedByUnkeptGroup.push(target);
        droppedDanglingRules.push(s);
        return;
      }
      if (resolved !== target) s = rewriteRuleTarget(s, target, resolved);
    }
    const refSets = extractRuleSetNames(s);
    if (refSets.some(name => !availableRuleProviderSet.has(name))) {
      droppedDanglingRules.push(s);
      return;
    }
    if (matchKey) generatedMatchKeys.add(matchKey);
    existingNonMatch.push(s);
  });
  if (normalizedUnknownModifierCount && typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已清理订阅规则中的未知尾部参数：" + normalizedUnknownModifierCount + " 处（保留 Hako 支持的 src/no-resolve）。");
  }
  if (droppedUnsupportedRules.length && typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已丢弃内核不支持的订阅规则类型：" + Array.from(new Set(droppedUnsupportedRules.map(r => r.split(",")[0].trim().toUpperCase()))).join(", ") + "，共 " + droppedUnsupportedRules.length + " 条。");
  }
  if (droppedDanglingRules.length &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已丢弃目标不存在的订阅规则（策略组/节点/规则集）" +
      droppedDanglingRules.length + " 条：" +
      droppedDanglingRules.slice(0, 5).join(" | "));
  }
  // 最常见的一种「全部被丢」：订阅规则指向订阅自有组，而 OPT.preserveUserGroups=false。
  // 这时 preserveUserRules 等于没保留，必须把话说清楚并给出开关名。
  if (droppedByUnkeptGroup.length &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 其中 " + droppedByUnkeptGroup.length +
      " 条指向未保留的订阅策略组（" +
      Array.from(new Set(droppedByUnkeptGroup)).slice(0, 6).join(", ") +
      "）。要沿用订阅自带的策略组，请把 OPT.preserveUserGroups 改为 true；" +
      "只想用本脚本的组，可把 OPT.preserveUserRules 改为 false 以消除这类日志。");
  }
  // 用户规则放在服务专用规则之后、国内通用规则之前，避免被 GEOIP 提前吞掉。
  // 最终只保留本脚本的 MATCH，防止旧兜底覆盖分流策略。
  out.rules = uniq([
    ...generatedNonMatch.slice(0, splitAt),
    ...existingNonMatch,
    ...generatedNonMatch.slice(splitAt),
    ...generatedMatch
  ]);

  const everyModeKey = "x-clash-every-mode-rules";
  const everyModeRules = Array.isArray(out[everyModeKey]) ? out[everyModeKey] : [];
  const validEveryModeRules = everyModeRules.flatMap(rule => {
    const s = normalizeRule(rule, ruleTargetExists);
    if (!s || (IOS_UNSUPPORTED_RULE.test(s) || INVALID_NETWORK_RULE.test(s)) || !SUPPORTED_RULE_TYPES.has(s.split(",")[0].toUpperCase()) ||
        extractRuleSetNames(s).some(name => !availableRuleProviderSet.has(name))) return [];
    const target = extractRuleTarget(s, ruleTargetExists);
    if (/^SUB-RULE,/i.test(s)) return Object.prototype.hasOwnProperty.call(cleanedSubRules, target) ? [s] : [];
    const resolved = resolveRuleTarget(target);
    return resolved ? [rewriteRuleTarget(s, target, resolved)] : [];
  });
  if (validEveryModeRules.length) out[everyModeKey] = validEveryModeRules;
  else delete out[everyModeKey];
  if (validEveryModeRules.length < everyModeRules.length && typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已移除无效全模式规则 " + (everyModeRules.length - validEveryModeRules.length) + " 条，请核对原订阅。");
  }

  // 若主规则与全模式规则均没有 SUB-RULE 引用某个子规则块，一并清理未被引用的 sub-rules，
  // 防止孤儿子规则块反向锁住无用的 rule-providers。
  if (out["sub-rules"] && typeof out["sub-rules"] === "object") {
    const usedSubRuleNames = new Set();
    const queue = [];
    [...out.rules, ...validEveryModeRules].forEach(r => {
      if (/^SUB-RULE,/i.test(r)) {
        const t = extractRuleTarget(r, ruleTargetExists);
        if (t && out["sub-rules"][t] && !usedSubRuleNames.has(t)) {
          usedSubRuleNames.add(t);
          queue.push(t);
        }
      }
    });
    while (queue.length > 0) {
      const curr = queue.pop();
      (out["sub-rules"][curr] || []).forEach(subItem => {
        if (/^SUB-RULE,/i.test(subItem)) {
          const t = extractRuleTarget(subItem, ruleTargetExists);
          if (t && out["sub-rules"][t] && !usedSubRuleNames.has(t)) {
            usedSubRuleNames.add(t);
            queue.push(t);
          }
        }
      });
    }
    Object.keys(out["sub-rules"]).forEach(k => {
      if (!usedSubRuleNames.has(k)) delete out["sub-rules"][k];
    });
    if (Object.keys(out["sub-rules"]).length === 0) delete out["sub-rules"];
  }

  // 主规则、子规则及 DNS 都可能依赖 rule-provider；名称区分大小写。
  const usedRuleProviders = new Set();
  const addDnsRuleProviders = value => {
    splitDnsMatchers(value).forEach(matcher => {
      if (typeof matcher === "string" && /^rule-set:/i.test(matcher)) {
        const name = matcher.slice(9);
        if (name) usedRuleProviders.add(name);
      }
    });
  };
  dnsPolicyKeys.forEach(key => {
    if (dns[key] && typeof dns[key] === "object") Object.keys(dns[key]).forEach(addDnsRuleProviders);
  });
  if (fakeFilterMode !== "rule") dns["fake-ip-filter"].forEach(addDnsRuleProviders);
  const fallFilter = dns["fallback-filter"];
  if (fallFilter) ["domain", "ipcidr"].forEach(key => {
    if (Array.isArray(fallFilter[key])) fallFilter[key].forEach(addDnsRuleProviders);
  });
  out.rules.forEach(r => {
    extractRuleSetNames(r).forEach(name => usedRuleProviders.add(name));
  });
  if (out["sub-rules"] && typeof out["sub-rules"] === "object") {
    Object.keys(out["sub-rules"]).forEach(k => {
      (out["sub-rules"][k] || []).forEach(subItem => {
        extractRuleSetNames(subItem).forEach(name => usedRuleProviders.add(name));
      });
    });
  }
  if (fakeFilterMode === "rule") dns["fake-ip-filter"].forEach(r => {
    if (r.startsWith("RULE-SET,")) usedRuleProviders.add(r.split(",")[1]);
  });
  for (const key of ["route-address-set", "route-exclude-address-set"]) {
    if (!out.tun || !Object.prototype.hasOwnProperty.call(out.tun, key)) continue;
    delete out.tun[key];
    if (typeof console !== "undefined" && console.log) {
      console.log("[fusion-config] iOS 不将 tun." + key + " 转为系统路由；已忽略此项。普通 RULE-SET 不受影响。");
    }
  }
  validEveryModeRules.forEach(r => {
    extractRuleSetNames(r).forEach(name => usedRuleProviders.add(name));
  });
  // sniffer 中的 rule-set: 引用必须存在（开关关闭时原配置字段会被保留）。
  if (out.sniffer && typeof out.sniffer === "object" && !Array.isArray(out.sniffer)) {
    ["skip-domain", "force-domain", "skip-src-address", "skip-dst-address"].forEach(key => {
      if (!Array.isArray(out.sniffer[key])) return;
      const incompatible = key.endsWith("-domain") ? "ipcidr" : "domain";
      out.sniffer[key] = uniq(out.sniffer[key].flatMap(splitDnsMatchers).filter(v => {
        if (typeof v !== "string" || !v.trim()) return false;
        if (!/^rule-set:/i.test(v)) return true;
        const name = v.slice(9);
        if (!availableRuleProviderSet.has(name) || mergedRuleProviders[name].behavior === incompatible) return false;
        usedRuleProviders.add(name);
        return true;
      }));
      if (!out.sniffer[key].length) delete out.sniffer[key];
    });
  }
  const finalRuleProviders = {};
  const prunedRuleProviders = [];
  Object.keys(mergedRuleProviders).forEach(k => {
    if (usedRuleProviders.has(k)) {
      finalRuleProviders[k] = mergedRuleProviders[k];
    } else {
      prunedRuleProviders.push(k);
    }
  });
  out["rule-providers"] = finalRuleProviders;
  if (prunedRuleProviders.length &&
    typeof console !== "undefined" && console && console.log) {
    console.log("[fusion-config] 已清理未被规则或 DNS 引用的规则集 " +
      prunedRuleProviders.length + " 个：" + prunedRuleProviders.slice(0, 8).join(", ") +
      (prunedRuleProviders.length > 8 ? " …" : ""));
  }

  // tunnels：校验 TCP/UDP、简写字段数及目标策略。地址允许域名、IP、方括号 IPv6 和空监听主机。
  const validTunnelNetworks = values => Array.isArray(values) && values.length > 0 &&
    values.every(n => n === "tcp" || n === "udp");
  const hasTunnelHostPort = (value, listener = false) => {
    if (typeof value !== "string") return false;
    const match = /^(\[[^\[\]\s,]+\]|[^:\[\]\s,]*):(\d+)$/.exec(value.trim());
    if (!match || (!listener && !match[1])) return false;
    const port = Number(match[2]);
    // Port zero is valid for an ephemeral listener, but cannot name a remote service.
    if (port < (listener ? 0 : 1) || port > 65535) return false;
    if (!match[1].startsWith("[")) return true;
    const address = match[1].slice(1, -1).split("%");
    if (address.length > 2 || (address.length === 2 && !/^[A-Za-z0-9_.~-]+$/.test(address[1]))) return false;
    let host = address[0];
    if (host.includes(".")) {
      const split = host.lastIndexOf(":");
      const octets = host.slice(split + 1).split(".");
      if (octets.length !== 4 || !octets.every(x => /^(0|[1-9]\d{0,2})$/.test(x) && Number(x) <= 255)) return false;
      host = host.slice(0, split + 1) + "0:0";
    }
    const halves = host.split("::");
    if (halves.length > 2) return false;
    const words = halves.flatMap(x => x ? x.split(":") : []);
    return words.every(x => /^[0-9a-f]{1,4}$/i.test(x)) &&
      (halves.length === 2 ? words.length < 8 : words.length === 8);
  };
  if (Array.isArray(out.tunnels)) {
    const originalCount = out.tunnels.length;
    out.tunnels = out.tunnels.flatMap(t => {
      if (typeof t === "string") {
        const parts = t.split(",").map(x => x.trim());
        if ((parts.length !== 3 && parts.length !== 4) ||
            !validTunnelNetworks(parts[0].split("/")) || !hasTunnelHostPort(parts[1], true) || !hasTunnelHostPort(parts[2])) return [];
        if (parts.length === 3) return [t];
        const p = parts[3].trim();
        const resolved = resolveRuleTarget(p);
        if (p && !resolved) return [];
        if (resolved === parts[3]) return [t];
        parts[3] = resolved;
        return [parts.join(",")];
      }
      if (t && typeof t === "object" && !Array.isArray(t)) {
        if (!validTunnelNetworks(t.network) || !hasTunnelHostPort(t.address, true) || !hasTunnelHostPort(t.target)) return [];
        if (t.proxy == null) return [t];
        if (typeof t.proxy !== "string") return [];
        const p = t.proxy.trim();
        const resolved = resolveRuleTarget(p);
        if (p && !resolved) return [];
        return [resolved === t.proxy ? t : Object.assign({}, t, { proxy: resolved })];
      }
      return [];
    });
    const droppedCount = originalCount - out.tunnels.length;
    if (!out.tunnels.length) delete out.tunnels;
    if (droppedCount && typeof console !== "undefined" && console && console.log) {
      console.log("[fusion-config] 已剔除格式无效或目标不存在的 tunnels " + droppedCount + " 条。");
    }
  }

  // ---------- 6. 自检（只告警，绝不改写配置） ----------
  if (OPT.selfCheck) {
    const allGroups = Array.isArray(out["proxy-groups"]) ? out["proxy-groups"] : groups;
    const groupSet = new Set(
      allGroups
        .map(g => g && g.name)
        .filter(Boolean)
    );
    const providerSet = new Set(Object.keys(out["rule-providers"] || {}));
    const activeProxyProviderSet = new Set(providerNames);
    const activeSubRuleSet = new Set(
      (out["sub-rules"] && typeof out["sub-rules"] === "object") ? Object.keys(out["sub-rules"]) : []
    );
    const builtin = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE", "GLOBAL"]);
    const badGroups = new Set();
    const badSubRules = new Set();
    const badProviders = new Set();
    const badMembers = new Set();
    const badUseProviders = new Set();
    const emptyGroups = [];
    const unverifiedProviderGroups = [];
    const duplicateGroups = [];
    const unresolvedTopDialerProxies = [];
    const unresolvedDialerProxies = [];
    const seenGroups = new Set();
    const unsafeStrict = [];
    const unsafeNames = new Set([
      OTHER_REGIONS,
      ...REGION_DEFS.filter(r => !r.unlock).map(r => r.name)
    ]);

    const checkRuleItem = (r) => {
      const s = String(r);
      extractRuleSetNames(s).forEach(name => {
        if (!providerSet.has(name)) badProviders.add(name);
      });
      const target = extractRuleTarget(s, ruleTargetExists);
      if (!target || builtin.has(target)) return;
      if (/^SUB-RULE,/i.test(s)) {
        if (!activeSubRuleSet.has(target)) badSubRules.add(target);
        return;
      }
      if (!groupSet.has(target) && !inlineNames.includes(target)) {
        badGroups.add(target);
      }
    };
    out.rules.forEach(checkRuleItem);
    if (out["sub-rules"] && typeof out["sub-rules"] === "object") {
      Object.keys(out["sub-rules"]).forEach(k => {
        (out["sub-rules"][k] || []).forEach(checkRuleItem);
      });
    }

    allGroups.forEach(g => {
      if (!g || typeof g !== "object") return;
      if (seenGroups.has(g.name)) duplicateGroups.push(g.name);
      seenGroups.add(g.name);
      const members = Array.isArray(g.proxies) ? g.proxies : [];
      const uses = Array.isArray(g.use) ? g.use : [];
      uses.forEach(u => {
        if (!activeProxyProviderSet.has(u)) badUseProviders.add(g.name + " -> " + u);
      });
      const hasValidIncludeAll = Boolean(
        (g["include-all"] && (hasInline || hasAnyProviderNodes)) ||
        (g["include-all-proxies"] && hasInline) ||
        (g["include-all-providers"] && hasAnyProviderNodes)
      );
      if (members.length === 0 && uses.length === 0 && !hasValidIncludeAll) {
        emptyGroups.push(g.name);
      }
      if (members.length === 0 && uses.length > 0 && hasDynamicProvider && !verifiedSet.has(g.name) &&
        !(g.name === OTHER_REGIONS && providerOtherVerified) &&
        // 🖥️ 全部节点 不过滤 direct/dns/rematch，有 inline 节点就算有成员；
        // 全球自动和备用节点池都排除非代理类型，只有可用代理节点才算数。
        !(g.name === ALL_NODES && knownProviderMembers.length > 0) &&
        !((g.name === GLOBAL_AUTO || g.name === MANUAL_PROXY_POOL) && verifiedGlobalProviderNames.length > 0)) {
        unverifiedProviderGroups.push(g.name);
      }
      members.forEach(name => {
        if (!builtin.has(name) && !groupSet.has(name) && !inlineNames.includes(name)) {
          badMembers.add(g.name + " -> " + name);
        }
      });
      const strict = STRICT_UNLOCK_GROUPS.has(g.name) ||
        (OPT.compactGroups && g.name === "🤖 AI 服务");
      if (strict) {
        const unsafe = members.filter(name => unsafeNames.has(name));
        if (unsafe.length) unsafeStrict.push(g.name + " -> " + unsafe.join(", "));
      }
    });

    const isKnownDialerTarget = (dialer) =>
      inlineNames.includes(dialer) ||
      groupSet.has(dialer) || builtin.has(dialer);
    inlineProxies.forEach(p => {
      const dialer = p["dialer-proxy"];
      if (typeof dialer === "string" && dialer && !isKnownDialerTarget(dialer)) {
        unresolvedTopDialerProxies.push(p.name + " -> " + dialer);
      }
    });
    // provider payload 里的链式出站同样要查：动态 Provider 的节点名无法静态核验，
    // 但 inline Provider 是已知的，悬空引用会在启动后表现为该节点连不通。
    providerMembers.forEach((members, k) => {
      const prov = activeProviders[k];
      if (opaqueProviderOverride(prov) || setsProviderDialer(prov)) return;
      members.forEach(m => {
        const dialer = m.node["dialer-proxy"];
        if (typeof dialer === "string" && dialer && !isKnownDialerTarget(dialer)) {
          unresolvedDialerProxies.push(k + "/" + (m.name ?? m.node.name) + " -> " + dialer);
        }
      });
    });

    const providerGroupConflicts = allGroups
      .map(g => g && g.name)
      .filter(name => name && providerNames.includes(name));
    const nodeGroupConflicts = inlineNames
      .filter(name => groupSet.has(name));

    if (typeof console !== "undefined" && console && console.log) {
      // 规则集格式自检：MRS 只支持 domain / ipcidr，classical 必须配 yaml。
      // 写成 format: mrs + behavior: classical 内核会直接解析失败，这里只告警、不改写。
      const badProviderFormat = [];
      Object.keys(out["rule-providers"] || {}).forEach(k => {
        const v = out["rule-providers"][k] || {};
        const fmt = String(v.format || "yaml").toLowerCase();
        const bhv = String(v.behavior || "").toLowerCase();
        const url = String(v.url || "").toLowerCase();
        if (!bhv) badProviderFormat.push(k + "（缺 behavior）");
        else if (fmt === "mrs" && bhv === "classical") badProviderFormat.push(k + "（mrs 不支持 classical）");
        else if (url.endsWith(".mrs") && fmt !== "mrs") badProviderFormat.push(k + "（.mrs 未声明 format: mrs）");
      });
      if (badProviderFormat.length) {
        console.log("[fusion-config] 规则集格式可疑（内核可能加载失败）：" + badProviderFormat.join("; "));
      }
      if (badGroups.size) {
        console.log("[fusion-config] 规则引用了不存在的策略组/节点：" + Array.from(badGroups).join(", "));
      }
      if (badSubRules.size) {
        console.log("[fusion-config] SUB-RULE 引用了不存在的子规则：" + Array.from(badSubRules).join(", "));
      }
      if (badProviders.size) {
        console.log("[fusion-config] 规则引用了未定义的 rule-provider：" + Array.from(badProviders).join(", "));
      }
      if (badMembers.size) {
        console.log("[fusion-config] 策略组引用了不存在的节点/组：" + Array.from(badMembers).join("; "));
      }
      if (badUseProviders.size) {
        console.log("[fusion-config] 策略组 use 引用了不存在的 proxy-provider：" + Array.from(badUseProviders).join("; "));
      }
      if (emptyGroups.length) {
        console.log("[fusion-config] 存在空策略组（检查节点名或 Provider 下载）：" + emptyGroups.join(", "));
      }
      if (unverifiedProviderGroups.length) {
        console.log("[fusion-config] Provider 地区组无法静态确认成员（请启动后检查下载结果/节点命名）：" +
          unverifiedProviderGroups.join(", "));
      }
      if (filteredInfoNodeNames.length) {
        // 同一假节点可能在多个来源（inline / 多个 provider）重复出现，按名字去重后再打印
        console.log("[fusion-config] 已过滤订阅信息/到期提醒假节点：" +
          Array.from(new Set(filteredInfoNodeNames)).join(", "));
      }
      if (duplicateNodeNames.size) {
        console.log("[fusion-config] 存在重名节点，后续同名项已忽略：" +
          Array.from(duplicateNodeNames).join(", "));
      }
      if (unresolvedTopDialerProxies.length) {
        console.log("[fusion-config] 顶层节点 dialer-proxy 未在顶层节点/策略组/内置出站中找到：" +
          unresolvedTopDialerProxies.join("; "));
      }
      if (unresolvedDialerProxies.length) {
        console.log("[fusion-config] inline Provider 节点 dialer-proxy 未在顶层节点/策略组/内置出站中找到：" +
          unresolvedDialerProxies.join("; "));
      }
      if (duplicateGroups.length) {
        console.log("[fusion-config] 存在重名策略组：" + duplicateGroups.join(", "));
      }
      if (unsafeStrict.length) {
        console.log("[fusion-config] 严格解锁组误含 HK/RU/其他地区：" + unsafeStrict.join("; "));
      }
      if (providerGroupConflicts.length) {
        console.log("[fusion-config] Provider 名称与策略组冲突：" + providerGroupConflicts.join(", "));
      }
      if (nodeGroupConflicts.length) {
        console.log("[fusion-config] 内联节点名称与策略组冲突：" + nodeGroupConflicts.join(", "));
      }
      if (ambiguousInlineNames.length) {
        console.log("[fusion-config] 多地区节点已移出严格解锁候选（只在其他地区/全部节点可见）：" +
          ambiguousInlineNames.join(", "));
      }
      if (ambiguousProviderNodeNames.length) {
        console.log("[fusion-config] inline Provider 中多地区节点不会进入严格解锁候选：" +
          ambiguousProviderNodeNames.join(", "));
      }
      if (hasDynamicProvider && OPT.providerRegionFilter) {
        console.log("[fusion-config] 存在 http/file Provider，地区组需在下载后才能最终确认；" +
          "请确保节点名包含地区代码，并检查上面的 Provider 地区组告警");
      }
      if (OPT.gateFirst && !OPT.keepGate) {
        console.log("[fusion-config] OPT.gateFirst 已开启但 OPT.keepGate 为 false，gateFirst 不会生效。");
      }
      if (OPT.blockAds || OPT.blockTrackers || OPT.blockProgramAds) {
        const adSwitches = [
          OPT.blockAds ? "blockAds" : "",
          OPT.blockTrackers ? "blockTrackers" : "",
          OPT.blockProgramAds ? "blockProgramAds" : ""
        ].filter(Boolean).join(" / ");
        console.log("[fusion-config] 已开启广告/隐私拦截（" + adSwitches + "）：如遇支付宝/微信小程序图片" +
          "或国内 App 功能加载失败，优先关闭 blockAds 或 blockTrackers 排查。");
      }
      if (safeRegionGroups.length === 0) {
        console.log("[fusion-config] 没有可用的安全解锁地区组；AI/TikTok 将保持 REJECT，宁可不可用也不落 HK/RU/DIRECT");
      }
      // 严格解锁 fallback：内核在全部成员不可用时返回首位成员（findAliveProxy），
      // 不会落到末位 REJECT。若候选组都无法静态验证有节点，首位可能指向空组。
      // hasDynamicProvider 只放行候选，不代表启动后真有成员。
      if (safeFallbackGroup) {
        const unverifiedSafe = safeRegionGroups.filter(n => !verifiedSet.has(n));
        if (unverifiedSafe.length === safeRegionGroups.length) {
          console.log("[fusion-config] 严格解锁 fallback 的候选地区组均无法静态确认有节点（" +
            safeRegionGroups.join(", ") + "）；" +
            (hasDynamicProvider ? "存在动态 Provider，请启动后确认下载结果与节点命名是否含地区代码。" : "建议检查节点命名，或关闭 OPT.unlockSafeFallback 改用纯 select。"));
        }
      }
      if (Array.isArray(OPT.tailscaleSubnets) && OPT.tailscaleSubnets.some(s => typeof s === "string" && s.trim()) && !OPT.tailscaleAcceptRoutes) {
        console.log("[fusion-config] 已配置 OPT.tailscaleSubnets 但 OPT.tailscaleAcceptRoutes 为 false，远端子网不会生效。");
      }
      if (OPT.logLevel === "info") {
        console.log("[fusion-config] 节点 " + inlineNames.length +
          " 个 / provider " + providerNames.length +
          " 个 / 策略组 " + allGroups.length +
          " 个 / 规则 " + out.rules.length +
          " 条 / 规则集 " + Object.keys(out["rule-providers"]).length + " 个");
      }
    }
  }

  return out;
}

// ---------- 入口 ----------
function main(config) {
  try {
    const indexed = config?.["x-clash-rule-index"];
    if (indexed && (typeof indexed !== "object" || Object.keys(indexed).length)) {
      throw new Error("此覆写需要原始规则配置，不能直接应用于带 x-clash-rule-index 的已编译配置。");
    }
    const disabled = new Set();
    while (true) {
      const retry = new Map();
      const output = build(config, disabled, retry);
      if (output) return output;
      let progress = false;
      retry.forEach((why, id) => {
        if (disabled.has(id)) return;
        disabled.add(id);
        progress = true;
        if (typeof console !== "undefined" && console && console.log) {
          console.log("[fusion-config] 已停用无可用依赖的出站或节点集（未改成直连）：" + why);
        }
      });
      if (!progress) throw new Error("无法清理无效的前置代理依赖");
    }
  } catch (e) {
    // 不能静默回退原始订阅：那会让用户误以为覆写已生效，甚至落入 direct/global。
    if (typeof console !== "undefined" && console && console.log) {
      const msg = e && e.message ? e.message : String(e);
      console.log("[fusion-config] 构建失败，覆写未生效：" + msg);
      // 常见可自助修复的失败：内核 geosite 数据缺少 geolocation-!cn 时，
      // GEOSITE,geolocation-!cn 会让整份配置直接加载失败（GEOIP 不会）。
      // 默认 OPT.geoForeign=false 已规避；若用户手动开启后报错，这里给出明确指引。
      if (/geosite/i.test(msg) || /geolocation-!cn/i.test(msg)) {
        console.log("[fusion-config] 提示：内核 geosite 数据可能缺少 geolocation-!cn 类别，" +
          "请将 OPT.geoForeign 改回 false 后重试" +
          "（国外域名会由 MATCH 兜底接住，效果基本一致）。");
      }
    }
    throw e;
  }
}
