(() => {
  "use strict";

  const DATA = window.PROXY_HUB_DATA;
  if (!DATA) return;

  // Repos verified to return 403/50MB limit on jsDelivr file CDN — keep raw.githubusercontent.com
  const NO_JSDELIVR_REPOS = new Set([
    "repcz/tool",
    "fmz200/wool_scripts",
    "molix/resources",
    "moli-x/resources",
    "centralmatrix3/matrix-io"
  ]);

  const CLIENTS = [
    { id: "surge", name: "Surge", sub: "iOS / macOS", icon: "assets/clients/surge.png", bg: "linear-gradient(135deg,#0ea5e9,#2563eb)", accent: "#2563eb" },
    { id: "loon", name: "Loon", sub: "iOS / iPadOS", icon: "assets/clients/loon.png", bg: "linear-gradient(135deg,#8b5cf6,#6366f1)", accent: "#7c3aed" },
    { id: "egern", name: "Egern", sub: "iOS / macOS", icon: "assets/clients/egern.png", bg: "linear-gradient(135deg,#f59e0b,#ea580c)", accent: "#d97706" },
    { id: "stash", name: "Stash", sub: "iOS / macOS", icon: "assets/clients/stash.png", bg: "linear-gradient(135deg,#06b6d4,#0284c7)", accent: "#0284c7" },
    { id: "qx", name: "Quantumult X", sub: "iOS", icon: "assets/clients/qx.png", bg: "linear-gradient(135deg,#ec4899,#8b5cf6)", accent: "#db2777" },
    { id: "shadowrocket", name: "Shadowrocket", sub: "iOS", icon: "assets/clients/shadowrocket.png", bg: "linear-gradient(135deg,#38bdf8,#0ea5e9)", accent: "#0284c7" },
    { id: "clash", name: "Clash / Mihomo", sub: "Apple / 桌面多端", icon: "assets/clients/clash.png", bg: "linear-gradient(135deg,#3a85f5,#007aff)", accent: "#007aff" },
    { id: "flclash", name: "FlClash", sub: "Win / Android", icon: "assets/clients/flclash.png", padded: true, bg: "linear-gradient(135deg,#14b8a6,#0d9488)", accent: "#0d9488" },
    { id: "singbox", name: "sing-box", sub: "全平台内核", icon: "assets/clients/singbox.png", bg: "linear-gradient(135deg,#6366f1,#4338ca)", accent: "#4f46e5" },
    { id: "openclash", name: "OpenClash / 路由", sub: "OpenWrt", icon: "assets/clients/openclash.png", padded: true, bg: "linear-gradient(135deg,#475569,#1e293b)", accent: "#334155" }
  ];
  const CLIENT_MAP = Object.fromEntries(CLIENTS.map((c) => [c.id, c]));

  const CAT_LABELS = {
    all: "全部资源",
    self: "本站自用",
    adblock: "去广告",
    clean: "应用净化",
    unlock: "解锁增强",
    media: "影音字幕",
    ai: "AI 服务",
    apple: "Apple / 系统",
    tools: "网络工具",
    scripts: "定时与脚本",
    network: "基础分流",
    dev: "开发与面板",
    social: "社交社区",
    shopping: "生活电商",
    game: "游戏平台",
    config: "配置与覆写",
    theme: "配色与图标"
  };

  const CAT_ORDER = [
    "all", "self", "adblock", "clean", "unlock", "media", "ai", "apple",
    "scripts", "tools", "network", "social", "shopping", "game", "dev", "config", "theme"
  ];

  const KIND_LABELS = {
    all: "全部",
    module: "功能模块",
    plugin: "插件",
    override: "覆写",
    rewrite: "重写",
    widget: "小组件",
    ruleset: "规则集",
    config: "配置",
    theme: "配色",
    tool: "工具",
    self: "本站自用"
  };

  const MONOGRAM_COLORS = [
    "#2563eb", "#7c3aed", "#059669", "#d97706", "#db2777",
    "#0891b2", "#4f46e5", "#dc2626", "#0d9488", "#65a30d"
  ];

  const APP_GROUPS = [
    { id: "life", label: "购物与生活出行" },
    { id: "media", label: "影音与短视频" },
    { id: "social", label: "社交与社区" },
    { id: "tech", label: "AI 与系统服务" },
    { id: "util", label: "工具与阅读游戏" }
  ];

  // All 36 icon URLs verified HTTP 200 via jsDelivr CDN
  const PHONE_APPS = [
    { id: "jd", name: "京东", group: "life", hot: true, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/jd.png", rx: /京东|京喜|jingdong|360buy|(^|[^a-z])jd([^a-z]|$)/i },
    { id: "taobao", name: "淘宝 / 天猫", group: "life", hot: true, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/taobao.png", rx: /淘宝|天猫|taobao|tmall/i },
    { id: "meituan", name: "美团", group: "life", hot: true, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/meituan.png", rx: /美团|meituan/i },
    { id: "xianyu", name: "闲鱼", group: "life", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/xianyu.png", rx: /闲鱼|xianyu|goofish/i },
    { id: "pdd", name: "拼多多", group: "life", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/pinduoduo.png", rx: /拼多多|pinduoduo|(^|[^a-z])pdd([^a-z]|$)/i },
    { id: "alipay", name: "支付宝", group: "life", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/alipay.png", rx: /支付宝|alipay/i },
    { id: "amap", name: "高德地图", group: "life", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/amap.png", rx: /高德|amap/i },
    { id: "didi", name: "滴滴出行", group: "life", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/didi.png", rx: /滴滴|didi/i },
    { id: "cainiao", name: "菜鸟 / 快递", group: "life", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/cainiao.png", rx: /菜鸟|顺丰|快递|cainiao|sf-express/i },
    { id: "12306", name: "12306 / 出行", group: "life", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/12306.png", rx: /12306|携程|去哪儿|飞猪|航旅|ctrip/i },

    { id: "bilibili", name: "哔哩哔哩", group: "media", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/bilibili.png", rx: /哔哩|b站|bilibili|biliuniverse|biliverse/i },
    { id: "youtube", name: "YouTube", group: "media", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/YouTube.png", rx: /youtube|油管/i },
    { id: "douyin", name: "抖音", group: "media", hot: true, icon: "https://raw.githubusercontent.com/luestr/IconResource/main/App_icon/1024px/%E6%8A%96%E9%9F%B3.png", rx: /抖音|douyin/i },
    { id: "tiktok", name: "TikTok", group: "media", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/TikTok.png", rx: /tiktok/i },
    { id: "netflix", name: "Netflix", group: "media", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Netflix.png", rx: /netflix|奈飞/i },
    { id: "spotify", name: "Spotify", group: "media", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Spotify.png", rx: /spotify/i },
    { id: "netease", name: "网易云音乐", group: "media", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Netease_Music.png", rx: /网易云|netease.*music|cloudmusic/i },
    { id: "qqmusic", name: "QQ 音乐", group: "media", hot: false, icon: "https://raw.githubusercontent.com/luestr/IconResource/main/App_icon/1024px/QQ%E9%9F%B3%E4%B9%90.png", rx: /qq音乐|qqmusic/i },
    { id: "tencentvideo", name: "腾讯视频", group: "media", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/tengxunshipin.png", rx: /腾讯视频|tencentvideo/i },
    { id: "iqiyi", name: "爱奇艺", group: "media", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/iQIYI.png", rx: /爱奇艺|iqiyi/i },
    { id: "youku", name: "优酷", group: "media", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/youkushipin.png", rx: /优酷|youku/i },
    { id: "mangotv", name: "芒果 TV", group: "media", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/mangguotv.png", rx: /芒果|mangotv|mgtv/i },

    { id: "wechat", name: "微信", group: "social", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/WeChat.png", rx: /微信|wechat|weixin/i },
    { id: "xiaohongshu", name: "小红书", group: "social", hot: true, icon: "https://raw.githubusercontent.com/luestr/IconResource/main/App_icon/1024px/%E5%B0%8F%E7%BA%A2%E4%B9%A6.png", rx: /小红书|redbook|xiaohongshu|(^|[^a-z])xhs([^a-z]|$)/i },
    { id: "weibo", name: "微博", group: "social", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Weibo.png", rx: /微博|weibo/i },
    { id: "zhihu", name: "知乎", group: "social", hot: false, icon: "https://raw.githubusercontent.com/lige47/QuanX-icon-rule/main/icon/03CNSoft/zhihu.png", rx: /知乎|zhihu/i },
    { id: "telegram", name: "Telegram", group: "social", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Telegram.png", rx: /telegram|电报/i },
    { id: "twitter", name: "X / Twitter", group: "social", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Twitter.png", rx: /twitter|推特|x\(twitter\)/i },

    { id: "apple", name: "Apple / 系统", group: "tech", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Apple.png", rx: /apple|iringo|icloud|app\s*store|weatherkit|tvkit|mapkit|testflight|siri/i },
    { id: "ai", name: "ChatGPT / AI", group: "tech", hot: true, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/ChatGPT.png", rx: /openai|chatgpt|claude|gemini|copilot|perplexity|grok|(^|[^a-z])ai([^a-z]|$)/i },
    { id: "github", name: "GitHub", group: "tech", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/GitHub.png", rx: /github/i },

    { id: "baidu", name: "百度 / 贴吧", group: "util", hot: true, icon: "https://raw.githubusercontent.com/luestr/IconResource/main/App_icon/1024px/%E7%99%BE%E5%BA%A6.png", rx: /百度|贴吧|baidu|tieba/i },
    { id: "quark", name: "夸克", group: "util", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/quark.png", rx: /夸克|quark/i },
    { id: "coolapk", name: "酷安", group: "util", hot: false, icon: "https://raw.githubusercontent.com/sooyaaabo/IconLibrary/main/App/CoolApk.png", rx: /酷安|coolapk/i },
    { id: "novel", name: "小说阅读", group: "util", hot: false, icon: "https://raw.githubusercontent.com/zirawell/R-Store/main/Res/Icon/App/fanqie.png", rx: /番茄小说|七猫|起点|微信读书|晋江|笔趣/i },
    { id: "steam", name: "Steam / 游戏", group: "util", hot: false, icon: "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/Steam.png", rx: /steam|playstation|xbox|nintendo|epic|暴雪|米哈游|原神/i }
  ];
  const PHONE_APP_MAP = Object.fromEntries(PHONE_APPS.map((a) => [a.id, a]));

  function matchesPhoneApp(item, app) {
    if (!app) return true;
    if (item.k === "ruleset") {
      const slug = (item._id || "").split(":").pop() || "";
      return app.rx.test(`${item.n || ""} ${slug}`);
    }
    return app.rx.test(`${item.n || ""} ${item.d || ""}`);
  }

  const CAT_DESCRIPTIONS = {
    self: "本人长期维护并经 CI 脱敏校验的八端主配置、去广告合集与插件。",
    adblock: "在请求层拦截网页与 App 内的开屏、信息流、统计与追踪域名。",
    clean: "精简应用冗余入口、推广卡片、弹窗与多余标签页。",
    unlock: "解锁应用限制功能、区域限制或会员体验增强。",
    media: "长短视频、音乐平台、双语字幕与流媒体体验增强。",
    ai: "ChatGPT、Claude、Gemini 等 AI 服务分流与访问增强。",
    apple: "改写 Apple 定位、天气、地图、Apple TV、News 与 TestFlight 区域能力。",
    scripts: "定时签到、自动化任务、订阅面板与 HTTP 脚本增强。",
    tools: "节点体检、IP 纯净度查询、DNS 诊断与网络调试工具。",
    network: "域名/IP 规则集、国内直连与精细化分流策略。",
    social: "微信、微博、小红书、贴吧、X 等社交社区净化与增强。",
    shopping: "京东、淘宝、拼多多、美团、闲鱼与出行生活服务净化。",
    game: "Steam、主机、手游平台分流与社区体验优化。",
    dev: "开发者工具、抓包面板、代理调试与效率小组件。",
    config: "多端懒人主配置、JS 覆写脚本与模板。",
    theme: "客户端外观配色与高清策略组图标集。"
  };

  const TAG_DEFS = [
    { id: "去广告", test: (it, hay) => it.c === "adblock" || /去广告|广告|开屏|adblock/i.test(hay) },
    { id: "面板", test: (it) => isPanelItem(it) },
    { id: "定时任务", test: (_it, hay) => /签到|定时|cron|每日|任务|提醒/i.test(hay) },
    { id: "解锁", test: (it, hay) => it.c === "unlock" || /解锁|unlock|vip|pro|会员/i.test(hay) },
    { id: "重写", test: (it, hay) => it.k === "rewrite" || /重写|rewrite|改写/i.test(hay) },
    { id: "反追踪", test: (_it, hay) => /追踪|隐私|track|统计|埋点|反检测/i.test(hay) },
    { id: "DNS", test: (_it, hay) => /\bdns\b|doh|doq|解析/i.test(hay) },
    { id: "视频", test: (it, hay) => it.c === "media" || /youtube|哔哩|bilibili|视频|netflix|tiktok|抖音|流媒体|字幕/i.test(hay) },
    { id: "社交", test: (it, hay) => it.c === "social" || /微信|微博|小红书|twitter|贴吧|社交|telegram/i.test(hay) },
    { id: "电商", test: (it, hay) => it.c === "shopping" || /京东|淘宝|拼多多|美团|闲鱼|滴滴|出行|电商/i.test(hay) },
    { id: "AI", test: (it, hay) => it.c === "ai" || /chatgpt|openai|claude|gemini|\bai\b/i.test(hay) },
    { id: "MITM", test: (it) => Boolean(it.m) },
    { id: "规则集", test: (it) => it.k === "ruleset" },
    { id: "工具", test: (it) => it.c === "tools" || it.k === "tool" }
  ];

  function getItemTags(item) {
    if (!item) return [];
    if (Array.isArray(item._tags)) return item._tags;
    const hay = `${item.n || ""} ${item.d || ""}`;
    const tags = [];
    for (const td of TAG_DEFS) {
      if (td.test(item, hay)) tags.push(td.id);
      if (tags.length >= 3) break;
    }
    item._tags = tags;
    return tags;
  }

  function downloadSvg(size = 12) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("path", { d: "M12 3v12" }),
      svgEl("path", { d: "m7 10 5 5 5-5" }),
      svgEl("path", { d: "M4 19h16" })
    );
  }

  function linkSvg(size = 12) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }),
      svgEl("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" })
    );
  }

  function detailSvg(size = 12) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("rect", { x: 4, y: 3, width: 16, height: 18, rx: 2.5 }),
      svgEl("path", { d: "M8 8h8M8 12h8M8 16h5" })
    );
  }

  function tagIconSvg(size = 11) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("path", { d: "M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82Z" }),
      svgEl("circle", { cx: 8.5, cy: 8.5, r: 1.5, fill: "currentColor", stroke: "none" })
    );
  }

  function calendarSvg(size = 12) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("rect", { x: 3, y: 4, width: 18, height: 18, rx: 2 }),
      svgEl("path", { d: "M16 2v4M8 2v4M3 10h18" })
    );
  }

  function layersSvg(size = 12) {
    return svgEl("svg", {
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true"
    },
      svgEl("path", { d: "m12 2 9 5-9 5-9-5 9-5Z" }),
      svgEl("path", { d: "m3 12 9 5 9-5M3 17l9 5 9-5" })
    );
  }

  function makeRepoAvatarNode(repoKey) {
    const owner = repoKey === "本站自用"
      ? "Bancroft-Li"
      : String(repoKey || "").includes("/")
        ? String(repoKey).split("/")[0].trim()
        : "";
    if (!owner) {
      return el("span", {
        class: "filter-source-avatar filter-source-avatar-fallback",
        style: { background: hashColor(repoKey || "R") },
        text: getInitial(repoKey || "R")
      });
    }
    const wrap = el("span", { class: "filter-source-avatar" });
    const img = el("img", {
      src: `https://github.com/${encodeURIComponent(owner)}.png?size=40`,
      alt: "",
      width: 16,
      height: 16,
      loading: "lazy",
      decoding: "async",
      referrerpolicy: "no-referrer"
    });
    img.addEventListener("error", () => {
      wrap.classList.add("filter-source-avatar-fallback");
      wrap.style.background = hashColor(owner);
      wrap.textContent = getInitial(owner);
    });
    wrap.appendChild(img);
    return wrap;
  }

  const PAGE_SIZE = 24;
  const DRAWER_CHUNK = 600;
  const STORAGE_FAV = "proxy-hub-favs-v1";
  const STORAGE_SRC = "proxy-hub-source-v1";
  const STORAGE_THEME = "color-scheme";
  const STORAGE_CUSTOM = "bancroft-custom-items-v1";
  const STORAGE_POLICY = "bancroft-policy-name-v1";
  const STORAGE_BUNDLE = "bancroft-bundle-queue-v1";

  const isLocalServe = location.protocol === "http:" || location.protocol === "https:";
  const isLocalhost = /^(127\.0\.0\.1|localhost|\[\:\:1\])$/i.test(location.hostname);
  const isTouchMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");

  const initParams = readInitialUrlParams();

  const state = {
    view: "explore",
    selfTab: "configs",
    selfTrack: "all",
    toolTab: "install",
    source: loadStorage(STORAGE_SRC) === "raw" ? "raw" : "cdn",
    client: initParams.client,
    appFilter: initParams.app,
    sidebarMode: "cat",
    appDrawerOpen: false,
    appDrawerQuery: "",
    category: initParams.cat,
    kind: initParams.kind,
    search: initParams.q,
    authorFilter: initParams.author,
    repoFilter: initParams.repo,
    tagFilter: initParams.tag,
    mitmFilter: initParams.mitm,
    panelOnly: initParams.panel,
    filterDrawerOpen: false,
    sourceDrawerQuery: "",
    sourceDrawerExpanded: false,
    sort: initParams.sort,
    recentOnly: initParams.recent,
    favOnly: false,
    page: initParams.page,
    limit: PAGE_SIZE,
    favs: new Set(loadFavs()),
    customItems: loadCustomItems(),
    customPolicy: loadStorage(STORAGE_POLICY) || "Proxy",
    bundleClient: initParams.bc || (["surge", "loon", "shadowrocket"].includes(initParams.client) ? initParams.client : "surge"),
    bundleQueue: loadBundleQueue(),
    colSearch: "",
    colMergedText: "",
    colMergedStats: null,
    colMergeWarnings: [],
    statTab: "sources",
    statQuery: "",
    statPage: 1,
    pendingOpenUrl: initParams.open,
    pendingBundleUrls: initParams.bm,
    surgeCat: "全部",
    surgeSearch: "",
    surgeZeroJs: false,
    loonCat: "全部",
    loonSearch: "",
    loonZeroJs: false,
    hubCat: "all",
    hubSearch: "",
    hubSort: "featured",
    builderClientId: "surge",
    builderTemplate: "",
    builderOriginText: "",
    builderFields: {},
    builderOptions: {},
    builderPreviewMode: "keys",
    builderAutoSwitchedDiff: false,
    drawerText: "",
    drawerLines: [],
    drawerFilename: "",
    drawerHits: [],
    drawerHitIdx: 0,
    drawerExpanded: false,
    qrActiveLink: "",
    qrActiveTitle: "",
    qrOptions: [],
    iconPack: "bancroft-gold",
    iconCat: "all",
    iconBg: "auto",
    iconSearch: "",
    iconFullMap: {},
    compareFilter: "all",
    rtMode: "self",
    rtConfigId: "surge",
    rtRulesText: "",
    cmdActiveIdx: 0,
    cmdActions: []
  };

  const shardCache = new Map();
  const rawTextCache = new Map();
  const sameNameCache = new Map();
  let rulesetsCoreCache = null;

  // ==================== DOM & UTILS ====================
  function loadStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function saveStorage(key, val) {
    try { localStorage.setItem(key, val); } catch {}
  }
  function loadFavs() {
    try {
      const raw = localStorage.getItem(STORAGE_FAV);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function saveFavs() {
    saveStorage(STORAGE_FAV, JSON.stringify([...state.favs]));
  }
  function loadBundleQueue() {
    const empty = { surge: [], loon: [], shadowrocket: [] };
    try {
      const raw = localStorage.getItem(STORAGE_BUNDLE);
      const obj = raw ? JSON.parse(raw) : null;
      if (!obj || typeof obj !== "object") return empty;
      for (const k of ["surge", "loon", "shadowrocket"]) {
        if (Array.isArray(obj[k])) {
          empty[k] = obj[k].filter((x) => x && x.u && x.n);
        }
      }
    } catch {}
    return empty;
  }
  function saveBundleQueue() {
    saveStorage(STORAGE_BUNDLE, JSON.stringify(state.bundleQueue));
  }
  function loadCustomItems() {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => x && x.n && x.u && x.client) : [];
    } catch { return []; }
  }
  function saveCustomItems() {
    saveStorage(STORAGE_CUSTOM, JSON.stringify(state.customItems));
  }
  function saveCustomPolicy(val) {
    state.customPolicy = (val || "Proxy").trim() || "Proxy";
    saveStorage(STORAGE_POLICY, state.customPolicy);
  }
  function isWithinDays(isoDate, days, refIso) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
    const refMs = Date.parse(`${refIso || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const dtMs = Date.parse(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(refMs) || Number.isNaN(dtMs)) return false;
    const diff = (refMs - dtMs) / 86400000;
    return diff >= -2 && diff <= days;
  }
  function formatRelativeDate(isoDate, refIso) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
    const refMs = Date.parse(`${refIso || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const dtMs = Date.parse(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(refMs) || Number.isNaN(dtMs)) return "";
    const diff = Math.round((refMs - dtMs) / 86400000);
    if (diff <= 0) return "今日";
    if (diff === 1) return "昨日";
    if (diff === 2) return "前天";
    if (diff <= 14) return `${diff}天前`;
    if (diff <= 30) return "近1月";
    return "";
  }
  function normTitleKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/[\s\-_·:：()（）\[\]【】!！.,，。]+/g, "")
      .trim();
  }
  function getItemRepoKey(it) {
    if (!it) return "";
    if (it.repo) return it.repo;
    if (it.s && it.s !== "Surge Hub" && it.s !== "ShadowStore" && it.s !== "Egern Hub") return it.s;
    return it.a || it.s || "";
  }
  function isPanelItem(it) {
    if (!it) return false;
    return it.k === "widget" || /面板|\[panel\]|流量监控|节点检测|节点体检|信息面板/i.test(`${it.n || ""} ${it.d || ""}`);
  }
  function isBundleableItem(item, clientId) {
    if (!item || !["surge", "loon", "shadowrocket"].includes(clientId)) return false;
    if (!["module", "plugin"].includes(item.k)) return false;
    const rawTarget = item.localPath ? `../${item.localPath}` : item.u;
    return isFetchableRaw(rawTarget);
  }
  function scoreVariant(it) {
    return (
      (it.self ? 50 : 0) +
      (it.s?.includes("官方") ? 30 : 0) +
      (it.v ? 8 : 0) +
      ((it.d || "").length > 24 ? 6 : 0) +
      (isFetchableRaw(it.localPath ? `../${it.localPath}` : it.u) ? 4 : 0)
    );
  }
  function getSameNameMap(clientId, allItems) {
    const cacheKey = `${clientId}:${allItems.length}`;
    if (sameNameCache.has(cacheKey)) return sameNameCache.get(cacheKey);
    const buckets = new Map();
    for (const it of allItems) {
      if (it.k === "ruleset") continue;
      const k = normTitleKey(it.n);
      if (k.length < 2) continue;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(it);
    }
    const result = new Map();
    for (const [k, list] of buckets.entries()) {
      const seen = new Set();
      const deduped = [];
      for (const it of list) {
        const uk = (it.u || it._id || "").toLowerCase();
        if (seen.has(uk)) continue;
        seen.add(uk);
        deduped.push(it);
      }
      if (deduped.length >= 2) {
        deduped.sort((a, b) => scoreVariant(b) - scoreVariant(a) || (b.dt || "").localeCompare(a.dt || ""));
        result.set(k, deduped);
      }
    }
    sameNameCache.set(cacheKey, result);
    return result;
  }
  function getBundleList(clientId) {
    const k = ["surge", "loon", "shadowrocket"].includes(clientId) ? clientId : "surge";
    if (!Array.isArray(state.bundleQueue[k])) state.bundleQueue[k] = [];
    return state.bundleQueue[k];
  }
  function isInBundle(clientId, itemUrl) {
    return getBundleList(clientId).some((x) => x.u === itemUrl);
  }
  function toggleBundleItem(clientId, item, silent = false) {
    const targetClient = ["surge", "loon", "shadowrocket"].includes(clientId) ? clientId : state.bundleClient;
    const list = getBundleList(targetClient);
    const url = item.localPath ? repoRawUrl(item.localPath) : item.u;
    const idx = list.findIndex((x) => x.u === url);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      if (!silent) showToast(`已从合集移出：${item.n}`);
    } else {
      list.push({
        id: item._id || url,
        n: item.n,
        u: url,
        a: item.a || "",
        s: item.s || "",
        localPath: item.localPath || ""
      });
      added = true;
      if (!silent) showToast(`已加入 ${CLIENT_MAP[targetClient]?.name || targetClient} 合集（共 ${list.length} 项）`);
    }
    saveBundleQueue();
    renderBundleTray();
    updateBundleCountBadge();
    return added;
  }
  function updateBundleCountBadge() {
    const total = getBundleList("surge").length + getBundleList("loon").length + getBundleList("shadowrocket").length;
    const badge = document.getElementById("explore-bundle-count");
    if (badge) {
      badge.textContent = String(total);
      badge.hidden = total === 0;
    }
  }
  function renderBundleTray() {
    updateBundleCountBadge();
    const tray = document.getElementById("bundle-tray");
    if (!tray) return;
    const activeClient = ["surge", "loon", "shadowrocket"].includes(state.client) ? state.client : state.bundleClient;
    const activeList = getBundleList(activeClient);
    const fallbackClient = activeList.length
      ? activeClient
      : (["surge", "loon", "shadowrocket"].find((c) => getBundleList(c).length > 0) || activeClient);
    const list = getBundleList(fallbackClient);
    const showTray = state.view === "explore" && list.length > 0;
    tray.hidden = !showTray;
    if (!showTray) return;
    const titleEl = document.getElementById("bundle-tray-title");
    const namesEl = document.getElementById("bundle-tray-names");
    if (titleEl) titleEl.textContent = `${CLIENT_MAP[fallbackClient]?.name || fallbackClient} 合集已选 ${list.length} 项`;
    if (namesEl) {
      const preview = list.slice(0, 3).map((x) => x.n).join(" · ");
      namesEl.textContent = list.length > 3 ? `${preview} 等` : preview;
    }
  }

  function normSearch(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, "");
  }
  function hashColor(str) {
    let h = 0;
    const s = String(str || "x");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return MONOGRAM_COLORS[h % MONOGRAM_COLORS.length];
  }
  function getInitial(name) {
    const clean = String(name || "?").replace(/[^\p{L}\p{N}]+/gu, "").trim();
    if (!clean) return "?";
    return clean.slice(0, 1).toUpperCase();
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "style" && typeof v === "object") {
          for (const [sk, sv] of Object.entries(v)) {
            if (sk.startsWith("--")) node.style.setProperty(sk, String(sv));
            else node.style[sk] = String(sv);
          }
        } else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (k === "class") {
          node.className = v;
        } else if (k === "text") {
          node.textContent = String(v);
        } else if (v === true) {
          node.setAttribute(k, "");
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    for (const ch of children.flat()) {
      if (ch === null || ch === undefined || ch === false) continue;
      node.appendChild(typeof ch === "string" || typeof ch === "number" ? document.createTextNode(String(ch)) : ch);
    }
    return node;
  }

  function svgEl(tag, attrs, ...children) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
      }
    }
    for (const ch of children.flat()) {
      if (ch) node.appendChild(ch);
    }
    return node;
  }

  function makeClientIcon(clientId, size = 19) {
    const map = {
      surge: [svgEl("path", { d: "M3 16l5-8 4 5 4-6 5 9", fill: "none", stroke: "#fff", "stroke-width": 2.3, "stroke-linecap": "round", "stroke-linejoin": "round" })],
      loon: [svgEl("path", { d: "M12 3a6 6 0 0 0-6 6c0 4 6 9 6 9s6-5 6-9a6 6 0 0 0-6-6Z", fill: "none", stroke: "#fff", "stroke-width": 2 }), svgEl("path", { d: "M10 21h4", stroke: "#fff", "stroke-width": 2, "stroke-linecap": "round" })],
      egern: [svgEl("path", { d: "M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z", fill: "none", stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }), svgEl("circle", { cx: 12, cy: 11.5, r: 2.3, fill: "#fff" })],
      stash: [svgEl("path", { d: "M12 3L4 7.5v9L12 21l8-4.5v-9L12 3Z", fill: "none", stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }), svgEl("path", { d: "M4 7.5L12 12l8-4.5M12 12v9", fill: "none", stroke: "#fff", "stroke-width": 1.8 })],
      qx: [svgEl("path", { d: "M5 5l14 14M19 5L5 19", stroke: "#fff", "stroke-width": 2.4, "stroke-linecap": "round" }), svgEl("circle", { cx: 12, cy: 12, r: 3.5, fill: "none", stroke: "#fff", "stroke-width": 1.8 })],
      shadowrocket: [svgEl("path", { d: "M14 4c3 0 6 3 6 6-3 3-7 7-10 9l-5-5c2-3 6-7 9-10Z", fill: "none", stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }), svgEl("circle", { cx: 14.5, cy: 9.5, r: 1.5, fill: "#fff" })],
      clash: [svgEl("circle", { cx: 12, cy: 12, r: 8, fill: "none", stroke: "#fff", "stroke-width": 2 }), svgEl("path", { d: "M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16", fill: "none", stroke: "#fff", "stroke-width": 1.5 })],
      flclash: [svgEl("path", { d: "M13 3L5 14h6l-1 7 9-11h-6l0-7Z", fill: "#fff", stroke: "none" })],
      singbox: [svgEl("rect", { x: 4, y: 4, width: 16, height: 16, rx: 4, fill: "none", stroke: "#fff", "stroke-width": 2 }), svgEl("path", { d: "M8.5 12h7M12 8.5v7", stroke: "#fff", "stroke-width": 2, "stroke-linecap": "round" })],
      openclash: [svgEl("rect", { x: 4, y: 12, width: 16, height: 7, rx: 2, fill: "none", stroke: "#fff", "stroke-width": 2 }), svgEl("path", { d: "M8 12V8M16 12V6M8 15.5h.01M12 15.5h.01", stroke: "#fff", "stroke-width": 2, "stroke-linecap": "round" })]
    };
    const key = clientId === "clash-ios" ? "clash" : clientId;
    return svgEl("svg", { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true" }, ...(map[key] || map.clash));
  }

  function makeClientEmblem(clientId, variant = "dock") {
    const key = clientId === "clash-ios" ? "clash" : clientId;
    const meta = CLIENT_MAP[key] || CLIENT_MAP.clash;
    const isCard = variant === "card";
    const px = isCard ? 44 : 36;
    const fallbackSize = isCard ? 22 : 19;
    const baseClass = isCard ? "res-icon-wrap is-client-icon" : "client-emblem has-logo";
    const cls = meta.padded ? `${baseClass} is-padded` : baseClass;
    const wrap = el(isCard ? "div" : "span", { class: cls });
    if (!meta.icon) {
      wrap.className = isCard ? "res-icon-wrap" : "client-emblem";
      if (isCard) wrap.style.background = meta.bg;
      else wrap.style.setProperty("--client-bg", meta.bg);
      wrap.appendChild(makeClientIcon(key, fallbackSize));
      return wrap;
    }
    const img = el("img", {
      class: "client-emblem-img",
      src: meta.icon,
      alt: "",
      width: px,
      height: px,
      decoding: "async"
    });
    img.addEventListener("error", () => {
      wrap.classList.remove("has-logo", "is-padded");
      if (isCard) {
        wrap.style.background = meta.bg;
        wrap.style.borderColor = "transparent";
      } else {
        wrap.style.setProperty("--client-bg", meta.bg);
      }
      wrap.replaceChildren(makeClientIcon(key, fallbackSize));
    });
    wrap.appendChild(img);
    return wrap;
  }

  function makeCatIcon(catId) {
    const paths = {
      all: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
      self: "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8L12 3z",
      adblock: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 9l6 6M15 9l-6 6",
      clean: "M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z",
      unlock: "M7 11V7a5 5 0 0 1 9.9-1M5 11h14v10H5z",
      media: "M5 4l15 8-15 8V4z",
      ai: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 10h.01M15 10h.01M9 15c1 1 5 1 6 0",
      apple: "M12 3c2 0 4 1.5 4 4-2 0-4-1.5-4-4zm0 5c3.5 0 6 2.5 6 6.5S15 21 12 21s-6-2.5-6-6.5S8.5 8 12 8z",
      scripts: "M8 9l-3 3 3 3M16 9l3 3-3 3M14 6l-4 12",
      tools: "M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5z",
      network: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20",
      social: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
      shopping: "M6 7h12l1 13H5L6 7zM9 7V5a3 3 0 0 1 6 0v2",
      game: "M6 11h4M8 9v4M15 11h.01M17 13h.01M5 7h14a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3z",
      dev: "M4 6h16v12H4zM8 10l3 2-3 2M13 14h3",
      config: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
      theme: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 10 10c0 2-1.5 3-3 3h-2a2 2 0 0 0-2 2c0 1.5-1 5-3 5z"
    };
    return svgEl("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.85, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      svgEl("path", { d: paths[catId] || paths.tools })
    );
  }

  function heartSvg() {
    return svgEl("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.9, "stroke-linejoin": "round", "aria-hidden": "true" },
      svgEl("path", { d: "M12 21s-7-4.5-9.2-8.7C1 8.8 3.2 5 7 5c2.2 0 3.8 1.2 5 2.8C13.2 6.2 14.8 5 17 5c3.8 0 6 3.8 4.2 7.3C19 16.5 12 21 12 21z" })
    );
  }

  function qrIconSvg() {
    return svgEl("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      svgEl("rect", { x: 3, y: 3, width: 7, height: 7, rx: 1 }),
      svgEl("rect", { x: 14, y: 3, width: 7, height: 7, rx: 1 }),
      svgEl("rect", { x: 3, y: 14, width: 7, height: 7, rx: 1 }),
      svgEl("path", { d: "M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" })
    );
  }

  function checkSvg(size = 13) {
    return svgEl("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      svgEl("path", { d: "M20 6 9 17l-5-5" })
    );
  }

  function showToast(msg) {
    const region = document.getElementById("toast-region");
    if (!region) return;
    // Cap to 3 visible stacking toasts (Sonner-style)
    const active = [...region.querySelectorAll(".toast:not(.is-leaving)")];
    while (active.length >= 3) {
      const oldest = active.shift();
      dismissToast(oldest);
    }
    const t = el("div", { class: "toast" },
      el("span", { class: "toast-icon", "aria-hidden": "true" }, checkSvg(11)),
      el("span", { text: msg })
    );
    let timer = null;
    let remaining = 2400;
    let start = Date.now();
    const schedule = () => {
      start = Date.now();
      clearTimeout(timer);
      timer = setTimeout(() => dismissToast(t), remaining);
    };
    t.addEventListener("pointerenter", () => {
      clearTimeout(timer);
      remaining = Math.max(400, remaining - (Date.now() - start));
    });
    t.addEventListener("pointerleave", schedule);
    region.appendChild(t);
    schedule();
  }

  function dismissToast(node) {
    if (!node || node.classList.contains("is-leaving")) return;
    node.classList.add("is-leaving");
    setTimeout(() => node.remove(), 160);
  }

  // ==================== TOP-LAYER DIALOG ANIMATED CLOSE ====================
  let supportsDisplayTransitionCache;
  function canTransitionDisplay() {
    if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
    if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = "none";
    supportsDisplayTransitionCache = getComputedStyle(probe).display === "block";
    probe.remove();
    return supportsDisplayTransitionCache;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay();
  }

  function openModal(dlg) {
    if (!dlg) return;
    dlg.removeAttribute("data-closing");
    if (!dlg.open) dlg.showModal();
  }

  async function closeTopLayer(dlg) {
    if (!dlg || !dlg.open) return;
    if (!supportsTopLayerExit()) {
      dlg.setAttribute("data-closing", "");
      const animations = dlg.getAnimations ? dlg.getAnimations({ subtree: true }) : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 400))
        ]);
      }
      if (!dlg.hasAttribute("data-closing")) return;
      dlg.removeAttribute("data-closing");
    }
    if (dlg.open) dlg.close();
  }

  // ==================== SLIDING ACTIVE INDICATOR PILL ====================
  function syncSlidingIndicator(container, activeSelector, instant = false) {
    if (!container) return;
    const active = container.querySelector(activeSelector);
    let pill = container.querySelector(":scope > .sliding-indicator");
    if (!active || !active.offsetWidth) {
      if (pill) pill.style.opacity = "0";
      return;
    }
    if (!pill) {
      pill = el("span", { class: "sliding-indicator", "aria-hidden": "true" });
      container.prepend(pill);
      container.classList.add("has-sliding-indicator");
    }
    const prevReady = container.getAttribute("data-indicator-ready");
    if (instant) container.removeAttribute("data-indicator-ready");
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.height = `${active.offsetHeight}px`;
    pill.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
    pill.style.opacity = "1";
    if (instant || prevReady !== "true") {
      requestAnimationFrame(() => {
        container.setAttribute("data-indicator-ready", "true");
      });
    }
  }

  function syncAllVisibleIndicators(instant = false) {
    const primaryNav = document.querySelector(".topbar-left .primary-nav");
    if (primaryNav) syncSlidingIndicator(primaryNav, '.nav-tab[aria-selected="true"]', instant);
    const topSeg = document.querySelector(".topbar-right .segmented");
    if (topSeg) syncSlidingIndicator(topSeg, 'button[aria-pressed="true"]', instant);
    const selfBar = document.querySelector("#view-self .subtab-bar");
    if (selfBar && !document.getElementById("view-self")?.hidden) syncSlidingIndicator(selfBar, '.subtab-btn[aria-selected="true"]', instant);
    const toolBar = document.querySelector("#view-tools .subtab-bar");
    if (toolBar && !document.getElementById("view-tools")?.hidden) syncSlidingIndicator(toolBar, '.subtab-btn[aria-selected="true"]', instant);
    const rtSeg = document.querySelector("#tool-panel-ruletest .segmented");
    if (rtSeg && !document.getElementById("tool-panel-ruletest")?.hidden) syncSlidingIndicator(rtSeg, 'button[aria-pressed="true"]', instant);
    const sideSeg = document.getElementById("explore-sidebar-mode");
    if (sideSeg && !document.getElementById("view-explore")?.hidden) syncSlidingIndicator(sideSeg, 'button[aria-pressed="true"]', instant);
    const bModeSeg = document.getElementById("builder-preview-mode");
    if (bModeSeg && !document.getElementById("view-builder")?.hidden) syncSlidingIndicator(bModeSeg, 'button[aria-pressed="true"]', instant);
    const iBgSeg = document.getElementById("icons-bg-switch");
    if (iBgSeg && !document.getElementById("tool-panel-icons")?.hidden) syncSlidingIndicator(iBgSeg, 'button[aria-pressed="true"]', instant);
    const sortSeg = document.getElementById("explore-sort-seg");
    if (sortSeg && !document.getElementById("view-explore")?.hidden) syncSlidingIndicator(sortSeg, 'button[aria-pressed="true"]', instant);
    const mitmSeg = document.getElementById("explore-mitm-seg");
    if (mitmSeg && !document.getElementById("explore-filter-drawer")?.hidden) syncSlidingIndicator(mitmSeg, 'button[aria-pressed="true"]', instant);
    const colSeg = document.getElementById("col-client-seg");
    if (colSeg && !document.getElementById("tool-panel-collection")?.hidden) syncSlidingIndicator(colSeg, 'button[aria-pressed="true"]', instant);
    const statBar = document.querySelector("#stat-dialog .subtab-bar");
    if (statBar && document.getElementById("stat-dialog")?.open) syncSlidingIndicator(statBar, '.subtab-btn[aria-selected="true"]', instant);
  }

  function rewriteMirrorUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (state.source !== "cdn") return url;
    const m = url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
    if (!m) return url;
    const [, owner, repo, branch, rest] = m;
    if (NO_JSDELIVR_REPOS.has(`${owner}/${repo}`.toLowerCase())) return url;
    return `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${rest}`;
  }

  function repoFileUrl(relPath) {
    const src = DATA.repo.sources[state.source] || DATA.repo.sources.cdn;
    return src.baseUrl + relPath;
  }

  function repoRawUrl(relPath) {
    return DATA.repo.sources.raw.baseUrl + relPath;
  }

  function githubBlobUrl(relPath) {
    return `${DATA.repo.githubUrl}/blob/${DATA.repo.branch}/${relPath}`;
  }

  function buildInstallScheme(clientId, item, activeUrl) {
    const enc = encodeURIComponent(activeUrl);
    if (item.k === "ruleset") {
      if (clientId === "egern") return `egern:/rules/new?type=rule_set&match=${enc}&policy=PROXY`;
      return "";
    }
    if (item.k === "config") {
      if (clientId === "surge") return `surge:///install-config?url=${enc}`;
      if (clientId === "loon") return `loon://import?sub=${enc}`;
      if (clientId === "egern") return `egern:/profiles/new?name=${encodeURIComponent(item.n)}&url=${enc}`;
      if (clientId === "stash") return `stash://install-config?url=${enc}`;
      return "";
    }
    if (item.k === "module" || item.k === "plugin" || item.k === "override" || item.k === "widget") {
      if (clientId === "surge") return `surge:///install-module?url=${enc}`;
      if (clientId === "loon") return `loon://import?plugin=${enc}`;
      if (clientId === "egern") return `egern:/modules/new?name=${encodeURIComponent(item.n)}&url=${enc}`;
      if (clientId === "stash") return `stash://install-override?url=${enc}`;
      if (clientId === "shadowrocket") return `shadowrocket://install?module=${enc}`;
    }
    return "";
  }

  function isFetchableRaw(url) {
    return /^https:\/\/(raw\.githubusercontent\.com|fastly\.jsdelivr\.net|yfamilys\.com|egern\.pages\.dev|ruleset\.skk\.moe)\//i.test(url) ||
      url.startsWith("../");
  }

  async function copyText(text, btn, okLabel = "已复制") {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = el("textarea", { style: { position: "fixed", opacity: "0" } });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showToast(okLabel);
    if (btn) {
      if (!btn._origNodes) {
        btn._origNodes = [...btn.childNodes].map((n) => n.cloneNode(true));
      }
      btn.replaceChildren(checkSvg(12), document.createTextNode(okLabel));
      btn.classList.add("is-copied");
      clearTimeout(btn._cpTimer);
      btn._cpTimer = setTimeout(() => {
        btn.replaceChildren(...btn._origNodes.map((n) => n.cloneNode(true)));
        btn.classList.remove("is-copied");
      }, 1500);
    }
  }

  function downloadBlob(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const a = el("a", { href: URL.createObjectURL(blob), download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }

  function makeIconNode(iconUrl, name) {
    const isBrandIcon = typeof iconUrl === "string" && /^assets\/icons\/bancroft-/.test(iconUrl);
    const wrap = el("div", { class: isBrandIcon ? "res-icon-wrap is-brand-icon" : "res-icon-wrap" });
    const fallback = () => {
      wrap.classList.remove("is-brand-icon");
      wrap.replaceChildren(el("span", { class: "res-monogram", style: { background: hashColor(name) }, text: getInitial(name) }));
    };
    if (!iconUrl) {
      fallback();
      return wrap;
    }
    const finalUrl = isBrandIcon ? iconUrl : rewriteMirrorUrl(iconUrl);
    const img = el("img", {
      class: "res-icon-img",
      src: finalUrl,
      alt: "",
      loading: "lazy",
      decoding: "async",
      referrerpolicy: "no-referrer"
    });
    img.addEventListener("error", () => {
      if (img.dataset.retried !== "1" && finalUrl !== iconUrl) {
        img.dataset.retried = "1";
        img.src = iconUrl;
      } else {
        fallback();
      }
    });
    wrap.appendChild(img);
    return wrap;
  }

  function readInitialUrlParams() {
    const out = {
      client: "surge", app: "", cat: "all", kind: "all",
      repo: "", author: "", tag: "", mitm: "all", panel: false,
      recent: false, sort: "featured", q: "", open: "",
      page: 1, bc: "", bm: []
    };
    try {
      const sp = new URLSearchParams(location.search);
      const c = sp.get("client");
      if (c && CLIENT_MAP[c]) out.client = c;
      const a = sp.get("app");
      if (a && PHONE_APP_MAP[a]) out.app = a;
      const cat = sp.get("cat");
      if (cat && CAT_LABELS[cat]) out.cat = cat;
      const kind = sp.get("kind");
      if (kind && KIND_LABELS[kind]) out.kind = kind;
      if (sp.get("repo")) out.repo = sp.get("repo");
      if (sp.get("author")) out.author = sp.get("author");
      if (sp.get("tag")) out.tag = sp.get("tag");
      const mitm = sp.get("mitm");
      if (mitm === "no" || mitm === "yes") out.mitm = mitm;
      if (sp.get("panel") === "1") out.panel = true;
      if (sp.get("recent") === "1") out.recent = true;
      const sort = sp.get("sort");
      if (sort === "updated" || sort === "name" || sort === "featured") out.sort = sort;
      if (sp.get("q")) out.q = sp.get("q");
      if (sp.get("open")) out.open = sp.get("open");
      const pg = parseInt(sp.get("page") || "1", 10);
      if (Number.isFinite(pg) && pg > 1) out.page = pg;
      const bc = sp.get("bc");
      if (bc && ["surge", "loon", "shadowrocket"].includes(bc)) out.bc = bc;
      const bm = sp.get("bm");
      if (bm) {
        out.bm = bm.split(/[\|,]/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s)).slice(0, 40);
      }
    } catch {}
    return out;
  }

  function syncUrlState() {
    try {
      const url = new URL(location.href);
      const delKeys = ["client", "app", "cat", "kind", "repo", "author", "tag", "mitm", "panel", "recent", "sort", "q", "page"];
      if (state.view === "explore") {
        url.searchParams.set("client", state.client);
        const pairs = [
          ["app", state.appFilter],
          ["cat", state.category !== "all" ? state.category : ""],
          ["kind", state.kind !== "all" ? state.kind : ""],
          ["repo", state.repoFilter],
          ["author", state.authorFilter],
          ["tag", state.tagFilter],
          ["mitm", state.mitmFilter !== "all" ? state.mitmFilter : ""],
          ["panel", state.panelOnly ? "1" : ""],
          ["recent", state.recentOnly ? "1" : ""],
          ["sort", state.sort !== "featured" ? state.sort : ""],
          ["q", state.search.trim()],
          ["page", state.page > 1 ? String(state.page) : ""]
        ];
        for (const [k, v] of pairs) {
          if (v) url.searchParams.set(k, v);
          else url.searchParams.delete(k);
        }
      } else {
        for (const k of delKeys) url.searchParams.delete(k);
      }
      url.hash = state.view === "tools" ? state.toolTab : state.view;
      history.replaceState(null, "", url);
    } catch {}
  }

  // ==================== THEME & MIRROR ====================
  const THEME_LABELS = {
    dark: "夜航黑金",
    light: "象牙烫金",
    system: "跟随系统"
  };

  function resolveEffectiveTheme(pref) {
    if (pref === "light" || pref === "dark") return pref;
    const isDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return isDark ? "dark" : "light";
  }

  function applyTheme(pref, silent) {
    const valid = pref === "light" || pref === "dark" || pref === "system" ? pref : "dark";
    let overrideStyle = null;
    if (!silent) {
      overrideStyle = document.createElement("style");
      overrideStyle.textContent = "*,*::before,*::after{transition:none !important}.theme-toggle,.theme-toggle > span{transition-property:opacity,scale,filter !important;transition-duration:300ms !important;transition-timing-function:cubic-bezier(0.2,0,0,1) !important}";
      document.head.appendChild(overrideStyle);
    }
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = valid === "system" ? "light dark" : valid;
    document.documentElement.dataset.themePref = valid;
    document.documentElement.dataset.theme = resolveEffectiveTheme(valid);
    if (overrideStyle) {
      void document.documentElement.offsetHeight;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => overrideStyle.remove());
      });
    }
    saveStorage(STORAGE_THEME, valid);
    const btn = document.getElementById("theme-toggle");
    if (btn) btn.title = `外观：${THEME_LABELS[valid]}（点击切换）`;
    if (!silent) showToast(`外观已切换：${THEME_LABELS[valid]}`);
  }

  function cycleTheme() {
    const cur = document.documentElement.dataset.themePref || "dark";
    const next = cur === "dark" ? "light" : cur === "light" ? "system" : "dark";
    applyTheme(next, false);
  }

  function setSource(src) {
    if (src !== "cdn" && src !== "raw") return;
    state.source = src;
    saveStorage(STORAGE_SRC, src);
    document.querySelectorAll("[data-source-btn]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.sourceBtn === src));
    });
    syncSlidingIndicator(document.querySelector(".topbar-right .segmented"), 'button[aria-pressed="true"]');
    if (state.view === "explore") renderExploreGrid();
    if (state.view === "self") {
      renderSelfClients();
      renderSelfSurge();
      renderSelfLoon();
    }
    if (toolsInited) {
      if (typeof refreshInstallPresets === "function") refreshInstallPresets();
      if (typeof refreshIconsGallery === "function") refreshIconsGallery();
    }
    showToast(src === "cdn" ? "已切换至 jsDelivr 国内加速" : "已切换至 GitHub Raw 直链");
  }

  // ==================== VIEW ROUTING ====================
  function switchView(view) {
    const valid = ["explore", "self", "builder", "tools", "hubs"];
    state.view = valid.includes(view) ? view : "explore";
    for (const v of valid) {
      const panel = document.getElementById(`view-${v}`);
      if (panel) panel.hidden = v !== state.view;
    }
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const active = btn.dataset.view === state.view;
      if (btn.getAttribute("role") === "tab") {
        btn.setAttribute("aria-selected", String(active));
        btn.tabIndex = active ? 0 : -1;
      } else {
        btn.setAttribute("aria-pressed", String(active));
      }
    });
    syncUrlState();
    syncAllVisibleIndicators(false);
    renderBundleTray();
    if (state.view === "explore") ensureExploreLoaded();
    if (state.view === "self") {
      renderSelfClients();
      renderSelfSurge();
      renderSelfLoon();
      renderTracks();
    }
    if (state.view === "builder") ensureBuilderReady();
    if (state.view === "tools") ensureToolsReady();
    if (state.view === "hubs") renderHubs();
  }

  // ==================== SELF-HOSTED ITEMS ADAPTER ====================
  function getSelfItemsForClient(clientId) {
    const out = [];
    if (clientId === "surge") {
      const cfg = DATA.clients.find((c) => c.id === "surge");
      if (cfg) out.push({
        _id: `self:${cfg.path}`, n: `${cfg.name} 主配置`, d: `${cfg.groups} 策略组 · ${cfg.rules} · ${cfg.dns}（本站审计脱敏）`,
        u: repoRawUrl(cfg.path), localPath: cfg.path, i: "", a: "Bancroft-Li", s: "本站自用", c: "self", k: "config", self: 1, dt: cfg.updatedAt, builderId: cfg.id
      });
      for (const m of DATA.surgeModules || []) {
        out.push({
          _id: `self:${m.path}`, n: m.name, d: m.summary,
          u: repoRawUrl(m.path), localPath: m.path, i: m.icon || "assets/icons/bancroft-adblock.svg",
          a: m.author || "Bancroft-Li", s: "本站自用", c: m.id === "adblock-bundle" ? "adblock" : "tools", k: "module", m: m.requiresMitm ? 1 : 0, self: 1, dt: m.updatedAt
        });
      }
    } else if (clientId === "loon") {
      const cfg = DATA.clients.find((c) => c.id === "loon");
      if (cfg) out.push({
        _id: `self:${cfg.path}`, n: cfg.name, d: `${cfg.groups} 策略组 · ${cfg.rules} · ${cfg.dns}`,
        u: repoRawUrl(cfg.path), localPath: cfg.path, i: "", a: "Bancroft-Li", s: "本站自用", c: "self", k: "config", self: 1, dt: cfg.updatedAt, builderId: cfg.id
      });
      for (const p of DATA.loonPlugins || []) {
        out.push({
          _id: `self:${p.path || p.externalUrl}`, n: p.name, d: p.summary,
          u: p.path ? repoRawUrl(p.path) : p.externalUrl, localPath: p.path || "",
          i: p.icon || "", a: p.author || "Bancroft-Li", s: p.isExternal ? "官方活仓" : "本站自用",
          c: "self", k: "plugin", self: p.isExternal ? 0 : 1, dt: p.date || p.updatedAt || "", dts: p.isExternal ? "r" : "", repo: p.repo || ""
        });
      }
    } else {
      const cidMap = { clash: "clash-ios", flclash: "flclash", egern: "egern", stash: "stash", qx: "qx", shadowrocket: "shadowrocket" };
      const mapped = cidMap[clientId];
      const cfg = mapped ? DATA.clients.find((c) => c.id === mapped) : null;
      if (cfg) {
        out.push({
          _id: `self:${cfg.path}`, n: `${cfg.name} 主配置`, d: `${cfg.groups} 策略组 · ${cfg.rules} · ${cfg.dns}（本站审计脱敏）`,
          u: repoRawUrl(cfg.path), localPath: cfg.path, i: "", a: "Bancroft-Li", s: "本站自用", c: "self", k: cfg.format.includes("JS") ? "override" : "config", self: 1, dt: cfg.updatedAt, builderId: cfg.id
        });
      }
      if (clientId === "stash") {
        for (const o of DATA.stashOverrides || []) {
          out.push({
            _id: `self:${o.url}`, n: o.name, d: o.summary,
            u: o.url, localPath: "", i: o.icon || "assets/icons/bancroft-adblock.svg",
            a: "Bancroft-Li", s: "本站自用", repo: o.repo || "Bancroft-Li/bancroft-modules",
            c: o.category || "tools", k: "override", m: o.requiresMitm ? 1 : 0, self: 1, dt: o.updatedAt || ""
          });
        }
      }
    }
    return out;
  }

  // ==================== CATALOG LOADING (SHARDED) ====================
  const CATALOG_VER = encodeURIComponent(
    `${DATA.catalogManifest?.syncedAt || "1"}-${DATA.catalogManifest?.totalUniqueItems || 0}`
  );

  async function loadRulesetsCore() {
    if (rulesetsCoreCache) return rulesetsCoreCache;
    const res = await fetch(`catalog/rulesets-core.json?v=${CATALOG_VER}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rulesetsCoreCache = await res.json();
    return rulesetsCoreCache;
  }

  async function loadClientShard(clientId) {
    if (shardCache.has(clientId)) return shardCache.get(clientId);
    const res = await fetch(`catalog/${clientId}.json?v=${CATALOG_VER}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.json();
    shardCache.set(clientId, arr);
    return arr;
  }

  async function getMergedClientItems(clientId) {
    const [core, shard] = await Promise.all([loadRulesetsCore(), loadClientShard(clientId)]);
    const selfItems = getSelfItemsForClient(clientId);
    const template = core.meta?.templates?.[clientId] || "";
    const rulesetItems = template
      ? (core.items || []).map((r) => ({
          _id: `rs:${clientId}:${r.id}`,
          n: r.n || r.id,
          d: `${CLIENT_MAP[clientId]?.name || clientId} 原生格式分流规则集（${r.id}，每日自动同步）`,
          u: template.replace("{id}", encodeURIComponent(r.id)),
          i: r.i || "",
          a: "MultiClientProxyCore",
          s: "MCPC 规则集",
          c: r.c || "network",
          k: "ruleset",
          dt: core.meta?.updatedAt || core.meta?.syncedAt || "",
          dts: "r",
          repo: core.meta?.source || ""
        }))
      : [];
    const normalizedShard = (shard || []).map((it, idx) => ({
      ...it,
      _id: `${clientId}:${idx}:${it.u}`
    }));
    const customItems = (state.customItems || [])
      .filter((x) => x.client === clientId)
      .map((x) => ({
        _id: `custom:${x.id}`,
        n: x.n,
        d: x.d || "本机自建快捷条目（仅存于当前浏览器 localStorage）。",
        u: x.u,
        a: "本机自建",
        s: "自建条目",
        c: "self",
        k: x.k || "module",
        custom: 1,
        dt: x.dt || ""
      }));
    return [...customItems, ...selfItems, ...normalizedShard, ...rulesetItems];
  }

  // ==================== EXPLORE VIEW (资源广场) ====================
  function renderClientDock() {
    const dock = document.getElementById("client-dock");
    if (!dock) return;
    const manifest = DATA.catalogManifest?.clients || {};
    dock.replaceChildren(
      ...CLIENTS.map((c) => {
        const info = manifest[c.id];
        const selfCount = getSelfItemsForClient(c.id).length;
        const countLabel = info ? `${(info.total + selfCount).toLocaleString()} 项` : c.sub;
        const btn = el("button", {
          type: "button",
          class: "dock-tile",
          style: { "--client-accent": c.accent },
          "aria-pressed": String(state.client === c.id),
          onClick: () => selectClient(c.id)
        },
          makeClientEmblem(c.id, "dock"),
          el("span", { class: "dock-meta" },
            el("span", { class: "dock-name notranslate", translate: "no", text: c.name }),
            el("span", { class: "dock-count", text: countLabel })
          )
        );
        return btn;
      })
    );
  }

  function selectClient(clientId) {
    if (!CLIENT_MAP[clientId]) return;
    state.client = clientId;
    state.category = "all";
    state.kind = "all";
    state.authorFilter = "";
    state.repoFilter = "";
    state.tagFilter = "";
    state.mitmFilter = "all";
    state.panelOnly = false;
    state.sourceDrawerQuery = "";
    state.sourceDrawerExpanded = false;
    state.page = 1;
    renderClientDock();
    renderBundleTray();
    syncUrlState();
    ensureExploreLoaded();
  }

  function selectPhoneApp(appId) {
    state.appFilter = appId && PHONE_APP_MAP[appId] && state.appFilter !== appId ? appId : "";
    state.category = "all";
    state.kind = "all";
    state.authorFilter = "";
    state.tagFilter = "";
    state.page = 1;
    syncUrlState();
    renderExploreAll();
    if (state.appFilter && state.appDrawerOpen) {
      setAppDrawerOpen(false);
    }
  }

  function setAppDrawerOpen(open) {
    state.appDrawerOpen = Boolean(open);
    const drawer = document.getElementById("explore-app-drawer");
    const btn = document.getElementById("explore-app-drawer-toggle");
    if (drawer) drawer.hidden = !state.appDrawerOpen;
    if (btn) {
      btn.setAttribute("aria-expanded", String(state.appDrawerOpen));
      btn.textContent = state.appDrawerOpen ? "收起应用" : "全部应用";
    }
    if (state.appDrawerOpen) {
      getMergedClientItems(state.client).then((all) => renderExploreAppDrawer(all)).catch(() => {});
    }
  }

  function makeAppIconImg(app, cls = "cat-app-icon", size = 20) {
    const img = el("img", {
      class: cls,
      src: rewriteMirrorUrl(app.icon),
      alt: "",
      width: size,
      height: size,
      loading: "lazy",
      decoding: "async",
      referrerpolicy: "no-referrer"
    });
    img.addEventListener("error", () => {
      const fbCls = cls.includes("app-tile") ? "app-tile-fallback" : "app-chip-fallback";
      img.replaceWith(el("span", { class: fbCls, style: { background: hashColor(app.name) }, text: getInitial(app.name) }));
    });
    return img;
  }

  function computeAppCounts(all) {
    const counts = {};
    for (const app of PHONE_APPS) counts[app.id] = 0;
    for (const it of all) {
      for (const app of PHONE_APPS) {
        if (matchesPhoneApp(it, app)) counts[app.id]++;
      }
    }
    return counts;
  }

  function renderExploreAppStrip(appCounts) {
    const strip = document.getElementById("explore-app-strip");
    if (!strip) return;
    const shown = PHONE_APPS.filter((a) => a.hot || a.id === state.appFilter);
    // Keep active app visible and sort hot apps with items first
    shown.sort((a, b) => {
      if (a.id === state.appFilter) return -1;
      if (b.id === state.appFilter) return 1;
      const ca = appCounts[a.id] || 0;
      const cb = appCounts[b.id] || 0;
      return (cb > 0 ? 1 : 0) - (ca > 0 ? 1 : 0) || cb - ca;
    });
    strip.replaceChildren(...shown.map((app) =>
      el("button", {
        type: "button",
        class: "app-chip",
        "aria-pressed": String(state.appFilter === app.id),
        title: `查看「${app.name}」在 ${CLIENT_MAP[state.client]?.name} 中的资源`,
        onClick: () => selectPhoneApp(app.id)
      },
        makeAppIconImg(app, "", 20),
        el("span", { text: app.name }),
        el("span", { class: "app-chip-num", text: String(appCounts[app.id] || 0) })
      )
    ));
  }

  function renderExploreAppDrawer(all) {
    const box = document.getElementById("explore-app-library-groups");
    if (!box) return;
    const appCounts = computeAppCounts(all);
    const q = normSearch(state.appDrawerQuery);
    const sections = [];
    for (const grp of APP_GROUPS) {
      const apps = PHONE_APPS.filter((a) => a.group === grp.id && (!q || normSearch(a.name).includes(q)));
      if (!apps.length) continue;
      sections.push(
        el("div", {},
          el("div", { class: "app-group-title", text: grp.label }),
          el("div", { class: "app-grid" },
            ...apps.map((app) => {
              const cnt = appCounts[app.id] || 0;
              return el("button", {
                type: "button",
                class: cnt === 0 ? "app-tile is-empty" : "app-tile",
                "aria-pressed": String(state.appFilter === app.id),
                onClick: () => selectPhoneApp(app.id)
              },
                makeAppIconImg(app, "", 28),
                el("span", { class: "app-tile-meta" },
                  el("strong", { text: app.name }),
                  el("small", { text: `${cnt} 项` })
                )
              );
            })
          )
        )
      );
    }
    box.replaceChildren(...(sections.length ? sections : [el("div", { class: "diff-sep", text: "没有匹配的手机应用，试试换个关键词。" })]));
  }

  function renderActiveAppBanner(matchedCount) {
    const banner = document.getElementById("explore-active-app-banner");
    if (!banner) return;
    const app = state.appFilter ? PHONE_APP_MAP[state.appFilter] : null;
    if (!app) {
      banner.hidden = true;
      return;
    }
    banner.hidden = false;
    const quickClients = ["surge", "loon", "egern", "stash", "qx", "shadowrocket", "clash"];
    banner.replaceChildren(
      el("div", { class: "active-app-left" },
        makeAppIconImg(app, "active-app-icon", 40),
        el("div", {},
          el("strong", { text: `${app.name} 专区` }),
          el("small", { text: `当前客户端 ${CLIENT_MAP[state.client]?.name || state.client} · 共匹配 ${matchedCount.toLocaleString()} 项专属资源（点击右侧可一键跨端切换）` })
        )
      ),
      el("div", { class: "active-app-right" },
        ...quickClients.map((cid) =>
          el("button", {
            type: "button",
            class: cid === state.client ? "btn btn-sm btn-primary notranslate" : "btn btn-sm btn-ghost notranslate",
            translate: "no",
            text: cid === "qx" ? "QX" : cid === "shadowrocket" ? "小火箭" : (CLIENT_MAP[cid]?.name.split(" ")[0] || cid),
            onClick: () => selectClient(cid)
          })
        ),
        el("button", { type: "button", class: "btn btn-sm", text: "换个应用", onClick: () => setAppDrawerOpen(true) }),
        el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "退出专区", onClick: () => selectPhoneApp("") })
      )
    );
  }

  let exploreLoadToken = 0;
  async function ensureExploreLoaded() {
    const token = ++exploreLoadToken;
    const grid = document.getElementById("explore-grid");
    const countEl = document.getElementById("explore-result-count");
    const syncEl = document.getElementById("explore-sync-text");
    const manifest = DATA.catalogManifest;
    if (syncEl && manifest) {
      syncEl.textContent = `${manifest.totalUniqueItems.toLocaleString()} 唯一资源 · 同步于 ${manifest.syncedAt}`;
    }
    if (!shardCache.has(state.client) || !rulesetsCoreCache) {
      if (countEl) countEl.textContent = "加载分片中…";
      if (grid) {
        grid.replaceChildren(
          ...Array.from({ length: 6 }, () =>
            el("div", { class: "skeleton-card", "aria-hidden": "true" },
              el("div", { class: "sk-head" },
                el("div", { class: "sk-box" }),
                el("div", { class: "sk-lines" },
                  el("div", { class: "sk-line", style: { width: "68%" } }),
                  el("div", { class: "sk-line", style: { width: "44%", height: "10px" } })
                )
              ),
              el("div", { class: "sk-line", style: { width: "92%", height: "11px" } }),
              el("div", { class: "sk-line", style: { width: "74%", height: "11px" } }),
              el("div", { class: "sk-foot" },
                el("div", { class: "sk-line", style: { width: "26%", height: "22px", borderRadius: "6px" } }),
                el("div", { class: "sk-line", style: { width: "42%", height: "26px", borderRadius: "8px" } })
              )
            )
          )
        );
      }
    }
    try {
      const merged = await getMergedClientItems(state.client);
      if (token !== exploreLoadToken) return;
      renderExploreAll();
      if (state.pendingOpenUrl) {
        const targetRaw = state.pendingOpenUrl;
        state.pendingOpenUrl = "";
        try {
          const u = new URL(location.href);
          u.searchParams.delete("open");
          history.replaceState(null, "", u);
        } catch {}
        const match = merged.find((it) => it.u === targetRaw || it._id === targetRaw || (it.localPath && repoRawUrl(it.localPath) === targetRaw));
        if (match) {
          const activeUrl = match.localPath ? repoFileUrl(match.localPath) : rewriteMirrorUrl(match.u);
          openSnippetDialog(match, state.client, activeUrl);
        }
      }
    } catch (err) {
      if (token !== exploreLoadToken) return;
      if (grid) {
        grid.replaceChildren(
          el("div", { class: "empty-state" },
            el("strong", { text: "资源分片加载失败" }),
            el("span", { text: `请确认通过 HTTP 服务访问本页（${err.message}）。` }),
            el("button", { type: "button", class: "btn btn-sm", text: "重试", onClick: () => ensureExploreLoaded() })
          )
        );
      }
    }
  }

  function renderExploreSelfCallout() {
    const box = document.getElementById("explore-self-callout");
    if (!box) return;
    if (state.category === "self" || state.kind === "self") {
      box.hidden = true;
      return;
    }
    const selfItems = getSelfItemsForClient(state.client);
    const mainCfg = selfItems.find((x) => x.builderId);
    if (!mainCfg) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.replaceChildren(
      el("span", {},
        el("strong", {},
          el("span", { class: "notranslate", translate: "no", text: CLIENT_MAP[state.client].name }),
          " 本站自用配置"
        ),
        `：${mainCfg.d}`
      ),
      el("span", { class: "self-callout-actions" },
        el("button", {
          type: "button", class: "btn btn-sm", text: "预览源码",
          onClick: () => openDrawerForItem(mainCfg)
        }),
        el("button", {
          type: "button", class: "btn btn-sm btn-primary", text: "在工坊定制",
          onClick: () => {
            state.builderClientId = mainCfg.builderId;
            switchView("builder");
          }
        })
      )
    );
  }

  function getExploreFilterCount() {
    let n = 0;
    if (state.repoFilter) n++;
    if (state.authorFilter) n++;
    if (state.tagFilter) n++;
    if (state.mitmFilter !== "all") n++;
    if (state.panelOnly) n++;
    if (state.recentOnly) n++;
    if (state.category === "self" || state.kind === "self") n++;
    return n;
  }

  function renderExploreKpis(all) {
    const srcSet = new Set();
    let rsCount = 0;
    let latestDate = "";
    for (const it of all) {
      if (it.k === "ruleset") {
        rsCount++;
      } else if (it.dt && it.dt > latestDate) {
        latestDate = it.dt;
      }
      const rk = getItemRepoKey(it);
      if (rk && it.k !== "ruleset") srcSet.add(rk);
    }
    const setKpi = (id, val, lbl) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.replaceChildren(
        el("strong", { class: "hero-kpi-val", text: val }),
        el("small", { class: "hero-kpi-lbl", text: lbl })
      );
    };
    setKpi("kpi-overview-btn", all.length.toLocaleString(), "当前端总览");
    setKpi("kpi-sources-btn", String(srcSet.size), "上游来源");
    setKpi("kpi-updates-btn", latestDate ? latestDate.slice(5) : "日志", "更新动态");
    setKpi("kpi-rulesets-btn", rsCount.toLocaleString(), "分流规则集");
  }

  function renderExploreFilterDrawer(all) {
    const drawer = document.getElementById("explore-filter-drawer");
    const toggleBtn = document.getElementById("explore-filter-toggle");
    const badge = document.getElementById("explore-filter-badge");
    const fCount = getExploreFilterCount();
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", String(state.filterDrawerOpen));
      toggleBtn.classList.toggle("has-active", fCount > 0);
    }
    if (badge) {
      badge.textContent = String(fCount);
      badge.hidden = fCount === 0;
    }
    if (!drawer) return;
    drawer.hidden = !state.filterDrawerOpen;

    // Sync MITM segmented & feature chips
    document.querySelectorAll("#explore-mitm-seg [data-mitm]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.mitm === state.mitmFilter));
    });
    const panelCount = all.filter((it) => isPanelItem(it)).length;
    const panelBtn = document.getElementById("explore-panel-toggle");
    if (panelBtn) {
      panelBtn.setAttribute("aria-pressed", String(state.panelOnly));
      panelBtn.textContent = `含面板 / 小组件 (${panelCount})`;
    }
    const recentBtn = document.getElementById("explore-recent-toggle");
    if (recentBtn) recentBtn.setAttribute("aria-pressed", String(state.recentOnly));
    const selfBtn = document.getElementById("explore-self-toggle");
    if (selfBtn) selfBtn.setAttribute("aria-pressed", String(state.category === "self"));

    if (!state.filterDrawerOpen) return;
    syncSlidingIndicator(document.getElementById("explore-mitm-seg"), 'button[aria-pressed="true"]', true);

    const repoCounts = new Map();
    const tagCounts = new Map();
    for (const it of all) {
      for (const tg of getItemTags(it)) {
        tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
      }
      if (it.k === "ruleset") continue;
      const rk = getItemRepoKey(it);
      if (!rk) continue;
      repoCounts.set(rk, (repoCounts.get(rk) || 0) + 1);
    }
    const sorted = [...repoCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const heading = document.getElementById("explore-source-heading");
    if (heading) heading.textContent = `来源 / 仓库（${sorted.length}）`;

    const q = normSearch(state.sourceDrawerQuery);
    const matched = q ? sorted.filter(([rk]) => normSearch(rk).includes(q)) : sorted;
    const cap = state.sourceDrawerExpanded || q ? matched.length : 18;
    const shown = matched.slice(0, cap);

    const listEl = document.getElementById("explore-source-list");
    if (listEl) {
      listEl.replaceChildren(
        el("button", {
          type: "button",
          class: "filter-source-chip",
          "aria-pressed": String(!state.repoFilter),
          onClick: () => { state.repoFilter = ""; state.page = 1; syncUrlState(); renderExploreAll(); }
        }, el("span", { text: "全部来源" })),
        ...shown.map(([rk, cnt]) =>
          el("button", {
            type: "button",
            class: "filter-source-chip",
            "aria-pressed": String(state.repoFilter === rk),
            title: rk,
            onClick: () => {
              state.repoFilter = state.repoFilter === rk ? "" : rk;
              state.page = 1;
              syncUrlState();
              renderExploreAll();
            }
          },
            makeRepoAvatarNode(rk),
            el("span", { text: rk }),
            el("small", { text: String(cnt) })
          )
        )
      );
    }
    const sortedTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"));
    const tagHeading = document.getElementById("explore-tag-heading");
    if (tagHeading) tagHeading.textContent = `功能标签（${sortedTags.length}）`;
    const tagListEl = document.getElementById("explore-tag-list");
    if (tagListEl) {
      tagListEl.replaceChildren(
        el("button", {
          type: "button",
          class: "filter-source-chip",
          "aria-pressed": String(!state.tagFilter),
          onClick: () => { state.tagFilter = ""; state.page = 1; syncUrlState(); renderExploreAll(); }
        }, el("span", { text: "全部标签" })),
        ...sortedTags.map(([tg, cnt]) =>
          el("button", {
            type: "button",
            class: "filter-source-chip",
            "aria-pressed": String(state.tagFilter === tg),
            onClick: () => applyTagFilter(tg, false)
          },
            el("span", { text: `#${tg}` }),
            el("small", { text: String(cnt) })
          )
        )
      );
    }
    const moreBtn = document.getElementById("explore-source-more");
    if (moreBtn) {
      const hiddenCount = matched.length - shown.length;
      moreBtn.hidden = hiddenCount <= 0 && !state.sourceDrawerExpanded;
      if (state.sourceDrawerExpanded && !q) {
        moreBtn.textContent = "收起部分来源";
        moreBtn.hidden = matched.length <= 18;
      } else {
        moreBtn.textContent = `展开全部 ${matched.length} 个来源`;
      }
    }
  }

  function renderActiveFiltersBar() {
    const bar = document.getElementById("explore-active-filters");
    const box = document.getElementById("explore-active-chips");
    if (!bar || !box) return;
    const chips = [];
    const addChip = (label, onRemove) => {
      chips.push(el("button", {
        type: "button",
        class: "active-filter-chip",
        title: `点击移除：${label}`,
        onClick: () => { onRemove(); state.page = 1; syncUrlState(); renderExploreAll(); }
      }, label, el("span", { "aria-hidden": "true", text: "×" })));
    };
    if (state.appFilter && PHONE_APP_MAP[state.appFilter]) addChip(`应用：${PHONE_APP_MAP[state.appFilter].name}`, () => { state.appFilter = ""; });
    if (state.category !== "all") addChip(`分类：${CAT_LABELS[state.category] || state.category}`, () => { state.category = "all"; });
    if (state.kind !== "all") addChip(`类型：${KIND_LABELS[state.kind] || state.kind}`, () => { state.kind = "all"; });
    if (state.repoFilter) addChip(`来源：${state.repoFilter}`, () => { state.repoFilter = ""; });
    if (state.authorFilter) addChip(`作者：@${state.authorFilter}`, () => { state.authorFilter = ""; });
    if (state.tagFilter) addChip(`标签：#${state.tagFilter}`, () => { state.tagFilter = ""; });
    if (state.mitmFilter === "no") addChip("免 MITM", () => { state.mitmFilter = "all"; });
    if (state.mitmFilter === "yes") addChip("需 MITM", () => { state.mitmFilter = "all"; });
    if (state.panelOnly) addChip("含面板 / 小组件", () => { state.panelOnly = false; });
    if (state.recentOnly) addChip("近 30 天更新", () => { state.recentOnly = false; });
    if (state.favOnly) addChip("仅看收藏", () => { state.favOnly = false; });
    if (state.search.trim()) {
      addChip(`关键词：${state.search.trim()}`, () => {
        state.search = "";
        const si = document.getElementById("explore-search");
        if (si) si.value = "";
        const cb = document.getElementById("explore-search-clear");
        if (cb) cb.hidden = true;
      });
    }
    bar.hidden = chips.length === 0;
    box.replaceChildren(...chips);
    const oldAuthorBar = document.getElementById("explore-author-bar");
    if (oldAuthorBar) oldAuthorBar.hidden = true;
  }

  function buildPrimaryRuleStatement(item, clientId, activeUrl, policy) {
    const blocks = buildSnippetBlocks(item, clientId, activeUrl, policy);
    if (clientId === "stash" || clientId === "clash" || clientId === "flclash" || clientId === "openclash") {
      return blocks[1]?.code || blocks[0]?.code || activeUrl;
    }
    return blocks[0]?.code || activeUrl;
  }

  function renderRulesetPolicyBar() {
    const bar = document.getElementById("explore-ruleset-bar");
    if (!bar) return;
    const show = state.kind === "ruleset";
    bar.hidden = !show;
    if (!show) return;
    const presetsEl = document.getElementById("explore-ruleset-presets");
    const input = document.getElementById("explore-ruleset-policy-input");
    const prev = document.getElementById("explore-ruleset-preview");
    const presets = state.client === "surge"
      ? ["代理选择", "智能优选", "DIRECT", "REJECT", "AI 服务", "流媒体"]
      : ["Proxy", "DIRECT", "REJECT", "🤖 AI", "🎬 流媒体", "🚀 节点选择"];
    if (presetsEl) {
      presetsEl.replaceChildren(...presets.map((p) =>
        el("button", {
          type: "button",
          class: "chip",
          "aria-pressed": String(state.customPolicy === p),
          text: p,
          onClick: () => {
            saveCustomPolicy(p);
            if (input) input.value = state.customPolicy;
            renderRulesetPolicyBar();
          }
        })
      ));
    }
    if (input && input !== document.activeElement) {
      input.value = state.customPolicy;
    }
    if (prev) {
      const sampleItem = { n: "OpenAI", k: "ruleset" };
      const sampleUrl = `https://example.com/rules/${state.client}/OpenAI.list`;
      prev.textContent = `当前「复制语句」输出模板：${buildPrimaryRuleStatement(sampleItem, state.client, sampleUrl, state.customPolicy)}`;
    }
    document.querySelectorAll("#explore-grid .res-card .btn-primary.btn-copy").forEach((btn) => {
      btn.title = `按策略组「${state.customPolicy}」复制引用语句`;
    });
  }

  async function renderExploreAll() {
    const all = await getMergedClientItems(state.client);
    renderExploreSelfCallout();
    renderExploreKpis(all);
    renderBundleTray();

    // Update subtitle for active client
    const sub = document.getElementById("explore-subtitle");
    if (sub) {
      const c = CLIENT_MAP[state.client];
      sub.textContent = `当前仅展示 ${c.name}（${c.sub}）原生格式资源，避免多客户端混杂。`;
    }

    // Update favorites badge
    const favCountEl = document.getElementById("explore-fav-count");
    if (favCountEl) favCountEl.textContent = String(state.favs.size);
    const favBtn = document.getElementById("explore-fav-toggle");
    if (favBtn) favBtn.setAttribute("aria-pressed", String(state.favOnly));

    // Sync sort segmented control
    document.querySelectorAll("#explore-sort-seg [data-sort]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.sort === state.sort));
    });
    syncSlidingIndicator(document.getElementById("explore-sort-seg"), 'button[aria-pressed="true"]', true);

    // App Strip & Drawer counts
    const appCounts = computeAppCounts(all);
    renderExploreAppStrip(appCounts);
    if (state.appDrawerOpen) renderExploreAppDrawer(all);

    // Filter by active phone app first when computing type/category facets
    const activeApp = state.appFilter ? PHONE_APP_MAP[state.appFilter] : null;
    const baseScope = activeApp ? all.filter((it) => matchesPhoneApp(it, activeApp)) : all;

    // Type pills (counts across current scope)
    const kindCounts = { all: baseScope.length, self: 0 };
    for (const it of baseScope) {
      if (it.self) kindCounts.self++;
      kindCounts[it.k] = (kindCounts[it.k] || 0) + 1;
    }
    const kindOrder = ["all", "module", "plugin", "override", "rewrite", "widget", "ruleset", "config", "theme", "tool", "self"];
    const typePills = document.getElementById("explore-type-pills");
    if (typePills) {
      typePills.replaceChildren(
        ...kindOrder.filter((k) => k === "all" || kindCounts[k] > 0).map((k) =>
          el("button", {
            type: "button",
            class: "type-pill",
            "aria-pressed": String(state.kind === k),
            onClick: () => {
              state.kind = k;
              state.page = 1;
              syncUrlState();
              renderExploreAll();
            }
          },
            el("span", { text: KIND_LABELS[k] || k }),
            el("span", { class: "type-pill-num", text: (kindCounts[k] || 0).toLocaleString() })
          )
        )
      );
    }

    // Sidebar mode segmented sync
    document.querySelectorAll("#explore-sidebar-mode [data-side-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.sideMode === state.sidebarMode));
    });
    syncSlidingIndicator(document.getElementById("explore-sidebar-mode"), 'button[aria-pressed="true"]', true);

    const catList = document.getElementById("explore-cat-list");
    if (catList) {
      if (state.sidebarMode === "app") {
        const sortedApps = PHONE_APPS
          .filter((a) => (appCounts[a.id] || 0) > 0 || a.id === state.appFilter)
          .sort((a, b) => (appCounts[b.id] || 0) - (appCounts[a.id] || 0));
        catList.replaceChildren(
          el("button", {
            type: "button",
            class: "cat-item",
            "aria-pressed": String(!state.appFilter),
            onClick: () => selectPhoneApp("")
          },
            el("span", { class: "cat-item-left" },
              makeCatIcon("all"),
              el("span", { text: "全部应用" })
            ),
            el("span", { class: "cat-item-count", text: all.length.toLocaleString() })
          ),
          ...sortedApps.map((app) =>
            el("button", {
              type: "button",
              class: "cat-item",
              "aria-pressed": String(state.appFilter === app.id),
              onClick: () => selectPhoneApp(app.id)
            },
              el("span", { class: "cat-item-left" },
                makeAppIconImg(app, "cat-app-icon", 20),
                el("span", { text: app.name })
              ),
              el("span", { class: "cat-item-count", text: String(appCounts[app.id] || 0) })
            )
          )
        );
      } else {
        const byKind = baseScope.filter((it) => {
          if (state.kind === "all") return true;
          if (state.kind === "self") return Boolean(it.self);
          return it.k === state.kind;
        });

        const catCounts = { all: byKind.length, self: 0 };
        for (const it of byKind) {
          if (it.self) catCounts.self++;
          if (it.c && it.c !== "self") catCounts[it.c] = (catCounts[it.c] || 0) + 1;
        }
        catList.replaceChildren(
          ...CAT_ORDER.filter((c) => c === "all" || catCounts[c] > 0).map((c) =>
            el("button", {
              type: "button",
              class: "cat-item",
              "aria-pressed": String(state.category === c),
              onClick: () => {
                state.category = c;
                state.page = 1;
                syncUrlState();
                renderExploreAll();
              }
            },
              el("span", { class: "cat-item-left" },
                makeCatIcon(c),
                el("span", { text: CAT_LABELS[c] || c })
              ),
              el("span", { class: "cat-item-count", text: (catCounts[c] || 0).toLocaleString() })
            )
          )
        );
      }
    }

    const sInput = document.getElementById("explore-search");
    if (sInput) {
      sInput.placeholder = `搜索 ${CLIENT_MAP[state.client].name} 的模块、规则、作者或 App…`;
      if (sInput !== document.activeElement && sInput.value !== state.search) sInput.value = state.search;
    }
    const sClear = document.getElementById("explore-search-clear");
    if (sClear) sClear.hidden = !state.search;

    renderExploreFilterDrawer(baseScope);
    renderActiveFiltersBar();
    renderRulesetPolicyBar();
    renderCategoryDirectory(all);
    return await renderExploreGrid();
  }

  function renderCategoryDirectory(all) {
    const grid = document.getElementById("explore-cat-directory-grid");
    if (!grid) return;
    const catCounts = {};
    for (const it of all) {
      if (it.self) catCounts.self = (catCounts.self || 0) + 1;
      if (it.c && it.c !== "self") catCounts[it.c] = (catCounts[it.c] || 0) + 1;
    }
    const cats = CAT_ORDER.filter((c) => c !== "all" && (catCounts[c] || 0) > 0);
    grid.replaceChildren(...cats.map((c) =>
      el("button", {
        type: "button",
        class: "cat-dir-card",
        "aria-pressed": String(state.category === c && !state.appFilter),
        onClick: () => {
          state.category = c;
          state.appFilter = "";
          state.page = 1;
          syncUrlState();
          renderExploreAll();
          document.getElementById("explore-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      },
        el("div", { class: "cat-dir-head" },
          el("span", { class: "cat-dir-icon" }, makeCatIcon(c)),
          el("strong", { text: CAT_LABELS[c] || c }),
          el("span", { class: "cat-dir-count", text: (catCounts[c] || 0).toLocaleString() })
        ),
        el("p", { text: CAT_DESCRIPTIONS[c] || "浏览该分类下的精选资源。" })
      )
    ));
  }

  async function applyTagFilter(tag, fromDialog = false, targetClientId = "") {
    const t = String(tag || "").trim();
    if (!t) return;
    const mustSwitchView = fromDialog || state.view !== "explore";
    if (targetClientId && CLIENT_MAP[targetClientId] && state.client !== targetClientId) {
      state.client = targetClientId;
      renderClientDock();
    }
    if (!mustSwitchView && state.tagFilter === t) {
      state.tagFilter = "";
      state.page = 1;
      syncUrlState();
      await renderExploreAll();
      showToast(`已取消 #${t} 标签筛选`);
      return;
    }
    state.tagFilter = t;
    state.page = 1;
    let count = 0;
    if (mustSwitchView) {
      switchView("explore");
      syncUrlState();
      count = await renderExploreAll();
    } else {
      syncUrlState();
      count = await renderExploreAll();
    }
    showToast(`已筛选标签 #${t}，共 ${count} 项`);
    const bar = document.getElementById("explore-active-filters");
    if (bar && !bar.hidden && bar.getBoundingClientRect().top < 64) {
      bar.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function getAuthorFilterKey(raw) {
    return String(raw || "").replace(/[（(][^）)]*[）)]/g, "").trim() || String(raw || "").trim();
  }

  function filterIconSvg() {
    return svgEl("svg", {
      class: "author-filter-ico",
      width: 11,
      height: 11,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2.2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    }, svgEl("path", { d: "M3 5h18l-7 8v5l-4 2v-7L3 5z" }));
  }

  async function applyAuthorFilter(rawAuthor, fromDialog = false, targetClientId = "") {
    const key = getAuthorFilterKey(rawAuthor);
    if (!key) return;
    const mustSwitchView = fromDialog || state.view !== "explore";
    if (targetClientId && CLIENT_MAP[targetClientId] && state.client !== targetClientId) {
      state.client = targetClientId;
      renderClientDock();
    }
    if (!mustSwitchView && state.authorFilter === key) {
      state.authorFilter = "";
      state.page = 1;
      syncUrlState();
      await renderExploreAll();
      showToast(`已取消 @${key} 作者筛选`);
      return;
    }
    state.authorFilter = key;
    state.page = 1;
    let count = 0;
    if (mustSwitchView) {
      switchView("explore");
      syncUrlState();
      count = await renderExploreAll();
    } else {
      syncUrlState();
      count = await renderExploreAll();
    }
    showToast(`已筛选作者 @${key}，共 ${count} 项`);
    const bar = document.getElementById("explore-active-filters");
    if (bar && !bar.hidden && bar.getBoundingClientRect().top < 64) {
      bar.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function renderExploreGrid() {
    const all = await getMergedClientItems(state.client);
    const sameNameMap = getSameNameMap(state.client, all);
    const q = normSearch(state.search);

    renderActiveFiltersBar();

    const activeApp = state.appFilter ? PHONE_APP_MAP[state.appFilter] : null;
    let list = all.filter((it) => {
      if (activeApp && !matchesPhoneApp(it, activeApp)) return false;
      if (state.repoFilter && getItemRepoKey(it) !== state.repoFilter) return false;
      if (state.authorFilter && getAuthorFilterKey(it.a || it.s || "") !== state.authorFilter) return false;
      if (state.tagFilter && !getItemTags(it).includes(state.tagFilter)) return false;
      if (state.mitmFilter === "yes" && !it.m) return false;
      if (state.mitmFilter === "no" && it.m) return false;
      if (state.panelOnly && !isPanelItem(it)) return false;
      if (state.kind === "self" && !it.self && !it.custom) return false;
      if (state.kind !== "all" && state.kind !== "self" && it.k !== state.kind) return false;
      if (state.category === "self" && !it.self && !it.custom) return false;
      if (state.category !== "all" && state.category !== "self" && it.c !== state.category) return false;
      if (state.favOnly && !state.favs.has(it._id)) return false;
      if (state.recentOnly && !isWithinDays(it.dt, 30, DATA.catalogManifest?.syncedAt)) return false;
      if (q) {
        const hay = normSearch(`${it.n} ${it.d || ""} ${it.a || ""} ${it.s || ""} ${it.repo || ""} ${it.dt || ""} ${CAT_LABELS[it.c] || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === "name") {
      list = [...list].sort((a, b) => (a.n || "").localeCompare(b.n || "", "zh-Hans-CN"));
    } else if (state.sort === "updated") {
      list = [...list].sort((a, b) => (b.dt || "").localeCompare(a.dt || "") || ((b.custom ? 2 : b.self ? 1 : 0) - (a.custom ? 2 : a.self ? 1 : 0)));
    } else {
      list = [...list].sort((a, b) => {
        const sa = (a.custom ? 6 : 0) + (a.self ? 3 : 0) + (a.k === "ruleset" ? -1 : 1) + (a.s?.includes("官方") ? 1 : 0);
        const sb = (b.custom ? 6 : 0) + (b.self ? 3 : 0) + (b.k === "ruleset" ? -1 : 1) + (b.s?.includes("官方") ? 1 : 0);
        return sb - sa || (b.dt || "").localeCompare(a.dt || "");
      });
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
    const startIdx = (state.page - 1) * PAGE_SIZE;
    const shown = list.slice(startIdx, startIdx + PAGE_SIZE);
    renderActiveAppBanner(activeApp ? all.filter((it) => matchesPhoneApp(it, activeApp)).length : 0);

    const countEl = document.getElementById("explore-result-count");
    if (countEl) {
      countEl.textContent = totalPages > 1
        ? `共 ${total.toLocaleString()} 项 · 第 ${state.page}/${totalPages} 页`
        : `共 ${total.toLocaleString()} 项`;
    }

    const grid = document.getElementById("explore-grid");
    if (grid) {
      if (shown.length === 0) {
        const emptyActions = [];
        if (activeApp) {
          emptyActions.push(
            el("button", { type: "button", class: "btn btn-sm btn-primary", text: "切到 Surge 查看", onClick: () => selectClient("surge") }),
            el("button", { type: "button", class: "btn btn-sm", text: "切到 Shadowrocket", onClick: () => selectClient("shadowrocket") }),
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: `退出 ${activeApp.name} 专区`, onClick: () => selectPhoneApp("") })
          );
        } else {
          emptyActions.push(el("button", {
            type: "button", class: "btn btn-sm", text: "重置全部筛选",
            onClick: () => resetAllExploreFilters()
          }));
        }
        grid.replaceChildren(
          el("div", { class: "empty-state" },
            el("strong", { text: activeApp ? `${CLIENT_MAP[state.client]?.name} 暂无「${activeApp.name}」匹配资源` : state.favOnly ? "还没有收藏当前客户端的资源" : "没有找到匹配的资源" }),
            el("span", { text: activeApp ? "该应用资源在 Surge / Shadowrocket / Quantumult X 最丰富，可一键跨端切换查看。" : state.favOnly ? "点击卡片右上角的爱心图标即可收藏到本机。" : "试试换个关键词，或清除部分筛选条件。" }),
            el("div", { class: "actions" }, ...emptyActions)
          )
        );
      } else {
        grid.replaceChildren(...shown.map((it, idx) => buildResourceCard(it, state.client, idx >= 12, sameNameMap)));
      }
    }

    renderExplorePagination(total, totalPages);
    return total;
  }

  function renderExplorePagination(total, totalPages) {
    const nav = document.getElementById("explore-pagination");
    if (!nav) return;
    if (totalPages <= 1) {
      nav.hidden = true;
      nav.replaceChildren();
      return;
    }
    nav.hidden = false;
    const goPage = (p) => {
      const next = Math.max(1, Math.min(totalPages, p));
      if (next === state.page) return;
      state.page = next;
      syncUrlState();
      renderExploreGrid();
      document.getElementById("explore-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const pages = [];
    const cur = state.page;
    const add = (p) => { if (!pages.includes(p)) pages.push(p); };
    add(1);
    for (let i = cur - 1; i <= cur + 1; i++) {
      if (i > 1 && i < totalPages) add(i);
    }
    if (totalPages > 1) add(totalPages);
    pages.sort((a, b) => a - b);

    const nodes = [
      el("button", {
        type: "button",
        class: "page-btn page-nav",
        disabled: cur <= 1,
        "aria-label": "上一页",
        text: "‹ 上一页",
        onClick: () => goPage(cur - 1)
      })
    ];
    let prev = 0;
    for (const p of pages) {
      if (prev && p - prev > 1) {
        nodes.push(el("span", { class: "page-ellipsis", "aria-hidden": "true", text: "…" }));
      }
      nodes.push(el("button", {
        type: "button",
        class: "page-btn",
        "aria-current": p === cur ? "page" : null,
        "aria-label": `第 ${p} 页`,
        text: String(p),
        onClick: () => goPage(p)
      }));
      prev = p;
    }
    nodes.push(
      el("button", {
        type: "button",
        class: "page-btn page-nav",
        disabled: cur >= totalPages,
        "aria-label": "下一页",
        text: "下一页 ›",
        onClick: () => goPage(cur + 1)
      }),
      el("span", { class: "page-summary", text: `${cur} / ${totalPages} 页 · 共 ${total.toLocaleString()} 项` })
    );
    nav.replaceChildren(...nodes);
  }

  function resetAllExploreFilters() {
    state.appFilter = "";
    state.category = "all";
    state.kind = "all";
    state.search = "";
    state.authorFilter = "";
    state.repoFilter = "";
    state.tagFilter = "";
    state.mitmFilter = "all";
    state.panelOnly = false;
    state.recentOnly = false;
    state.favOnly = false;
    state.page = 1;
    const si = document.getElementById("explore-search");
    if (si) si.value = "";
    const cb = document.getElementById("explore-search-clear");
    if (cb) cb.hidden = true;
    syncUrlState();
    renderExploreAll();
  }

  function buildResourceCard(item, clientId, deferRender, sameNameMap) {
    const activeUrl = item.localPath ? repoFileUrl(item.localPath) : rewriteMirrorUrl(item.u);
    const schemeUrl = buildInstallScheme(clientId, item, activeUrl);
    const isFav = state.favs.has(item._id);
    const favBtn = el("button", {
      type: "button",
      class: "fav-btn",
      "aria-pressed": String(isFav),
      "aria-label": isFav ? `取消收藏 ${item.n}` : `收藏 ${item.n}`,
      onClick: () => {
        if (state.favs.has(item._id)) state.favs.delete(item._id);
        else state.favs.add(item._id);
        saveFavs();
        const now = state.favs.has(item._id);
        favBtn.setAttribute("aria-pressed", String(now));
        favBtn.setAttribute("aria-label", now ? `取消收藏 ${item.n}` : `收藏 ${item.n}`);
        if (now) {
          favBtn.classList.remove("is-popping");
          void favBtn.offsetWidth;
          favBtn.classList.add("is-popping");
          favBtn.addEventListener("animationend", () => favBtn.classList.remove("is-popping"), { once: true });
          setTimeout(() => favBtn.classList.remove("is-popping"), 320);
        }
        const fc = document.getElementById("explore-fav-count");
        if (fc) fc.textContent = String(state.favs.size);
        if (state.favOnly) renderExploreGrid();
      }
    }, heartSvg());

    const openDetail = () => openSnippetDialog(item, clientId, activeUrl, sameNameMap);

    const eyebrowNodes = [];
    if (item.custom) eyebrowNodes.push(el("span", { class: "tag-pill tag-pill-custom", text: "本机自建" }));
    else if (item.self) eyebrowNodes.push(el("span", { class: "tag-pill tag-pill-self", text: "本站自用" }));
    else eyebrowNodes.push(el("span", { class: "res-eyebrow-cat", text: item.k === "ruleset" ? "规则集" : (CAT_LABELS[item.c] || KIND_LABELS[item.k] || "资源") }));
    if (item.v && item.v !== "1.0.0" && !String(item.n || "").includes(`v${String(item.v).replace(/^v/i, "")}`)) {
      eyebrowNodes.push(el("span", { class: "tag-pill tag-pill-ver", text: `v${String(item.v).replace(/^v/i, "")}` }));
    }

    const dupGroup = sameNameMap && item.k !== "ruleset" ? sameNameMap.get(normTitleKey(item.n)) : null;
    if (dupGroup && dupGroup.length >= 2) {
      eyebrowNodes.push(el("button", {
        type: "button",
        class: "tag-pill tag-pill-dup",
        title: `发现 ${dupGroup.length} 个同名来源版本，点击对比`,
        text: `同名 ${dupGroup.length}`,
        onClick: (e) => { e.stopPropagation(); openDetail(); }
      }));
    }

    const primaryAction = (() => {
      if (item.k === "ruleset") {
        return el("button", {
          type: "button", class: "btn btn-sm btn-primary btn-copy",
          title: `按策略组「${state.customPolicy}」复制引用语句`,
          onClick: (e) => {
            const stmt = buildPrimaryRuleStatement(item, clientId, activeUrl, state.customPolicy);
            copyText(stmt, e.currentTarget, `已复制(${state.customPolicy})`);
          }
        }, downloadSvg(12), el("span", { text: "复制语句" }));
      }
      if (item.k === "override" && ["clash", "flclash", "openclash"].includes(clientId)) {
        return el("button", {
          type: "button", class: "btn btn-sm btn-primary",
          onClick: () => openDetail()
        }, detailSvg(12), el("span", { text: "用法" }));
      }
      if (schemeUrl) {
        return el("a", {
          class: "btn btn-sm btn-primary",
          href: schemeUrl,
          onClick: () => {
            if (!isTouchMobile) {
              navigator.clipboard?.writeText(activeUrl).catch(() => {});
              showToast("已尝试唤起并复制直链，电脑端可点二维码图标手机直装");
            }
          }
        }, downloadSvg(12), el("span", { text: "导入" }));
      }
      if (item.u) {
        return el("a", {
          class: "btn btn-sm btn-primary",
          href: item.u,
          target: "_blank",
          rel: "noopener"
        }, linkSvg(12), el("span", { text: item.k === "tool" ? "访问" : "获取" }));
      }
      return null;
    })();

    const secondaryActions = [];
    if (isBundleableItem(item, clientId)) {
      const bUrl = item.localPath ? repoRawUrl(item.localPath) : item.u;
      const inB = isInBundle(clientId, bUrl);
      const bBtn = el("button", {
        type: "button",
        class: "btn btn-sm btn-card-quiet btn-bundle-add",
        "aria-pressed": String(inB),
        "aria-label": inB ? `从合集移出 ${item.n}` : `加入合集 ${item.n}`,
        title: inB ? "已加入合集，点击移出" : "加入多模块合集拼装",
        text: inB ? "✓" : "+",
        onClick: (e) => {
          e.stopPropagation();
          const nowIn = toggleBundleItem(clientId, item);
          bBtn.setAttribute("aria-pressed", String(nowIn));
          bBtn.textContent = nowIn ? "✓" : "+";
          bBtn.title = nowIn ? "已加入合集，点击移出" : "加入多模块合集拼装";
        }
      });
      secondaryActions.push(bBtn);
    }
    secondaryActions.push(el("button", {
      type: "button", class: "btn btn-sm btn-card-quiet btn-copy",
      title: item.k === "ruleset" ? "复制规则集直链" : "复制直链",
      onClick: (e) => copyText(activeUrl, e.currentTarget, "已复制")
    }, linkSvg(11), el("span", { text: "复制" })));
    if (schemeUrl) {
      secondaryActions.push(el("button", {
        type: "button",
        class: "btn btn-sm btn-card-quiet btn-icon-sm",
        "aria-label": `扫码导入 ${item.n}`,
        title: "手机扫码直装（离线二维码）",
        onClick: () => openQrDialog(item.n, schemeUrl, activeUrl)
      }, qrIconSvg()));
    }
    secondaryActions.push(el("button", {
      type: "button", class: "btn btn-sm btn-card-quiet",
      title: "查看详情、技术清单与源码",
      onClick: () => openDetail()
    }, detailSvg(11), el("span", { text: "详情" })));

    const itemTags = getItemTags(item);
    const tagsRow = itemTags.length
      ? el("div", { class: "res-tags-row" },
          ...itemTags.map((tg) =>
            el("button", {
              type: "button",
              class: tg === "MITM" ? "res-tag-chip is-mitm" : "res-tag-chip",
              "aria-pressed": String(state.tagFilter === tg),
              title: state.tagFilter === tg ? `点击取消 #${tg} 筛选` : `按标签 #${tg} 筛选`,
              onClick: (e) => { e.stopPropagation(); applyTagFilter(tg, false, clientId); }
            },
              tagIconSvg(10),
              el("span", { text: tg })
            )
          )
        )
      : null;

    const authorMeta = item.a || item.s || "开源社区";
    const rel = formatRelativeDate(item.dt, DATA.catalogManifest?.syncedAt);
    const timeGroup = item.dt
      ? el("span", { class: "res-time-group" },
          el("span", {
            class: "res-date-plain",
            title: item.dts === "r" ? `上游仓库更新于 ${item.dt}` : `更新于 ${item.dt}`,
            text: `更新于 ${item.dt}`
          }),
          rel ? el("span", { class: !rel.includes("1月") ? "res-rel-fresh" : "res-rel-age", text: rel }) : null
        )
      : null;

    const iconNode = item.builderId
      ? makeClientEmblem(clientId, "card")
      : makeIconNode(item.i, item.n);

    const authorKey = getAuthorFilterKey(authorMeta);
    const isActiveAuthor = Boolean(state.authorFilter && state.authorFilter === authorKey);
    const authorNode = item.custom
      ? el("span", { class: "res-author-btn", text: authorMeta })
      : el("button", {
          type: "button",
          class: isActiveAuthor ? "res-author-btn is-active" : "res-author-btn",
          "aria-pressed": String(isActiveAuthor),
          title: isActiveAuthor ? `当前已筛选 @${authorKey}，点击取消` : `按作者筛选：只看 @${authorKey} 的资源${authorMeta !== authorKey ? `（${authorMeta}）` : ""}`,
          onClick: () => applyAuthorFilter(authorKey, false, clientId)
        },
          filterIconSvg(),
          el("span", { class: "res-author-name", text: authorKey })
        );

    return el("article", {
      class: deferRender ? "res-card res-card-clickable res-card-deferred" : "res-card res-card-clickable",
      onClick: (e) => {
        if (e.target.closest("a, button, input, select, summary")) return;
        openDetail();
      }
    },
      el("div", { class: "res-card-head" },
        iconNode,
        el("div", { class: "res-title-box" },
          el("div", { class: "res-eyebrow-row" }, ...eyebrowNodes),
          el("h3", {
            class: "res-title res-title-btn",
            role: "button",
            tabindex: "0",
            title: `${item.n}（点击查看完整详情）`,
            text: item.n,
            onClick: (e) => { e.stopPropagation(); openDetail(); },
            onKeydown: (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openDetail();
              }
            }
          })
        ),
        favBtn
      ),
      el("p", { class: "res-desc", title: item.d || "", text: item.d || "点击卡片查看完整说明、结构解析与导入方式。" }),
      tagsRow,
      el("div", { class: "res-meta-strip" }, authorNode, timeGroup),
      el("div", { class: "res-foot" },
        primaryAction,
        el("div", { class: "res-actions" }, ...secondaryActions)
      )
    );
  }

  // ==================== 3-TAB SNIPPET & CUSTOM POLICY MODAL ====================
  const CLIENT_USAGE_GUIDES = {
    surge: "打开 Surge → 配置 → 编辑文本，将片段粘贴到 [Rule] 段上方（高于 FINAL 兜底）。建议将常用域名置顶以缩短匹配耗时。",
    loon: "打开 Loon → 配置 → 远程规则 → 添加，或粘贴到 [Remote Rule] 段；规则集默认按 86400 秒定期更新。",
    egern: "打开 Egern → 工具/规则 → 新建规则集，或粘贴至 YAML 配置的 rules: 段上方；支持直接点击「导入」唤起。",
    stash: "打开 Stash → 配置 → rule-providers 添加规则集定义，并在 rules: 列表引用对应名称；Clash/Mihomo 内核亦通用。",
    qx: "打开 Quantumult X → 配置文件 → [filter_remote] 添加远程分流引用，确认 force-policy 与本地策略组名称一致。",
    shadowrocket: "打开 Shadowrocket → 配置 → 编辑纯文本，粘贴到 [Rule] 段上方；若引用外部集合请确保顶部「全局路由」为「配置」。",
    clash: "在 Mihomo / Clash Verge Rev / Clash Party / Clash for Apple 配置中，先写入 rule-providers，再在 rules 列表中添加 - RULE-SET,名称,策略组。",
    flclash: "在 FlClash「覆写 / Script」或 YAML 配置的 rule-providers 段加入定义，并在 rules: 中引用对应策略组名称。",
    singbox: "sing-box 1.12+ 需在 route.rule_set 数组中添加 remote 对象，并在 route.rules 中用 rule_set 字段引用其 tag。",
    openclash: "在 OpenClash 覆写配置或自定义模板中添加 rule-providers，并在 rules: 列表中引用，保存并应用配置。"
  };

  function buildSnippetBlocks(item, clientId, activeUrl, policy) {
    const slug = (item.n || "rule").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "rule";
    const p = (policy || "Proxy").trim() || "Proxy";
    if (item.k !== "ruleset") return [{ label: "直链地址", code: activeUrl }];
    if (clientId === "surge") return [{ label: "Surge [Rule]", code: `RULE-SET,${activeUrl},${p}` }];
    if (clientId === "loon") return [{ label: "Loon [Remote Rule]", code: `${activeUrl}, policy=${p}, tag=${item.n}, enabled=true` }];
    if (clientId === "qx") return [{ label: "Quantumult X [filter_remote]", code: `${activeUrl}, tag=${item.n}, force-policy=${p}, update-interval=86400, enabled=true` }];
    if (clientId === "shadowrocket") return [{ label: "Shadowrocket [Rule]", code: `RULE-SET,${activeUrl},${p}` }];
    if (clientId === "egern") return [{ label: "Egern rules (YAML)", code: `- rule_set:\n    match: ${activeUrl}\n    policy: ${p}` }];
    if (clientId === "singbox") {
      const isBinary = /\.srs$/i.test(activeUrl);
      return [
        {
          label: `sing-box rule_set (${isBinary ? "binary .srs" : "source .json"})`,
          code: JSON.stringify({ tag: slug.toLowerCase(), type: "remote", format: isBinary ? "binary" : "source", url: activeUrl }, null, 2)
        },
        {
          label: "route.rules 引用",
          code: JSON.stringify({ rule_set: slug.toLowerCase(), outbound: p }, null, 2)
        }
      ];
    }
    const isMrs = /\.mrs$/i.test(activeUrl);
    return [
      {
        label: `Mihomo / Stash rule-providers (${isMrs ? "MRS" : "Classical"})`,
        code: `${slug}:\n  type: http\n  behavior: ${isMrs ? "domain" : "classical"}\n  format: ${isMrs ? "mrs" : "yaml"}\n  interval: 86400\n  url: "${activeUrl}"\n  path: ./ruleset/${slug}.${isMrs ? "mrs" : "yaml"}`
      },
      { label: "配套 rules 引用", code: `- RULE-SET,${slug},${p}` }
    ];
  }

  async function loadItemRawText(item, activeUrl) {
    const cacheKey = item.localPath || activeUrl;
    if (rawTextCache.has(cacheKey)) return rawTextCache.get(cacheKey);
    const txt = item.localPath
      ? await fetchSmartText(item.localPath)
      : await fetch(activeUrl).then((r) => {
          if (!r.ok && activeUrl !== item.u) return fetch(item.u).then((r2) => { if (!r2.ok) throw new Error(`HTTP ${r2.status}`); return r2.text(); });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        });
    if (/^\s*<(!doctype|html)/i.test(txt)) throw new Error("目标返回 HTML 页面而非模块文件");
    rawTextCache.set(cacheKey, txt);
    return txt;
  }

  function buildIssueFeedbackUrl(item, clientId, activeUrl) {
    const lines = [
      `资源名称：${item.n}`,
      `客户端：${CLIENT_MAP[clientId]?.name || clientId}`,
      item.v ? `版本：v${item.v}` : "",
      item.repo ? `来源仓库：https://github.com/${item.repo}` : "",
      `直链：${activeUrl}`,
      "",
      "请描述问题或失效情况（切勿附带私人配置或含密钥的订阅链接）："
    ].filter((x, i, a) => x !== "" || (i > 0 && a[i - 1] !== ""));
    const title = encodeURIComponent(`资源反馈：${item.n}`);
    const body = encodeURIComponent(lines.join("\n"));
    return `${DATA.repo.githubUrl}/issues/new?title=${title}&body=${body}`;
  }

  function openSnippetDialog(item, clientId, activeUrl, sameNameMap) {
    const dlg = document.getElementById("snippet-dialog");
    const title = document.getElementById("snippet-dialog-title");
    const body = document.getElementById("snippet-dialog-body");
    const foot = document.getElementById("snippet-dialog-foot");
    const hdrFavBtn = document.getElementById("snippet-dialog-fav");
    if (!dlg || !body || !foot) return;

    const scheme = buildInstallScheme(clientId, item, activeUrl);
    const canFetch = isFetchableRaw(item.localPath ? `../${item.localPath}` : item.u);
    const isBinary = /\.(mrs|srs)$/i.test(activeUrl);
    const bundleable = isBundleableItem(item, clientId);
    const bUrl = item.localPath ? repoRawUrl(item.localPath) : item.u;
    title.textContent = "资源详情与配置";

    // Sync modal header favorite button
    if (hdrFavBtn) {
      hdrFavBtn.replaceChildren(heartSvg());
      const syncHdrFav = () => {
        const fav = state.favs.has(item._id);
        hdrFavBtn.setAttribute("aria-pressed", String(fav));
        hdrFavBtn.setAttribute("aria-label", fav ? `取消收藏 ${item.n}` : `收藏 ${item.n}`);
      };
      syncHdrFav();
      hdrFavBtn.onclick = () => {
        if (state.favs.has(item._id)) state.favs.delete(item._id);
        else state.favs.add(item._id);
        saveFavs();
        syncHdrFav();
        const fc = document.getElementById("explore-fav-count");
        if (fc) fc.textContent = String(state.favs.size);
        if (state.view === "explore") renderExploreGrid();
      };
    }

    let activeTab = "config";
    let rawLoadedText = rawTextCache.get(item.localPath || activeUrl) || null;
    let rawErrorText = "";
    let rawFetchStarted = Boolean(rawLoadedText);

    const variants = sameNameMap && item.k !== "ruleset"
      ? (sameNameMap.get(normTitleKey(item.n)) || [])
      : [];

    const heroIcon = item.builderId
      ? makeClientEmblem(clientId, "card")
      : makeIconNode(item.i, item.n);

    const detailBadges = [];
    if (item.custom) detailBadges.push(el("span", { class: "tag-pill tag-pill-custom", text: "本机自建" }));
    else if (item.self) detailBadges.push(el("span", { class: "tag-pill tag-pill-self", text: "本站自用" }));
    detailBadges.push(el("span", { class: "tag-pill", text: KIND_LABELS[item.k] || "资源" }));
    if (item.c && item.c !== "self") detailBadges.push(el("span", { class: "tag-pill", text: CAT_LABELS[item.c] || item.c }));
    if (item.m) detailBadges.push(el("span", { class: "tag-pill tag-pill-mitm notranslate", translate: "no", text: "MITM" }));
    if (item.v) detailBadges.push(el("span", { class: "tag-pill tag-pill-ver", text: `v${String(item.v).replace(/^v/i, "")}` }));

    const authorLabel = item.a || item.s || "开源社区";
    const relDate = formatRelativeDate(item.dt, DATA.catalogManifest?.syncedAt);
    const metaNodes = [
      !item.custom
        ? el("button", {
            type: "button",
            class: "res-author-btn",
            title: `按作者筛选：只看 @${getAuthorFilterKey(authorLabel)} 的资源`,
            onClick: () => {
              closeTopLayer(dlg);
              applyAuthorFilter(authorLabel, true, clientId);
            }
          },
            filterIconSvg(),
            el("span", { text: `作者：${authorLabel}` })
          )
        : el("span", { text: `作者：${authorLabel}` }),
      item.s && item.s !== item.a ? el("span", { text: `· 来源：${item.s}` }) : null,
      item.dt ? el("span", { class: "res-date", text: `${item.dts === "r" ? "仓库更新于" : "更新于"} ${item.dt}` }) : null,
      item.dt && relDate ? el("span", { class: "tag-pill tag-pill-green detail-fresh-pill", text: relDate }) : null
    ];

    const renderTechSummaryBox = () => {
      if (!canFetch || isBinary) return null;
      if (rawErrorText) {
        return el("div", { class: "detail-tech-box detail-tech-status", style: { fontSize: "12.5px", color: "var(--ink-2)" } },
          `技术清单：暂无法在线解析（${rawErrorText}）`
        );
      }
      if (!rawLoadedText) {
        return el("div", { class: "detail-tech-box detail-tech-status", style: { fontSize: "12.5px", color: "var(--ink-2)" } },
          "技术清单：正在后台解析规则 / 重写 / 脚本 / MITM…"
        );
      }
      const st = analyzeConfigStructure(rawLoadedText);
      const summaryParts = [];
      if (st.rules) summaryParts.push(`${st.rules} 规则`);
      if (st.urlRewrites + st.bodyRewrites + st.headerRewrites) summaryParts.push(`${st.urlRewrites + st.bodyRewrites + st.headerRewrites} 重写`);
      if (st.mapLocals) summaryParts.push(`${st.mapLocals} 映射`);
      if (st.scripts) summaryParts.push(`${st.scripts} 脚本`);
      if (st.panels) summaryParts.push(`${st.panels} 面板`);
      if (st.mitmHosts.length) summaryParts.push(`${st.mitmHosts.length} MITM 域名`);
      const metaText = summaryParts.length ? summaryParts.join(" · ") : `${st.lines} 行配置`;
      return el("details", { class: "detail-tech-box" },
        el("summary", { class: "detail-tech-summary" },
          el("span", { class: "detail-tech-summary-left" },
            el("span", { class: "detail-tech-chevron", "aria-hidden": "true" }),
            el("strong", { text: "技术清单" }),
            st.zeroJs ? el("span", { class: "tag-pill tag-pill-green", text: "零 JS 原生" }) : null
          ),
          el("span", { class: "detail-tech-summary-right" },
            el("span", { class: "detail-tech-summary-meta", text: metaText }),
            el("span", { class: "detail-tech-action", "aria-hidden": "true" },
              el("span", { class: "detail-tech-action-open", text: "展开明细" }),
              el("span", { class: "detail-tech-action-close", text: "收起" })
            )
          )
        ),
        el("div", { class: "detail-tech-content" },
          el("div", { class: "drawer-stat-pills" },
            el("span", { class: "tag-pill", text: `${st.lines} 行` }),
            st.rules ? el("span", { class: "tag-pill", text: `Rule ${st.rules}` }) : null,
            st.urlRewrites ? el("span", { class: "tag-pill", text: `URL Rewrite ${st.urlRewrites}` }) : null,
            st.headerRewrites ? el("span", { class: "tag-pill", text: `Header Rewrite ${st.headerRewrites}` }) : null,
            st.bodyRewrites ? el("span", { class: "tag-pill", text: `Body Rewrite ${st.bodyRewrites}` }) : null,
            st.mapLocals ? el("span", { class: "tag-pill", text: `Map Local ${st.mapLocals}` }) : null,
            st.arguments ? el("span", { class: "tag-pill", text: `Argument ${st.arguments}` }) : null,
            st.scripts ? el("span", { class: "tag-pill tag-pill-self", text: `Script ${st.scripts}` }) : null,
            st.panels ? el("span", { class: "tag-pill", text: `Panel ${st.panels}` }) : null
          ),
          st.mitmHosts.length
            ? el("div", {},
                el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "5px" } },
                  el("strong", { text: `MITM 主机（${st.mitmHosts.length}）` }),
                  el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制全部域名", onClick: (e) => copyText(st.mitmHosts.join(", "), e.currentTarget, "已复制") })
                ),
                el("div", { class: "mitm-host-list" }, ...st.mitmHosts.slice(0, 40).map((h) => el("span", { class: "mitm-host-chip", text: h })))
              )
            : null,
          st.scriptUrls.length
            ? el("div", {},
                el("strong", { style: { display: "block", marginBottom: "4px" }, text: `引用脚本（${st.scriptUrls.length}）` }),
                el("div", { class: "detail-script-list" },
                  ...st.scriptUrls.slice(0, 10).map((su) => el("a", { href: su, target: "_blank", rel: "noopener", text: su }))
                )
              )
            : null
        )
      );
    };

    const renderVariantCompareCard = () => {
      if (variants.length < 2) return null;
      return el("div", { class: "variant-compare-card" },
        el("div", { class: "variant-compare-head" },
          el("span", { text: `同名模块 ${variants.length} 个来源，选哪个？` }),
          el("span", { class: "tag-pill", text: "已按自用/官方/版本/日期评分排序" })
        ),
        el("div", { class: "variant-table-wrap" },
          el("table", { class: "variant-table" },
            el("thead", {},
              el("tr", {},
                ...["来源", "版本", "MITM", "更新日期", "操作"].map((h) => el("th", { text: h }))
              )
            ),
            el("tbody", {},
              ...variants.map((v, idx) => {
                const isCur = v.u === item.u;
                const vActive = v.localPath ? repoFileUrl(v.localPath) : rewriteMirrorUrl(v.u);
                const vScheme = buildInstallScheme(clientId, v, vActive);
                const srcLabel = getItemRepoKey(v) || v.a || "社区";
                return el("tr", {
                  class: isCur ? "is-current" : "is-clickable",
                  onClick: !isCur ? (e) => {
                    if (e.target.closest("a, button")) return;
                    openSnippetDialog(v, clientId, vActive, sameNameMap);
                  } : null
                },
                  el("td", {},
                    idx === 0 ? el("span", { class: "tag-pill tag-pill-green", style: { marginRight: "6px" }, text: "推荐" }) : null,
                    isCur ? el("span", { class: "tag-pill tag-pill-self", style: { marginRight: "6px" }, text: "当前" }) : null,
                    el("span", { text: srcLabel })
                  ),
                  el("td", { style: { fontFamily: "var(--font-mono)" }, text: v.v ? `v${String(v.v).replace(/^v/i, "")}` : "—" }),
                  el("td", { text: v.m ? "需要" : "免" }),
                  el("td", { style: { fontFamily: "var(--font-mono)" }, text: v.dt || "—" }),
                  el("td", {},
                    el("div", { class: "actions" },
                      !isCur ? el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "查看", onClick: () => openSnippetDialog(v, clientId, vActive, sameNameMap) }) : null,
                      vScheme ? el("a", { class: "btn btn-sm btn-primary", href: vScheme, text: "导入" }) : null
                    )
                  )
                );
              })
            )
          )
        ),
        el("div", { class: "variant-note", text: "提示：推荐项优先考虑本站自用与官方原仓，其次为版本号完整与近期更新。" })
      );
    };

    const renderBody = () => {
      const tabBar = el("div", { class: "subtab-bar", role: "tablist" },
        ...[
          { id: "config", label: "详情与用法" },
          { id: "raw", label: "源码与结构" },
          { id: "guide", label: "使用说明" }
        ].map((t) =>
          el("button", {
            type: "button",
            role: "tab",
            class: "subtab-btn",
            "aria-selected": String(activeTab === t.id),
            text: t.label,
            onClick: () => { activeTab = t.id; renderBody(); syncSlidingIndicator(body.querySelector(".subtab-bar"), '.subtab-btn[aria-selected="true"]'); }
          })
        )
      );

      let content;
      if (activeTab === "config") {
        const blocksWrap = el("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } });
        const fillBlocks = () => {
          const blocks = buildSnippetBlocks(item, clientId, activeUrl, state.customPolicy);
          if (item.k !== "ruleset" && scheme) {
            blocks.push({ label: `${CLIENT_MAP[clientId]?.name || clientId} 一键安装协议`, code: scheme });
          }
          blocksWrap.replaceChildren(...blocks.map((b) =>
            el("div", { class: "snippet-block" },
              el("div", { class: "snippet-block-head" },
                el("span", { text: b.label }),
                el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制片段", onClick: (e) => copyText(b.code, e.currentTarget, "已复制") })
              ),
              el("pre", { text: b.code })
            )
          ));
        };
        fillBlocks();

        const quickActions = [];
        if (item.builderId) {
          quickActions.push(el("button", {
            type: "button", class: "btn btn-sm btn-primary", text: "在配置工坊定制此配置",
            onClick: () => { closeTopLayer(dlg); state.builderClientId = item.builderId; switchView("builder"); }
          }));
        }
        if (item.localPath === "Surge/Modules/AdBlock-Bundle.sgmodule") {
          quickActions.push(el("button", {
            type: "button", class: "btn btn-sm", text: "查看 30 合 1 子模块明细",
            onClick: () => { closeTopLayer(dlg); switchView("self"); switchSelfTab("surge"); }
          }));
        }
        if (bundleable) {
          const inB = isInBundle(clientId, bUrl);
          const colBtn = el("button", {
            type: "button", class: inB ? "btn btn-sm btn-primary" : "btn btn-sm",
            text: inB ? "已加入合集（点击移出）" : "加入多模块合集",
            onClick: () => {
              const nowIn = toggleBundleItem(clientId, item);
              colBtn.textContent = nowIn ? "已加入合集（点击移出）" : "加入多模块合集";
              colBtn.className = nowIn ? "btn btn-sm btn-primary" : "btn btn-sm";
              if (state.view === "explore") renderExploreGrid();
            }
          });
          quickActions.push(colBtn);
        }

        const policyBar = item.k === "ruleset"
          ? el("div", { class: "policy-bar" },
              el("div", { class: "policy-bar-head" },
                el("span", { text: "策略组名称（实时同步至下方所有片段）" })
              ),
              el("div", { class: "chip-row" },
                ...["Proxy", "DIRECT", "REJECT", "🤖 AI", "🎬 流媒体", "🚀 节点选择"].map((preset) =>
                  el("button", {
                    type: "button",
                    class: "chip",
                    "aria-pressed": String(state.customPolicy === preset),
                    text: preset,
                    onClick: () => { saveCustomPolicy(preset); renderBody(); renderRulesetPolicyBar(); }
                  })
                )
              ),
              el("input", {
                type: "text",
                class: "text-input",
                value: state.customPolicy,
                placeholder: "输入已有策略组名称…",
                "aria-label": "自定义策略组名称",
                onInput: (e) => { saveCustomPolicy(e.target.value); fillBlocks(); renderRulesetPolicyBar(); }
              })
            )
          : null;

        content = el("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } },
          renderTechSummaryBox(),
          renderVariantCompareCard(),
          quickActions.length ? el("div", { class: "detail-quick-actions" }, ...quickActions) : null,
          policyBar,
          blocksWrap,
          el("p", {
            class: "detail-legal-note",
            text: "模块与规则著作权归原作者所有，本站仅做开源索引与直链聚合；如发现失效链接或有异议，请点击下方「反馈」。"
          })
        );
      } else if (activeTab === "raw") {
        if (!canFetch) {
          content = el("div", { class: "snippet-block" },
            el("div", { class: "snippet-block-head" }, el("span", { text: "外部发布页 / Release 直链" })),
            el("div", { style: { padding: "14px", fontSize: "13px", lineHeight: "1.6", color: "var(--ink-2)" } },
              el("p", { style: { margin: "0 0 10px" }, text: "该资源为官方 GitHub Release 或独立页面直链，浏览器跨域限制无法直接读取源码正文。" }),
              el("div", { class: "detail-quick-actions" },
                item.repo ? el("a", { class: "btn btn-sm btn-primary", href: `https://github.com/${item.repo}`, target: "_blank", rel: "noopener", text: "查看上游仓库" }) : null,
                el("a", { class: "btn btn-sm", href: activeUrl, target: "_blank", rel: "noopener", text: "打开下载直链" })
              )
            )
          );
        } else if (isBinary) {
          content = el("div", { class: "snippet-block" },
            el("div", { class: "snippet-block-head" }, el("span", { text: "二进制规则集" })),
            el("div", { style: { padding: "14px", fontSize: "13px", lineHeight: "1.6", color: "var(--ink-2)" } },
              el("p", { style: { margin: "0" }, text: "当前为编译后的二进制规则集（.mrs / .srs），无法以纯文本直接预览；请在「详情与用法」中复制配置片段直接引用。" })
            )
          );
        } else if (rawErrorText) {
          content = el("div", { class: "snippet-block" },
            el("div", { class: "snippet-block-head" }, el("span", { text: "无法在线预览源码" })),
            el("div", { style: { padding: "14px", fontSize: "13px", color: "var(--ink-2)" }, text: `跨域或网络原因无法直接读取（${rawErrorText}），请点击右下角「打开原始链接」查看。` })
          );
        } else if (rawLoadedText === null) {
          content = el("div", { class: "snippet-block" },
            el("div", { class: "snippet-block-head" }, el("span", { text: "正在解析源码与结构…" })),
            el("pre", { text: "加载中，请稍候…" })
          );
        } else {
          const st = analyzeConfigStructure(rawLoadedText);
          const statPills = [el("span", { class: "tag-pill", text: `${st.lines} 行` })];
          if (st.rules) statPills.push(el("span", { class: "tag-pill", text: `Rule ${st.rules}` }));
          if (st.ruleSets) statPills.push(el("span", { class: "tag-pill", text: `RuleSet ${st.ruleSets}` }));
          if (st.urlRewrites) statPills.push(el("span", { class: "tag-pill", text: `URL Rewrite ${st.urlRewrites}` }));
          if (st.bodyRewrites) statPills.push(el("span", { class: "tag-pill", text: `Body Rewrite ${st.bodyRewrites}` }));
          if (st.mapLocals) statPills.push(el("span", { class: "tag-pill", text: `Map Local ${st.mapLocals}` }));
          if (st.scripts) statPills.push(el("span", { class: "tag-pill tag-pill-self", text: `Script ${st.scripts}` }));
          if (st.panels) statPills.push(el("span", { class: "tag-pill", text: `Panel ${st.panels}` }));
          if (st.zeroJs) statPills.push(el("span", { class: "tag-pill tag-pill-green", text: "零 JS 原生" }));

          content = el("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            el("div", { class: "drawer-stat-pills" }, ...statPills),
            st.mitmHosts.length
              ? el("details", { class: "mitm-details" },
                  el("summary", { text: `检测到 ${st.mitmHosts.length} 个 MITM 域名（点击展开 / 复制）` }),
                  el("div", { style: { marginTop: "6px" } },
                    el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制全部 MITM 域名", onClick: (e) => copyText(st.mitmHosts.join(", "), e.currentTarget, "已复制") })
                  ),
                  el("div", { class: "mitm-host-list" }, ...st.mitmHosts.map((h) => el("span", { class: "mitm-host-chip", text: h })))
                )
              : null,
            el("div", { class: "snippet-block" },
              el("div", { class: "snippet-block-head" },
                el("span", { text: `源码预览（前 12,000 字符 / 共 ${rawLoadedText.length.toLocaleString()} 字符）` }),
                el("div", { class: "actions" },
                  el("button", { type: "button", class: "btn btn-sm", text: "全屏抽屉搜索", onClick: () => { closeTopLayer(dlg); openDrawerForItem(item); } }),
                  el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制全部", onClick: (e) => copyText(rawLoadedText, e.currentTarget, "已复制") })
                )
              ),
              el("pre", { style: { maxHeight: "300px" }, text: rawLoadedText.slice(0, 12000) })
            )
          );
        }
      } else {
        content = el("div", { class: "snippet-block" },
          el("div", { class: "snippet-block-head" }, el("span", { text: `${CLIENT_MAP[clientId]?.name || clientId} 导入与使用指引` })),
          el("div", { style: { padding: "14px", fontSize: "13px", lineHeight: "1.65", color: "var(--ink-2)" } },
            el("p", { style: { margin: "0 0 8px" }, text: CLIENT_USAGE_GUIDES[clientId] || "复制对应片段粘贴到客户端配置中即可生效。" }),
            item.m ? el("p", { style: { margin: "0 0 8px", color: "var(--warn)" }, text: "注意：该资源标注需要 MITM（HTTPS 解密），首次使用前请在客户端生成并信任根证书。" }) : null,
            el("p", { style: { margin: "0" }, text: "电脑端浏览时可直接点击底部「手机扫码」，用 iPhone 相机扫码直装；如需跨端互转可前往「实用工具」。" })
          )
        );
      }

      const kpiGrid = el("div", { class: "detail-kpi-grid" },
        el("div", { class: "detail-kpi-card" },
          el("small", {}, tagIconSvg(12), el("span", { text: "分类" })),
          el("strong", { text: CAT_LABELS[item.c] || KIND_LABELS[item.k] || "资源" })
        ),
        el("div", { class: "detail-kpi-card" },
          el("small", {}, layersSvg(12), el("span", { text: "版本 / 类型" })),
          el("strong", { text: item.v ? `v${String(item.v).replace(/^v/i, "")} · ${KIND_LABELS[item.k] || "模块"}` : (KIND_LABELS[item.k] || "模块") })
        ),
        el("div", { class: "detail-kpi-card" },
          el("small", {}, calendarSvg(12), el("span", { text: "更新日期" })),
          el("strong", { text: item.dt ? `${item.dt}${relDate ? ` · ${relDate}` : ""}` : "上游未标注" })
        )
      );

      const dTags = getItemTags(item);
      const detailTagsRow = dTags.length
        ? el("div", { class: "detail-tags-row" },
            ...dTags.map((tg) =>
              el("button", {
                type: "button",
                class: "detail-tag-chip",
                title: `按标签 #${tg} 筛选`,
                text: `#${tg}`,
                onClick: () => { closeTopLayer(dlg); applyTagFilter(tg, true, clientId); }
              })
            )
          )
        : null;

      body.replaceChildren(...[
        el("div", { class: "detail-hero-row" },
          heroIcon,
          el("div", { class: "detail-hero-copy" },
            el("h3", { class: "detail-hero-title", text: item.n }),
            el("div", { class: "detail-meta-row" }, ...metaNodes),
            el("div", { class: "res-badges", style: { flexWrap: "wrap", overflow: "visible" } }, ...detailBadges)
          )
        ),
        kpiGrid,
        item.d ? el("p", { class: "detail-full-desc", text: item.d }) : null,
        detailTagsRow,
        tabBar,
        content
      ].filter(Boolean));
    };

    renderBody();

    // Background auto-fetch technical summary once per opened resource
    if (canFetch && !isBinary && !rawFetchStarted) {
      rawFetchStarted = true;
      loadItemRawText(item, activeUrl).then((txt) => {
        rawLoadedText = txt;
        if (dlg.open) renderBody();
      }).catch((err) => {
        rawErrorText = err.message;
        if (dlg.open) renderBody();
      });
    }

    const shareUrl = (() => {
      try {
        const u = new URL(location.href);
        u.search = "";
        u.searchParams.set("client", clientId);
        u.searchParams.set("open", item.localPath ? repoRawUrl(item.localPath) : item.u);
        u.hash = "explore";
        return u.toString();
      } catch {
        return activeUrl;
      }
    })();

    foot.replaceChildren(...[
      el("button", { type: "button", class: "btn btn-sm btn-copy", text: "分享直链", onClick: (e) => copyText(shareUrl, e.currentTarget, "已复制分享链接") }),
      el("a", { class: "btn btn-sm", href: buildIssueFeedbackUrl(item, clientId, activeUrl), target: "_blank", rel: "noopener", text: "反馈" }),
      el("button", { type: "button", class: "btn btn-sm", text: "扫码", onClick: () => openQrDialog(item.n, scheme || activeUrl, activeUrl) }),
      canFetch && !isBinary ? el("button", { type: "button", class: "btn btn-sm", text: "全屏源码", onClick: () => { closeTopLayer(dlg); openDrawerForItem(item); } }) : null,
      el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制直链", onClick: (e) => copyText(activeUrl, e.currentTarget, "已复制") }),
      scheme
        ? el("a", { class: "btn btn-sm btn-primary", href: scheme, text: `导入 ${CLIENT_MAP[clientId]?.name || ""}` })
        : el("a", { class: "btn btn-sm btn-primary", href: activeUrl, target: "_blank", rel: "noopener", text: "打开原链" })
    ].filter(Boolean));

    openModal(dlg);
    syncSlidingIndicator(body.querySelector(".subtab-bar"), '.subtab-btn[aria-selected="true"]', true);
  }

  // ==================== VIEW 2: SELF-HOSTED ====================
  function switchSelfTab(tab) {
    state.selfTab = tab;
    document.querySelectorAll("[data-selftab]").forEach((b) => {
      b.setAttribute("aria-selected", String(b.dataset.selftab === tab));
    });
    for (const t of ["configs", "surge", "loon", "tracks"]) {
      const p = document.getElementById(`self-panel-${t}`);
      if (p) p.hidden = t !== tab;
    }
    syncSlidingIndicator(document.querySelector("#view-self .subtab-bar"), '.subtab-btn[aria-selected="true"]');
  }

  function renderSelfClients() {
    const chips = document.getElementById("self-track-chips");
    if (chips) {
      const opts = [{ id: "all", label: `全部 (${(DATA.clients || []).length})` }, ...DATA.tracks.map((t) => ({ id: t.id, label: `${t.title} (${t.count})` }))];
      chips.replaceChildren(...opts.map((o) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(state.selfTrack === o.id), text: o.label,
          onClick: () => { state.selfTrack = o.id; renderSelfClients(); }
        })
      ));
    }
    const grid = document.getElementById("self-clients-grid");
    if (!grid) return;
    const list = (DATA.clients || []).filter((c) => state.selfTrack === "all" || c.track === state.selfTrack);
    grid.replaceChildren(...list.map((c) => {
      const url = repoFileUrl(c.path);
      const scheme = c.schemePrefix ? c.schemePrefix + encodeURIComponent(url) : "";
      return el("article", { class: "client-card" },
        el("div", { class: "client-card-head" },
          makeClientEmblem(c.id, "dock"),
          el("div", { class: "client-card-title" },
            el("h3", { class: "notranslate", translate: "no", text: c.name }),
            el("span", { text: `${c.platform} · ${c.format} · 更新 ${c.updatedAt}` })
          )
        ),
        el("div", { class: "client-card-stats" },
          el("div", { class: "stat-pair" }, el("small", { text: "策略组" }), el("strong", { text: `${c.groups} 组` })),
          el("div", { class: "stat-pair" }, el("small", { text: "规则" }), el("strong", { text: c.rules })),
          el("div", { class: "stat-pair" }, el("small", { text: "DNS" }), el("strong", { text: c.dns })),
          el("div", { class: "stat-pair" }, el("small", { text: "体积" }), el("strong", { text: `${c.sizeKB} KB · ${c.lines} 行` }))
        ),
        el("div", { class: "client-card-foot" },
          el("div", { class: "actions" },
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "源码", onClick: () => openDrawerForRepoFile(c.path, c.name, c.id) }),
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "说明", onClick: () => openInfoDialog(c) }),
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "扫码", onClick: () => openQrDialog(c.name, scheme || url, url) }),
            el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制", onClick: (e) => copyText(url, e.currentTarget, "已复制") })
          ),
          el("div", { class: "actions" },
            el("button", {
              type: "button", class: "btn btn-sm", text: "定制",
              onClick: () => { state.builderClientId = c.id; switchView("builder"); }
            }),
            scheme ? el("a", { class: "btn btn-sm btn-primary", href: scheme, text: c.schemeLabel || "导入" }) : null
          )
        )
      );
    }));
  }

  function openInfoDialog(c) {
    const dlg = document.getElementById("info-dialog");
    const title = document.getElementById("info-dialog-title");
    const body = document.getElementById("info-dialog-body");
    const bBtn = document.getElementById("info-open-builder");
    const gLink = document.getElementById("info-open-github");
    if (!dlg || !body) return;
    title.textContent = `${c.name} · 导入说明`;
    body.replaceChildren(
      el("p", { style: { margin: "0" }, text: c.notes || "" }),
      el("div", { class: "snippet-block" },
        el("div", { class: "snippet-block-head" }, el("span", { text: "订阅填写位置" })),
        el("pre", { text: c.subLocation })
      ),
      el("div", {},
        el("strong", { style: { display: "block", marginBottom: "6px", color: "var(--ink)" }, text: "操作步骤" }),
        el("ol", { style: { margin: "0", paddingLeft: "18px" } }, ...(c.steps || []).map((s) => el("li", { text: s })))
      )
    );
    bBtn.onclick = () => {
      closeTopLayer(dlg);
      state.builderClientId = c.id;
      switchView("builder");
    };
    gLink.href = githubBlobUrl(c.path);
    openModal(dlg);
  }

  function renderSelfSurge() {
    const modGrid = document.getElementById("self-surge-modules-grid");
    if (modGrid) {
      modGrid.replaceChildren(...(DATA.surgeModules || []).map((m) => {
        const url = repoFileUrl(m.path);
        return el("article", { class: "panel-card module-card" },
          el("div", { class: "module-card-head" },
            makeIconNode(m.icon || "assets/icons/bancroft-adblock.svg", m.name),
            el("div", { class: "module-card-title-wrap" },
              el("div", { class: "res-badges" },
                el("span", { class: "tag-pill tag-pill-self", text: m.badge }),
                m.requiresMitm ? el("span", { class: "tag-pill tag-pill-mitm", text: "需 MITM" }) : null
              ),
              el("h3", { text: m.name })
            )
          ),
          el("p", { text: m.summary }),
          el("div", { class: "module-meta", text: `${m.fileName} · ${m.sizeKB} KB · ${m.lines} 行 · 更新 ${m.updatedAt}` }),
          el("div", { class: "actions" },
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "源码", onClick: () => openDrawerForRepoFile(m.path, m.name) }),
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "扫码", onClick: () => openQrDialog(m.name, `surge:///install-module?url=${encodeURIComponent(url)}`, url) }),
            el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制", onClick: (e) => copyText(url, e.currentTarget, "已复制") }),
            el("a", { class: "btn btn-sm btn-primary", href: `surge:///install-module?url=${encodeURIComponent(url)}`, text: "导入 Surge" }),
            m.egernName ? el("a", { class: "btn btn-sm", href: `egern:/modules/new?name=${encodeURIComponent(m.egernName)}&url=${encodeURIComponent(url)}`, text: "导入 Egern" }) : null
          )
        );
      }));
    }

    const cats = ["全部", ...new Set((DATA.surgeBundleItems || []).map((x) => x.category))];
    const catBox = document.getElementById("surge-cat-chips");
    if (catBox) {
      catBox.replaceChildren(...cats.map((cat) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(state.surgeCat === cat), text: cat,
          onClick: () => { state.surgeCat = cat; renderSelfSurge(); }
        })
      ));
    }
    const q = normSearch(state.surgeSearch);
    const items = (DATA.surgeBundleItems || []).filter((x) => {
      if (state.surgeCat !== "全部" && x.category !== state.surgeCat) return false;
      if (state.surgeZeroJs && !x.zeroJs) return false;
      if (q && !normSearch(`${x.name} ${x.keywords || ""} ${x.summary} ${x.category}`).includes(q)) return false;
      return true;
    });
    const bundleMod = (DATA.surgeModules || []).find((m) => m.id === "adblock-bundle");
    const cnt = document.getElementById("surge-bundle-count");
    if (cnt) cnt.textContent = `显示 ${items.length} / ${DATA.surgeBundleItems.length} 项${bundleMod?.updatedAt ? ` · 合集更新于 ${bundleMod.updatedAt}` : ""}`;
    const grid = document.getElementById("surge-bundle-grid");
    if (grid) {
      grid.replaceChildren(...items.map((x) =>
        el("article", { class: "bundle-card" },
          el("div", { class: "bundle-card-head" },
            el("h3", { text: x.name }),
            x.zeroJs ? el("span", { class: "tag-pill tag-pill-green", text: "零 JS" }) : el("span", { class: "tag-pill", text: x.category })
          ),
          el("p", { text: x.summary }),
          el("div", { class: "bundle-counts", text: x.counts })
        )
      ));
    }
  }

  function renderSelfLoon() {
    const cats = ["全部", ...new Set((DATA.loonPlugins || []).map((x) => x.category))];
    const catBox = document.getElementById("loon-cat-chips");
    if (catBox) {
      catBox.replaceChildren(...cats.map((cat) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(state.loonCat === cat), text: cat,
          onClick: () => { state.loonCat = cat; renderSelfLoon(); }
        })
      ));
    }
    const q = normSearch(state.loonSearch);
    const items = (DATA.loonPlugins || []).filter((x) => {
      if (state.loonCat !== "全部" && x.category !== state.loonCat) return false;
      if (state.loonZeroJs && !x.zeroJs) return false;
      if (q && !normSearch(`${x.name} ${x.keywords || ""} ${x.summary} ${x.file}`).includes(q)) return false;
      return true;
    });
    const cnt = document.getElementById("loon-plugin-count");
    if (cnt) cnt.textContent = `显示 ${items.length} / ${DATA.loonPlugins.length} 套 · 自动读取 #!icon 与规则统计`;
    const grid = document.getElementById("self-loon-grid");
    const loonCatToExplore = {
      "核心效率": "tools",
      "影音短视频": "media",
      "社交社区": "social",
      "电商生活": "shopping",
      "分类合集": "clean",
      "启动页兜底": "adblock"
    };
    if (grid) {
      grid.replaceChildren(...items.map((p) => {
        const adapted = {
          _id: `self:${p.path || p.externalUrl}`,
          n: p.name,
          d: p.summary,
          u: p.path ? repoRawUrl(p.path) : p.externalUrl,
          localPath: p.path || "",
          i: p.icon || "",
          a: p.author || "Bancroft-Li",
          s: p.counts || "",
          c: loonCatToExplore[p.category] || (p.zeroJs ? "clean" : "self"),
          k: "plugin",
          self: p.isExternal ? 0 : 1,
          dt: p.date || p.updatedAt || "",
          dts: p.isExternal ? "r" : "",
          repo: p.repo || ""
        };
        return buildResourceCard(adapted, "loon", false);
      }));
    }
  }

  function renderTracks() {
    const grid = document.getElementById("tracks-grid");
    if (!grid) return;
    grid.replaceChildren(...(DATA.tracks || []).map((t) =>
      el("article", { class: "panel-card track-card" },
        el("span", { class: "tag-pill tag-pill-self", text: t.count }),
        el("h3", { text: t.title }),
        el("p", { text: t.summary })
      )
    ));
  }

  // ==================== VIEW 4: HUBS DIRECTORY (全网导航) ====================
  function renderHubs() {
    const eco = DATA.ecosystem;
    if (!eco) return;
    const catBox = document.getElementById("hubs-cat-chips");
    if (catBox) {
      catBox.replaceChildren(...(eco.categories || []).map((c) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(state.hubCat === c.id), text: c.label,
          onClick: () => { state.hubCat = c.id; renderHubs(); }
        })
      ));
    }
    const q = normSearch(state.hubSearch);
    let list = (eco.items || []).filter((it) => {
      if (state.hubCat !== "all" && it.category !== state.hubCat) return false;
      if (q && !normSearch(`${it.name} ${it.author || ""} ${it.summary} ${it.repo || ""} ${it.updatedAt || ""} ${(it.clients || []).join(" ")}`).includes(q)) return false;
      return true;
    });
    if (state.hubSort === "updated") {
      list = [...list].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    }

    const sub = document.getElementById("hubs-subtitle");
    if (sub) sub.textContent = `收录 ${eco.items.length} 个已测活 HTTP 200 聚合站、上游仓库、图标库与官方 Telegram 社区（显示 ${list.length} 条）。`;

    const grid = document.getElementById("hubs-grid");
    if (grid) {
      grid.replaceChildren(...list.map((it) => {
        const isFeatured = it.category === "hubs";
        const btns = [];
        if (it.homepage) btns.push(el("a", { class: "btn btn-sm btn-primary", href: it.homepage, target: "_blank", rel: "noopener", text: "访问站点" }));
        if (it.repo) btns.push(el("a", { class: isFeatured ? "btn btn-sm" : "btn btn-sm btn-primary", href: `https://github.com/${it.repo}`, target: "_blank", rel: "noopener", text: "GitHub" }));
        if (it.telegram) btns.push(el("a", { class: "btn btn-sm", href: it.telegram, target: "_blank", rel: "noopener", text: "TG 社区" }));

        const owner = it.repo ? it.repo.split("/")[0] : "";
        const avatarUrl = owner && /^[A-Za-z0-9-]+$/.test(owner) ? `https://github.com/${owner}.png?size=80` : "";
        const hubIconNode = el("div", { class: "hub-icon", style: { background: hashColor(it.name) } },
          avatarUrl
            ? (() => {
                const img = el("img", { class: "res-icon-img", src: avatarUrl, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
                img.addEventListener("error", () => { img.replaceWith(document.createTextNode(getInitial(it.name))); });
                return img;
              })()
            : getInitial(it.name)
        );

        return el("article", { class: isFeatured ? "hub-card hub-card-featured" : "hub-card" },
          el("div", { class: "hub-head" },
            hubIconNode,
            el("div", { class: "hub-title-box" },
              el("h3", { title: it.name, text: it.name }),
              el("span", { text: it.author || it.repo || "社区推荐" })
            )
          ),
          el("p", { class: "hub-desc", title: it.summary, text: it.summary }),
          el("div", { class: "hub-foot" },
            el("div", { class: "hub-foot-meta" },
              isFeatured ? el("span", { class: "tag-pill tag-pill-self", text: "精选聚合" }) : null,
              it.updatedAt
                ? el("span", { class: isFeatured ? "hub-date" : "tag-pill", title: `最近更新 ${it.updatedAt}`, text: it.updatedAt })
                : (!isFeatured ? el("span", { class: "tag-pill", text: "活跃" }) : null)
            ),
            el("div", { class: "actions" }, ...btns)
          )
        );
      }));
    }

    const srcGrid = document.getElementById("sync-sources-grid");
    if (srcGrid && DATA.catalogManifest?.sources) {
      srcGrid.replaceChildren(...DATA.catalogManifest.sources.map((s) =>
        el("a", {
          class: "source-tile",
          href: s.home || (s.repo ? `https://github.com/${s.repo}` : "#"),
          target: "_blank",
          rel: "noopener"
        },
          el("strong", {}, el("span", { style: { color: "var(--ink)" }, text: s.name }), el("span", { text: `${Number(s.count || 0).toLocaleString()} 项` })),
          el("small", { text: s.note || s.repo || "" })
        )
      ));
    }

    const faqList = document.getElementById("faq-list");
    if (faqList) {
      faqList.replaceChildren(...(DATA.faqs || []).map((f) =>
        el("details", { class: "faq-item" },
          el("summary", { text: f.q }),
          el("p", { text: f.a })
        )
      ));
    }
  }

  // ==================== VIEW 3: LOCAL CONFIG BUILDER STUDIO ====================
  function makeToggleSwitch(labelText, checked, onChange) {
    return el("label", { class: "toggle-switch" },
      el("input", {
        type: "checkbox",
        class: "toggle-input",
        checked: Boolean(checked),
        onChange: (e) => onChange(e.target.checked)
      }),
      el("span", { class: "toggle-track", "aria-hidden": "true" }),
      el("span", { text: labelText })
    );
  }

  function renderBuilderClientDock() {
    const dock = document.getElementById("builder-client-dock");
    if (!dock) return;
    const shortName = (c) => {
      if (c.id === "loon") return "Loon 完整版";
      if (c.id === "qx") return "Quantumult X";
      if (c.id === "clash-ios") return "Clash Apple";
      return c.name;
    };
    dock.replaceChildren(...(DATA.clients || []).map((c) =>
      el("button", {
        type: "button",
        class: "builder-client-tile",
        title: `${c.name} — ${c.fileName}`,
        "aria-pressed": String(c.id === state.builderClientId),
        onClick: () => {
          state.builderClientId = c.id;
          state.builderPreviewMode = "keys";
          state.builderAutoSwitchedDiff = false;
          ensureBuilderReady();
        }
      },
        makeClientEmblem(c.id, "dock"),
        el("span", { class: "builder-client-tile-meta" },
          el("strong", { class: "notranslate", translate: "no", text: shortName(c) }),
          el("small", { text: c.format })
        )
      )
    ));
  }

  function ensureBuilderReady() {
    renderBuilderClientDock();
    const cfg = (DATA.clients || []).find((c) => c.id === state.builderClientId) || DATA.clients[0];
    if (!cfg) return;
    const idBox = document.getElementById("builder-client-identity");
    if (idBox) {
      idBox.replaceChildren(
        makeClientEmblem(cfg.id, "dock"),
        el("div", {},
          el("strong", { class: "notranslate", translate: "no", text: cfg.name }),
          el("small", { text: `${cfg.platform} · ${cfg.fileName}` })
        )
      );
    }
    document.getElementById("builder-output-name").textContent = cfg.fileName;
    const stepsEl = document.getElementById("builder-steps-list");
    if (stepsEl) stepsEl.replaceChildren(...(cfg.steps || []).map((s) => el("li", { text: s })));
    document.querySelectorAll("#builder-preview-mode [data-bmode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.bmode === state.builderPreviewMode));
    });
    syncSlidingIndicator(document.getElementById("builder-preview-mode"), 'button[aria-pressed="true"]', true);
    renderBuilderControls(cfg);
    loadBuilderTemplate(cfg);
  }

  function renderBuilderControls(cfg) {
    const box = document.getElementById("builder-controls");
    if (!box) return;
    state.builderFields = {};
    state.builderOptions = {};
    const step1Nodes = [];
    const step2Nodes = [];

    if (["surge", "loon", "egern", "stash", "qx"].includes(cfg.id)) {
      step1Nodes.push(el("div", { class: "builder-field" },
        el("label", { for: "bf-sub", text: "机场订阅链接" }),
        el("input", {
          id: "bf-sub", type: "url", class: "text-input", placeholder: "https://example.com/sub...",
          onInput: (e) => { state.builderFields.sub = e.target.value.trim(); updateBuilderDiff(); }
        }),
        el("small", { text: `替换位置：${cfg.subLocation}` })
      ));
    }
    if (cfg.id === "surge") {
      step1Nodes.push(el("div", { class: "builder-field" },
        el("label", { for: "bf-api", text: "HTTP-API 密钥" }),
        el("div", { style: { display: "flex", gap: "6px" } },
          el("input", {
            id: "bf-api", type: "text", class: "text-input", placeholder: "留空则保留占位符",
            onInput: (e) => { state.builderFields.apiKey = e.target.value.trim(); updateBuilderDiff(); }
          }),
          el("button", {
            type: "button", class: "btn btn-sm", style: { height: "38px", flexShrink: "0" }, text: "随机生成",
            onClick: () => {
              const bytes = crypto.getRandomValues(new Uint8Array(12));
              const key = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
              document.getElementById("bf-api").value = key;
              state.builderFields.apiKey = key;
              updateBuilderDiff();
            }
          })
        )
      ));
      step2Nodes.push(makeToggleSwitch("移除内置 Tailscale 配置段（不用组网时推荐）", false, (v) => {
        state.builderOptions.stripTailscale = v; updateBuilderDiff();
      }));
    }
    if (cfg.id === "loon") {
      step2Nodes.push(makeToggleSwitch("将本仓 23 套插件直链切为 jsDelivr 国内加速", false, (v) => {
        state.builderOptions.useCdnPlugins = v; updateBuilderDiff();
      }));
    }
    if (cfg.id === "qx") {
      step2Nodes.push(makeToggleSwitch("开启 opt-parser=true（非 QX 原生订阅勾选）", false, (v) => {
        state.builderOptions.optParser = v; updateBuilderDiff();
      }));
    }
    if (cfg.id === "shadowrocket") {
      step2Nodes.push(makeToggleSwitch("开启 [MITM] enable = true（需先信任根证书）", false, (v) => {
        state.builderOptions.enableMitm = v; updateBuilderDiff();
      }));
    }
    if (cfg.id === "clash-ios") {
      step2Nodes.push(makeToggleSwitch("合并同类策略组（compactGroups: 40 → 23 组）", false, (v) => {
        state.builderOptions.compactGroups = v; updateBuilderDiff();
      }));
      step2Nodes.push(makeToggleSwitch("开启 dnsIPv6 返回 AAAA 记录", false, (v) => {
        state.builderOptions.dnsIPv6 = v; updateBuilderDiff();
      }));
      step2Nodes.push(makeToggleSwitch("关闭内置广告拦截（blockAds: false）", false, (v) => {
        state.builderOptions.disableAds = v; updateBuilderDiff();
      }));
    }
    if (cfg.id === "flclash") {
      step2Nodes.push(makeToggleSwitch("规则源切换为 jsDelivr 国内加速镜像", false, (v) => {
        state.builderOptions.useCdnRules = v; updateBuilderDiff();
      }));
      step2Nodes.push(makeToggleSwitch("开启 IPv6（网络支持双栈时勾选）", false, (v) => {
        state.builderOptions.enableIpv6 = v; updateBuilderDiff();
      }));
      step2Nodes.push(makeToggleSwitch("启用 smart 智能策略组（FlClash 0.9.6+）", false, (v) => {
        state.builderOptions.useSmartGroup = v; updateBuilderDiff();
      }));
    }

    const blocks = [];
    if (step1Nodes.length) {
      blocks.push(el("div", { class: "builder-step-block" },
        el("div", { class: "builder-step-head" }, el("span", { class: "step-num", text: "1" }), "核心连接参数"),
        ...step1Nodes
      ));
    }
    if (step2Nodes.length) {
      blocks.push(el("div", { class: "builder-step-block" },
        el("div", { class: "builder-step-head" }, el("span", { class: "step-num", text: step1Nodes.length ? "2" : "1" }), "增强与安全开关"),
        ...step2Nodes
      ));
    }
    box.replaceChildren(...blocks);
  }

  function renderBuilderReadiness(cfg, rawText, nextText, changedCount) {
    const box = document.getElementById("builder-readiness");
    if (!box) return;
    if (!rawText) {
      box.replaceChildren(
        el("div", { class: "readiness-head" }, el("span", { text: "等待模板载入…" })),
        el("div", { class: "readiness-bar" }, el("div", { class: "readiness-fill", style: { width: "0%" } }))
      );
      return;
    }
    const countPlaceholders = (txt) => {
      const found = new Set();
      for (const raw of txt.split(/\r?\n/)) {
        const t = raw.trim();
        if (!t || t.startsWith("#") || t.startsWith(";")) continue;
        const ms = t.match(/REPLACE_WITH_[A-Z0-9_]+/g);
        if (ms) ms.forEach((m) => found.add(m));
      }
      return found;
    };
    const origPh = countPlaceholders(rawText);
    const remPh = countPlaceholders(nextText);
    const totalReq = origPh.size;
    const filled = Math.max(0, totalReq - remPh.size);
    const pct = totalReq === 0 ? 100 : Math.round((filled / totalReq) * 100);
    const ready = remPh.size === 0;
    const label = ready
      ? (totalReq === 0 ? "免填占位符，可直接下载或导入" : `已就绪 · ${filled}/${totalReq} 项已填写`)
      : `还需填写 ${remPh.size} 项占位符（${filled}/${totalReq}）`;

    box.replaceChildren(
      el("div", { class: "readiness-head" },
        el("strong", { style: { color: ready ? "var(--success)" : "var(--warn)" }, text: label }),
        el("span", { text: changedCount > 0 ? `已改 ${changedCount} 行` : "原版未改" })
      ),
      el("div", { class: "readiness-bar" },
        el("div", { class: ready ? "readiness-fill is-ready" : "readiness-fill", style: { width: `${pct}%` } })
      )
    );
  }

  async function fetchSmartText(relPath) {
    const candidates = [];
    if (isLocalServe && isLocalhost) candidates.push(`../${relPath}`);
    candidates.push(repoFileUrl(relPath));
    const fallback = state.source === "cdn" ? repoRawUrl(relPath) : DATA.repo.sources.cdn.baseUrl + relPath;
    if (!candidates.includes(fallback)) candidates.push(fallback);
    let lastErr;
    for (const u of candidates) {
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.text();
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("加载失败");
  }

  async function loadBuilderTemplate(cfg) {
    const statusBox = document.getElementById("builder-template-status");
    const statusTxt = document.getElementById("builder-status-text");
    statusBox.className = "template-status";
    statusTxt.textContent = `正在载入 ${cfg.fileName}…`;
    try {
      const txt = await fetchSmartText(cfg.path);
      state.builderTemplate = txt;
      state.builderOriginText = `已载入 ${cfg.fileName}（${txt.split("\n").length} 行）`;
      statusBox.className = "template-status is-ready";
      statusTxt.textContent = state.builderOriginText;
      updateBuilderDiff();
    } catch (err) {
      state.builderTemplate = "";
      statusBox.className = "template-status is-error";
      statusTxt.textContent = `拉取失败（${err.message}），可点击「载入本地文件」`;
      document.getElementById("builder-diff-view").replaceChildren(
        el("div", { class: "diff-sep", text: "无法自动拉取模板，请点击左侧「载入本地文件」或确认仓库已设为 Public。" })
      );
      document.getElementById("builder-diff-badge").textContent = "等待文件";
    }
  }

  function applyBuilderTransforms(cfg, src) {
    if (!src) return "";
    let out = src;
    const sub = state.builderFields.sub;
    if (sub) {
      if (cfg.id === "surge") {
        out = out.replace(
          /^(\s*(?:订阅节点|Subscription)\s*=\s*select,\s*policy-path\s*=\s*)REPLACE_WITH_SUBSCRIPTION_URL/gm,
          (m) => m.replace("REPLACE_WITH_SUBSCRIPTION_URL", sub)
        );
      } else if (cfg.id === "loon") {
        out = out.replace(
          /^(\s*Subscription\s*=\s*)https:\/\/example\.com\/REPLACE_WITH_SUBSCRIPTION_URL(.*)$/gm,
          (_, head, tail) => `${head}${sub}${tail.replace(/(,\s*)enabled\s*=\s*false\b/i, "$1enabled=true")}`
        );
      } else if (cfg.id === "egern") {
        out = out.replace(
          /^(\s*-\s*["']?)REPLACE_WITH_SUBSCRIPTION_URL(["']?\s*)$/gm,
          (_, head, tail) => `${head}${sub}${tail}`
        );
      } else if (cfg.id === "stash") {
        out = out.replace(
          /^(\s*url\s*:\s*['"]?)https:\/\/example\.com\/REPLACE_WITH_SUBSCRIPTION_URL(['"]?\s*)$/gm,
          (_, head, tail) => `${head}${sub}${tail}`
        );
      } else if (cfg.id === "qx") {
        out = out.replace(
          /^https:\/\/example\.com\/REPLACE_WITH_QX_SUBSCRIPTION(.*)$/gm,
          (_, tail) => `${sub}${tail.replace(/(,\s*)enabled\s*=\s*false\b/i, "$1enabled=true")}`
        );
      }
    }
    if (cfg.id === "surge" && state.builderFields.apiKey) {
      out = out.replace(/^(\s*http-api\s*=\s*)REPLACE_WITH_HTTP_API_KEY/gm, `$1${state.builderFields.apiKey}`);
    }
    if (cfg.id === "surge" && state.builderOptions.stripTailscale) {
      out = out.replace(/^(?!#).*=\s*tailscale\b.*(?:\r?\n)?/gim, "");
      out = out.replace(/\[Tailscale[^\]]*\][\s\S]*$/i, "");
    }
    if (cfg.id === "loon" && state.builderOptions.useCdnPlugins) {
      const repoSlug = `${DATA.repo.owner}/${DATA.repo.name}`;
      const repoBranch = DATA.repo.branch || "main";
      const escSlug = repoSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const escBranch = repoBranch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(
        new RegExp(`^https://raw\\.githubusercontent\\.com/${escSlug}/${escBranch}/(Loon/Plugins/)`, "gm"),
        `https://fastly.jsdelivr.net/gh/${repoSlug}@${repoBranch}/$1`
      );
    }
    if (cfg.id === "qx" && state.builderOptions.optParser) {
      out = out.replace(
        /^((?!#|;).*(?:REPLACE_WITH_QX_SUBSCRIPTION|tag\s*=\s*Subscription).*?)opt-parser\s*=\s*false/gm,
        "$1opt-parser=true"
      );
    }
    if (cfg.id === "shadowrocket" && state.builderOptions.enableMitm) {
      let inMitm = false;
      out = out.split("\n").map((line) => {
        const t = line.trim();
        if (/^\[([^\]]+)\]\s*$/.test(t)) inMitm = /^\[MITM\]\s*$/i.test(t);
        else if (inMitm && /^enable\s*=\s*false\b/i.test(t)) return line.replace(/false/i, "true");
        return line;
      }).join("\n");
    }
    if (cfg.id === "clash-ios") {
      if (state.builderOptions.compactGroups) out = out.replace(/^(\s*compactGroups\s*:\s*)false\b/gm, "$1true");
      if (state.builderOptions.dnsIPv6) out = out.replace(/^(\s*dnsIPv6\s*:\s*)false\b/gm, "$1true");
      if (state.builderOptions.disableAds) out = out.replace(/^(\s*blockAds\s*:\s*)true\b/gm, "$1false");
    }
    if (cfg.id === "flclash") {
      if (state.builderOptions.useCdnRules) {
        out = out.replace(
          /^(\s*ruleBaseUrl\s*:\s*['"])https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\//gm,
          "$1https://fastly.jsdelivr.net/gh/$2/$3@$4/"
        );
      }
      if (state.builderOptions.enableIpv6) out = out.replace(/^(\s*enableIPv6\s*:\s*)false\b/gm, "$1true");
      if (state.builderOptions.useSmartGroup) out = out.replace(/^(\s*useSmartGroup\s*:\s*)false\b/gm, "$1true");
    }
    return out;
  }

  function computeAnchorDiff(origText, nextText) {
    const a = origText.split("\n");
    const b = nextText.split("\n");
    if (origText === nextText) return { changed: 0, hunks: [] };
    const maxLen = Math.max(a.length, b.length);
    const changes = [];
    for (let i = 0; i < maxLen; i++) {
      if (a[i] !== b[i]) {
        changes.push({ idx: i, old: a[i], next: b[i] });
      }
    }
    // Group nearby changes into readable hunks with ±2 context lines
    const hunks = [];
    let cur = null;
    for (const ch of changes) {
      if (!cur || ch.idx > cur.end + 4) {
        cur = { start: Math.max(0, ch.idx - 2), end: Math.min(maxLen - 1, ch.idx + 2), items: [ch] };
        hunks.push(cur);
      } else {
        cur.end = Math.min(maxLen - 1, ch.idx + 2);
        cur.items.push(ch);
      }
    }
    return { changed: changes.length, hunks };
  }

  function extractKeyItems(origText, nextText) {
    const a = origText.split("\n");
    const b = nextText.split("\n");
    const items = [];
    const seen = new Set();
    const keyRe = /REPLACE_WITH_|^(\s*)(?:http-api|dns-server|doq-server|compactGroups|dnsIPv6|blockAds|enableIPv6|useSmartGroup|ruleBaseUrl|opt-parser|enable\s*=\s*(?:true|false))\b/i;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const t = (b[i] || "").trim();
      if (!t || t.startsWith("#") || t.startsWith(";")) continue;
      if (a[i] !== b[i] || keyRe.test(t)) {
        if (seen.has(i)) continue;
        seen.add(i);
        const isPending = /REPLACE_WITH_[A-Z0-9_]+/.test(b[i]);
        const isChanged = a[i] !== b[i];
        items.push({
          line: i + 1,
          text: b[i],
          status: isPending ? "pending" : isChanged ? "changed" : "ready",
          label: isPending ? "待填写" : isChanged ? "已修改" : "当前值"
        });
        if (items.length >= 16) break;
      }
    }
    return items;
  }

  function updateBuilderDiff() {
    const cfg = DATA.clients.find((c) => c.id === state.builderClientId);
    const view = document.getElementById("builder-diff-view");
    const badge = document.getElementById("builder-diff-badge");
    if (!cfg || !state.builderTemplate || !view) return;
    const next = applyBuilderTransforms(cfg, state.builderTemplate);
    const { changed, hunks } = computeAnchorDiff(state.builderTemplate, next);

    renderBuilderReadiness(cfg, state.builderTemplate, next, changed);

    // Auto-switch from keys -> diff the first time the user modifies a setting
    if (changed > 0 && state.builderPreviewMode === "keys" && !state.builderAutoSwitchedDiff) {
      state.builderAutoSwitchedDiff = true;
      state.builderPreviewMode = "diff";
    }

    document.querySelectorAll("#builder-preview-mode [data-bmode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.bmode === state.builderPreviewMode));
    });
    syncSlidingIndicator(document.getElementById("builder-preview-mode"), 'button[aria-pressed="true"]');

    if (state.builderPreviewMode === "full") {
      const lines = next.split("\n");
      badge.textContent = `全文 ${lines.length} 行`;
      badge.className = "badge";
      view.replaceChildren(...lines.slice(0, 800).map((line, i) =>
        el("div", { class: "code-line" },
          el("span", { class: "code-ln", text: i + 1 }),
          el("span", {}, ...tokenizeLine(line))
        )
      ));
      return;
    }

    if (state.builderPreviewMode === "keys") {
      const items = extractKeyItems(state.builderTemplate, next);
      badge.textContent = changed > 0 ? `已改 ${changed} 行` : `关键项 ${items.length}`;
      badge.className = changed > 0 ? "badge badge-ok" : "badge";
      if (!items.length) {
        view.replaceChildren(el("div", { class: "diff-sep", text: "未检测到需修改的占位符，可直接复制或下载。" }));
        return;
      }
      view.replaceChildren(
        el("div", { class: "preview-key-list" },
          ...items.map((it) =>
            el("div", { class: "preview-key-card" },
              el("div", { class: "preview-key-head" },
                el("strong", { text: `第 ${it.line} 行` }),
                el("span", {
                  class: it.status === "pending" ? "tag-pill tag-pill-mitm" : it.status === "changed" ? "tag-pill tag-pill-green" : "tag-pill",
                  text: it.label
                })
              ),
              el("div", { class: "preview-key-code" }, ...tokenizeLine(it.text))
            )
          )
        )
      );
      return;
    }

    // diff mode
    if (changed === 0) {
      badge.textContent = "未修改";
      badge.className = "badge";
      view.replaceChildren(el("div", { class: "diff-sep", text: "当前尚未修改任何选项；调整左侧订阅或开关后此处会高亮每一行变更，也可切到「关键项」查看原模板参数。" }));
      return;
    }
    badge.textContent = `已修改 ${changed} 行`;
    badge.className = "badge badge-ok";
    const aLines = state.builderTemplate.split("\n");
    const bLines = next.split("\n");
    const out = [];
    for (const h of hunks) {
      out.push(el("div", { class: "diff-sep", text: `第 ${h.start + 1} – ${h.end + 1} 行变更` }));
      const chMap = new Map(h.items.map((x) => [x.idx, x]));
      for (let i = h.start; i <= h.end; i++) {
        if (chMap.has(i)) {
          if (aLines[i] !== undefined) out.push(el("div", { class: "diff-line diff-del" }, el("span", { class: "diff-ln", text: i + 1 }), el("span", { text: "-" }), el("span", { text: aLines[i] })));
          if (bLines[i] !== undefined) out.push(el("div", { class: "diff-line diff-add" }, el("span", { class: "diff-ln", text: i + 1 }), el("span", { text: "+" }), el("span", { text: bLines[i] })));
        } else if (aLines[i] !== undefined) {
          out.push(el("div", { class: "diff-line" }, el("span", { class: "diff-ln", text: i + 1 }), el("span", { text: " " }), el("span", { text: aLines[i] })));
        }
      }
    }
    view.replaceChildren(...out);
  }

  // ==================== SOURCE CODE DRAWER ====================
  function tokenizeLine(line) {
    const t = line.trim();
    if (!t) return [document.createTextNode("")];
    if (t.startsWith("#") || t.startsWith(";") || t.startsWith("//")) return [el("span", { class: "tok-comment", text: line })];
    if (/^\[[^\]]+\]\s*$/.test(t)) return [el("span", { class: "tok-section", text: line })];
    const eq = line.indexOf("=");
    if (eq > 0 && !line.trimStart().startsWith("http")) {
      return [
        el("span", { class: "tok-key", text: line.slice(0, eq) }),
        document.createTextNode("="),
        el("span", { class: /https?:\/\//.test(line.slice(eq + 1)) ? "tok-url" : "tok-str", text: line.slice(eq + 1) })
      ];
    }
    const colon = line.indexOf(":");
    if (colon > 0 && /^\s*[A-Za-z0-9_-]+:/.test(line)) {
      return [
        el("span", { class: "tok-key", text: line.slice(0, colon + 1) }),
        document.createTextNode(line.slice(colon + 1))
      ];
    }
    return [document.createTextNode(line)];
  }

  async function openDrawerForRepoFile(relPath, titleText, builderId) {
    const dlg = document.getElementById("drawer-dialog");
    document.getElementById("drawer-title").textContent = titleText || relPath;
    document.getElementById("drawer-meta").textContent = relPath;
    document.getElementById("drawer-github-link").href = githubBlobUrl(relPath);
    const cBtn = document.getElementById("drawer-customize-btn");
    cBtn.hidden = !builderId;
    if (builderId) cBtn.onclick = () => { closeTopLayer(dlg); state.builderClientId = builderId; switchView("builder"); };
    state.drawerFilename = relPath.split("/").pop() || "config.txt";
    state.drawerText = "";
    state.drawerLines = [];
    state.drawerHits = [];
    state.drawerHitIdx = 0;
    state.drawerExpanded = false;
    const ds = document.getElementById("drawer-search");
    if (ds) ds.value = "";
    const dm = document.getElementById("drawer-match-count");
    if (dm) dm.textContent = "";
    const sumBox = document.getElementById("drawer-summary");
    if (sumBox) { sumBox.hidden = true; sumBox.replaceChildren(); }
    document.getElementById("drawer-body").replaceChildren(el("div", { class: "diff-sep", text: "正在加载源码…" }));
    openModal(dlg);
    try {
      const txt = await fetchSmartText(relPath);
      setDrawerContent(txt);
    } catch (e) {
      document.getElementById("drawer-body").replaceChildren(el("div", { class: "diff-sep", text: `加载失败：${e.message}` }));
    }
  }

  async function openDrawerForItem(item) {
    if (item.localPath) return openDrawerForRepoFile(item.localPath, item.n, item.builderId);
    const url = rewriteMirrorUrl(item.u);
    const dlg = document.getElementById("drawer-dialog");
    document.getElementById("drawer-title").textContent = item.n;
    document.getElementById("drawer-meta").textContent = [
      item.s || "上游直链",
      item.a ? `@${item.a}` : "",
      item.dt ? `${item.dts === "r" ? "仓库更新于" : "更新于"} ${item.dt}` : ""
    ].filter(Boolean).join(" · ");
    document.getElementById("drawer-github-link").href = item.repo ? `https://github.com/${item.repo}` : item.u;
    document.getElementById("drawer-customize-btn").hidden = true;
    state.drawerFilename = (item.u.split("/").pop() || "module.txt").split("?")[0];
    state.drawerText = "";
    state.drawerLines = [];
    state.drawerHits = [];
    state.drawerHitIdx = 0;
    state.drawerExpanded = false;
    const ds = document.getElementById("drawer-search");
    if (ds) ds.value = "";
    const dm = document.getElementById("drawer-match-count");
    if (dm) dm.textContent = "";
    const sumBox = document.getElementById("drawer-summary");
    if (sumBox) { sumBox.hidden = true; sumBox.replaceChildren(); }
    document.getElementById("drawer-body").replaceChildren(el("div", { class: "diff-sep", text: "正在拉取上游源码…" }));
    openModal(dlg);
    try {
      let res = await fetch(url);
      if (!res.ok && url !== item.u) res = await fetch(item.u);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setDrawerContent(await res.text());
    } catch (e) {
      document.getElementById("drawer-body").replaceChildren(
        el("div", { class: "diff-sep", text: `跨域或网络原因无法直接预览（${e.message}），请点击右上角「原链接」查看。` })
      );
    }
  }

  function analyzeConfigStructure(txt) {
    const lines = txt.split(/\r?\n/);
    let section = "";
    let rules = 0, urlRewrites = 0, headerRewrites = 0, bodyRewrites = 0, mapLocals = 0, scripts = 0, panels = 0, ruleSets = 0, args = 0;
    const mitmHosts = new Set();
    const scriptUrls = new Set();

    for (const raw of lines) {
      const t = raw.trim();
      if (!t || t.startsWith("#") || t.startsWith(";") || t.startsWith("//")) continue;
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) {
        section = sm[1].trim().toLowerCase();
        continue;
      }
      if (section === "rule" || section === "filter_local" || section === "filter_remote") {
        rules++;
        if (/^RULE-SET\b/i.test(t) || section === "filter_remote") ruleSets++;
      } else if (section === "url rewrite" || section === "rewrite_local" || section === "rewrite") {
        urlRewrites++;
      } else if (section === "header rewrite") {
        headerRewrites++;
      } else if (section === "body rewrite") {
        bodyRewrites++;
      } else if (section === "map local") {
        mapLocals++;
      } else if (section === "argument") {
        args++;
      } else if (section === "script") {
        scripts++;
        const spm = t.match(/script-path\s*=\s*([^\s,]+)/i);
        if (spm && /^https?:\/\//i.test(spm[1])) scriptUrls.add(spm[1]);
        else {
          const lp = t.match(/script\s*\(\s*["'](https?:\/\/[^"']+)["']/i);
          if (lp) scriptUrls.add(lp[1]);
        }
      } else if (section === "panel") {
        panels++;
      } else if (section === "mitm") {
        const hm = t.match(/^hostname\s*=\s*(.+)$/i);
        if (hm) {
          for (const part of hm[1].split(",")) {
            const h = part.replace(/^%(?:APPEND|INSERT)%\s*/i, "").trim();
            if (h) mitmHosts.add(h);
          }
        }
      }
      if (/^\s*-\s*RULE-SET,/i.test(raw)) { rules++; ruleSets++; }
      else if (/^\s*-\s*(?:DOMAIN|IP-CIDR|GEOIP|GEOSITE|MATCH|PROCESS-NAME),/i.test(raw)) rules++;
      if (/^\s*mitm\s*:/i.test(raw)) section = "yaml-mitm";
      if (section === "yaml-mitm" && /^\s*-\s*["']?([*a-zA-Z0-9.-]+)["']?\s*$/.test(raw)) {
        const m = raw.match(/^\s*-\s*["']?([*a-zA-Z0-9.-]+)["']?\s*$/);
        if (m && m[1].includes(".")) mitmHosts.add(m[1]);
      }
    }

    return {
      lines: lines.length,
      rules,
      urlRewrites,
      headerRewrites,
      bodyRewrites,
      mapLocals,
      scripts,
      panels,
      ruleSets,
      arguments: args,
      zeroJs: scripts === 0 && lines.length > 0 && (rules + urlRewrites + headerRewrites + bodyRewrites + mapLocals > 0),
      mitmHosts: [...mitmHosts],
      scriptUrls: [...scriptUrls]
    };
  }

  function renderDrawerSummary(txt) {
    const box = document.getElementById("drawer-summary");
    if (!box) return;
    const stats = analyzeConfigStructure(txt);
    const pills = [el("span", { class: "tag-pill", text: `${stats.lines} 行` })];
    if (stats.rules) pills.push(el("span", { class: "tag-pill", text: `Rule ${stats.rules}` }));
    if (stats.ruleSets) pills.push(el("span", { class: "tag-pill", text: `RuleSet ${stats.ruleSets}` }));
    if (stats.urlRewrites) pills.push(el("span", { class: "tag-pill", text: `URL Rewrite ${stats.urlRewrites}` }));
    if (stats.bodyRewrites) pills.push(el("span", { class: "tag-pill", text: `Body Rewrite ${stats.bodyRewrites}` }));
    if (stats.mapLocals) pills.push(el("span", { class: "tag-pill", text: `Map Local ${stats.mapLocals}` }));
    if (stats.scripts) pills.push(el("span", { class: "tag-pill tag-pill-self", text: `Script ${stats.scripts}` }));
    if (stats.panels) pills.push(el("span", { class: "tag-pill", text: `Panel ${stats.panels}` }));
    if (stats.zeroJs) pills.push(el("span", { class: "tag-pill tag-pill-green", text: "零 JS 原生" }));

    const nodes = [el("div", { class: "drawer-stat-pills" }, ...pills)];
    if (stats.mitmHosts.length) {
      nodes.push(
        el("details", { class: "mitm-details" },
          el("summary", { text: `检测到 ${stats.mitmHosts.length} 个 MITM 域名（点击展开 / 复制）` }),
          el("div", { style: { marginTop: "6px" } },
            el("button", {
              type: "button", class: "btn btn-sm btn-copy", text: "复制全部 MITM 域名",
              onClick: (e) => copyText(stats.mitmHosts.join(", "), e.currentTarget, "已复制")
            })
          ),
          el("div", { class: "mitm-host-list" },
            ...stats.mitmHosts.map((h) => el("span", { class: "mitm-host-chip", text: h }))
          )
        )
      );
    }
    box.replaceChildren(...nodes);
    box.hidden = false;
  }

  function setDrawerContent(txt) {
    state.drawerText = txt;
    state.drawerLines = txt.split("\n");
    state.drawerHits = [];
    state.drawerHitIdx = 0;
    document.getElementById("drawer-search").value = "";
    document.getElementById("drawer-match-count").textContent = "";
    renderDrawerSummary(txt);
    renderDrawerLines();
  }

  function renderDrawerLines() {
    const body = document.getElementById("drawer-body");
    const lines = state.drawerLines;
    const limit = state.drawerExpanded ? lines.length : Math.min(lines.length, DRAWER_CHUNK);
    const hitSet = new Set(state.drawerHits);
    const curHit = state.drawerHits[state.drawerHitIdx];

    const nodes = [];
    for (let i = 0; i < limit; i++) {
      const cls = i === curHit ? "code-line is-current-hit" : hitSet.has(i) ? "code-line is-hit" : "code-line";
      nodes.push(el("div", { class: cls, id: `dl-${i}` },
        el("span", { class: "code-ln", text: i + 1 }),
        el("span", {}, ...tokenizeLine(lines[i]))
      ));
    }
    if (limit < lines.length) {
      nodes.push(el("div", { class: "diff-sep", style: { textAlign: "center" } },
        el("button", {
          type: "button", class: "btn btn-sm", text: `展开全部剩余 ${lines.length - limit} 行`,
          onClick: () => { state.drawerExpanded = true; renderDrawerLines(); }
        })
      ));
    }
    body.replaceChildren(...nodes);
  }

  function searchInDrawer(q) {
    const needle = String(q || "").toLowerCase();
    if (!needle) {
      state.drawerHits = [];
      state.drawerHitIdx = 0;
      document.getElementById("drawer-match-count").textContent = "";
      renderDrawerLines();
      return;
    }
    const hits = [];
    for (let i = 0; i < state.drawerLines.length; i++) {
      if (state.drawerLines[i].toLowerCase().includes(needle)) hits.push(i);
    }
    state.drawerHits = hits;
    state.drawerHitIdx = 0;
    if (hits.length > 0 && hits[0] >= DRAWER_CHUNK) state.drawerExpanded = true;
    document.getElementById("drawer-match-count").textContent = hits.length ? `1 / ${hits.length}` : "0";
    renderDrawerLines();
    if (hits.length) document.getElementById(`dl-${hits[0]}`)?.scrollIntoView({ block: "center" });
  }

  // ==================== OFFLINE QR MODAL ====================
  function renderQrSvgInto(container, text) {
    if (!container) return;
    if (!text) {
      container.replaceChildren(el("div", { style: { fontSize: "12px", color: "#475569", padding: "12px" }, text: "请输入链接以生成二维码" }));
      return;
    }
    const svg = window.BancroftQR ? window.BancroftQR.makeSvg(text, { quietZone: 4, fg: "#071320", bg: "#ffffff" }) : "";
    if (!svg) {
      container.replaceChildren(el("div", { style: { fontSize: "12px", color: "#b91c1c", padding: "12px" }, text: "链接过长（超过 QR V14 458 字节上限），请改用短链或复制。" }));
      return;
    }
    container.innerHTML = svg;
  }

  function openQrDialog(titleText, schemeUrl, rawUrl) {
    const dlg = document.getElementById("qr-dialog");
    const titleEl = document.getElementById("qr-dialog-title");
    const modeSwitch = document.getElementById("qr-mode-switch");
    const canvasBox = document.getElementById("qr-dialog-canvas");
    const urlEl = document.getElementById("qr-dialog-url");
    const hintEl = document.getElementById("qr-dialog-hint");
    const copyBtn = document.getElementById("qr-dialog-copy");
    const openBtn = document.getElementById("qr-dialog-open");
    if (!dlg || !canvasBox) return;

    titleEl.textContent = `${titleText} · 手机扫码`;
    const hasDistinctScheme = schemeUrl && rawUrl && schemeUrl !== rawUrl;
    const opts = hasDistinctScheme
      ? [{ id: "scheme", label: "一键导入协议", url: schemeUrl }, { id: "raw", label: "原始直链", url: rawUrl }]
      : [{ id: "main", label: "二维码内容", url: schemeUrl || rawUrl }];

    let curId = opts[0].id;
    modeSwitch.hidden = opts.length < 2;
    modeSwitch.replaceChildren(...opts.map((o) =>
      el("button", {
        type: "button",
        "data-qrmode": o.id,
        "aria-pressed": String(o.id === curId),
        text: o.label,
        onClick: () => { curId = o.id; paint(false); }
      })
    ));

    const paint = (instant = false) => {
      const active = opts.find((o) => o.id === curId) || opts[0];
      modeSwitch.querySelectorAll("button[data-qrmode]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.qrmode === curId));
      });
      renderQrSvgInto(canvasBox, active.url);
      urlEl.textContent = active.url;
      hintEl.textContent = active.id === "scheme"
        ? "iPhone 相机扫码可直接唤起客户端导入（纯本地离线生成，零外部 API）。"
        : "扫码后在浏览器中打开或复制至任意客户端（纯本地离线生成）。";
      copyBtn.onclick = (e) => copyText(active.url, e.currentTarget, "已复制");
      openBtn.href = active.url;
      openBtn.hidden = !active.url;
      if (!modeSwitch.hidden) syncSlidingIndicator(modeSwitch, 'button[aria-pressed="true"]', instant);
    };
    paint(true);
    openModal(dlg);
    if (!modeSwitch.hidden) syncSlidingIndicator(modeSwitch, 'button[aria-pressed="true"]', true);
  }

  // ==================== DATA OVERVIEW, SOURCES & UPDATES MODAL ====================
  async function openStatDialog(initialTab = "sources") {
    const dlg = document.getElementById("stat-dialog");
    const titleEl = document.getElementById("stat-dialog-title");
    const body = document.getElementById("stat-dialog-body");
    const footNote = document.getElementById("stat-dialog-foot-note");
    if (!dlg || !body) return;

    state.statTab = ["sources", "updates", "overview"].includes(initialTab) ? initialTab : "sources";
    state.statQuery = "";
    state.statPage = 1;

    const all = await getMergedClientItems(state.client);
    const sameNameMap = getSameNameMap(state.client, all);
    const clientName = CLIENT_MAP[state.client]?.name || state.client;
    titleEl.textContent = `${clientName} · 生态数据与更新动态`;
    if (footNote) footNote.textContent = `索引同步于 ${DATA.catalogManifest?.syncedAt || ""} · 共 ${all.length.toLocaleString()} 项`;

    const tabBar = el("div", { class: "subtab-bar", role: "tablist" },
      ...[
        { id: "sources", label: "上游来源" },
        { id: "updates", label: "更新动态" },
        { id: "overview", label: "分类概览" }
      ].map((t) =>
        el("button", {
          type: "button",
          role: "tab",
          class: "subtab-btn",
          "data-stattab": t.id,
          "aria-selected": String(state.statTab === t.id),
          text: t.label,
          onClick: () => {
            state.statTab = t.id;
            state.statQuery = "";
            state.statPage = 1;
            tabBar.querySelectorAll(".subtab-btn").forEach((b) => {
              b.setAttribute("aria-selected", String(b.dataset.stattab === state.statTab));
            });
            paintPanel();
            syncSlidingIndicator(tabBar, '.subtab-btn[aria-selected="true"]');
          }
        })
      )
    );
    const panelHost = el("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } });
    body.replaceChildren(tabBar, panelHost);

    const makeStatAvatar = (rec) => {
      const owner = rec.isGh ? rec.key.split("/")[0] : "";
      const avatar = owner && /^[A-Za-z0-9-]+$/.test(owner) ? `https://github.com/${owner}.png?size=64` : "";
      if (!avatar) {
        return el("span", { class: "stat-source-avatar res-monogram", style: { background: hashColor(rec.key) }, text: getInitial(rec.key) });
      }
      const img = el("img", { class: "stat-source-avatar", src: avatar, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      img.addEventListener("error", () => {
        img.replaceWith(el("span", { class: "stat-source-avatar res-monogram", style: { background: hashColor(rec.key) }, text: getInitial(rec.key) }));
      });
      return img;
    };

    const paintPanel = () => {
      if (state.statTab === "sources") {
        const repoMap = new Map();
        for (const it of all) {
          if (it.k === "ruleset") continue;
          const rk = getItemRepoKey(it);
          if (!rk) continue;
          if (!repoMap.has(rk)) repoMap.set(rk, { key: rk, count: 0, latest: "", isGh: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(rk) });
          const rec = repoMap.get(rk);
          rec.count++;
          if (it.dt && it.dt > rec.latest) rec.latest = it.dt;
        }
        const sorted = [...repoMap.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
        const countLabel = el("span", { style: { fontSize: "12.5px", color: "var(--ink-2)" } });
        const listHost = el("div", { class: "stat-source-list" });
        const renderList = () => {
          const q = normSearch(state.statQuery);
          const filtered = q ? sorted.filter((r) => normSearch(r.key).includes(q)) : sorted;
          countLabel.textContent = `共 ${filtered.length} / ${sorted.length} 个上游仓库（不含统一规则集）`;
          listHost.replaceChildren(...filtered.map((rec) =>
            el("div", { class: "stat-source-row" },
              el("div", { class: "stat-source-left" },
                makeStatAvatar(rec),
                el("div", { class: "stat-source-meta" },
                  el("strong", { text: rec.key }),
                  el("small", { text: rec.latest ? `最近更新 ${rec.latest}` : "上游收录" })
                )
              ),
              el("span", { class: "stat-source-count", text: `${rec.count} 项` }),
              el("div", { class: "actions" },
                rec.isGh ? el("a", { class: "btn btn-sm btn-ghost", href: `https://github.com/${rec.key}`, target: "_blank", rel: "noopener", text: "GitHub" }) : null,
                el("button", {
                  type: "button", class: "btn btn-sm btn-primary", text: "筛选",
                  onClick: () => {
                    state.repoFilter = rec.key;
                    state.category = "all";
                    state.kind = "all";
                    state.page = 1;
                    closeTopLayer(dlg);
                    syncUrlState();
                    renderExploreAll();
                  }
                })
              )
            )
          ));
        };
        const searchEl = el("input", {
          type: "search",
          class: "search-input-plain search-input-sm",
          value: state.statQuery,
          placeholder: "搜索上游仓库名…",
          "aria-label": "搜索上游仓库",
          onInput: (e) => { state.statQuery = e.target.value; renderList(); }
        });
        renderList();
        panelHost.replaceChildren(el("div", { class: "stat-toolbar" }, countLabel, searchEl), listHost);
      } else if (state.statTab === "updates") {
        const dated = all.filter((it) => it.dt && it.k !== "ruleset").sort((a, b) => b.dt.localeCompare(a.dt));
        const countLabel = el("span", { style: { fontSize: "12.5px", color: "var(--ink-2)" } });
        const timelineHost = el("div", { class: "updates-timeline" });
        const pagerHost = el("div", { class: "updates-pagination" });
        const renderTimeline = () => {
          const q = normSearch(state.statQuery);
          const filtered = q ? dated.filter((it) => normSearch(`${it.n} ${it.d || ""} ${it.a || ""} ${it.repo || ""}`).includes(q)) : dated;
          const perPage = 25;
          const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
          if (state.statPage > totalPages) state.statPage = totalPages;
          const slice = filtered.slice((state.statPage - 1) * perPage, state.statPage * perPage);
          countLabel.textContent = `按日期倒序 · 共 ${filtered.length.toLocaleString()} 条模块/插件记录`;

          const groups = [];
          let cur = null;
          for (const it of slice) {
            if (!cur || cur.date !== it.dt) {
              cur = { date: it.dt, items: [] };
              groups.push(cur);
            }
            cur.items.push(it);
          }

          timelineHost.replaceChildren(...groups.map((grp, gIdx) => {
            const rel = formatRelativeDate(grp.date, DATA.catalogManifest?.syncedAt);
            return el("div", { class: "updates-group" },
              el("div", { class: "updates-group-head" },
                el("span", {}, grp.date, rel ? ` · ${rel}` : "", gIdx === 0 && state.statPage === 1 ? el("span", { class: "tag-pill tag-pill-green", style: { marginLeft: "8px" }, text: "最新" }) : null),
                el("span", { text: `${grp.items.length} 项` })
              ),
              ...grp.items.map((it) => {
                const activeUrl = it.localPath ? repoFileUrl(it.localPath) : rewriteMirrorUrl(it.u);
                return el("button", {
                  type: "button",
                  class: "updates-item",
                  onClick: () => { closeTopLayer(dlg); openSnippetDialog(it, state.client, activeUrl, sameNameMap); }
                },
                  el("div", { class: "updates-item-main" },
                    el("div", { class: "updates-item-title" },
                      el("strong", { text: it.n }),
                      it.v ? el("span", { class: "tag-pill tag-pill-ver", text: `v${it.v}` }) : null,
                      el("span", { class: "tag-pill", text: CAT_LABELS[it.c] || KIND_LABELS[it.k] || "资源" })
                    ),
                    el("p", { text: it.d || getItemRepoKey(it) || "" })
                  ),
                  el("span", { style: { fontSize: "11px", color: "var(--ink-3)", whiteSpace: "nowrap" }, text: getItemRepoKey(it) })
                );
              })
            );
          }));

          pagerHost.replaceChildren(
            el("span", { text: `第 ${state.statPage} / ${totalPages} 页` }),
            el("div", { class: "actions" },
              el("button", { type: "button", class: "btn btn-sm", disabled: state.statPage <= 1, text: "上一页", onClick: () => { state.statPage--; renderTimeline(); } }),
              el("button", { type: "button", class: "btn btn-sm", disabled: state.statPage >= totalPages, text: "下一页", onClick: () => { state.statPage++; renderTimeline(); } })
            )
          );
        };
        const searchEl = el("input", {
          type: "search",
          class: "search-input-plain search-input-sm",
          value: state.statQuery,
          placeholder: "搜索更新动态…",
          "aria-label": "搜索更新动态",
          onInput: (e) => { state.statQuery = e.target.value; state.statPage = 1; renderTimeline(); }
        });
        renderTimeline();
        panelHost.replaceChildren(el("div", { class: "stat-toolbar" }, countLabel, searchEl), timelineHost, pagerHost);
      } else {
        const catCounts = new Map();
        for (const it of all) {
          if (it.c) catCounts.set(it.c, (catCounts.get(it.c) || 0) + 1);
        }
        const sortedCats = [...catCounts.entries()].sort((a, b) => b[1] - a[1]);
        const maxCat = Math.max(1, sortedCats[0]?.[1] || 1);
        const manifest = DATA.catalogManifest?.clients || {};

        panelHost.replaceChildren(
          el("div", {},
            el("strong", { style: { display: "block", fontSize: "13px", marginBottom: "8px", color: "var(--ink)" }, text: `${clientName} 功能分类占比（点击直达筛选）` }),
            el("div", { class: "cat-bars-grid" },
              ...sortedCats.map(([cid, cnt]) =>
                el("button", {
                  type: "button",
                  class: "cat-bar-row",
                  onClick: () => {
                    state.category = cid;
                    state.page = 1;
                    closeTopLayer(dlg);
                    syncUrlState();
                    renderExploreAll();
                  }
                },
                  el("div", { class: "cat-bar-head" },
                    el("strong", { text: CAT_LABELS[cid] || cid }),
                    el("span", { text: `${cnt.toLocaleString()}（${Math.round((cnt / Math.max(1, all.length)) * 100)}%）` })
                  ),
                  el("div", { class: "cat-bar-track" },
                    el("div", { class: "cat-bar-fill", style: { width: `${Math.max(4, Math.round((cnt / maxCat) * 100))}%` } })
                  )
                )
              )
            )
          ),
          el("div", {},
            el("strong", { style: { display: "block", fontSize: "13px", marginBottom: "8px", color: "var(--ink)" }, text: "10 端资源总数总览（点击切换客户端）" }),
            el("div", { class: "cat-bars-grid" },
              ...CLIENTS.map((c) => {
                const info = manifest[c.id];
                const selfCnt = getSelfItemsForClient(c.id).length;
                const total = info ? info.total + selfCnt : selfCnt;
                return el("button", {
                  type: "button",
                  class: "cat-bar-row",
                  onClick: () => { closeTopLayer(dlg); selectClient(c.id); }
                },
                  el("div", { class: "cat-bar-head" },
                    el("strong", { class: "notranslate", translate: "no", text: c.name }),
                    el("span", { text: `${total.toLocaleString()} 项` })
                  ),
                  el("small", { style: { fontSize: "11px", color: "var(--ink-3)" }, text: info ? `扩展 ${info.items + selfCnt} · 规则集 ${info.rulesets}` : c.sub })
                );
              })
            )
          )
        );
      }
    };

    paintPanel();
    openModal(dlg);
    syncSlidingIndicator(tabBar, '.subtab-btn[aria-selected="true"]', true);
  }

  // ==================== FAVORITES BACKUP & CUSTOM SHORTCUTS ====================
  function openFavDialog() {
    const dlg = document.getElementById("fav-dialog");
    const body = document.getElementById("fav-dialog-body");
    if (!dlg || !body) return;

    const renderFavBody = () => {
      const favIds = [...state.favs];
      let favRsCount = 0;
      const favNodes = [];
      for (const fid of favIds) {
        if (fid.startsWith("rs:")) favRsCount++;
        let label = fid;
        let sub = "已收藏";
        if (fid.startsWith("self:")) {
          label = fid.slice(5).split("/").pop();
          sub = "本站自用";
        } else if (fid.startsWith("rs:")) {
          const parts = fid.split(":");
          label = parts[2] || fid;
          sub = `${CLIENT_MAP[parts[1]]?.name || parts[1]} · 规则集`;
        } else if (fid.startsWith("custom:")) {
          const found = state.customItems.find((x) => `custom:${x.id}` === fid);
          label = found ? found.n : fid;
          sub = "本机自建";
        } else {
          const colon1 = fid.indexOf(":");
          const cid = colon1 > 0 ? fid.slice(0, colon1) : "";
          const cached = shardCache.get(cid);
          const found = cached ? cached.find((x) => fid.endsWith(`:${x.u}`)) : null;
          label = found ? found.n : (fid.split("/").pop() || fid);
          sub = `${CLIENT_MAP[cid]?.name || cid || "资源"}${found ? "" : "（未加载分片）"}`;
        }
        favNodes.push(
          el("div", { class: "custom-item-row" },
            el("div", { style: { minWidth: "0", flex: "1" } },
              el("strong", { style: { color: "var(--ink)", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, text: label }),
              el("small", { style: { color: "var(--ink-3)", fontSize: "11px" }, text: sub })
            ),
            el("button", {
              type: "button", class: "btn btn-sm btn-ghost", text: "移除",
              onClick: () => {
                state.favs.delete(fid);
                saveFavs();
                const fc = document.getElementById("explore-fav-count");
                if (fc) fc.textContent = String(state.favs.size);
                renderFavBody();
                if (state.view === "explore") renderExploreGrid();
              }
            })
          )
        );
      }

      const listNodes = state.customItems.length
        ? state.customItems.map((it) =>
            el("div", { class: "custom-item-row" },
              el("div", { style: { minWidth: "0", flex: "1" } },
                el("strong", { style: { color: "var(--ink)" }, text: `${it.n} ` }),
                el("span", { class: "tag-pill tag-pill-custom", text: CLIENT_MAP[it.client]?.name || it.client }),
                el("div", { style: { fontSize: "11px", color: "var(--ink-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: it.u })
              ),
              el("button", {
                type: "button", class: "btn btn-sm btn-ghost", text: "删除",
                onClick: () => {
                  state.customItems = state.customItems.filter((x) => x.id !== it.id);
                  saveCustomItems();
                  renderFavBody();
                  if (state.view === "explore") renderExploreAll();
                }
              })
            )
          )
        : [el("div", { style: { fontSize: "12.5px", color: "var(--ink-3)" }, text: "暂无自建快捷条目。添加后会置顶显示在对应客户端的「资源广场」。" })];

      const nameInput = el("input", { type: "text", class: "text-input", placeholder: "名称（例如：我的机场自用规则）" });
      const clientSel = el("select", { class: "select-input" },
        ...CLIENTS.map((c) => el("option", { value: c.id, text: c.name }))
      );
      clientSel.value = state.client;
      const urlInput = el("input", { type: "url", class: "text-input", placeholder: "https://example.com/my-module.sgmodule" });
      const descInput = el("input", { type: "text", class: "text-input", placeholder: "简短说明（可选）" });

      body.replaceChildren(
        el("div", { class: "snippet-block" },
          el("div", { class: "snippet-block-head" },
            el("span", { text: `备份与迁移（收藏 ${state.favs.size} 项：模块 ${state.favs.size - favRsCount} / 规则集 ${favRsCount} · 自建 ${state.customItems.length} 项）` })
          ),
          el("div", { style: { padding: "12px", display: "flex", gap: "8px", flexWrap: "wrap" } },
            el("button", {
              type: "button", class: "btn btn-sm btn-primary", text: "导出 JSON 备份",
              onClick: () => {
                const payload = { version: 1, exportedAt: new Date().toISOString().slice(0, 10), favs: [...state.favs], customItems: state.customItems };
                downloadBlob("bancroft-proxy-bookmarks.json", JSON.stringify(payload, null, 2));
                showToast("已导出收藏与自建条目备份");
              }
            }),
            el("label", { class: "btn btn-sm file-btn" },
              "导入 JSON 备份",
              el("input", {
                type: "file", accept: ".json", class: "sr-only",
                onChange: (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) {
                    showToast("备份文件超过 2 MiB 限制，已拒绝导入");
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const data = JSON.parse(String(reader.result || "{}"));
                      if (data.version && data.version !== 1) {
                        showToast("不支持此备份版本号");
                        return;
                      }
                      let added = 0, dupes = 0;
                      if (Array.isArray(data.favs)) {
                        if (data.favs.length > 10000) {
                          showToast("收藏条数超过 10,000 上限");
                          return;
                        }
                        data.favs.forEach((id) => {
                          if (typeof id !== "string") return;
                          if (state.favs.has(id)) dupes++;
                          else { state.favs.add(id); added++; }
                        });
                      }
                      if (Array.isArray(data.customItems)) {
                        const seen = new Set(state.customItems.map((x) => `${x.client}|${x.u}`));
                        for (const it of data.customItems) {
                          if (!it || !it.n || !it.u || !CLIENT_MAP[it.client]) continue;
                          if (seen.has(`${it.client}|${it.u}`)) { dupes++; continue; }
                          state.customItems.push({
                            id: it.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                            n: String(it.n).slice(0, 80),
                            client: it.client,
                            u: String(it.u),
                            d: String(it.d || "").slice(0, 160),
                            k: it.k || "module",
                            dt: it.dt || new Date().toISOString().slice(0, 10)
                          });
                          seen.add(`${it.client}|${it.u}`);
                          added++;
                        }
                      }
                      saveFavs();
                      saveCustomItems();
                      const fc = document.getElementById("explore-fav-count");
                      if (fc) fc.textContent = String(state.favs.size);
                      renderFavBody();
                      if (state.view === "explore") renderExploreAll();
                      showToast(added ? `新增 ${added} 项，跳过重复 ${dupes} 项` : `无新增条目（跳过重复 ${dupes} 项）`);
                    } catch {
                      showToast("JSON 格式无效，未能导入");
                    }
                  };
                  reader.readAsText(file, "utf-8");
                  e.target.value = "";
                }
              })
            )
          )
        ),
        favNodes.length
          ? el("details", { class: "mitm-details" },
              el("summary", { text: `管理已收藏清单（${favNodes.length} 项）` }),
              el("div", { class: "fav-resolved-list", style: { marginTop: "8px" } }, ...favNodes)
            )
          : null,
        el("div", { class: "snippet-block" },
          el("div", { class: "snippet-block-head" }, el("span", { text: "添加本机自建快捷条目（仅存浏览器）" })),
          el("div", { style: { padding: "12px", display: "flex", flexDirection: "column", gap: "8px" } },
            nameInput,
            clientSel,
            urlInput,
            descInput,
            el("button", {
              type: "button", class: "btn btn-sm btn-primary", style: { alignSelf: "flex-start" }, text: "添加到本地广场",
              onClick: () => {
                const n = nameInput.value.trim();
                const u = urlInput.value.trim();
                if (!n || !/^https?:\/\//i.test(u)) {
                  showToast("请填写名称与合法的 http(s) 链接");
                  return;
                }
                state.customItems.unshift({
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  n,
                  client: clientSel.value,
                  u,
                  d: descInput.value.trim(),
                  k: /\.(yaml|yml|conf)$/i.test(u) ? "config" : /\.stoverride$/i.test(u) ? "override" : /\.(lpx|plugin)$/i.test(u) ? "plugin" : "module",
                  dt: new Date().toISOString().slice(0, 10)
                });
                saveCustomItems();
                renderFavBody();
                if (state.view === "explore") renderExploreAll();
                showToast("已添加到本机广场");
              }
            })
          )
        ),
        el("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } }, ...listNodes)
      );
    };

    renderFavBody();
    openModal(dlg);
  }

  // ==================== VIEW 4: PRACTICAL TOOLS STUDIO ====================
  const TOOL_ITEMS = [
    { id: "install", title: "安装与扫码", sub: "6 端协议 + 离线二维码", icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" },
    { id: "ruletest", title: "分流测试", sub: "模拟域名/IP 命中规则", icon: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" },
    { id: "icons", title: "图标广场", sub: "自研曜石金 + 4 套热门图标", icon: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6zm4 10 3-3 2 2 4-4 3 3M9 9h.01" },
    { id: "subconv", title: "订阅转换", sub: "本地拼装 Subconverter", icon: "M7 16V4m0 0L3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4" },
    { id: "compare", title: "客户端横评", sub: "10 端特性对比与直达", icon: "M3 3v18h18M7 16v-5M12 16V8M17 16v-3" },
    { id: "collection", title: "合集拼装", sub: "多模块去重合并 .sgmodule/.lpx", icon: "M12 3l9 4.5-9 4.5-9-4.5L12 3zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" }
  ];

  function renderToolsDock() {
    const dock = document.getElementById("tools-dock");
    if (!dock) return;
    dock.replaceChildren(...TOOL_ITEMS.map((t) =>
      el("button", {
        type: "button",
        role: "tab",
        class: "tool-dock-tile",
        "data-tooltab": t.id,
        "aria-selected": String(state.toolTab === t.id),
        tabindex: state.toolTab === t.id ? "0" : "-1",
        onClick: () => switchToolTab(t.id)
      },
        el("span", { class: "tool-dock-icon", "aria-hidden": "true" },
          svgEl("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.9, "stroke-linecap": "round", "stroke-linejoin": "round" },
            svgEl("path", { d: t.icon })
          )
        ),
        el("span", { class: "tool-dock-meta" },
          el("strong", { text: t.title }),
          el("small", { text: t.sub })
        )
      )
    ));
  }

  let toolsInited = false;
  function ensureToolsReady() {
    if (!toolsInited) {
      toolsInited = true;
      renderToolsDock();
      initInstallTool();
      initRuleTester();
      initIconGallery();
      initSubconverter();
      renderCompareTable();
      initCollectionTool();
    }
    switchToolTab(state.toolTab);
  }

  function switchToolTab(tab) {
    const valid = ["install", "ruletest", "icons", "subconv", "compare", "collection"];
    state.toolTab = valid.includes(tab) ? tab : "install";
    document.querySelectorAll("#tools-dock [data-tooltab]").forEach((b) => {
      const act = b.dataset.tooltab === state.toolTab;
      b.setAttribute("aria-selected", String(act));
      b.tabIndex = act ? 0 : -1;
    });
    for (const t of valid) {
      const p = document.getElementById(`tool-panel-${t}`);
      if (p) p.hidden = t !== state.toolTab;
    }
    if (state.toolTab === "ruletest") {
      syncSlidingIndicator(document.querySelector("#tool-panel-ruletest .segmented"), 'button[aria-pressed="true"]', true);
    }
    if (state.toolTab === "icons") {
      syncSlidingIndicator(document.getElementById("icons-bg-switch"), 'button[aria-pressed="true"]', true);
    }
    if (state.toolTab === "collection") {
      syncSlidingIndicator(document.getElementById("col-client-seg"), 'button[aria-pressed="true"]', true);
      renderCollectionTool();
    }
    if (state.view === "tools") syncUrlState();
  }

  // Tool 1: Install Link & QR Generator
  let updateInstallExternal = null;
  let refreshInstallPresets = null;
  let refreshIconsGallery = null;
  function initInstallTool() {
    const urlInput = document.getElementById("install-url-input");
    const nameInput = document.getElementById("install-name-input");
    const typeBadge = document.getElementById("install-type-badge");
    const presets = document.getElementById("install-preset-chips");
    const outList = document.getElementById("install-output-list");
    const qrClientEl = document.getElementById("install-qr-client");
    const qrBox = document.getElementById("install-qr-box");
    const qrUrlEl = document.getElementById("install-qr-url");
    const qrCap = document.getElementById("install-qr-caption");
    const qrDl = document.getElementById("install-qr-download");
    const qrCopy = document.getElementById("install-qr-copy");
    const qrOpen = document.getElementById("install-qr-open");
    if (!urlInput || !outList) return;

    const getSampleItems = () => [
      { label: "Surge 30 合 1 模块", name: "自用去广告", url: repoFileUrl("Surge/Modules/AdBlock-Bundle.sgmodule") },
      { label: "Loon 节点体检", name: "全能节点体检", url: repoFileUrl("Loon/Plugins/NodeAudit.lpx") },
      { label: "Surge 主配置", name: "Surge 6", url: repoFileUrl("Surge/Surge.conf") }
    ];
    const renderPresets = () => {
      const sampleItems = getSampleItems();
      presets.replaceChildren(...sampleItems.map((s) =>
        el("button", {
          type: "button", class: "chip", text: s.label,
          onClick: () => { urlInput.value = s.url; nameInput.value = s.name; updateInstallList(); }
        })
      ));
      return sampleItems;
    };
    const sampleItems = renderPresets();
    refreshInstallPresets = () => {
      renderPresets();
      const cur = urlInput.value.trim();
      if (cur) {
        const nextUrl = state.source === "cdn"
          ? rewriteMirrorUrl(cur)
          : cur.replace(/^https:\/\/fastly\.jsdelivr\.net\/gh\/([^/]+)\/([^@]+)@([^/]+)\/(.+)$/, "https://raw.githubusercontent.com/$1/$2/$3/$4");
        if (nextUrl !== cur) {
          urlInput.value = nextUrl;
          updateInstallList();
        }
      }
    };

    let activeClientId = "surge";
    let activeQrLink = "";

    const showQr = (item) => {
      activeClientId = item ? item.clientId : "surge";
      activeQrLink = item ? item.link : "";
      if (qrClientEl) {
        if (item) {
          qrClientEl.replaceChildren(makeClientEmblem(item.clientId, "dock"), el("span", { text: item.label }));
        } else {
          qrClientEl.replaceChildren(el("span", { text: "等待有效直链" }));
        }
      }
      qrCap.textContent = item ? `手机相机扫码即可直接唤起 ${item.label}（完全本地离线生成）。` : "输入合法的 http(s):// 直链后自动生成二维码。";
      renderQrSvgInto(qrBox, activeQrLink);
      qrUrlEl.textContent = activeQrLink || "请输入有效链接";
      qrCopy.onclick = (e) => activeQrLink && copyText(activeQrLink, e.currentTarget, "已复制");
      qrOpen.href = activeQrLink || "#";
      outList.querySelectorAll(".install-row").forEach((row) => {
        row.classList.toggle("is-active", row.dataset.cid === activeClientId);
      });
    };

    if (qrDl) {
      qrDl.addEventListener("click", () => {
        const svg = qrBox.querySelector("svg");
        if (!svg) return showToast("当前没有可保存的二维码");
        const safe = (nameInput.value.trim() || "proxy-qr").replace(/[^\w\u4e00-\u9fa5-]+/g, "_");
        downloadBlob(`${safe}-${activeClientId}.svg`, svg.outerHTML);
        showToast("已保存离线 SVG 二维码");
      });
    }

    const detectTypeLabel = (raw) => {
      if (/\.sgmodule(\?|$)/i.test(raw)) return "Surge 模块 (.sgmodule)";
      if (/\.(lpx|plugin)(\?|$)/i.test(raw)) return "Loon 插件 (.lpx)";
      if (/\.stoverride(\?|$)/i.test(raw)) return "Stash 覆写 (.stoverride)";
      if (/\.ya?ml(\?|$)/i.test(raw)) return "YAML 配置";
      if (/\.conf(\?|$)/i.test(raw)) return "CONF 主配置";
      if (/\/sub\b|\?token=/i.test(raw)) return "订阅直链";
      return "通用直链";
    };

    const updateInstallList = () => {
      const raw = urlInput.value.trim();
      const name = nameInput.value.trim() || "ProxyResource";
      if (!raw || !/^https?:\/\//i.test(raw)) {
        if (typeBadge) typeBadge.textContent = "等待输入";
        outList.replaceChildren(el("div", { class: "diff-sep", text: "输入合法的 http(s):// 直链后自动生成 6 大客户端安装协议。" }));
        showQr(null);
        return;
      }
      if (typeBadge) typeBadge.textContent = detectTypeLabel(raw);
      const enc = encodeURIComponent(raw);
      const isConfig = /\.(conf|ya?ml)(\?|$)/i.test(raw) || /\/sub\b|\?token=/i.test(raw);
      const links = [
        { clientId: "surge", label: "Surge", link: isConfig ? `surge:///install-config?url=${enc}` : `surge:///install-module?url=${enc}` },
        { clientId: "loon", label: "Loon", link: isConfig ? `loon://import?sub=${enc}` : `loon://import?plugin=${enc}` },
        { clientId: "egern", label: "Egern", link: isConfig ? `egern:/profiles/new?name=${encodeURIComponent(name)}&url=${enc}` : `egern:/modules/new?name=${encodeURIComponent(name)}&url=${enc}` },
        { clientId: "stash", label: "Stash", link: isConfig ? `stash://install-config?url=${enc}` : `stash://install-override?url=${enc}` },
        { clientId: "shadowrocket", label: "Shadowrocket", link: isConfig ? `shadowrocket://config/add/${raw}` : `shadowrocket://install?module=${enc}` },
        { clientId: "clash", label: "Clash for Apple", link: `hako://install-config?rules=original&url=${enc}` }
      ];
      outList.replaceChildren(...links.map((l) =>
        el("div", {
          class: l.clientId === activeClientId ? "install-row is-active" : "install-row",
          "data-cid": l.clientId,
          onClick: (e) => { if (e.target.closest("a, button")) return; showQr(l); }
        },
          el("div", { class: "install-row-left" },
            makeClientEmblem(l.clientId, "dock"),
            el("div", { class: "install-row-info" },
              el("strong", { class: "notranslate", translate: "no", text: l.label }),
              el("code", { title: l.link, text: l.link })
            )
          ),
          el("div", { class: "actions" },
            el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "二维码", onClick: () => showQr(l) }),
            el("button", { type: "button", class: "btn btn-sm btn-copy", text: "复制", onClick: (e) => copyText(l.link, e.currentTarget, "已复制") }),
            el("a", { class: "btn btn-sm btn-primary", href: l.link, text: "唤起" })
          )
        )
      ));
      const picked = links.find((l) => l.clientId === activeClientId) || links[0];
      showQr(picked);
    };

    updateInstallExternal = updateInstallList;
    urlInput.value = sampleItems[0].url;
    nameInput.value = sampleItems[0].name;
    urlInput.addEventListener("input", updateInstallList);
    nameInput.addEventListener("input", updateInstallList);
    updateInstallList();
  }

  // Tool 2: Rule Hit Tester (with real IPv4 CIDR bitwise matching)
  function ipv4ToInt(ip) {
    const parts = ip.split(".");
    if (parts.length !== 4) return null;
    let num = 0;
    for (const p of parts) {
      if (!/^\d+$/.test(p)) return null;
      const n = Number(p);
      if (n < 0 || n > 255) return null;
      num = ((num << 8) | n) >>> 0;
    }
    return num;
  }

  function matchIpv4Cidr(ip, cidr) {
    const [base, bitsStr] = cidr.split("/");
    const bits = Number(bitsStr);
    if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const ipInt = ipv4ToInt(ip);
    const baseInt = ipv4ToInt(base);
    if (ipInt === null || baseInt === null) return false;
    if (bits === 0) return true;
    const mask = (~0 << (32 - bits)) >>> 0;
    return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
  }

  function parseRulesFromText(text) {
    const lines = String(text || "").split(/\r?\n/);
    const rules = [];
    let section = "";
    let inYamlRules = false;
    const rulePrefixRe = /^(DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|DOMAIN-REGEX|HOST|HOST-SUFFIX|HOST-KEYWORD|IP-CIDR|IP-CIDR6|DST-PORT|PROCESS-NAME|GEOIP|GEOSITE|RULE-SET|FINAL|MATCH|AND|OR|NOT),/i;

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const t = raw.trim();
      if (!t || t.startsWith("#") || t.startsWith(";") || t.startsWith("//")) continue;
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) {
        section = sm[1].trim().toLowerCase();
        inYamlRules = false;
        continue;
      }
      if (/^rules\s*:\s*$/i.test(t)) {
        inYamlRules = true;
        section = "";
        continue;
      }
      if (inYamlRules) {
        if (/^[a-z0-9_-]+\s*:/i.test(raw) && !/^\s*-/.test(raw)) {
          inYamlRules = false;
          continue;
        }
        if (t.startsWith("-")) {
          const clean = t.slice(1).trim().replace(/^["']|["']$/g, "");
          rules.push({ line: i + 1, raw: clean });
        }
        continue;
      }
      if (section === "rule" || section === "filter_local") {
        rules.push({ line: i + 1, raw: t });
      } else if (!section && rulePrefixRe.test(t)) {
        rules.push({ line: i + 1, raw: t });
      } else if (!section) {
        // Support Clash / FlClash JS override rule string literals (skip fake-ip-filter real-ip/fake-ip entries)
        const jsMatches = raw.matchAll(/["']((?:DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|DOMAIN-REGEX|IP-CIDR|IP-CIDR6|DST-PORT|PROCESS-NAME|GEOIP|GEOSITE|RULE-SET|MATCH|AND|OR|NOT),[^"']+)["']/gi);
        for (const jm of jsMatches) {
          const ruleStr = jm[1].trim();
          const lastTok = ruleStr.split(",").pop().trim();
          if (/^(?:fake-ip|real-ip)$/i.test(lastTok)) continue;
          rules.push({ line: i + 1, raw: ruleStr });
        }
      }
    }
    return rules;
  }

  function testTargetAgainstRules(targetInput, rules) {
    let host = targetInput.trim().replace(/^https?:\/\//i, "").split("/")[0].trim();
    let port = "";
    if (/^[^:\[\]]+:\d+$/.test(host)) {
      const idx = host.lastIndexOf(":");
      port = host.slice(idx + 1);
      host = host.slice(0, idx);
    }
    const lowerHost = host.toLowerCase();
    const isIp = ipv4ToInt(host) !== null;
    const skippedSets = [];

    for (const r of rules) {
      const parts = r.raw.split(",").map((s) => s.trim());
      const type = (parts[0] || "").toUpperCase();
      if (type === "FINAL" || type === "MATCH") {
        return { matched: r, type, value: "*", policy: parts[1] || "PROXY", scanned: rules.length, skippedSets };
      }
      const val = parts[1] || "";
      const policy = parts[2] || "";
      if (type === "RULE-SET" || type === "GEOSITE" || type === "GEOIP" || type === "AND" || type === "OR" || type === "NOT") {
        skippedSets.push(r);
        continue;
      }
      if ((type === "DOMAIN" || type === "HOST") && lowerHost === val.toLowerCase()) {
        return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
      }
      if ((type === "DOMAIN-SUFFIX" || type === "HOST-SUFFIX") && (lowerHost === val.toLowerCase() || lowerHost.endsWith("." + val.toLowerCase()))) {
        return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
      }
      if ((type === "DOMAIN-KEYWORD" || type === "HOST-KEYWORD") && lowerHost.includes(val.toLowerCase())) {
        return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
      }
      if (type === "DOMAIN-REGEX") {
        try {
          if (new RegExp(val, "i").test(host)) {
            return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
          }
        } catch {}
      }
      if (type === "IP-CIDR" && isIp && matchIpv4Cidr(host, val)) {
        return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
      }
      if (type === "DST-PORT" && port && port === val) {
        return { matched: r, type, value: val, policy, scanned: rules.length, skippedSets };
      }
    }
    return { matched: null, scanned: rules.length, skippedSets };
  }

  function initRuleTester() {
    const modeSelf = document.getElementById("rt-mode-self");
    const modeCustom = document.getElementById("rt-mode-custom");
    const selfWrap = document.getElementById("rt-self-wrap");
    const customWrap = document.getElementById("rt-custom-wrap");
    const sel = document.getElementById("rt-config-select");
    const customTxt = document.getElementById("rt-custom-text");
    const targetInput = document.getElementById("rt-target-input");
    const runBtn = document.getElementById("rt-run-btn");
    const samplesBox = document.getElementById("rt-sample-chips");
    const statusLine = document.getElementById("rt-status-line");
    const resBox = document.getElementById("rt-result");
    if (!sel || !runBtn) return;

    for (const c of DATA.clients || []) {
      sel.appendChild(el("option", { value: c.id, text: `${c.name} — ${c.fileName}` }));
    }
    sel.value = state.rtConfigId;

    const samples = ["api.openai.com", "www.youtube.com", "www.bilibili.com", "www.jd.com", "100.64.0.10", "192.168.1.5", "google.com:443"];
    samplesBox.replaceChildren(...samples.map((s) =>
      el("button", { type: "button", class: "chip", text: s, onClick: () => { targetInput.value = s; runTest(); } })
    ));

    const loadSelfRules = async () => {
      const cfg = DATA.clients.find((c) => c.id === state.rtConfigId);
      if (!cfg) return;
      statusLine.textContent = `正在读取 ${cfg.fileName} 规则…`;
      try {
        state.rtRulesText = await fetchSmartText(cfg.path);
        const parsed = parseRulesFromText(state.rtRulesText);
        statusLine.textContent = `已解析 ${cfg.fileName}：共提取 ${parsed.length} 条本地/内联规则（不含远程 RULE-SET 内容展开）。`;
        runTest();
      } catch (e) {
        statusLine.textContent = `载入失败（${e.message}），可切换至「自定义粘贴」。`;
      }
    };

    const runTest = () => {
      const target = targetInput.value.trim();
      const sourceText = state.rtMode === "self" ? state.rtRulesText : customTxt.value;
      const srcLines = String(sourceText || "").split(/\r?\n/);
      const rules = parseRulesFromText(sourceText);
      if (!target) {
        resBox.replaceChildren(el("div", { class: "diff-sep", text: "请输入要探测的域名或 IP 地址。" }));
        return;
      }
      if (!rules.length) {
        resBox.replaceChildren(el("div", { class: "diff-sep", text: "未检测到可解析的规则，请确认所选配置或粘贴格式。" }));
        return;
      }
      const res = testTargetAgainstRules(target, rules);
      if (res.matched) {
        const pUpper = (res.policy || "").toUpperCase();
        const policyCls = pUpper.startsWith("DIRECT") ? "rt-policy-badge is-direct" : pUpper.startsWith("REJECT") ? "rt-policy-badge is-reject" : "rt-policy-badge";
        const hitLineIdx = res.matched.line - 1;
        const ctxNodes = [];
        for (let i = Math.max(0, hitLineIdx - 1); i <= Math.min(srcLines.length - 1, hitLineIdx + 1); i++) {
          ctxNodes.push(el("div", { class: i === hitLineIdx ? "rt-ctx-line is-hit-line" : "rt-ctx-line" },
            el("span", { class: "code-ln", text: i + 1 }),
            el("span", {}, ...tokenizeLine(srcLines[i]))
          ));
        }
        const skippedEarlier = (res.skippedSets || []).filter((r) => r.line < res.matched.line);
        resBox.replaceChildren(
          el("div", { class: "rt-result-card" },
            el("div", { class: "rt-hit-head" },
              el("div", { class: "rt-verdict-route" },
                el("span", { class: "rt-target-pill", text: target }),
                el("span", { style: { color: "var(--ink-3)" }, text: "→" }),
                el("span", { class: policyCls, text: res.policy })
              ),
              el("span", { class: "tag-pill", text: `第 ${res.matched.line} 行 · ${res.type}` })
            ),
            el("div", { class: "rt-context-code" }, ...ctxNodes),
            skippedEarlier.length
              ? el("details", { class: "rt-skipped-details" },
                  el("summary", { text: `注意：命中前存在 ${skippedEarlier.length} 条外部 RULE-SET / GEO 规则未展开（实际运行可能先命中它们）` }),
                  el("div", { style: { marginTop: "6px", fontFamily: "var(--font-mono)", fontSize: "11.5px", color: "var(--ink-2)" } },
                    ...skippedEarlier.slice(0, 12).map((s) => el("div", { text: `L${s.line}: ${s.raw}` }))
                  )
                )
              : el("div", { style: { fontSize: "12px", color: "var(--ink-3)" }, text: `共扫描 ${res.scanned} 条规则；命中前无未展开的远程 RULE-SET。` })
          )
        );
      } else {
        resBox.replaceChildren(
          el("div", { class: "rt-result-card" },
            el("strong", { text: "未命中显式本地规则（将由客户端默认兜底策略处理）" }),
            el("span", { style: { fontSize: "12.5px", color: "var(--ink-3)" }, text: `共扫描 ${res.scanned} 条规则，含 ${res.skippedSets.length} 条外部 RULE-SET / GEO 规则未展开。` })
          )
        );
      }
    };

    const setMode = (m) => {
      state.rtMode = m;
      modeSelf.setAttribute("aria-pressed", String(m === "self"));
      modeCustom.setAttribute("aria-pressed", String(m === "custom"));
      syncSlidingIndicator(modeSelf.closest(".segmented"), 'button[aria-pressed="true"]');
      selfWrap.hidden = m !== "self";
      customWrap.hidden = m !== "custom";
      if (m === "self") loadSelfRules();
      else {
        statusLine.textContent = "自定义粘贴模式：输入规则后点击「立即探测」。";
        runTest();
      }
    };

    modeSelf.addEventListener("click", () => setMode("self"));
    modeCustom.addEventListener("click", () => setMode("custom"));
    sel.addEventListener("change", () => { state.rtConfigId = sel.value; loadSelfRules(); });
    runBtn.addEventListener("click", runTest);
    targetInput.addEventListener("keydown", (e) => { if (e.key === "Enter") runTest(); });
    loadSelfRules();
  }

  // Tool 3: Icon Pack Gallery
  const ICON_PACKS = [
    {
      id: "bancroft-gold",
      label: "Bancroft 曜石金（115 枚）",
      isBancroftSet: true,
      repo: "Bancroft-Li/bancroft-modules",
      branch: "main",
      dir: "Icons/PNG/",
      jsonUrl: "https://raw.githubusercontent.com/Bancroft-Li/bancroft-modules/main/Icons/BancroftGold-Raw.json",
      cdnJsonUrl: "https://fastly.jsdelivr.net/gh/Bancroft-Li/bancroft-modules@main/Icons/BancroftGold.json"
    },
    {
      id: "qure-color",
      label: "Qure Color",
      repo: "Koolson/Qure",
      branch: "master",
      dir: "IconSet/Color/",
      jsonUrl: "https://raw.githubusercontent.com/Koolson/Qure/master/Other/QureColor.json"
    },
    {
      id: "orz-color",
      label: "Orz-3 Color",
      repo: "Orz-3/mini",
      branch: "master",
      dir: "Color/",
      jsonUrl: "https://raw.githubusercontent.com/Orz-3/mini/master/Color/mini.json"
    },
    {
      id: "orz-alpha",
      label: "Orz-3 Alpha",
      repo: "Orz-3/mini",
      branch: "master",
      dir: "Alpha/",
      jsonUrl: "https://raw.githubusercontent.com/Orz-3/mini/master/Alpha/mini.json"
    },
    {
      id: "hand-painted",
      label: "Semporia 手绘",
      repo: "Semporia/Hand-Painted-icon",
      branch: "master",
      dir: "Rounded_Rectangle/",
      jsonUrl: "https://raw.githubusercontent.com/Semporia/Hand-Painted-icon/master/Universal/Available.json"
    }
  ];

  const BUILTIN_ICON_NAMES = [
    "Proxy", "Direct", "Reject", "Global", "Final", "Auto", "Available", "Speedtest", "Server", "Advertising",
    "AI", "ChatGPT", "Claude", "Gemini", "Copilot", "Perplexity", "Apple", "App_Store", "iCloud", "Apple_TV",
    "YouTube", "Netflix", "Disney+", "Spotify", "TikTok", "bilibili", "Telegram", "Twitter", "Discord", "GitHub",
    "Google", "Microsoft", "Steam", "PayPal", "Amazon", "China", "Hong_Kong", "Taiwan", "Japan", "Singapore",
    "United_States", "United_Kingdom", "Korea", "Germany", "France", "Canada", "Australia", "Netherlands",
    "Russia", "India", "Brazil", "Rocket", "Quantumult_X", "Lab", "Script", "Bypass", "WiFi", "Lock", "Cloud"
  ];

  const ICON_ALIASES = {
    "油管": "youtube", "苹果": "apple", "谷歌": "google", "微软": "microsoft", "香港": "hong_kong",
    "台湾": "taiwan", "日本": "japan", "新加坡": "singapore", "美国": "united_states", "英国": "united_kingdom",
    "韩国": "korea", "广告": "advertising", "代理": "proxy", "直连": "direct", "拒绝": "reject",
    "b站": "bilibili", "哔哩哔哩": "bilibili", "奈飞": "netflix", "电报": "telegram", "推特": "twitter",
    "中国": "china", "测速": "speedtest", "解锁": "lock", "游戏": "steam"
  };

  const ICON_CAT_MAP = {
    all: { label: "全部", names: null },
    proxy: { label: "代理节点", names: ["Proxy", "Direct", "Reject", "Global", "Final", "Auto", "Available", "Speedtest", "Server", "Advertising", "Bypass", "Rocket", "Quantumult_X", "WiFi", "Lock", "Cloud"] },
    ai: { label: "AI 服务", names: ["AI", "ChatGPT", "Claude", "Gemini", "Copilot", "Perplexity", "Bot", "Lab", "Script"] },
    media: { label: "影音社交", names: ["YouTube", "Netflix", "Disney+", "Spotify", "TikTok", "bilibili", "Telegram", "Twitter", "Discord", "Apple_TV"] },
    tech: { label: "平台工具", names: ["Apple", "App_Store", "iCloud", "GitHub", "Google", "Microsoft", "Steam", "PayPal", "Amazon"] },
    region: { label: "地区旗帜", names: ["China", "Hong_Kong", "Taiwan", "Japan", "Singapore", "United_States", "United_Kingdom", "Korea", "Germany", "France", "Canada", "Australia", "Netherlands", "Russia", "India", "Brazil"] }
  };

  function initIconGallery() {
    const packChips = document.getElementById("icons-pack-chips");
    const catChips = document.getElementById("icons-cat-chips");
    const bgSwitch = document.getElementById("icons-bg-switch");
    const searchInput = document.getElementById("icons-search");
    const countEl = document.getElementById("icons-count");
    const grid = document.getElementById("icons-grid");
    const copyJsonBtn = document.getElementById("icons-copy-json");
    const loadFullBtn = document.getElementById("icons-load-full");
    if (!grid || !packChips) return;

    const getPack = () => ICON_PACKS.find((p) => p.id === state.iconPack) || ICON_PACKS[0];

    const renderIcons = () => {
      const pack = getPack();
      packChips.replaceChildren(...ICON_PACKS.map((p) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(p.id === state.iconPack), text: p.label,
          onClick: () => { state.iconPack = p.id; renderIcons(); }
        })
      ));
      const isBancroftSet = Boolean(pack.isBancroftSet);
      const brandCatalog = DATA.bancroftIcons || { categories: [], icons: [] };
      const brandCats = [
        { id: "all", title: "全部" },
        ...(brandCatalog.categories || [])
      ];

      if (catChips) {
        catChips.hidden = false;
        if (isBancroftSet) {
          if (!brandCats.some((c) => c.id === state.iconCat)) state.iconCat = "all";
          catChips.replaceChildren(...brandCats.map((c) =>
            el("button", {
              type: "button", class: "chip", "aria-pressed": String(state.iconCat === c.id), text: c.title,
              onClick: () => { state.iconCat = c.id; renderIcons(); }
            })
          ));
        } else {
          if (!ICON_CAT_MAP[state.iconCat]) state.iconCat = "all";
          catChips.replaceChildren(...Object.entries(ICON_CAT_MAP).map(([cid, meta]) =>
            el("button", {
              type: "button", class: "chip", "aria-pressed": String(state.iconCat === cid), text: meta.label,
              onClick: () => { state.iconCat = cid; renderIcons(); }
            })
          ));
        }
      }
      if (copyJsonBtn) copyJsonBtn.hidden = false;
      if (loadFullBtn) loadFullBtn.hidden = isBancroftSet;
      grid.dataset.bg = state.iconBg;

      if (isBancroftSet) {
        const list = brandCatalog.icons || [];
        const byCat = state.iconCat === "all" ? list : list.filter((it) => it.cat === state.iconCat);
        const rawQ = state.iconSearch.trim().toLowerCase();
        const filtered = rawQ
          ? byCat.filter((it) => `${it.name} ${it.label} ${it.aliases || ""}`.toLowerCase().includes(rawQ))
          : byCat;
        countEl.textContent = `${pack.label} · 显示 ${filtered.length} / ${list.length} 枚（256×256 PNG，点击复制直链）`;
        grid.replaceChildren(...filtered.map((it) => {
          const rawUrl = `https://raw.githubusercontent.com/${pack.repo}/${pack.branch}/${pack.dir}${it.name}.png`;
          const finalUrl = rewriteMirrorUrl(rawUrl);
          return el("button", {
            type: "button",
            class: "icon-tile",
            title: `点击复制 ${it.label}（${it.name}.png）直链`,
            onClick: (e) => {
              const tile = e.currentTarget;
              copyText(finalUrl, null, `已复制 ${it.name}.png`);
              tile.classList.add("is-just-copied");
              clearTimeout(tile._cpT);
              tile._cpT = setTimeout(() => tile.classList.remove("is-just-copied"), 1100);
            }
          },
            el("span", { class: "icon-tile-preview" },
              el("img", {
                src: finalUrl,
                alt: it.label,
                loading: "lazy",
                decoding: "async",
                referrerpolicy: "no-referrer"
              })
            ),
            el("span", { text: it.label })
          );
        }));
        return;
      }

      const baseNames = state.iconFullMap[pack.id] || BUILTIN_ICON_NAMES;
      const catFilter = ICON_CAT_MAP[state.iconCat]?.names;
      const byCat = catFilter ? baseNames.filter((n) => catFilter.some((c) => c.toLowerCase() === n.toLowerCase())) : baseNames;
      const rawQ = state.iconSearch.trim().toLowerCase();
      const aliasQ = ICON_ALIASES[rawQ] || rawQ;
      const filtered = rawQ ? byCat.filter((n) => n.toLowerCase().includes(rawQ) || n.toLowerCase().includes(aliasQ)) : byCat;
      const shown = filtered.slice(0, 180);
      countEl.textContent = `${pack.label} · 显示 ${shown.length} / ${filtered.length} 个图标${state.iconFullMap[pack.id] ? "（完整图库）" : "（内置精选）"}`;
      grid.replaceChildren(...shown.map((name) => {
        const rawUrl = `https://raw.githubusercontent.com/${pack.repo}/${pack.branch}/${pack.dir}${name}.png`;
        const finalUrl = rewriteMirrorUrl(rawUrl);
        return el("button", {
          type: "button",
          class: "icon-tile",
          title: `点击复制 ${name}.png`,
          onClick: (e) => {
            const tile = e.currentTarget;
            copyText(finalUrl, null, `已复制 ${name}.png`);
            tile.classList.add("is-just-copied");
            clearTimeout(tile._cpT);
            tile._cpT = setTimeout(() => tile.classList.remove("is-just-copied"), 1100);
          }
        },
          el("span", { class: "icon-tile-preview" },
            el("img", {
              src: finalUrl,
              alt: name,
              loading: "lazy",
              decoding: "async",
              referrerpolicy: "no-referrer",
              onError: (e) => { e.currentTarget.closest(".icon-tile")?.remove(); }
            })
          ),
          el("span", { text: name })
        );
      }));
    };
    refreshIconsGallery = renderIcons;

    if (bgSwitch) {
      bgSwitch.querySelectorAll("[data-icon-bg]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.iconBg = btn.dataset.iconBg;
          bgSwitch.querySelectorAll("[data-icon-bg]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
          syncSlidingIndicator(bgSwitch, 'button[aria-pressed="true"]');
          grid.dataset.bg = state.iconBg;
        });
      });
    }

    copyJsonBtn.addEventListener("click", (e) => {
      const p = getPack();
      const targetJson = p.cdnJsonUrl && state.source === "cdn" ? p.cdnJsonUrl : rewriteMirrorUrl(p.jsonUrl);
      copyText(targetJson, e.currentTarget, "已复制 JSON");
    });
    loadFullBtn.addEventListener("click", async () => {
      const pack = getPack();
      loadFullBtn.textContent = "加载中…";
      try {
        const r = await fetch(`https://data.jsdelivr.com/v1/package/gh/${pack.repo}@${pack.branch}?structure=flat`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const prefix = "/" + pack.dir;
        const names = (j.files || [])
          .map((f) => f.name || "")
          .filter((n) => n.startsWith(prefix) && /\.png$/i.test(n))
          .map((n) => n.slice(prefix.length, -4))
          .filter((n) => !n.includes("/"));
        if (names.length) {
          state.iconFullMap[pack.id] = names;
          showToast(`已载入 ${pack.label} 共 ${names.length} 个图标`);
        }
      } catch (e) {
        showToast(`拉取完整图库失败：${e.message}`);
      } finally {
        loadFullBtn.textContent = "加载完整图库";
        renderIcons();
      }
    });
    searchInput.addEventListener("input", (e) => { state.iconSearch = e.target.value; renderIcons(); });
    renderIcons();
  }

  // Tool 4: Subconverter URL Builder
  function initSubconverter() {
    const urlsEl = document.getElementById("sc-urls");
    const targetEl = document.getElementById("sc-target");
    const backendPreset = document.getElementById("sc-backend-preset");
    const backendCustomWrap = document.getElementById("sc-backend-custom-wrap");
    const backendCustom = document.getElementById("sc-backend-custom");
    const cfgPreset = document.getElementById("sc-config-preset");
    const cfgCustomWrap = document.getElementById("sc-config-custom-wrap");
    const cfgCustom = document.getElementById("sc-config-custom");
    const incEl = document.getElementById("sc-include");
    const excEl = document.getElementById("sc-exclude");
    const outEl = document.getElementById("sc-output");
    const flagsBox = document.getElementById("sc-flag-pills");
    const fillSampleBtn = document.getElementById("sc-fill-sample");
    const sendInstallBtn = document.getElementById("sc-send-install");
    const copyBtn = document.getElementById("sc-copy-btn");
    const qrBtn = document.getElementById("sc-qr-btn");
    if (!urlsEl || !outEl) return;

    let lastUrl = "";
    const build = () => {
      backendCustomWrap.hidden = backendPreset.value !== "custom";
      cfgCustomWrap.hidden = cfgPreset.value !== "custom";
      const lines = urlsEl.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const flags = [];
      flags.push(el("span", { class: "tag-pill tag-pill-self", text: targetEl.options[targetEl.selectedIndex]?.text || targetEl.value }));
      if (document.getElementById("sc-emoji").checked) flags.push(el("span", { class: "tag-pill", text: "Emoji" }));
      if (document.getElementById("sc-udp").checked) flags.push(el("span", { class: "tag-pill", text: "UDP" }));
      if (document.getElementById("sc-tfo").checked) flags.push(el("span", { class: "tag-pill", text: "TFO" }));
      if (document.getElementById("sc-scv").checked) flags.push(el("span", { class: "tag-pill tag-pill-mitm", text: "跳过证书" }));
      if (document.getElementById("sc-sort").checked) flags.push(el("span", { class: "tag-pill", text: "排序" }));
      if (document.getElementById("sc-expand").checked) flags.push(el("span", { class: "tag-pill", text: "展开规则" }));
      if (flagsBox) flagsBox.replaceChildren(...flags);

      if (!lines.length) {
        lastUrl = "";
        outEl.textContent = "在左侧填入至少一条订阅链接（或点击「填入示例体验」）后自动生成…";
        return;
      }
      const backend = (backendPreset.value === "custom" ? backendCustom.value : backendPreset.value).trim().replace(/\/+$/, "");
      const config = (cfgPreset.value === "custom" ? cfgCustom.value : cfgPreset.value).trim();
      const params = [`target=${targetEl.value}`, `url=${encodeURIComponent(lines.join("|"))}`];
      if (config) params.push(`config=${encodeURIComponent(config)}`);
      if (incEl.value.trim()) params.push(`include=${encodeURIComponent(incEl.value.trim())}`);
      if (excEl.value.trim()) params.push(`exclude=${encodeURIComponent(excEl.value.trim())}`);
      params.push(`emoji=${document.getElementById("sc-emoji").checked}`);
      params.push(`udp=${document.getElementById("sc-udp").checked}`);
      params.push(`tfo=${document.getElementById("sc-tfo").checked}`);
      params.push(`scv=${document.getElementById("sc-scv").checked}`);
      params.push(`sort=${document.getElementById("sc-sort").checked}`);
      params.push(`expand=${document.getElementById("sc-expand").checked}`);
      lastUrl = `${backend || "http://127.0.0.1:25500"}/sub?${params.join("&")}`;
      outEl.textContent = lastUrl;
    };

    for (const id of ["sc-urls", "sc-target", "sc-backend-preset", "sc-backend-custom", "sc-config-preset", "sc-config-custom", "sc-include", "sc-exclude", "sc-emoji", "sc-udp", "sc-tfo", "sc-scv", "sc-sort", "sc-expand"]) {
      const node = document.getElementById(id);
      node?.addEventListener("input", build);
      node?.addEventListener("change", build);
    }
    fillSampleBtn?.addEventListener("click", () => {
      urlsEl.value = "https://example.com/sub/demo-airport";
      build();
      showToast("已填入示例链接，可实时调整右侧输出");
    });
    sendInstallBtn?.addEventListener("click", () => {
      if (!lastUrl) return showToast("请先输入订阅链接");
      const ui = document.getElementById("install-url-input");
      const ni = document.getElementById("install-name-input");
      if (ui) ui.value = lastUrl;
      if (ni) ni.value = "订阅转换";
      switchToolTab("install");
      if (updateInstallExternal) updateInstallExternal();
      showToast("已送至「安装与扫码」并生成 6 端协议");
    });
    copyBtn.addEventListener("click", (e) => lastUrl ? copyText(lastUrl, e.currentTarget, "已复制") : showToast("请先输入订阅链接"));
    qrBtn.addEventListener("click", () => lastUrl ? openQrDialog("订阅转换链接", lastUrl, lastUrl) : showToast("请先输入订阅链接"));
    build();
  }

  // Tool 5: 10-Client Comparison Matrix
  function renderCompareTable() {
    const wrap = document.getElementById("compare-table-wrap");
    const filterBox = document.getElementById("compare-filter-chips");
    if (!wrap) return;
    const rows = [
      { id: "surge", name: "Surge 6", tags: ["apple"], platform: "iOS / macOS / tvOS", format: "CONF + .sgmodule", bin: "文本规则集", hasBin: false, script: "强（JS + Panel + HTTP-API）", ts: "内置", license: "买断/订阅", oss: false, fit: "深度玩家与 Mac/iOS 旗舰体验" },
      { id: "loon", name: "Loon 3.5+", tags: ["apple"], platform: "iOS / iPadOS / tvOS", format: "CONF + .lpx/.plugin", bin: "远程规则集", hasBin: false, script: "强（可视化插件开关）", ts: "WireGuard", license: "买断", oss: false, fit: "iOS 性价比首选，去广告插件丰富" },
      { id: "egern", name: "Egern 2.22+", tags: ["apple"], platform: "iOS / macOS / tvOS", format: "YAML + 模块/小组件", bin: "规则集", hasBin: false, script: "强（含桌面小组件）", ts: "内置", license: "买断/订阅", oss: false, fit: "喜爱现代 UI 与桌面小组件的 Apple 用户" },
      { id: "stash", name: "Stash 5.1+", tags: ["apple", "binary"], platform: "iOS / macOS / tvOS", format: "YAML + .stoverride", bin: ".mrs", hasBin: true, script: "强（JS + 覆写参数）", ts: "支持", license: "买断", oss: false, fit: "Clash 生态迁移至 Apple 的最佳桥梁" },
      { id: "qx", name: "Quantumult X", tags: ["apple"], platform: "iOS / iPadOS", format: "CONF + Rewrite", bin: "文本规则集", hasBin: false, script: "强（经典重写生态）", ts: "1.10 TF 内测", license: "买断", oss: false, fit: "老牌重写与去广告脚本生态用户" },
      { id: "shadowrocket", name: "Shadowrocket", tags: ["apple"], platform: "iOS / iPadOS / tvOS", format: "CONF + .sgmodule", bin: "文本规则集", hasBin: false, script: "中（模块与重写）", ts: "内置", license: "低价买断", oss: false, fit: "轻量化全能入门与多协议兼容" },
      { id: "clash", name: "Clash for Apple", tags: ["apple", "oss", "binary"], platform: "iOS / iPadOS / Mac / tvOS", format: "YAML + JS + 模块", bin: ".mrs", hasBin: true, script: "强（mihomo + 模块）", ts: "支持", license: "开源免费", oss: true, fit: "clash.md 官方原生开源 Apple 体验" },
      { id: "flclash", name: "FlClash", tags: ["desktop", "oss", "binary"], platform: "Win / macOS / Linux / Android", format: "YAML + QuickJS 覆写", bin: ".mrs", hasBin: true, script: "中（JS 覆写）", ts: "TUN 排除", license: "开源免费", oss: true, fit: "Windows 11 与 Android 现代跨平台" },
      { id: "singbox", name: "sing-box", tags: ["desktop", "oss", "binary"], platform: "全平台通用内核", format: "JSON + .srs", bin: ".srs", hasBin: true, script: "轻量原生路由", ts: "原生", license: "开源免费", oss: true, fit: "追求极致性能、新协议与跨端统一" },
      { id: "openclash", name: "OpenClash", tags: ["desktop", "oss", "binary"], platform: "OpenWrt 软路由", format: "YAML + mihomo", bin: ".mrs", hasBin: true, script: "中（模板/覆写）", ts: "路由旁路", license: "开源免费", oss: true, fit: "家庭局域网透明代理与多设备分流" }
    ];

    const filters = [
      { id: "all", label: "全部 10 端" },
      { id: "apple", label: "Apple 生态" },
      { id: "oss", label: "开源免费" },
      { id: "binary", label: "支持 .mrs / .srs" },
      { id: "desktop", label: "桌面与路由" }
    ];

    if (filterBox) {
      filterBox.replaceChildren(...filters.map((f) =>
        el("button", {
          type: "button", class: "chip", "aria-pressed": String(state.compareFilter === f.id), text: f.label,
          onClick: () => { state.compareFilter = f.id; renderCompareTable(); }
        })
      ));
    }

    const filtered = state.compareFilter === "all" ? rows : rows.filter((r) => r.tags.includes(state.compareFilter));
    const table = el("table", { class: "compare-table" },
      el("thead", {},
        el("tr", {},
          ...["客户端", "支持平台", "配置与扩展格式", "规则集格式", "脚本 / MITM", "Tailscale", "授权", "适合人群", "操作"].map((h) => el("th", { text: h }))
        )
      ),
      el("tbody", {},
        ...filtered.map((r) =>
          el("tr", {},
            el("td", {},
              el("button", {
                type: "button",
                class: "compare-client-link",
                style: { border: "0", background: "transparent", padding: "0" },
                onClick: () => { switchView("explore"); selectClient(r.id); }
              },
                el("img", { src: `assets/clients/${r.id}.png`, alt: "", width: 24, height: 24 }),
                el("span", { class: "notranslate", translate: "no", text: r.name })
              )
            ),
            el("td", { text: r.platform }),
            el("td", { text: r.format }),
            el("td", {}, el("span", { class: r.hasBin ? "cmp-pill is-bin" : "cmp-pill", text: r.bin })),
            el("td", { text: r.script }),
            el("td", { text: r.ts }),
            el("td", {}, el("span", { class: r.oss ? "cmp-pill is-open" : "cmp-pill is-paid", text: r.license })),
            el("td", { text: r.fit }),
            el("td", {}, el("button", {
              type: "button", class: "btn btn-sm btn-ghost", text: "逛广场",
              onClick: () => { switchView("explore"); selectClient(r.id); }
            }))
          )
        )
      )
    );
    wrap.replaceChildren(table);
  }

  // Tool 6: Multi-Module Collection Merger
  const SECTION_ORDER = [
    "General", "Argument", "Panel", "Rule", "URL Rewrite", "Rewrite",
    "Header Rewrite", "Body Rewrite", "Map Local", "Host", "Script", "MITM"
  ];
  const SECTION_ORDER_MAP = new Map(SECTION_ORDER.map((s, i) => [s.toLowerCase(), i]));

  function mergeIniModules(sources, opts = {}) {
    const sectionLines = new Map();
    const sectionSeen = new Map();
    const sectionCanonName = new Map();
    const mitmHosts = new Set();
    let dedupedCount = 0;

    for (const src of sources) {
      const text = String(src.text || "");
      if (/^\s*<(!doctype|html)/i.test(text)) {
        throw new Error(`${src.name || src.url} 的模块文件缺失（返回了 HTML 页面）`);
      }
      const lines = text.replace(/\r\n/g, "\n").split("\n");
      let curKey = null;
      const insertedHeaderFor = new Set();

      for (const raw of lines) {
        const line = raw.replace(/\s+$/, "");
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#!") || trimmed.startsWith("#") || trimmed.startsWith(";")) continue;

        const secMatch = trimmed.match(/^\s*\[([^\]]+)\]\s*$/);
        if (secMatch) {
          const canon = secMatch[1].trim();
          const low = canon.toLowerCase();
          curKey = low;
          if (!sectionCanonName.has(low)) {
            const preferred = SECTION_ORDER.find((s) => s.toLowerCase() === low) || canon;
            sectionCanonName.set(low, preferred);
          }
          if (low !== "mitm" && !sectionLines.has(low)) {
            sectionLines.set(low, []);
            sectionSeen.set(low, new Set());
          }
          continue;
        }
        if (!curKey) continue;

        if (curKey === "mitm") {
          const eq = trimmed.indexOf("=");
          if (eq >= 0 && trimmed.slice(0, eq).trim().toLowerCase() === "hostname") {
            const val = trimmed.slice(eq + 1).replace(/%(?:APPEND|INSERT)%/gi, "");
            for (const part of val.split(",")) {
              const h = part.trim();
              if (h) mitmHosts.add(h);
            }
          }
          continue;
        }

        const kvSections = new Set(["general", "argument", "panel", "host", "script"]);
        const eq = trimmed.indexOf("=");
        const dedupeKey = kvSections.has(curKey) && eq > 0 ? trimmed.slice(0, eq).trim().toLowerCase() : trimmed;
        const seen = sectionSeen.get(curKey);
        if (seen.has(dedupeKey)) {
          dedupedCount++;
          continue;
        }
        seen.add(dedupeKey);
        const arr = sectionLines.get(curKey);
        if (!insertedHeaderFor.has(curKey)) {
          insertedHeaderFor.add(curKey);
          arr.push(`# ── ${src.name || "模块"} ──`);
        }
        arr.push(line);
      }
    }

    const orderedKeys = [...sectionLines.keys()].filter((k) => (sectionLines.get(k) || []).length > 0).sort((a, b) => {
      const ia = SECTION_ORDER_MAP.has(a) ? SECTION_ORDER_MAP.get(a) : 99;
      const ib = SECTION_ORDER_MAP.has(b) ? SECTION_ORDER_MAP.get(b) : 99;
      return ia - ib || a.localeCompare(b);
    });

    const today = new Date().toISOString().slice(0, 10);
    const defaultName = `Bancroft 合集（${sources.length} 项）`;
    const defaultDesc = `由 Bancroft_Li 纯本地拼装，包含 ${sources.length} 个模块：${sources.map((s) => s.name).join("、").slice(0, 180)}`;
    const out = [
      `#!name=${(opts.name || "").trim() || defaultName}`,
      `#!desc=${(opts.desc || "").trim() || defaultDesc}`,
      `#!author=Bancroft_Li 合集拼装`,
      `#!date=${today}`,
      ""
    ];

    const sectionNames = [];
    for (const k of orderedKeys) {
      const canon = sectionCanonName.get(k) || k;
      sectionNames.push(canon);
      out.push(`[${canon}]`);
      out.push(...sectionLines.get(k));
      out.push("");
    }

    if (mitmHosts.size > 0) {
      sectionNames.push("MITM");
      const sortedHosts = [...mitmHosts].sort((a, b) => a.localeCompare(b));
      out.push("[MITM]");
      const mitmPrefix = opts.client === "loon" ? "" : "%APPEND% ";
      out.push(`hostname = ${mitmPrefix}${sortedHosts.join(", ")}`);
      out.push("");
    }

    const text = out.join("\n");
    return {
      text,
      moduleCount: sources.length,
      sections: sectionNames,
      mitmCount: mitmHosts.size,
      dedupedCount,
      lineCount: text.split("\n").length
    };
  }

  let colInited = false;
  function initCollectionTool() {
    if (colInited) return;
    colInited = true;

    const seg = document.getElementById("col-client-seg");
    const clearBtn = document.getElementById("col-clear-btn");
    const customUrl = document.getElementById("col-custom-url");
    const customAdd = document.getElementById("col-custom-add");
    const searchInput = document.getElementById("col-search-input");
    const mergeBtn = document.getElementById("col-merge-btn");
    const shareBtn = document.getElementById("col-share-btn");
    const copyBtn = document.getElementById("col-copy-btn");
    const dlBtn = document.getElementById("col-download-btn");

    seg?.querySelectorAll("[data-col-client]").forEach((b) => {
      b.addEventListener("click", () => {
        state.bundleClient = b.dataset.colClient;
        state.colMergedText = "";
        state.colMergedStats = null;
        state.colMergeWarnings = [];
        renderCollectionTool();
        syncSlidingIndicator(seg, 'button[aria-pressed="true"]');
      });
    });

    clearBtn?.addEventListener("click", () => {
      const list = getBundleList(state.bundleClient);
      list.length = 0;
      state.colMergedText = "";
      state.colMergedStats = null;
      state.colMergeWarnings = [];
      saveBundleQueue();
      renderBundleTray();
      renderCollectionTool();
      if (state.view === "explore") renderExploreGrid();
      showToast("已清空当前端合集清单");
    });

    const addCustom = () => {
      const raw = (customUrl?.value || "").trim();
      if (!/^https?:\/\//i.test(raw)) {
        showToast("请输入合法的 http(s):// 模块直链");
        return;
      }
      const list = getBundleList(state.bundleClient);
      if (list.some((x) => x.u === raw)) {
        showToast("该直链已在当前合集中");
        return;
      }
      const guessed = (raw.split("/").pop() || "自定义模块").split("?")[0];
      list.push({ id: raw, n: guessed, u: raw, a: "自定义", s: "手动添加", localPath: "" });
      saveBundleQueue();
      if (customUrl) customUrl.value = "";
      renderBundleTray();
      renderCollectionTool();
      showToast(`已添加：${guessed}`);
    };
    customAdd?.addEventListener("click", addCustom);
    customUrl?.addEventListener("keydown", (e) => { if (e.key === "Enter") addCustom(); });

    let csTimer;
    searchInput?.addEventListener("input", (e) => {
      state.colSearch = e.target.value;
      clearTimeout(csTimer);
      csTimer = setTimeout(() => renderCollectionPicker(), 90);
    });

    mergeBtn?.addEventListener("click", async () => {
      const list = getBundleList(state.bundleClient);
      if (!list.length) {
        showToast("请先至少选择 1 个模块或插件");
        return;
      }
      const origText = mergeBtn.textContent;
      mergeBtn.disabled = true;
      mergeBtn.textContent = "拉取合并中…";
      const warnings = [];
      const fetched = [];
      try {
        await Promise.all(list.map(async (entry) => {
          const activeUrl = entry.localPath ? repoFileUrl(entry.localPath) : rewriteMirrorUrl(entry.u);
          try {
            const text = await loadItemRawText(entry, activeUrl);
            fetched.push({ name: entry.n, url: activeUrl, text });
          } catch (err) {
            warnings.push(`${entry.n}：${err.message || "拉取失败"}`);
          }
        }));
        if (!fetched.length) {
          state.colMergedText = "";
          state.colMergedStats = null;
          state.colMergeWarnings = warnings.length ? warnings : ["全部模块拉取失败，请检查网络或跨域限制。"];
          showToast("合并失败：未能读取任何模块正文");
        } else {
          // Keep original selected order
          const orderMap = new Map(list.map((x, idx) => [x.localPath ? repoFileUrl(x.localPath) : rewriteMirrorUrl(x.u), idx]));
          fetched.sort((a, b) => (orderMap.get(a.url) ?? 999) - (orderMap.get(b.url) ?? 999));
          const merged = mergeIniModules(fetched, {
            client: state.bundleClient,
            name: document.getElementById("col-name-input")?.value || "",
            desc: document.getElementById("col-desc-input")?.value || ""
          });
          state.colMergedText = merged.text;
          state.colMergedStats = merged;
          state.colMergeWarnings = warnings;
          showToast(`合并完成：${merged.moduleCount} 模块 · ${merged.sections.length} 段落${merged.mitmCount ? ` · ${merged.mitmCount} MITM` : ""}`);
        }
      } catch (err) {
        state.colMergeWarnings = [err.message || "合并出错"];
        showToast("合并出错");
      } finally {
        mergeBtn.disabled = false;
        mergeBtn.textContent = origText;
        renderCollectionOutput();
      }
    });

    shareBtn?.addEventListener("click", (e) => {
      const list = getBundleList(state.bundleClient);
      if (!list.length) {
        showToast("请先至少选择 1 个模块再分享");
        return;
      }
      try {
        const u = new URL(location.href);
        u.search = "";
        u.searchParams.set("bc", state.bundleClient);
        u.searchParams.set("bm", list.map((x) => x.u).join("|"));
        u.hash = "collection";
        copyText(u.toString(), e.currentTarget, "已复制选单分享链接");
      } catch {
        showToast("生成分享链接失败");
      }
    });

    copyBtn?.addEventListener("click", (e) => {
      if (!state.colMergedText) {
        showToast("请先点击「生成合并文件」");
        return;
      }
      copyText(state.colMergedText, e.currentTarget, "已复制合集全文");
    });

    dlBtn?.addEventListener("click", () => {
      if (!state.colMergedText) {
        showToast("请先点击「生成合并文件」");
        return;
      }
      const ext = state.bundleClient === "loon" ? "lpx" : "sgmodule";
      downloadBlob(`bancroft-collection.${ext}`, state.colMergedText);
      showToast(`已下载 bancroft-collection.${ext}`);
    });
  }

  let colPickerToken = 0;
  async function renderCollectionPicker() {
    const picker = document.getElementById("col-picker-list");
    if (!picker) return;
    const token = ++colPickerToken;
    if (!shardCache.has(state.bundleClient)) {
      picker.replaceChildren(el("div", { class: "diff-sep", text: `正在加载 ${CLIENT_MAP[state.bundleClient]?.name || state.bundleClient} 模块目录…` }));
    }
    try {
      const all = await getMergedClientItems(state.bundleClient);
      if (token !== colPickerToken) return;
      const q = normSearch(state.colSearch);
      const list = getBundleList(state.bundleClient);
      const selectedSet = new Set(list.map((x) => x.u));
      const pool = all.filter((it) => {
        if (!isBundleableItem(it, state.bundleClient)) return false;
        if (!q) return true;
        return normSearch(`${it.n} ${it.d || ""} ${it.a || ""} ${it.s || ""} ${it.repo || ""}`).includes(q);
      }).sort((a, b) => ((b.self ? 2 : 0) + (b.s?.includes("官方") ? 1 : 0)) - ((a.self ? 2 : 0) + (a.s?.includes("官方") ? 1 : 0)) || (b.dt || "").localeCompare(a.dt || ""));

      const shown = pool.slice(0, 50);
      if (!shown.length) {
        picker.replaceChildren(el("div", { class: "diff-sep", text: "没有匹配的可合并模块，可试试换个关键词或直接粘贴 Raw 直链。" }));
        return;
      }
      picker.replaceChildren(...shown.map((it) => {
        const bUrl = it.localPath ? repoRawUrl(it.localPath) : it.u;
        const active = selectedSet.has(bUrl);
        return el("button", {
          type: "button",
          class: "col-picker-row",
          "aria-pressed": String(active),
          onClick: () => {
            toggleBundleItem(state.bundleClient, it, true);
            renderCollectionTool();
            if (state.view === "explore") renderExploreGrid();
          }
        },
          el("div", { class: "col-picker-meta" },
            el("strong", { text: it.n }),
            el("small", { text: [it.self ? "本站自用" : "", getItemRepoKey(it) || it.a || "", it.dt || ""].filter(Boolean).join(" · ") })
          ),
          el("span", { class: "col-picker-mark", "aria-hidden": "true", text: active ? "✓" : "+" })
        );
      }));
    } catch (err) {
      if (token !== colPickerToken) return;
      picker.replaceChildren(el("div", { class: "diff-sep", text: `目录加载失败：${err.message}` }));
    }
  }

  function renderCollectionOutput() {
    const pills = document.getElementById("col-stats-pills");
    const warns = document.getElementById("col-warnings");
    const preview = document.getElementById("col-output-preview");
    const dlBtn = document.getElementById("col-download-btn");
    const ext = state.bundleClient === "loon" ? ".lpx" : ".sgmodule";
    if (dlBtn) dlBtn.textContent = `下载 ${ext}`;

    if (warns) {
      if (state.colMergeWarnings.length) {
        warns.hidden = false;
        warns.textContent = `部分条目跳过：${state.colMergeWarnings.join("；")}`;
      } else {
        warns.hidden = true;
        warns.textContent = "";
      }
    }

    if (pills) {
      if (state.colMergedStats) {
        const st = state.colMergedStats;
        pills.replaceChildren(
          el("span", { class: "tag-pill tag-pill-green", text: `${st.moduleCount} 模块` }),
          el("span", { class: "tag-pill", text: `${st.sections.length} 段落` }),
          el("span", { class: "tag-pill tag-pill-mitm", text: `${st.mitmCount} MITM` }),
          el("span", { class: "tag-pill", text: `去重 ${st.dedupedCount} 条` }),
          el("span", { class: "tag-pill", text: `${st.lineCount} 行` })
        );
      } else {
        pills.replaceChildren(el("span", { class: "tag-pill", text: "等待生成" }));
      }
    }

    if (preview) {
      if (!state.colMergedText) {
        preview.replaceChildren(
          el("div", { class: "diff-sep", text: "在左侧选择至少 1 个模块（也可从「资源广场」卡片点击 + 快捷加入），然后点击「生成合并文件」。所有拉取与段落去重均在浏览器本地完成。" })
        );
      } else {
        const lines = state.colMergedText.split("\n");
        const nodes = lines.slice(0, 600).map((line, i) =>
          el("div", { class: "code-line" },
            el("span", { class: "code-ln", text: i + 1 }),
            el("span", {}, ...tokenizeLine(line))
          )
        );
        if (lines.length > 600) {
          nodes.push(el("div", { class: "diff-sep", text: `预览已截断至前 600 行（共 ${lines.length} 行），复制或下载可获取完整内容。` }));
        }
        preview.replaceChildren(...nodes);
      }
    }
  }

  function renderCollectionTool() {
    document.querySelectorAll("#col-client-seg [data-col-client]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.colClient === state.bundleClient));
    });
    const list = getBundleList(state.bundleClient);
    const titleEl = document.getElementById("col-selected-title");
    const box = document.getElementById("col-selected-box");
    if (titleEl) titleEl.textContent = `已选 ${list.length} 个模块（${CLIENT_MAP[state.bundleClient]?.name || state.bundleClient}）`;
    if (box) {
      if (!list.length) {
        box.replaceChildren(el("div", { style: { fontSize: "12px", color: "var(--ink-3)", padding: "8px 2px" }, text: "尚未选择任何模块，可在下方列表点击 + 添加或粘贴直链。" }));
      } else {
        box.replaceChildren(...list.map((entry, idx) =>
          el("div", { class: "col-selected-pill" },
            el("div", { style: { minWidth: "0", flex: "1", display: "flex", flexDirection: "column" } },
              el("strong", { text: entry.n }),
              el("small", { text: entry.s || entry.a || entry.u })
            ),
            el("button", {
              type: "button",
              class: "btn btn-sm btn-ghost",
              "aria-label": `移除 ${entry.n}`,
              text: "移除",
              onClick: () => {
                list.splice(idx, 1);
                saveBundleQueue();
                renderBundleTray();
                renderCollectionTool();
                if (state.view === "explore") renderExploreGrid();
              }
            })
          )
        ));
      }
    }
    renderCollectionPicker();
    renderCollectionOutput();
  }
  function openCmdPalette() {
    const dlg = document.getElementById("cmd-dialog");
    const input = document.getElementById("cmd-input");
    input.value = "";
    state.cmdActiveIdx = 0;
    renderCmdResults("");
    openModal(dlg);
    input.focus();
  }

  function renderCmdResults(query) {
    const q = normSearch(query);
    const items = [];

    // 1. Phone Apps (for quick jump to app zones)
    if (q) {
      for (const app of PHONE_APPS) {
        if (normSearch(app.name).includes(q) || normSearch(app.id).includes(q)) {
          items.push({
            title: `进入「${app.name}」手机应用专区`,
            sub: `在 ${CLIENT_MAP[state.client]?.name} 资源广场筛选专属模块、插件与规则`,
            tag: "应用专区",
            run: () => { switchView("explore"); state.appFilter = app.id; state.page = 1; syncUrlState(); ensureExploreLoaded(); }
          });
        }
      }
    }

    // 2. Workspaces & 10 clients
    for (const c of CLIENTS) {
      items.push({
        title: `切换到 ${c.name}`,
        sub: `${c.sub} · 资源广场`,
        tag: "客户端",
        run: () => { switchView("explore"); selectClient(c.id); }
      });
    }
    items.push(
      { title: "自用 8 端审计配置", sub: "8 份配置 / Surge 30 合 1 / Loon 26 插件", tag: "工作区", run: () => switchView("self") },
      { title: "纯本地配置工坊", sub: "零上传生成自定义配置与 Diff 预览", tag: "工作区", run: () => switchView("builder") },
      { title: "实用工具 · 一键安装与扫码", sub: "生成 6 大客户端安装协议 + 离线二维码", tag: "工具", run: () => { state.toolTab = "install"; switchView("tools"); } },
      { title: "实用工具 · 分流命中测试", sub: "本机模拟匹配域名 / IP-CIDR 与策略组", tag: "工具", run: () => { state.toolTab = "ruletest"; switchView("tools"); } },
      { title: "实用工具 · 图标广场", sub: "Qure / Orz-3 / Semporia 一键复制直链与 JSON", tag: "工具", run: () => { state.toolTab = "icons"; switchView("tools"); } },
      { title: "实用工具 · 订阅转换器", sub: "纯本地拼装 Subconverter 链接与扫码", tag: "工具", run: () => { state.toolTab = "subconv"; switchView("tools"); } },
      { title: "实用工具 · 10 端特性横评", sub: "对比平台、规则格式、二进制集与授权", tag: "工具", run: () => { state.toolTab = "compare"; switchView("tools"); } },
      { title: "实用工具 · 多模块合集拼装", sub: "本地去重合并多个 .sgmodule / .lpx 与 [MITM]", tag: "工具", run: () => { state.bundleClient = ["surge", "loon", "shadowrocket"].includes(state.client) ? state.client : state.bundleClient; state.toolTab = "collection"; switchView("tools"); } },
      { title: "生态数据 · 上游来源仓库", sub: "查看当前客户端全部上游仓库与条数并一键筛选", tag: "数据", run: () => { switchView("explore"); openStatDialog("sources"); } },
      { title: "生态数据 · 更新动态时间线", sub: "按日期倒序浏览模块与插件最新更新记录", tag: "数据", run: () => { switchView("explore"); openStatDialog("updates"); } },
      { title: "收藏备份与自建快捷条目", sub: "导出 / 导入 JSON 备份或添加私有直链", tag: "收藏", run: () => openFavDialog() },
      { title: "全网导航与社区", sub: "墨鱼 / YFamily / ShadowStore / Rule-Hub / Lanxu / Surge Hub / clash.md", tag: "工作区", run: () => switchView("hubs") }
    );

    // 2. Ecosystem hubs & TG communities
    for (const e of DATA.ecosystem?.items || []) {
      items.push({
        title: e.name,
        sub: e.summary,
        tag: e.category === "hubs" ? "聚合站" : "导航",
        run: () => {
          const url = e.homepage || (e.repo ? `https://github.com/${e.repo}` : e.telegram);
          if (url) window.open(url, "_blank", "noopener");
        }
      });
    }

    // 3. Self-hosted & loaded client shard quick search
    const selfList = getSelfItemsForClient(state.client);
    const shard = shardCache.get(state.client) || [];
    if (q) {
      let matched = 0;
      for (const it of [...selfList, ...shard]) {
        if (matched >= 16) break;
        if (normSearch(`${it.n} ${it.d || ""} ${it.a || ""}`).includes(q)) {
          matched++;
          const activeUrl = it.localPath ? repoFileUrl(it.localPath) : rewriteMirrorUrl(it.u);
          items.push({
            title: it.n,
            sub: `${CLIENT_MAP[state.client].name} · ${it.s || ""}`,
            tag: it.self ? "本站自用" : (KIND_LABELS[it.k] || "资源"),
            run: () => openSnippetDialog(it, state.client, activeUrl)
          });
        }
      }
    }

    const filtered = q ? items.filter((x) => normSearch(`${x.title} ${x.sub} ${x.tag}`).includes(q)) : items.slice(0, 14);
    state.cmdActions = filtered.slice(0, 30);
    if (state.cmdActiveIdx >= state.cmdActions.length) state.cmdActiveIdx = 0;

    const box = document.getElementById("cmd-results");
    if (!state.cmdActions.length) {
      box.replaceChildren(el("div", { class: "diff-sep", text: "无匹配结果" }));
      return;
    }
    box.replaceChildren(...state.cmdActions.map((act, idx) =>
      el("button", {
        type: "button",
        role: "option",
        class: idx === state.cmdActiveIdx ? "cmd-item is-active" : "cmd-item",
        onClick: () => { closeTopLayer(document.getElementById("cmd-dialog")); act.run(); }
      },
        el("span", { class: "cmd-item-left" },
          el("strong", { text: act.title }),
          el("small", { text: act.sub })
        ),
        el("span", { class: "cmd-item-tag", text: act.tag })
      )
    ));
  }

  // ==================== INIT & BINDINGS ====================
  function init() {
    const isMac = /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
    const kbd = document.getElementById("cmd-kbd");
    if (kbd) kbd.textContent = isMac ? "⌘K" : "Ctrl K";

    document.querySelectorAll("[data-source-btn]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.sourceBtn === state.source));
      b.addEventListener("click", () => setSource(b.dataset.sourceBtn));
    });

    const themePref = document.documentElement.dataset.themePref || "dark";
    applyTheme(themePref, true);
    document.getElementById("theme-toggle")?.addEventListener("click", cycleTheme);
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if ((document.documentElement.dataset.themePref || "dark") === "system") {
          applyTheme("system", true);
        }
      });
    }

    document.getElementById("brand-home")?.addEventListener("click", (e) => {
      e.preventDefault();
      switchView("explore");
    });

    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.addEventListener("click", () => switchView(b.dataset.view));
    });

    document.querySelectorAll("[data-selftab]").forEach((b) => {
      b.addEventListener("click", () => switchSelfTab(b.dataset.selftab));
    });

    document.querySelectorAll("#explore-sidebar-mode [data-side-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        state.sidebarMode = b.dataset.sideMode;
        syncSlidingIndicator(document.getElementById("explore-sidebar-mode"), 'button[aria-pressed="true"]');
        renderExploreAll();
      });
    });

    document.getElementById("explore-app-drawer-toggle")?.addEventListener("click", () => setAppDrawerOpen(!state.appDrawerOpen));
    document.getElementById("explore-app-drawer-close")?.addEventListener("click", () => setAppDrawerOpen(false));
    document.getElementById("explore-app-filter")?.addEventListener("input", (e) => {
      state.appDrawerQuery = e.target.value;
      getMergedClientItems(state.client).then((all) => renderExploreAppDrawer(all)).catch(() => {});
    });

    document.querySelectorAll("[data-tooltab]").forEach((b) => {
      b.addEventListener("click", () => switchToolTab(b.dataset.tooltab));
    });

    document.getElementById("kpi-overview-btn")?.addEventListener("click", () => openStatDialog("overview"));
    document.getElementById("kpi-sources-btn")?.addEventListener("click", () => openStatDialog("sources"));
    document.getElementById("kpi-updates-btn")?.addEventListener("click", () => openStatDialog("updates"));
    document.getElementById("kpi-rulesets-btn")?.addEventListener("click", () => {
      state.kind = state.kind === "ruleset" ? "all" : "ruleset";
      state.category = "all";
      state.page = 1;
      syncUrlState();
      renderExploreAll();
    });
    document.getElementById("open-tools-from-explore")?.addEventListener("click", () => switchView("tools"));
    document.getElementById("explore-bundle-btn")?.addEventListener("click", () => {
      if (["surge", "loon", "shadowrocket"].includes(state.client)) state.bundleClient = state.client;
      state.toolTab = "collection";
      switchView("tools");
    });
    document.getElementById("explore-filter-toggle")?.addEventListener("click", () => {
      state.filterDrawerOpen = !state.filterDrawerOpen;
      renderExploreAll();
    });
    document.getElementById("explore-filter-close")?.addEventListener("click", () => {
      state.filterDrawerOpen = false;
      renderExploreAll();
    });
    document.getElementById("explore-filter-reset")?.addEventListener("click", () => resetAllExploreFilters());
    document.getElementById("explore-clear-all-filters")?.addEventListener("click", () => resetAllExploreFilters());
    document.getElementById("explore-share-filter")?.addEventListener("click", (e) => {
      copyText(location.href, e.currentTarget, "已复制筛选链接");
    });
    document.getElementById("explore-source-search")?.addEventListener("input", (e) => {
      state.sourceDrawerQuery = e.target.value;
      getMergedClientItems(state.client).then((all) => renderExploreFilterDrawer(all)).catch(() => {});
    });
    document.getElementById("explore-source-more")?.addEventListener("click", () => {
      state.sourceDrawerExpanded = !state.sourceDrawerExpanded;
      getMergedClientItems(state.client).then((all) => renderExploreFilterDrawer(all)).catch(() => {});
    });
    document.querySelectorAll("#explore-mitm-seg [data-mitm]").forEach((b) => {
      b.addEventListener("click", () => {
        state.mitmFilter = b.dataset.mitm;
        state.page = 1;
        syncSlidingIndicator(document.getElementById("explore-mitm-seg"), 'button[aria-pressed="true"]');
        syncUrlState();
        renderExploreAll();
      });
    });
    document.getElementById("explore-panel-toggle")?.addEventListener("click", () => {
      state.panelOnly = !state.panelOnly;
      state.page = 1;
      syncUrlState();
      renderExploreAll();
    });
    document.getElementById("explore-self-toggle")?.addEventListener("click", () => {
      state.category = state.category === "self" ? "all" : "self";
      state.page = 1;
      syncUrlState();
      renderExploreAll();
    });
    const rsPolicyInput = document.getElementById("explore-ruleset-policy-input");
    rsPolicyInput?.addEventListener("input", (e) => {
      saveCustomPolicy(e.target.value);
      renderRulesetPolicyBar();
    });
    rsPolicyInput?.addEventListener("blur", (e) => {
      if (!e.target.value.trim()) e.target.value = state.customPolicy;
    });
    document.getElementById("bundle-tray-clear")?.addEventListener("click", () => {
      const target = ["surge", "loon", "shadowrocket"].includes(state.client) && getBundleList(state.client).length
        ? state.client
        : (["surge", "loon", "shadowrocket"].find((c) => getBundleList(c).length > 0) || state.bundleClient);
      getBundleList(target).length = 0;
      saveBundleQueue();
      renderBundleTray();
      if (state.view === "explore") renderExploreGrid();
      showToast("已清空合集清单");
    });
    document.getElementById("bundle-tray-go")?.addEventListener("click", () => {
      const target = ["surge", "loon", "shadowrocket"].includes(state.client) && getBundleList(state.client).length
        ? state.client
        : (["surge", "loon", "shadowrocket"].find((c) => getBundleList(c).length > 0) || state.bundleClient);
      state.bundleClient = target;
      state.toolTab = "collection";
      switchView("tools");
    });
    document.getElementById("explore-fav-manage")?.addEventListener("click", openFavDialog);
    document.getElementById("explore-author-clear")?.addEventListener("click", () => {
      state.authorFilter = "";
      state.page = 1;
      syncUrlState();
      renderExploreAll();
    });
    document.getElementById("cmd-trigger")?.addEventListener("click", openCmdPalette);

    const btt = document.getElementById("back-to-top");
    const jtb = document.getElementById("jump-to-bottom");
    if (btt || jtb) {
      const onScroll = () => {
        const showTop = window.scrollY >= 420;
        if (btt) {
          btt.classList.toggle("is-visible", showTop);
          btt.setAttribute("aria-hidden", String(!showTop));
          btt.tabIndex = showTop ? 0 : -1;
        }
        if (jtb) {
          const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120;
          jtb.classList.toggle("is-hidden", nearBottom);
          jtb.setAttribute("aria-hidden", String(nearBottom));
          jtb.tabIndex = nearBottom ? -1 : 0;
        }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll, { passive: true });
      btt?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
      jtb?.addEventListener("click", () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
      onScroll();
    }

    // Route native dialog cancel (Esc) and <form method="dialog"> closes through animated closeTopLayer
    document.querySelectorAll("dialog").forEach((dlg) => {
      dlg.addEventListener("cancel", (e) => {
        e.preventDefault();
        closeTopLayer(dlg);
      });
      dlg.addEventListener("submit", (e) => {
        if (e.target && e.target.getAttribute("method") === "dialog") {
          e.preventDefault();
          closeTopLayer(dlg);
        }
      });
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) closeTopLayer(dlg);
      });
    });

    // WAI-ARIA tablist arrow navigation (ArrowLeft / ArrowRight / Home / End)
    document.querySelectorAll('[role="tablist"]').forEach((list) => {
      list.addEventListener("keydown", (e) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        const tabs = [...list.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden && t.offsetWidth > 0);
        if (tabs.length < 2) return;
        const idx = tabs.indexOf(document.activeElement);
        if (idx === -1) return;
        e.preventDefault();
        let next = idx;
        if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        tabs[next].focus();
        tabs[next].click();
      });
    });

    // Delegated pointer-tracked brass spotlight (desktop fine-pointer + no reduced-motion only)
    if (
      window.matchMedia &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.addEventListener("pointermove", (e) => {
        const card = e.target && e.target.closest ? e.target.closest(".res-card, .dock-tile, .client-card, .hub-card, .tool-dock-tile, .builder-client-tile") : null;
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
      }, { passive: true });
    }

    // Horizontal scroller edge-fade fallback for browsers without scroll-driven animations
    if (!window.CSS?.supports?.("animation-timeline", "scroll()")) {
      document.querySelectorAll(".type-pills, .mobile-nav-wrap, .client-dock, .sidebar-list").forEach((scroller) => {
        if (!scroller.firstElementChild || !scroller.lastElementChild) return;
        const [first, last] = [scroller.firstElementChild, scroller.lastElementChild];
        const obs = new IntersectionObserver((entries) => {
          for (const { target, intersectionRatio } of entries) {
            scroller.classList.toggle(target === first ? "more-start" : "more-end", intersectionRatio < 1);
          }
        }, { root: scroller, threshold: 1, rootMargin: "1px" });
        obs.observe(first);
        obs.observe(last);
      });
    }

    // Re-sync sliding indicators cleanly on resize without jitter
    let resizeRaf = 0;
    const scheduleIndicatorSync = () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => syncAllVisibleIndicators(true));
    };
    window.addEventListener("resize", scheduleIndicatorSync, { passive: true });
    if (window.ResizeObserver) {
      const topbarInner = document.querySelector(".topbar-inner");
      if (topbarInner) new ResizeObserver(scheduleIndicatorSync).observe(topbarInner);
    }

    // Explore controls
    const eSearch = document.getElementById("explore-search");
    const eClear = document.getElementById("explore-search-clear");
    let sTimer;
    eSearch?.addEventListener("input", () => {
      state.search = eSearch.value;
      state.page = 1;
      if (eClear) eClear.hidden = !eSearch.value;
      clearTimeout(sTimer);
      sTimer = setTimeout(() => { syncUrlState(); renderExploreGrid(); }, 90);
    });
    eClear?.addEventListener("click", () => {
      state.search = "";
      eSearch.value = "";
      eClear.hidden = true;
      state.page = 1;
      syncUrlState();
      renderExploreGrid();
      eSearch.focus();
    });
    document.querySelectorAll("#explore-sort-seg [data-sort]").forEach((b) => {
      b.addEventListener("click", () => {
        state.sort = b.dataset.sort;
        state.page = 1;
        document.querySelectorAll("#explore-sort-seg [data-sort]").forEach((x) => {
          x.setAttribute("aria-pressed", String(x === b));
        });
        syncSlidingIndicator(document.getElementById("explore-sort-seg"), 'button[aria-pressed="true"]');
        syncUrlState();
        renderExploreGrid();
      });
    });
    document.getElementById("explore-recent-toggle")?.addEventListener("click", () => {
      state.recentOnly = !state.recentOnly;
      state.page = 1;
      syncUrlState();
      renderExploreAll();
    });
    document.getElementById("explore-fav-toggle")?.addEventListener("click", (e) => {
      state.favOnly = !state.favOnly;
      e.currentTarget.setAttribute("aria-pressed", String(state.favOnly));
      state.page = 1;
      renderExploreGrid();
    });

    // Self-hosted filters
    document.getElementById("surge-search")?.addEventListener("input", (e) => { state.surgeSearch = e.target.value; renderSelfSurge(); });
    document.getElementById("surge-zerojs-toggle")?.addEventListener("click", (e) => {
      state.surgeZeroJs = !state.surgeZeroJs;
      e.currentTarget.setAttribute("aria-pressed", String(state.surgeZeroJs));
      renderSelfSurge();
    });
    document.getElementById("loon-search")?.addEventListener("input", (e) => { state.loonSearch = e.target.value; renderSelfLoon(); });
    document.getElementById("loon-zerojs-toggle")?.addEventListener("click", (e) => {
      state.loonZeroJs = !state.loonZeroJs;
      e.currentTarget.setAttribute("aria-pressed", String(state.loonZeroJs));
      renderSelfLoon();
    });

    // Hubs search & sort
    document.getElementById("hubs-search")?.addEventListener("input", (e) => { state.hubSearch = e.target.value; renderHubs(); });
    document.getElementById("hubs-sort")?.addEventListener("change", (e) => { state.hubSort = e.target.value; renderHubs(); });

    // Builder events
    document.querySelectorAll("#builder-preview-mode [data-bmode]").forEach((b) => {
      b.addEventListener("click", () => {
        state.builderPreviewMode = b.dataset.bmode;
        state.builderAutoSwitchedDiff = true;
        updateBuilderDiff();
      });
    });
    document.getElementById("builder-qr-btn")?.addEventListener("click", () => {
      const cfg = DATA.clients.find((c) => c.id === state.builderClientId);
      if (!cfg) return;
      const url = repoFileUrl(cfg.path);
      const scheme = cfg.schemePrefix ? cfg.schemePrefix + encodeURIComponent(url) : "";
      openQrDialog(cfg.name, scheme || url, url);
    });
    document.getElementById("builder-reload-btn")?.addEventListener("click", () => {
      const cfg = DATA.clients.find((c) => c.id === state.builderClientId);
      if (cfg) loadBuilderTemplate(cfg);
    });
    document.getElementById("builder-local-file")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.builderTemplate = String(reader.result || "");
        const st = document.getElementById("builder-template-status");
        st.className = "template-status is-ready";
        document.getElementById("builder-status-text").textContent = `已从本机载入 ${file.name}`;
        updateBuilderDiff();
      };
      reader.readAsText(file, "utf-8");
      e.target.value = "";
    });
    document.getElementById("builder-copy-output")?.addEventListener("click", (e) => {
      const cfg = DATA.clients.find((c) => c.id === state.builderClientId);
      if (!cfg || !state.builderTemplate) return;
      copyText(applyBuilderTransforms(cfg, state.builderTemplate), e.currentTarget, "已复制");
    });
    document.getElementById("builder-download-btn")?.addEventListener("click", () => {
      const cfg = DATA.clients.find((c) => c.id === state.builderClientId);
      if (!cfg || !state.builderTemplate) return;
      downloadBlob(cfg.fileName, applyBuilderTransforms(cfg, state.builderTemplate));
      showToast(`已导出 ${cfg.fileName}`);
    });

    // Drawer events
    document.getElementById("drawer-search")?.addEventListener("input", (e) => searchInDrawer(e.target.value));
    document.getElementById("drawer-prev-match")?.addEventListener("click", () => {
      if (!state.drawerHits.length) return;
      state.drawerHitIdx = (state.drawerHitIdx - 1 + state.drawerHits.length) % state.drawerHits.length;
      const hitLine = state.drawerHits[state.drawerHitIdx];
      if (hitLine >= DRAWER_CHUNK) state.drawerExpanded = true;
      document.getElementById("drawer-match-count").textContent = `${state.drawerHitIdx + 1} / ${state.drawerHits.length}`;
      renderDrawerLines();
      document.getElementById(`dl-${hitLine}`)?.scrollIntoView({ block: "center" });
    });
    document.getElementById("drawer-next-match")?.addEventListener("click", () => {
      if (!state.drawerHits.length) return;
      state.drawerHitIdx = (state.drawerHitIdx + 1) % state.drawerHits.length;
      const hitLine = state.drawerHits[state.drawerHitIdx];
      if (hitLine >= DRAWER_CHUNK) state.drawerExpanded = true;
      document.getElementById("drawer-match-count").textContent = `${state.drawerHitIdx + 1} / ${state.drawerHits.length}`;
      renderDrawerLines();
      document.getElementById(`dl-${hitLine}`)?.scrollIntoView({ block: "center" });
    });
    document.getElementById("drawer-copy-btn")?.addEventListener("click", (e) => {
      if (state.drawerText) copyText(state.drawerText, e.currentTarget, "已复制");
      else showToast("源码尚未加载完成");
    });
    document.getElementById("drawer-download-btn")?.addEventListener("click", () => {
      if (state.drawerText) downloadBlob(state.drawerFilename, state.drawerText);
      else showToast("源码尚未加载完成");
    });

    // Command palette keyboard nav
    const cmdInput = document.getElementById("cmd-input");
    cmdInput?.addEventListener("input", () => { state.cmdActiveIdx = 0; renderCmdResults(cmdInput.value); });
    cmdInput?.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.cmdActiveIdx = Math.min(state.cmdActiveIdx + 1, Math.max(0, state.cmdActions.length - 1));
        renderCmdResults(cmdInput.value);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.cmdActiveIdx = Math.max(state.cmdActiveIdx - 1, 0);
        renderCmdResults(cmdInput.value);
      } else if (e.key === "Enter" && state.cmdActions[state.cmdActiveIdx]) {
        e.preventDefault();
        closeTopLayer(document.getElementById("cmd-dialog"));
        state.cmdActions[state.cmdActiveIdx].run();
      }
    });

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCmdPalette();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || document.activeElement?.isContentEditable) return;
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        const viewSearchMap = {
          explore: "explore-search",
          hubs: "hubs-search",
          tools: state.toolTab === "icons" ? "icons-search" : state.toolTab === "collection" ? "col-search-input" : "",
          self: state.selfTab === "surge" ? "surge-search" : state.selfTab === "loon" ? "loon-search" : ""
        };
        const targetId = viewSearchMap[state.view];
        const targetInput = targetId ? document.getElementById(targetId) : null;
        if (targetInput && targetInput.offsetParent !== null) {
          targetInput.focus();
        } else {
          switchView("explore");
          setTimeout(() => document.getElementById("explore-search")?.focus(), 20);
        }
      }
    });

    if (state.pendingBundleUrls && state.pendingBundleUrls.length > 0) {
      const bList = getBundleList(state.bundleClient);
      const existing = new Set(bList.map((x) => x.u));
      for (const u of state.pendingBundleUrls) {
        if (existing.has(u)) continue;
        existing.add(u);
        const nm = (u.split("/").pop() || "分享模块").split("?")[0];
        bList.push({ id: u, n: nm, u, a: "分享导入", s: "URL 选单", localPath: "" });
      }
      saveBundleQueue();
      state.pendingBundleUrls = [];
      state.toolTab = "collection";
    }

    renderClientDock();
    const initialHash = location.hash.replace(/^#/, "");
    const hashMap = {
      explore: "explore",
      self: "self", clients: "self", surge: "self", loon: "self",
      builder: "builder",
      tools: "tools", install: "tools", ruletest: "tools", icons: "tools", subconv: "tools", compare: "tools", collection: "tools",
      hubs: "hubs", ecosystem: "hubs", faq: "hubs"
    };
    if (["install", "ruletest", "icons", "subconv", "compare", "collection"].includes(initialHash)) {
      state.toolTab = initialHash;
    }
    switchView(hashMap[initialHash] || "explore");
    if (initialHash === "surge" || initialHash === "loon") switchSelfTab(initialHash);
    renderBundleTray();
    requestAnimationFrame(() => syncAllVisibleIndicators(true));
  }

  document.addEventListener("DOMContentLoaded", init);
})();
