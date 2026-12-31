import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());
const OUT_DIR = path.join(ROOT, "docs", "catalog");
const UA = "Mozilla/5.0 (proxy-configs catalog sync)";
const SYNCED_AT = new Date().toISOString().slice(0, 10);

const FORBIDDEN_RE = /C:[\\/]Users[\\/]|\/Users\/[A-Za-z0-9._-]+\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|ca-p12\s*=|ca-passphrase\s*=|http-api\s*=|policy-path\s*=|https?:\/\/sub\.store\/|tskey-(?:auth|api|client)-[A-Za-z0-9_-]+|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

function cleanText(raw, maxLen = 140) {
  if (!raw) return "";
  let s = String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(EMAIL_RE, "")
    .replace(FORBIDDEN_RE, "")
    .trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen - 1).trimEnd() + "…";
  }
  return s;
}

function cleanUrl(u) {
  if (!u || typeof u !== "string") return "";
  const t = u.trim();
  if (!/^https:\/\//i.test(t)) return "";
  if (/sub\.store\//i.test(t)) return "";
  return t;
}

function normDate(raw) {
  if (!raw || typeof raw !== "string") return "";
  const m = raw.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return "";
  const y = m[1];
  const mo = m[2].padStart(2, "0");
  const d = m[3].padStart(2, "0");
  const iso = `${y}-${mo}-${d}`;
  if (Number(y) < 2015 || Number(y) > 2035) return "";
  return iso;
}

function extractGithubRepo(u) {
  if (!u || typeof u !== "string") return "";
  let m = u.match(/^https:\/\/(?:raw\.githubusercontent\.com|github\.com)\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i);
  if (m) return m[1].replace(/\.git$/i, "");
  m = u.match(/^https:\/\/(?:cdn|fastly)\.jsdelivr\.net\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:@[^/]+)?\//i);
  if (m) return `${m[1]}/${m[2]}`;
  return "";
}

async function fetchRepoDates(repoList, concurrency = 16) {
  const unique = [...new Set(repoList.filter((r) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r)))];
  const dateMap = new Map();
  let ok = 0;
  let fail = 0;
  const queue = [...unique];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length || 1) }, async () => {
      while (queue.length) {
        const repo = queue.shift();
        try {
          const res = await fetch(`https://github.com/${repo}/commits.atom`, {
            headers: { "User-Agent": UA },
            redirect: "follow",
            signal: AbortSignal.timeout(12000)
          });
          if (!res.ok) { fail++; continue; }
          const txt = await res.text();
          const m = txt.match(/<updated>(\d{4}-\d{2}-\d{2})/);
          if (m) { dateMap.set(repo.toLowerCase(), m[1]); ok++; }
          else { fail++; }
        } catch {
          fail++;
        }
      }
    })
  );
  console.log(`[OK] Fetched commit dates for ${ok}/${unique.length} repos (${fail} skipped/failed).`);
  return dateMap;
}

function encodeRepoPath(p) {
  return String(p || "")
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function normKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]/g, "");
}

function compactItem(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "" || v === false || v === 0) continue;
    out[k] = v;
  }
  return out;
}

async function fetchText(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        redirect: "follow",
        signal: AbortSignal.timeout(25000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (i === retries) throw new Error(`${url} -> ${err.message}`);
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}

async function fetchJson(url, retries = 2) {
  const txt = await fetchText(url, retries);
  return JSON.parse(txt);
}

async function safeFetch(label, fn, fallback) {
  try {
    const res = await fn();
    console.log(`[OK] ${label}`);
    return res;
  } catch (err) {
    console.warn(`[WARN] ${label} failed: ${err.message}`);
    return fallback;
  }
}

// Curated high-frequency app icons (all verified GitHub/App icon CDNs)
const ICON_QURE = "https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color/";
const CURATED_ICON_ENTRIES = [
  [["youtube", "油管", "ytb"], `${ICON_QURE}YouTube.png`],
  [["bilibili", "b站", "哔哩哔哩", "biliverse", "bili"], `${ICON_QURE}bilibili.png`],
  [["netflix", "奈飞", "网飞"], `${ICON_QURE}Netflix.png`],
  [["spotify", "声田"], `${ICON_QURE}Spotify.png`],
  [["disney", "迪士尼"], `${ICON_QURE}Disney+.png`],
  [["telegram", "tg", "电报"], `${ICON_QURE}Telegram.png`],
  [["openai", "chatgpt", "gpt", "sora"], `${ICON_QURE}ChatGPT.png`],
  [["claude", "anthropic"], `${ICON_QURE}AI.png`],
  [["gemini", "ai", "copilot", "perplexity", "deepseek"], `${ICON_QURE}AI.png`],
  [["apple", "iringo", "icloud", "appstore", "testflight", "siri", "weatherkit", "mapkit", "tvkit", "appletv"], `${ICON_QURE}Apple.png`],
  [["wechat", "weixin", "微信", "公众号", "小程序"], `${ICON_QURE}WeChat.png`],
  [["twitter", "推特"], `${ICON_QURE}Twitter.png`],
  [["discord"], `${ICON_QURE}Discord.png`],
  [["reddit"], `${ICON_QURE}Reddit.png`],
  [["tiktok", "抖音", "douyin"], `${ICON_QURE}TikTok.png`],
  [["google", "谷歌", "gmail", "gstatic"], `${ICON_QURE}Google_Search.png`],
  [["github"], `${ICON_QURE}GitHub.png`],
  [["steam", "epic", "playstation", "xbox", "nintendo", "game", "游戏"], `${ICON_QURE}Game.png`],
  [["paypal"], `${ICON_QURE}PayPal.png`],
  [["microsoft", "onedrive", "outlook", "bing", "azure", "微软"], `${ICON_QURE}Microsoft.png`],
  [["substore", "sub-store", "订阅"], `${ICON_QURE}Sub-Store.png`],
  [["boxjs"], `${ICON_QURE}Lab.png`],
  [["scripthub", "script-hub"], `${ICON_QURE}Script.png`],
  [["adblock", "advertising", "adguard", "去广告", "广告", "净化", "拦截", "reject", "splash", "开屏"], `${ICON_QURE}Advertising.png`],
  [["proxy", "global", "节点", "代理"], `${ICON_QURE}Proxy.png`],
  [["china", "cn", "direct", "直连", "国内"], `${ICON_QURE}China.png`],
  [["lan", "private", "局域网"], `${ICON_QURE}Area.png`],
  [["speedtest", "测速", "ping"], `${ICON_QURE}Speedtest.png`],
  [["emby"], `${ICON_QURE}Emby.png`],
  [["bahamut", "巴哈"], `${ICON_QURE}Bahamut.png`],
  [["hbo"], `${ICON_QURE}HBO.png`],
  [["primevideo", "amazon", "亚马逊"], `${ICON_QURE}Amazon.png`],
  [["iqiyi", "爱奇艺"], `${ICON_QURE}iQiYi.png`],
  [["youku", "优酷"], `${ICON_QURE}Youku.png`],
  [["tencent", "腾讯", "qq视频", "wetv"], `${ICON_QURE}Tencent.png`],
  [["netease", "网易云", "网易"], `${ICON_QURE}Netease_Music.png`],
  [["instagram"], `${ICON_QURE}Instagram.png`],
  [["facebook"], `${ICON_QURE}Facebook.png`],
  [["whatsapp"], `${ICON_QURE}WhatsApp.png`],
  [["line"], `${ICON_QURE}Line.png`],
  [["crypto", "binance", "okx", "bitcoin", "币安"], `${ICON_QURE}Cryptocurrency.png`],
  [["scholar", "学术"], `${ICON_QURE}Scholar.png`],
  [["final", "兜底"], `${ICON_QURE}Final.png`],
  [["dns", "doh", "doq", "fakeip"], `${ICON_QURE}Server.png`],
  [["warp", "cloudflare"], `${ICON_QURE}Cloudflare.png`],
  [["tailscale"], `${ICON_QURE}Global.png`],
  [["baidu", "百度", "网盘"], `${ICON_QURE}Baidu.png`],
  [["weibo", "微博"], `${ICON_QURE}Weibo.png`],
  [["xiaohongshu", "小红书"], `${ICON_QURE}Xiaohongshu.png`],
  [["zhihu", "知乎"], `${ICON_QURE}Zhihu.png`],
  [["taobao", "淘宝", "天猫", "tmall"], `${ICON_QURE}Taobao.png`],
  [["jd", "京东", "历史价格", "比价"], `${ICON_QURE}JD.png`],
  [["meituan", "美团"], `${ICON_QURE}Meituan.png`],
  [["amap", "高德", "地图"], `${ICON_QURE}Amap.png`],
  [["coolapk", "酷安"], `${ICON_QURE}CoolApk.png`],
  [["tieba", "贴吧"], `${ICON_QURE}Tieba.png`],
  [["alipay", "支付宝"], `${ICON_QURE}Alipay.png`],
  [["douban", "豆瓣"], `${ICON_QURE}Douban.png`],
  [["mango", "芒果", "mgtv"], `${ICON_QURE}MGTV.png`],
  [["qidian", "起点", "新书", "小说", "漫画", "阅读"], `${ICON_QURE}Book.png`],
  [["qqmusic", "qq音乐", "酷狗", "热歌", "音乐", "billboard"], `${ICON_QURE}QQMusic.png`],
  [["movie", "电影", "电视", "影院", "视频", "热映"], `${ICON_QURE}Media.png`],
  [["面板", "热榜", "辟谣", "油价", "汇率", "天气", "历史上的今天", "生活指数", "小组件", "widget", "签到", "流量", "机场信息"], `${ICON_QURE}Speedtest.png`],
  [["safari", "浏览器", "搜索", "直跳", "转换", "工具"], `${ICON_QURE}Google_Search.png`],
  [["updater", "禁用ios更新", "ios更新", "更新"], `${ICON_QURE}Apple.png`],
  [["解锁", "vip", "pro", "premium", "会员"], `${ICON_QURE}Global.png`]
];

function classifyCategory(text, fallback = "tools") {
  const s = String(text || "").toLowerCase();
  if (/去广告|广告|adblock|advertising|adguard|adrule|pcdn|httpdns|开屏|splash|tracker|privacy|隐私|telemetry|hijack|净化|屏蔽/.test(s)) {
    if (/净化|瘦身|精简|clean|弹窗/.test(s) && !/adblock|advertising|开屏|拦截/.test(s)) return "clean";
    return "adblock";
  }
  if (/openai|chatgpt|claude|gemini|anthropic|perplexity|cursor|copilot|deepseek|grok|llm|midjourney|\bai\b/.test(s)) return "ai";
  if (/iringo|weatherkit|mapkit|tvkit|apple|icloud|appstore|app store|testflight|siri|macos|ios|music|news|fitness|podcasts/.test(s)) return "apple";
  if (/dualsubs|字幕|subtitle|netflix|youtube|bilibili|b站|哔哩哔哩|spotify|disney|emby|hbo|iqiyi|爱奇艺|youku|优酷|腾讯视频|芒果|mango|prime video|bahamut|巴哈|tiktok|抖音|douyin|影音|流媒体|视频|直播|漫画|小说|番茄|七猫|网易云|qq音乐|酷狗|汽水|喜马拉雅|声田|music|media|tv/.test(s)) return "media";
  if (/解锁|unlock|vip|pro|premium|member|会员|增强|enhance|漫游|免拔卡|比价|历史价格/.test(s)) return "unlock";
  if (/签到|checkin|cookie|task|cron|定时|script|脚本|boxjs|sub-store|substore|script-hub|scripthub|面板|panel|widget|小组件/.test(s)) return "scripts";
  if (/微信|wechat|weixin|公众号|小程序|微博|weibo|小红书|xiaohongshu|知乎|zhihu|贴吧|tieba|酷安|coolapk|telegram|discord|twitter|reddit|instagram|facebook|whatsapp|line|threads|v2ex|nodeseek|社交|社区|论坛/.test(s)) return "social";
  if (/淘宝|taobao|天猫|tmall|京东|jd\b|拼多多|pdd|闲鱼|xianyu|goofish|美团|meituan|饿了么|eleme|滴滴|didi|高德|amap|菜鸟|cainiao|顺丰|12306|携程|ctrip|支付宝|alipay|外卖|电商|购物|出行|地图|银行|云闪付|麦当劳|肯德基|星巴克|瑞幸|山姆|沃尔玛|电商/.test(s)) return "shopping";
  if (/steam|epic|playstation|sony|xbox|nintendo|switch|roblox|minecraft|valorant|lol|riot|hoyoverse|mihoyo|米哈游|原神|崩坏|brawl|blizzard|ea\b|ubisoft|game|游戏/.test(s)) return "game";
  if (/github|gitlab|docker|cloudflare|vercel|aws|azure|gcp|google|microsoft|jetbrains|vscode|npmjs|pypi|stackoverflow|developer|dev|开发|技术|cdn/.test(s)) return "dev";
  if (/配色|theme|color|icon|图标|字体|皮肤/.test(s)) return "theme";
  if (/覆写|override|template|模板|配置|profile|geosite|geoip|mrs|srs|clash|mihomo|sing-box/.test(s)) return "config";
  if (/分流|rule|direct|proxy|global|lan|china|cn\b|cidr|ip\b|domestic|foreign|直连|国内|国外|局域网/.test(s)) return "network";
  return fallback;
}

function classifyRuleset(id, name) {
  const s = `${id} ${name}`.toLowerCase();
  if (/ad|privacy|tracker|hijack|httpdns|pcdn|malware|phish|reject|anti|广告|隐私|劫持|恶意/.test(s)) return "adblock";
  if (/openai|chatgpt|claude|gemini|anthropic|perplexity|copilot|deepseek|grok|cursor|midjourney|\bai\b/.test(s)) return "ai";
  if (/apple|icloud|appstore|testflight|siri|macos|ios|itunes|tvkit|mapkit/.test(s)) return "apple";
  if (/netflix|youtube|bilibili|bili|spotify|disney|hbo|hulu|twitch|prime|emby|plex|bahamut|iqiyi|youku|tencent|mango|mgtv|sohu|pptv|douyin|tiktok|kuaishou|huya|douyu|netease|qqmusic|kugou|kuwo|ximalaya|qidian|fanqie|novel|anime|comic|video|music|media|tv|movie|film|audio|影音|视频|音乐|直播|漫画|小说|动漫/.test(s)) return "media";
  if (/steam|epic|sony|playstation|psn|xbox|nintendo|switch|riot|blizzard|ea\b|ubisoft|valve|garena|nexon|mihoyo|hoyoverse|supercell|minecraft|roblox|game|gaming|游戏/.test(s)) return "game";
  if (/wechat|weixin|qq\b|weibo|zhihu|tieba|xiaohongshu|douban|reddit|twitter|discord|telegram|instagram|facebook|whatsapp|line|kakao|slack|zoom|teams|linkedin|pinterest|tumblr|flickr|snapchat|threads|bluesky|mastodon|coolapk|v2ex|社交|社区/.test(s)) return "social";
  if (/taobao|tmall|jd\b|jingdong|pdd|pinduoduo|alibaba|aliyun|alipay|meituan|eleme|didi|amap|cainiao|sf-express|12306|ctrip|qunar|fliggy|amazon|ebay|shopee|lazada|walmart|ikea|nike|adidas|uber|airbnb|booking|paypal|stripe|visa|mastercard|bank|finance|购物|电商|支付|出行|银行|外卖|快递/.test(s)) return "shopping";
  if (/github|gitlab|bitbucket|docker|kubernetes|npm|pypi|golang|rust|java|python|microsoft|google|cloudflare|aws|azure|gcp|vercel|netlify|digitalocean|linode|oracle|ibm|cisco|jetbrains|vscode|adobe|figma|notion|linear|atlassian|jira|sentry|datadog|dev|cloud|code|cdn|开发|云/.test(s)) return "dev";
  return "network";
}

function buildIconResolver(exactMap, rstoreMap) {
  const keysByLen = [...exactMap.keys()].filter((k) => k.length >= 2).sort((a, b) => b.length - a.length);
  return function resolveSmartIcon({ name, id, repo, existingIcon }) {
    const cleanExisting = cleanUrl(existingIcon);
    if (cleanExisting) return cleanExisting;

    const candidates = [id, name].filter(Boolean);
    for (const c of candidates) {
      const nk = normKey(c);
      if (nk && exactMap.has(nk)) return exactMap.get(nk);
      if (nk && rstoreMap.has(nk)) return rstoreMap.get(nk);
      const stripped = nk.replace(/(removeads|adblock|ad|ads|去广告|净化|增强|重写|插件|模块|合集|lite|pro|ultra|max|rewrite|surge|loon|stash|egern|qx|plugin|module|conf)$/g, "");
      if (stripped.length >= 2) {
        if (exactMap.has(stripped)) return exactMap.get(stripped);
        if (rstoreMap.has(stripped)) return rstoreMap.get(stripped);
      }
    }

    const hay = `${id || ""} ${name || ""}`.toLowerCase();
    for (const [tokens, url] of CURATED_ICON_ENTRIES) {
      for (const tok of tokens) {
        if (tok.length <= 2 && /^[a-z]+$/.test(tok)) {
          if (new RegExp(`\\b${tok}\\b`, "i").test(hay)) return url;
        } else if (hay.includes(tok)) {
          return url;
        }
      }
    }

    // Try matching known Chinese/English app key prefix in name
    const nName = normKey(name);
    if (nName.length >= 2) {
      for (const k of keysByLen) {
        if (k.length < 3) continue;
        if (nName === k || nName.startsWith(k)) {
          return exactMap.get(k);
        }
      }
    }

    if (repo && repo.includes("/")) {
      const owner = repo.split("/")[0];
      if (/^[A-Za-z0-9-]+$/.test(owner)) {
        return `https://github.com/${owner}.png?size=80`;
      }
    }
    return "";
  };
}

function dedupeByUrl(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const u = cleanUrl(it.u);
    if (!u) continue;
    const key = u.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(compactItem({ ...it, u, n: cleanText(it.n, 64), d: cleanText(it.d, 130) }));
  }
  return out;
}

function humanizeSlug(slug) {
  return String(slug || "")
    .replace(/\.(conf|sgmodule|lpx|plugin|stoverride|yaml|yml|js)$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

function decodeHtmlEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function writeJsonFile(relName, data) {
  const full = path.join(OUT_DIR, relName);
  const content = JSON.stringify(data) + "\n";
  fs.writeFileSync(full, content, "utf8");
  const kb = (Buffer.byteLength(content, "utf8") / 1024).toFixed(1);
  return { file: relName, kb: Number(kb) };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sourceStats = [];

  // ── Phase 1: Fetch shared icon & metadata pools in parallel ──
  const [
    shadowModulesRaw,
    shadowRulesRaw,
    ruleHubRaw,
    rstoreFlatRaw,
    mcpcSurgeMd,
    zhiaonCatRaw,
    zhiaonCatsRaw,
    zhiaonEnrichRaw,
    egernHtmlRaw,
    yfamilysLoonHtml,
    ddgksfFlatRaw,
    chxmFlatRaw,
    app2smileFlatRaw,
    tartarusFlatRaw,
    a13609yFlatRaw,
    myClashFlatRaw
  ] = await Promise.all([
    safeFetch("ShadowStore modules.json", () => fetchJson("https://raw.githubusercontent.com/LOWERTOP/ShadowStore/main/scripts/modules.json"), []),
    safeFetch("ShadowStore rules.json", () => fetchJson("https://raw.githubusercontent.com/LOWERTOP/ShadowStore/main/scripts/rules.json"), []),
    safeFetch("Rule-Hub plugins.json", () => fetchJson("https://raw.githubusercontent.com/your98k/Rule-Hub/main/site/plugins.json"), { plugins: [] }),
    safeFetch("R-Store file tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/zirawell/R-Store@main?structure=flat"), { files: [] }),
    safeFetch("MultiClientProxyCore Surge README", () => fetchText("https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/main/rules/Surge/README.md"), ""),
    safeFetch("zhiaon catalogue.json", () => fetchJson("https://raw.githubusercontent.com/zhiaon/surge-modules/main/state/catalogue.json"), {}),
    safeFetch("zhiaon categories.json", () => fetchJson("https://raw.githubusercontent.com/zhiaon/surge-modules/main/state/categories.json"), {}),
    safeFetch("zhiaon enrich.json", () => fetchJson("https://raw.githubusercontent.com/zhiaon/surge-modules/main/state/enrich.json"), {}),
    safeFetch("Egern Hub HTML", () => fetchText("https://egern.pages.dev/"), ""),
    safeFetch("yfamilys/loon HTML", () => fetchText("https://yfamilys.com/loon"), ""),
    safeFetch("ddgksf2013/Rewrite tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/ddgksf2013/Rewrite@master?structure=flat"), { files: [] }),
    safeFetch("chxm1023/Rewrite tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/chxm1023/Rewrite@main?structure=flat"), { files: [] }),
    safeFetch("app2smile/rules tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/app2smile/rules@master?structure=flat"), { files: [] }),
    safeFetch("Tartarus2014/Loon-Script tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/Tartarus2014/Loon-Script@master?structure=flat"), { files: [] }),
    safeFetch("a13609y/egern-modules-hub tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/a13609y/egern-modules-hub@main?structure=flat"), { files: [] }),
    safeFetch("AIsouler/MyClash tree", () => fetchJson("https://data.jsdelivr.com/v1/package/gh/AIsouler/MyClash@main?structure=flat"), { files: [] })
  ]);

  // Fetch Egern Hub dynamic catalog JSON
  let egernCatalogRaw = [];
  const egCatPath = egernHtmlRaw.match(/assets\/data\/catalog\.[a-f0-9]+\.json/)?.[0];
  if (egCatPath) {
    egernCatalogRaw = await safeFetch(
      `Egern Hub ${egCatPath}`,
      () => fetchJson(`https://egern.pages.dev/${egCatPath}`),
      []
    );
  }

  // ── Phase 2: Build master App Icon map ──
  const exactIconMap = new Map();
  const rstoreIconMap = new Map();

  for (const r of shadowRulesRaw) {
    const ic = cleanUrl(r.icon);
    if (!ic) continue;
    for (const key of [r.id, r.iconKey, r.title]) {
      const nk = normKey(key);
      if (nk && !exactIconMap.has(nk)) exactIconMap.set(nk, ic);
    }
  }
  for (const p of ruleHubRaw.plugins || []) {
    const ic = cleanUrl(p.iconUrl || p.icon);
    if (!ic) continue;
    const nk = normKey(p.name);
    if (nk && !exactIconMap.has(nk)) exactIconMap.set(nk, ic);
  }
  for (const m of shadowModulesRaw) {
    const ic = cleanUrl(m.icon);
    if (!ic) continue;
    const nk = normKey(m.name);
    if (nk && !exactIconMap.has(nk)) exactIconMap.set(nk, ic);
  }
  for (const f of rstoreFlatRaw.files || []) {
    const n = f.name || "";
    const mm = n.match(/^\/Res\/Icon\/App\/([^/]+)\.(png|jpg|jpeg|webp)$/i);
    if (!mm) continue;
    const slug = normKey(mm[1]);
    if (slug && !rstoreIconMap.has(slug)) {
      rstoreIconMap.set(slug, `https://raw.githubusercontent.com/zirawell/R-Store/main${encodeRepoPath(n).replace(/^/, "/")}`);
    }
  }

  const resolveSmartIcon = buildIconResolver(exactIconMap, rstoreIconMap);

  // ── Phase 3: Build rulesets-core.json (~1,184 cross-client rulesets) ──
  const rulesetItems = [];
  const rulesetSeen = new Set();
  const rowRe = /\|\s*([^|]+?)\s*\|\s*\[raw\]\((https:\/\/raw\.githubusercontent\.com\/Valiumlove\/MultiClientProxyCore\/release\/rules\/Surge\/([^)]+?)\.list)\)/g;
  let m;
  while ((m = rowRe.exec(mcpcSurgeMd)) !== null) {
    const displayName = cleanText(m[1], 60);
    const id = m[3].trim();
    if (!id || rulesetSeen.has(id) || displayName === "技嘉") continue;
    rulesetSeen.add(id);
    const icon = resolveSmartIcon({ name: displayName, id, repo: "" });
    const entry = {
      id,
      n: displayName || id,
      c: classifyRuleset(id, displayName)
    };
    if (icon) entry.i = icon;
    rulesetItems.push(entry);
  }

  const rulesetsCore = {
    meta: {
      syncedAt: SYNCED_AT,
      source: "Valiumlove/MultiClientProxyCore",
      repoUrl: "https://github.com/Valiumlove/MultiClientProxyCore",
      count: rulesetItems.length,
      templates: {
        surge: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Surge/{id}.list",
        loon: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Loon/{id}.list",
        egern: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Egern/{id}.yaml",
        stash: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Stash/{id}.yaml",
        qx: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/QuantumultX/{id}.list",
        shadowrocket: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Shadowrocket/{id}.list",
        clash: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Mihomo/{id}.yaml",
        flclash: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Mihomo/{id}.yaml",
        openclash: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/Mihomo/{id}.yaml",
        singbox: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/rules/SingBox/{id}.json"
      }
    },
    items: rulesetItems
  };
  sourceStats.push({ name: "MultiClientProxyCore", repo: "Valiumlove/MultiClientProxyCore", count: rulesetItems.length, note: "8 端原生分流规则集（每日同步）" });

  // ── Phase 4: Curated Core Cross-Client Modules (pinned high-quality essentials) ──
  const coreSurge = [
    {
      n: "iRingo · WeatherKit 天气增强",
      d: "解锁 Apple 天气全部数据类型，替换空气质量与一小时降水预测。",
      u: "https://github.com/NSRingo/WeatherKit/releases/latest/download/iRingo.WeatherKit.sgmodule",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "module", m: 1, repo: "NSRingo/WeatherKit", home: "https://nsringo.github.io/"
    },
    {
      n: "iRingo · MapKit 地图与定位",
      d: "融合国际版 Apple Maps 功能与自定义定位服务设置。",
      u: "https://github.com/NSRingo/MapKit/releases/latest/download/iRingo.Maps.sgmodule",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "module", m: 1, repo: "NSRingo/MapKit", home: "https://nsringo.github.io/"
    },
    {
      n: "iRingo · TVKit Apple TV 增强",
      d: "定制 Apple TV app 首页卡片、品牌入口与地区设置。",
      u: "https://github.com/NSRingo/TVKit/releases/latest/download/iRingo.TVKit.sgmodule",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "module", m: 1, repo: "NSRingo/TVKit", home: "https://nsringo.github.io/"
    },
    {
      n: "DualSubs · Universal 通用双语字幕",
      d: "为 Apple TV+、Disney+、Prime Video 等平台提供增强与双语字幕。",
      u: "https://github.com/DualSubs/Universal/releases/latest/download/DualSubs.Universal.sgmodule",
      i: `${ICON_QURE}Media.png`,
      a: "VirgilClyne", s: "DualSubs 官方", c: "media", k: "module", m: 1, repo: "DualSubs/Universal"
    },
    {
      n: "DualSubs · YouTube 双语字幕",
      d: "为 YouTube 视频与音乐提供自动翻译与双语字幕叠加。",
      u: "https://github.com/DualSubs/YouTube/releases/latest/download/DualSubs.YouTube.sgmodule",
      i: `${ICON_QURE}YouTube.png`,
      a: "VirgilClyne", s: "DualSubs 官方", c: "media", k: "module", m: 1, repo: "DualSubs/YouTube"
    },
    {
      n: "Biliverse · 哔哩哔哩增强",
      d: "原 BiliUniverse，自定义 B 站底栏、首页标签与顶栏精简增强。",
      u: "https://github.com/Biliverse/Enhanced/releases/latest/download/Biliverse.Enhanced.sgmodule",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "media", k: "module", m: 1, repo: "Biliverse/Enhanced"
    },
    {
      n: "Biliverse · 哔哩哔哩去广告",
      d: "专项移除 B 站开屏、推荐流、动态、评论与播放页商业化广告。",
      u: "https://github.com/Biliverse/ADBlock/releases/latest/download/BiliBili.ADBlock.sgmodule",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "adblock", k: "module", m: 1, repo: "Biliverse/ADBlock"
    },
    {
      n: "Sub-Store 订阅管理",
      d: "最强多端订阅聚合、重命名、地区/倍率过滤与格式转换工具。",
      u: "https://raw.githubusercontent.com/sub-store-org/Sub-Store/master/config/Surge.sgmodule",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/SubStore.png",
      a: "sub-store-org", s: "Sub-Store 官方", c: "scripts", k: "module", m: 1, repo: "sub-store-org/Sub-Store"
    },
    {
      n: "Script-Hub 跨端转换",
      d: "将 Surge / Loon / Stash / QX / Shadowrocket 重写与规则互转。",
      u: "https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.surge.sgmodule",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/Script-Hub.png",
      a: "Script-Hub-Org", s: "Script-Hub 官方", c: "scripts", k: "module", m: 1, repo: "Script-Hub-Org/Script-Hub"
    },
    {
      n: "BoxJs 脚本面板",
      d: "代理脚本数据持久化、参数可视化配置与会话管理面板。",
      u: "https://raw.githubusercontent.com/chavyleung/scripts/master/box/rewrite/boxjs.rewrite.surge.sgmodule",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/BoxJS.png",
      a: "chavyleung", s: "chavyleung 官方", c: "scripts", k: "module", m: 1, repo: "chavyleung/scripts"
    }
  ];

  // ── Phase 5: Surge shard (~1,930 modules from zhiaon/surge-modules) ──
  const zhiaonEntries = Array.isArray(zhiaonCatRaw) ? zhiaonCatRaw : Object.values(zhiaonCatRaw || {});
  const zhiaonCatMap = {
    adblock: "adblock",
    clean: "clean",
    unlock: "unlock",
    media: "media",
    scripts: "scripts",
    apple: "apple",
    subs: "media",
    rules: "network",
    tools: "tools"
  };
  const surgeFromZhiaon = zhiaonEntries.map((x) => {
    const slug = x.slug || "";
    const en = (zhiaonEnrichRaw && zhiaonEnrichRaw[slug]) || {};
    const zCat = (zhiaonCatsRaw && zhiaonCatsRaw[slug]) || x.category || "adblock";
    const desc = en.summary || x.description || "";
    const name = x.name || humanizeSlug(slug);
    const hasMitm = Array.isArray(en.tech?.mitm) && en.tech.mitm.length > 0;
    const rawUrl = `https://raw.githubusercontent.com/${x.repo}/${x.branch || "main"}/${encodeRepoPath(x.path)}`;
    const icon = resolveSmartIcon({ name, id: slug, repo: x.repo });
    const dt = normDate(x.updatedAt);
    const mappedCat = zhiaonCatMap[zCat] || classifyCategory(`${name} ${desc}`, "adblock");
    return {
      n: name,
      d: desc,
      u: rawUrl,
      i: icon,
      a: x.author || (x.repo ? x.repo.split("/")[0] : ""),
      s: "Surge Hub",
      c: mappedCat,
      k: "module",
      m: hasMitm ? 1 : 0,
      dt,
      v: x.version || "",
      repo: x.repo || ""
    };
  });
  const surgeItems = dedupeByUrl([...coreSurge, ...surgeFromZhiaon]);
  sourceStats.push({ name: "Surge Hub", repo: "zhiaon/surge-modules", count: surgeFromZhiaon.length, note: "Surge 社区模块全量索引" });

  // ── Phase 6: Shadowrocket shard (~1,534 modules/themes/tools from LOWERTOP/ShadowStore) ──
  const srFromShadowStore = (shadowModulesRaw || [])
    .filter((x) => !x.isDubious && x.rawURL)
    .map((x) => {
      const catRaw = x.category || "module";
      const kind = catRaw === "color" ? "theme" : catRaw === "more" ? "tool" : "module";
      const name = x.name || "Untitled";
      const desc = x.description || "";
      const kw = `${name} ${desc} ${x._searchKeywords || ""}`;
      const repo = extractGithubRepo(x.sourceURL) || extractGithubRepo(x.rawURL);
      const c = kind === "theme" ? "theme" : classifyCategory(kw, kind === "tool" ? "tools" : "adblock");
      const icon = resolveSmartIcon({ name, id: name, repo, existingIcon: x.icon });
      return {
        n: name,
        d: desc,
        u: x.rawURL,
        i: icon,
        a: x.author?.name || x.sourceName || "",
        s: "ShadowStore",
        c,
        k: kind,
        repo,
        home: x.sourceURL || ""
      };
    });
  const shadowrocketItems = dedupeByUrl(srFromShadowStore);
  sourceStats.push({ name: "ShadowStore", repo: "LOWERTOP/ShadowStore", count: srFromShadowStore.length, note: "Shadowrocket 模块、配色与规则图标" });

  // ── Phase 7: Egern shard (~1,463 modules & widgets from egern.pages.dev + a13609y) ──
  const egernCatMap = {
    "广告净化": "adblock",
    "应用增强": "unlock",
    "影音字幕": "media",
    "定时脚本": "scripts",
    "网络分流": "network"
  };
  const egernFromHub = (egernCatalogRaw || [])
    .filter((x) => x.kind === "modules" || x.kind === "widgets")
    .map((x) => {
      const u = cleanUrl(x.upstream) || (x.file ? `https://egern.pages.dev/${encodeRepoPath(x.file)}` : "");
      const icon = x.icon
        ? (x.icon.startsWith("http") ? x.icon : `https://egern.pages.dev/${x.icon.replace(/^\.\//, "")}`)
        : resolveSmartIcon({ name: x.name, id: x.id, repo: "" });
      const repo = extractGithubRepo(x.upstream) || extractGithubRepo(u);
      const dt = normDate(x.updated_at);
      return {
        n: x.name || x.id,
        d: x.description || "",
        u,
        i: icon,
        a: x.author || x.source || "",
        s: "Egern Hub",
        c: egernCatMap[x.category] || classifyCategory(`${x.name} ${x.description}`, "unlock"),
        k: x.kind === "widgets" ? "widget" : "module",
        m: x.mitm ? 1 : 0,
        dt,
        repo
      };
    });
  const a13609yItems = (a13609yFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /^\/(rules|widgets)\/.*\.ya?ml$/i.test(p))
    .map((p) => {
      const base = p.split("/").pop().replace(/\.ya?ml$/i, "");
      const isWidget = p.startsWith("/widgets/");
      return {
        n: humanizeSlug(base),
        d: isWidget ? "Egern 桌面/锁屏小组件（a13609y 维护）" : "Egern 原生 YAML 模块（a13609y 维护）",
        u: `https://raw.githubusercontent.com/a13609y/egern-modules-hub/main/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: base, id: base, repo: "a13609y/egern-modules-hub" }),
        a: "a13609y",
        s: "egern-modules-hub",
        c: isWidget ? "scripts" : classifyCategory(base, "adblock"),
        k: isWidget ? "widget" : "module",
        repo: "a13609y/egern-modules-hub"
      };
    });
  const egernItems = dedupeByUrl([...egernFromHub, ...a13609yItems]);
  sourceStats.push({ name: "Egern Hub", home: "https://egern.pages.dev/", count: egernFromHub.length, note: "Egern 模块与小组件目录" });

  // ── Phase 8: Stash shard (~139 Rule-Hub overrides + app2smile + core) ──
  const coreStash = [
    {
      n: "iRingo · WeatherKit 天气增强",
      d: "解锁 Apple 天气全部数据类型，替换空气质量与降水预测。",
      u: "https://github.com/NSRingo/WeatherKit/releases/latest/download/iRingo.WeatherKit.stoverride",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "override", m: 1, repo: "NSRingo/WeatherKit"
    },
    {
      n: "iRingo · MapKit 地图与定位",
      d: "融合国际版 Apple Maps 功能与自定义定位服务设置。",
      u: "https://github.com/NSRingo/MapKit/releases/latest/download/iRingo.Maps.stoverride",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "override", m: 1, repo: "NSRingo/MapKit"
    },
    {
      n: "iRingo · TVKit Apple TV 增强",
      d: "定制 Apple TV app 首页卡片与多地区设置。",
      u: "https://github.com/NSRingo/TVKit/releases/latest/download/iRingo.TVKit.stoverride",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "override", m: 1, repo: "NSRingo/TVKit"
    },
    {
      n: "Biliverse · 哔哩哔哩增强",
      d: "自定义 B 站底栏、首页标签与顶栏精简增强。",
      u: "https://github.com/Biliverse/Enhanced/releases/latest/download/Biliverse.Enhanced.stoverride",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "media", k: "override", m: 1, repo: "Biliverse/Enhanced"
    },
    {
      n: "Biliverse · 哔哩哔哩去广告",
      d: "移除 B 站开屏、推荐流、动态与播放页广告。",
      u: "https://github.com/Biliverse/ADBlock/releases/latest/download/BiliBili.ADBlock.stoverride",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "adblock", k: "override", m: 1, repo: "Biliverse/ADBlock"
    },
    {
      n: "Sub-Store 订阅管理",
      d: "多端订阅聚合、重命名、地区/倍率过滤与格式转换工具。",
      u: "https://raw.githubusercontent.com/sub-store-org/Sub-Store/master/config/Stash.stoverride",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/SubStore.png",
      a: "sub-store-org", s: "Sub-Store 官方", c: "scripts", k: "override", m: 1, repo: "sub-store-org/Sub-Store"
    },
    {
      n: "Script-Hub 跨端转换",
      d: "跨端重写与规则互转神器（Stash 覆写版）。",
      u: "https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.stash.stoverride",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/Script-Hub.png",
      a: "Script-Hub-Org", s: "Script-Hub 官方", c: "scripts", k: "override", m: 1, repo: "Script-Hub-Org/Script-Hub"
    },
    {
      n: "BoxJs 脚本面板",
      d: "代理脚本数据持久化与可视化配置面板。",
      u: "https://raw.githubusercontent.com/chavyleung/scripts/master/box/rewrite/boxjs.rewrite.stash.stoverride",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/BoxJS.png",
      a: "chavyleung", s: "chavyleung 官方", c: "scripts", k: "override", m: 1, repo: "chavyleung/scripts"
    },
    {
      n: "MetaCubeX Geosite CN (.mrs)",
      d: "官方低内存二进制国内域名集，适合 Stash 5.1+ / mihomo。",
      u: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/cn.mrs",
      i: `${ICON_QURE}China.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "config", k: "ruleset", repo: "MetaCubeX/meta-rules-dat"
    },
    {
      n: "217heidai 去广告 (.mrs)",
      d: "每 8 小时自动聚合去重的高效广告拦截二进制规则集。",
      u: "https://github.com/217heidai/adblockfilters/releases/download/rule/adblockmihomo.mrs",
      i: `${ICON_QURE}Advertising.png`,
      a: "217heidai", s: "217heidai", c: "adblock", k: "ruleset", repo: "217heidai/adblockfilters"
    },
    {
      n: "DustinWin AI (.mrs)",
      d: "日更 AI 服务域名二进制规则集（ChatGPT / Claude / Gemini 等）。",
      u: "https://raw.githubusercontent.com/DustinWin/ruleset_geodata/mihomo-ruleset/ai.mrs",
      i: `${ICON_QURE}AI.png`,
      a: "DustinWin", s: "DustinWin", c: "ai", k: "ruleset", repo: "DustinWin/ruleset_geodata"
    }
  ];
  const ruleHubOverrides = (ruleHubRaw.plugins || []).map((p) => {
    const rawUrl = cleanUrl(p.urls?.raw) || cleanUrl(p.urls?.cdn);
    const tagsStr = Array.isArray(p.tags) ? p.tags.join(" ") : "";
    const icon = resolveSmartIcon({ name: p.name, id: p.id, repo: "your98k/Rule-Hub", existingIcon: p.iconUrl || p.icon });
    return {
      n: p.name || p.id,
      d: p.desc || "",
      u: rawUrl,
      i: icon,
      a: (p.authors && p.authors[0]?.name) || "your98k",
      s: "Rule-Hub",
      c: classifyCategory(`${tagsStr} ${p.name} ${p.desc}`, "adblock"),
      k: "override",
      m: p.needsMitm ? 1 : 0,
      dt: normDate(p.date),
      v: p.version || "",
      repo: "your98k/Rule-Hub"
    };
  });
  const app2smileStash = (app2smileFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.stoverride$/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.stoverride$/i, "");
      return {
        n: humanizeSlug(slug),
        d: "app2smile 精细化 Stash 覆写规则",
        u: `https://raw.githubusercontent.com/app2smile/rules/master/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: slug, id: slug, repo: "app2smile/rules" }),
        a: "app2smile", s: "app2smile/rules", c: classifyCategory(slug, "adblock"), k: "override", repo: "app2smile/rules"
      };
    });
  const stashItems = dedupeByUrl([...coreStash, ...ruleHubOverrides, ...app2smileStash]);
  sourceStats.push({ name: "Rule-Hub", repo: "your98k/Rule-Hub", count: ruleHubOverrides.length, note: "Stash 专属精选覆写" });

  // ── Phase 9: Loon shard (~450 plugins from yfamilys.com/loon + Tartarus2014 + app2smile + core) ──
  const coreLoon = [
    {
      n: "iRingo · WeatherKit 天气增强",
      d: "解锁 Apple 天气全部数据类型，替换空气质量与降水预测。",
      u: "https://github.com/NSRingo/WeatherKit/releases/latest/download/iRingo.WeatherKit.lpx",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "plugin", m: 1, repo: "NSRingo/WeatherKit"
    },
    {
      n: "iRingo · MapKit 地图与定位",
      d: "融合国际版 Apple Maps 功能与自定义定位服务设置。",
      u: "https://github.com/NSRingo/MapKit/releases/latest/download/iRingo.Maps.plugin",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "plugin", m: 1, repo: "NSRingo/MapKit"
    },
    {
      n: "iRingo · TVKit Apple TV 增强",
      d: "定制 Apple TV app 首页卡片与多地区设置。",
      u: "https://github.com/NSRingo/TVKit/releases/latest/download/iRingo.TVKit.plugin",
      i: `${ICON_QURE}Apple.png`,
      a: "NSRingo", s: "NSRingo 官方", c: "apple", k: "plugin", m: 1, repo: "NSRingo/TVKit"
    },
    {
      n: "DualSubs · Universal 通用双语字幕",
      d: "通用流媒体平台增强及双语字幕解决方案。",
      u: "https://github.com/DualSubs/Universal/releases/latest/download/DualSubs.Universal.plugin",
      i: `${ICON_QURE}Media.png`,
      a: "VirgilClyne", s: "DualSubs 官方", c: "media", k: "plugin", m: 1, repo: "DualSubs/Universal"
    },
    {
      n: "Biliverse · 哔哩哔哩增强",
      d: "自定义 B 站底栏、首页标签与顶栏精简增强。",
      u: "https://github.com/Biliverse/Enhanced/releases/latest/download/Biliverse.Enhanced.plugin",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "media", k: "plugin", m: 1, repo: "Biliverse/Enhanced"
    },
    {
      n: "Biliverse · 哔哩哔哩去广告",
      d: "移除 B 站开屏、推荐流、动态与播放页商业化广告。",
      u: "https://github.com/Biliverse/ADBlock/releases/latest/download/BiliBili.ADBlock.plugin",
      i: `${ICON_QURE}bilibili.png`,
      a: "Biliverse", s: "Biliverse 官方", c: "adblock", k: "plugin", m: 1, repo: "Biliverse/ADBlock"
    },
    {
      n: "Sub-Store 订阅管理",
      d: "多端订阅聚合、重命名、地区/倍率过滤与格式转换工具。",
      u: "https://raw.githubusercontent.com/sub-store-org/Sub-Store/master/config/Loon.plugin",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/SubStore.png",
      a: "sub-store-org", s: "Sub-Store 官方", c: "scripts", k: "plugin", m: 1, repo: "sub-store-org/Sub-Store"
    },
    {
      n: "Script-Hub 跨端转换",
      d: "跨端重写规则与模块格式互转神器。",
      u: "https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/modules/script-hub.loon.plugin",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/Script-Hub.png",
      a: "Script-Hub-Org", s: "Script-Hub 官方", c: "scripts", k: "plugin", m: 1, repo: "Script-Hub-Org/Script-Hub"
    },
    {
      n: "BoxJs 脚本面板",
      d: "代理脚本数据持久化与可视化配置面板。",
      u: "https://raw.githubusercontent.com/chavyleung/scripts/master/box/rewrite/boxjs.rewrite.loon.plugin",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/BoxJS.png",
      a: "chavyleung", s: "chavyleung 官方", c: "scripts", k: "plugin", m: 1, repo: "chavyleung/scripts"
    }
  ];

  const yfamilyPlugins = [];
  const aRe = /<a\b[^>]*href="((?:https:\/\/yfamilys\.com\/plugin\/|https:\/\/raw\.githubusercontent\.com\/)[^"]+\.(?:plugin|lpx))"[^>]*>([\s\S]*?)<\/a>/gi;
  let am;
  while ((am = aRe.exec(yfamilysLoonHtml || "")) !== null) {
    const url = am[1].trim();
    const label = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (!url || !label || label.length > 80) continue;
    const slug = url.split("/").pop().replace(/\.(plugin|lpx)$/i, "");
    const hay = `${label} ${slug}`.toLowerCase();
    let cat = "";
    if (/去广告|广告|adblock|adlite|adultra|净化|开屏|屏蔽/.test(hay)) cat = "adblock";
    else if (/面板|热榜|辟谣|油价|汇率|天气|历史上的今天|生活指数|小组件|签到|cookie|ip检测|测速|流量|机场信息/.test(hay)) cat = "scripts";
    else if (/电影|电视|视频|音乐|热歌|billboard|新书|小说|漫画|影|播|听|字幕|声田/.test(hay)) cat = "media";
    else if (/解锁|vip|pro|premium|plus|会员|破解|内购/.test(hay)) cat = "unlock";
    else if (/加速|搜索|浏览器|网盘|比价|历史价格|直跳|禁用|更新|工具|转换/.test(hay)) cat = "tools";
    else cat = classifyCategory(hay, "tools");
    const icon = resolveSmartIcon({ name: label, id: slug, repo: "" });
    yfamilyPlugins.push({
      n: label,
      d: "YFamily 收录 Loon 插件，支持一键导入（yfamilys.com）",
      u: url,
      i: icon,
      a: "YFamily",
      s: "YFamily",
      c: cat,
      k: "plugin",
      home: "https://yfamilys.com/loon"
    });
  }
  const tartarusPlugins = (tartarusFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.lpx$/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.lpx$/i, "");
      return {
        n: humanizeSlug(slug),
        d: "Tartarus2014 收集维护的 Loon 插件",
        u: `https://raw.githubusercontent.com/Tartarus2014/Loon-Script/master/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: slug, id: slug, repo: "Tartarus2014/Loon-Script" }),
        a: "Tartarus2014", s: "Loon-Script", c: classifyCategory(slug, "scripts"), k: "plugin", repo: "Tartarus2014/Loon-Script"
      };
    });
  const app2smileLoon = (app2smileFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.plugin$/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.plugin$/i, "");
      return {
        n: humanizeSlug(slug),
        d: "app2smile 精细化 Loon 去广告插件",
        u: `https://raw.githubusercontent.com/app2smile/rules/master/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: slug, id: slug, repo: "app2smile/rules" }),
        a: "app2smile", s: "app2smile/rules", c: classifyCategory(slug, "adblock"), k: "plugin", repo: "app2smile/rules"
      };
    });
  const loonItems = dedupeByUrl([...coreLoon, ...yfamilyPlugins, ...tartarusPlugins, ...app2smileLoon]);
  sourceStats.push({ name: "YFamily", home: "https://yfamilys.com/loon", count: yfamilyPlugins.length, note: "Loon 常用直装插件库（含可莉首页直达）" });

  // ── Phase 10: Quantumult X shard (R-Store ~670 + ddgksf2013 34 + chxm1023 + app2smile) ──
  const ddgksfItems = (ddgksfFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.conf$/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.conf$/i, "");
      const niceName = humanizeSlug(slug).replace(/\bAds\b/i, "去广告");
      return {
        n: niceName,
        d: `墨鱼（ddgksf2013）经典 Quantumult X ${p.includes("/AdBlock/") ? "去广告" : "功能"}重写`,
        u: `https://raw.githubusercontent.com/ddgksf2013/Rewrite/master/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: niceName, id: slug, repo: "ddgksf2013/Rewrite" }),
        a: "ddgksf2013", s: "墨鱼 Rewrite", c: p.includes("/AdBlock/") ? "adblock" : classifyCategory(slug, "unlock"), k: "rewrite", repo: "ddgksf2013/Rewrite", home: "https://ddgksf2013.top/"
      };
    });
  const chxmItems = (chxmFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.conf$/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.conf$/i, "");
      return {
        n: humanizeSlug(slug),
        d: "chxm1023 Quantumult X 重写规则（TikTok 换区 / YouTube 字幕等）",
        u: `https://raw.githubusercontent.com/chxm1023/Rewrite/main/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: slug, id: slug, repo: "chxm1023/Rewrite" }),
        a: "chxm1023", s: "chxm1023", c: classifyCategory(slug, "media"), k: "rewrite", repo: "chxm1023/Rewrite"
      };
    });
  const app2smileQx = (app2smileFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.conf$/i.test(p) && !p.includes(".sgmodule"))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.conf$/i, "");
      return {
        n: humanizeSlug(slug),
        d: "app2smile Quantumult X 去广告重写规则",
        u: `https://raw.githubusercontent.com/app2smile/rules/master/${encodeRepoPath(p)}`,
        i: resolveSmartIcon({ name: slug, id: slug, repo: "app2smile/rules" }),
        a: "app2smile", s: "app2smile/rules", c: classifyCategory(slug, "adblock"), k: "rewrite", repo: "app2smile/rules"
      };
    });
  const rstoreQx = (rstoreFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /^\/Rule\/QuanX\/.*\.conf$/i.test(p))
    .map((p) => {
      const parts = p.split("/");
      const slug = parts[parts.length - 1].replace(/\.conf$/i, "");
      const appFolder = p.includes("/Adblock/App/") ? (parts[6] || slug) : humanizeSlug(slug);
      const isAll = p.includes("/Adblock/All/");
      const icon = resolveSmartIcon({ name: appFolder, id: slug, repo: "zirawell/R-Store" });
      return {
        n: isAll ? `R-Store 合集 · ${humanizeSlug(slug)}` : `${appFolder}`,
        d: isAll ? "zirawell/R-Store 全局去广告合集重写（Quantumult X）" : `${appFolder} 去广告重写（zirawell/R-Store）`,
        u: `https://raw.githubusercontent.com/zirawell/R-Store/main/${encodeRepoPath(p)}`,
        i: icon,
        a: "zirawell", s: "R-Store", c: classifyCategory(`${appFolder} ${slug}`, "adblock"), k: "rewrite", repo: "zirawell/R-Store"
      };
    });
  const qxItems = dedupeByUrl([...ddgksfItems, ...chxmItems, ...app2smileQx, ...rstoreQx]);
  sourceStats.push({ name: "R-Store (QX)", repo: "zirawell/R-Store", count: rstoreQx.length, note: "670+ Quantumult X 应用级重写与图标" });
  sourceStats.push({ name: "墨鱼 Rewrite", repo: "ddgksf2013/Rewrite", count: ddgksfItems.length, note: "经典去广告与功能重写" });

  // ── Phase 11: Clash / FlClash / sing-box / OpenClash curated overrides, binaries & tools ──
  const myClashScripts = (myClashFlatRaw.files || [])
    .map((f) => f.name || "")
    .filter((p) => /\.js$/i.test(p) && !/test/i.test(p))
    .map((p) => {
      const slug = p.split("/").pop().replace(/\.js$/i, "");
      return {
        n: `MyClash · ${humanizeSlug(slug)}`,
        d: "AIsouler/MyClash 基于 Mihomo / FlClash 的 JS 覆写脚本，自动适配私有 DNS 与分组。",
        u: `https://raw.githubusercontent.com/AIsouler/MyClash/main/${encodeRepoPath(p)}`,
        i: `${ICON_QURE}Proxy.png`,
        a: "AIsouler", s: "MyClash", c: "config", k: "override", repo: "AIsouler/MyClash"
      };
    });

  const sharedMihomoItems = [
    {
      n: "powerfullz 通用 JS 覆写",
      d: "自动识别节点地区并生成策略组、防 DNS 泄露与规则集的 mihomo / FlClash 覆写脚本。",
      u: "https://cdn.jsdelivr.net/gh/powerfullz/override-rules/convert.min.js",
      i: `${ICON_QURE}Proxy.png`,
      a: "powerfullz", s: "override-rules", c: "config", k: "override", repo: "powerfullz/override-rules"
    },
    {
      n: "MetaCubeX Geosite CN (.mrs)",
      d: "官方低内存二进制国内域名规则集（仅限 mihomo / Stash）。",
      u: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/cn.mrs",
      i: `${ICON_QURE}China.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "network", k: "ruleset", repo: "MetaCubeX/meta-rules-dat"
    },
    {
      n: "MetaCubeX GeoIP CN (.mrs)",
      d: "官方低内存二进制国内 IP CIDR 规则集。",
      u: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/cn.mrs",
      i: `${ICON_QURE}China.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "network", k: "ruleset", repo: "MetaCubeX/meta-rules-dat"
    },
    {
      n: "DustinWin AI (.mrs)",
      d: "每日自动构建的 AI 服务二进制域名集（OpenAI / Claude / Gemini 等）。",
      u: "https://raw.githubusercontent.com/DustinWin/ruleset_geodata/mihomo-ruleset/ai.mrs",
      i: `${ICON_QURE}AI.png`,
      a: "DustinWin", s: "DustinWin", c: "ai", k: "ruleset", repo: "DustinWin/ruleset_geodata"
    },
    {
      n: "DustinWin Games CN (.mrs)",
      d: "国内游戏与下载服务器直连二进制规则集。",
      u: "https://raw.githubusercontent.com/DustinWin/ruleset_geodata/mihomo-ruleset/games-cn.mrs",
      i: `${ICON_QURE}Game.png`,
      a: "DustinWin", s: "DustinWin", c: "game", k: "ruleset", repo: "DustinWin/ruleset_geodata"
    },
    {
      n: "SukkaW AI 非 IP 规则",
      d: "极小体积分层高性能 AI 服务 ruleset（text 格式）。",
      u: "https://ruleset.skk.moe/Clash/non_ip/ai.txt",
      i: `${ICON_QURE}AI.png`,
      a: "SukkaW", s: "SukkaW Ruleset", c: "ai", k: "ruleset", repo: "SukkaW/Surge", home: "https://ruleset.skk.moe/"
    },
    {
      n: "SukkaW Reject 广告域名集",
      d: "极轻量高性能广告与追踪域名拦截集（domainset）。",
      u: "https://ruleset.skk.moe/Clash/domainset/reject.txt",
      i: `${ICON_QURE}Advertising.png`,
      a: "SukkaW", s: "SukkaW Ruleset", c: "adblock", k: "ruleset", repo: "SukkaW/Surge", home: "https://ruleset.skk.moe/"
    },
    {
      n: "217heidai 去广告 (.mrs)",
      d: "每 8 小时聚合去重的广告拦截二进制规则成品。",
      u: "https://github.com/217heidai/adblockfilters/releases/download/rule/adblockmihomo.mrs",
      i: `${ICON_QURE}Advertising.png`,
      a: "217heidai", s: "217heidai", c: "adblock", k: "ruleset", repo: "217heidai/adblockfilters"
    },
    {
      n: "Loyalsoldier Proxy 域名集",
      d: "经典 Mihomo/Clash 代理域名规则集（behavior: domain）。",
      u: "https://raw.githubusercontent.com/Loyalsoldier/clash-rules/release/proxy.txt",
      i: `${ICON_QURE}Global.png`,
      a: "Loyalsoldier", s: "clash-rules", c: "network", k: "ruleset", repo: "Loyalsoldier/clash-rules"
    },
    {
      n: "Loyalsoldier Reject 广告集",
      d: "经典 Mihomo/Clash 广告拦截域名集（behavior: domain）。",
      u: "https://raw.githubusercontent.com/Loyalsoldier/clash-rules/release/reject.txt",
      i: `${ICON_QURE}Advertising.png`,
      a: "Loyalsoldier", s: "clash-rules", c: "adblock", k: "ruleset", repo: "Loyalsoldier/clash-rules"
    },
    {
      n: "REIJI007 AdBlock (.mrs)",
      d: "每 20 分钟自动构建的超全广告拦截二进制集（适合桌面/路由）。",
      u: "https://raw.githubusercontent.com/REIJI007/AdBlock_Rule_For_Clash/main/adblock_reject.mrs",
      i: `${ICON_QURE}Advertising.png`,
      a: "REIJI007", s: "REIJI007", c: "adblock", k: "ruleset", repo: "REIJI007/AdBlock_Rule_For_Clash"
    },
    {
      n: "blackmatrix7 OpenAI (Classical)",
      d: "按 App 精细拆分的 Classical YAML 规则集代表。",
      u: "https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/OpenAI/OpenAI.yaml",
      i: `${ICON_QURE}ChatGPT.png`,
      a: "blackmatrix7", s: "blackmatrix7", c: "ai", k: "ruleset", repo: "blackmatrix7/ios_rule_script"
    },
    {
      n: "Custom_Clash.ini (Subconverter)",
      d: "Aethersailor 高活跃订阅转换模板，适配 OpenClash 与桌面 Clash。",
      u: "https://raw.githubusercontent.com/Aethersailor/Custom_OpenClash_Rules/main/cfg/Custom_Clash.ini",
      i: `${ICON_QURE}Server.png`,
      a: "Aethersailor", s: "Custom_OpenClash_Rules", c: "config", k: "config", repo: "Aethersailor/Custom_OpenClash_Rules"
    },
    {
      n: "Zashboard Web 控制台",
      d: "设计现代、交互流畅的 mihomo / sing-box Web 面板。",
      u: "https://github.com/Zephyruso/zashboard",
      i: `${ICON_QURE}Speedtest.png`,
      a: "Zephyruso", s: "Zephyruso", c: "dev", k: "tool", repo: "Zephyruso/zashboard"
    },
    {
      n: "metacubexd 官方控制台",
      d: "MetaCubeX 官方维护的轻量 Clash / mihomo Web 管理面板。",
      u: "https://github.com/MetaCubeX/metacubexd",
      i: `${ICON_QURE}Lab.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "dev", k: "tool", repo: "MetaCubeX/metacubexd"
    },
    ...myClashScripts
  ];

  const clashItems = dedupeByUrl([
    {
      n: "Clash for Apple (clash.md)",
      d: "官方原生开源 Apple 代理客户端（iPhone / iPad / Mac / Apple TV），支持模块、HTTPS 解密与 hako:// 一键导入。",
      u: "https://clash.md/zh/",
      i: "assets/clients/clash.png",
      a: "ProjectClash", s: "clash.md 官方", c: "dev", k: "tool", repo: "ProjectClash/Clash-Client", home: "https://clash.md/zh/"
    },
    {
      n: "Clash Core (Apple 原生内核)",
      d: "基于 mihomo 专为 Apple NetworkExtension 调校的全开源代理内核 SDK。",
      u: "https://github.com/ProjectClash/Clash",
      i: "assets/clients/clash.png",
      a: "ProjectClash", s: "官方仓库", c: "dev", k: "tool", repo: "ProjectClash/Clash", home: "https://clash.md/zh/core"
    },
    {
      n: "Clash Verge Rev",
      d: "桌面端最活跃的 mihomo Tauri 客户端，支持 Merge / Script 覆写。",
      u: "https://github.com/clash-verge-rev/clash-verge-rev",
      i: `${ICON_QURE}Proxy.png`,
      a: "clash-verge-rev", s: "官方仓库", c: "dev", k: "tool", repo: "clash-verge-rev/clash-verge-rev"
    },
    {
      n: "Clash Party (Mihomo Party)",
      d: "开箱即用的现代桌面 mihomo 客户端，内置可视化覆写。",
      u: "https://github.com/mihomo-party-org/clash-party",
      i: `${ICON_QURE}Proxy.png`,
      a: "mihomo-party-org", s: "官方仓库", c: "dev", k: "tool", repo: "mihomo-party-org/clash-party"
    },
    ...sharedMihomoItems
  ]);

  const flclashItems = dedupeByUrl([
    {
      n: "FlClash 官方客户端",
      d: "跨平台 Flutter 代理客户端（Win / macOS / Linux / Android），支持 QuickJS 覆写。",
      u: "https://github.com/concord-net/FlClash",
      i: `${ICON_QURE}Proxy.png`,
      a: "concord-net", s: "官方仓库", c: "dev", k: "tool", repo: "concord-net/FlClash"
    },
    ...sharedMihomoItems
  ]);

  const openclashItems = dedupeByUrl([
    {
      n: "OpenClash 软路由插件",
      d: "OpenWrt 最主流的 Clash / mihomo 图形管理插件。",
      u: "https://github.com/vernesong/OpenClash",
      i: `${ICON_QURE}Server.png`,
      a: "vernesong", s: "官方仓库", c: "dev", k: "tool", repo: "vernesong/OpenClash"
    },
    {
      n: "ShellCrash 路由/Linux 工具",
      d: "轻量 Shell 管理脚本，支持 mihomo / sing-box 内核。",
      u: "https://github.com/juewuy/ShellCrash",
      i: `${ICON_QURE}Server.png`,
      a: "juewuy", s: "官方仓库", c: "dev", k: "tool", repo: "juewuy/ShellCrash"
    },
    {
      n: "OpenWrt-nikki",
      d: "新一代透明代理 OpenWrt 插件（基于 mihomo）。",
      u: "https://github.com/nikkinikki-org/OpenWrt-nikki",
      i: `${ICON_QURE}Server.png`,
      a: "nikkinikki-org", s: "官方仓库", c: "dev", k: "tool", repo: "nikkinikki-org/OpenWrt-nikki"
    },
    {
      n: "OpenWrt-momo",
      d: "基于 sing-box 的新一代 OpenWrt 透明代理插件。",
      u: "https://github.com/nikkinikki-org/OpenWrt-momo",
      i: `${ICON_QURE}Server.png`,
      a: "nikkinikki-org", s: "官方仓库", c: "dev", k: "tool", repo: "nikkinikki-org/OpenWrt-momo"
    },
    ...sharedMihomoItems
  ]);

  const singboxItems = dedupeByUrl([
    {
      n: "sing-box 官方内核",
      d: "新一代高性能全平台通用代理内核，支持原生 .srs 规则集。",
      u: "https://github.com/SagerNet/sing-box",
      i: `${ICON_QURE}Global.png`,
      a: "SagerNet", s: "官方仓库", c: "dev", k: "tool", repo: "SagerNet/sing-box", home: "https://sing-box.sagernet.org/"
    },
    {
      n: "MetaCubeX Geosite CN (.srs)",
      d: "sing-box 专用二进制国内域名规则集。",
      u: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/cn.srs",
      i: `${ICON_QURE}China.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "network", k: "ruleset", repo: "MetaCubeX/meta-rules-dat"
    },
    {
      n: "MetaCubeX GeoIP CN (.srs)",
      d: "sing-box 专用二进制国内 IP CIDR 规则集。",
      u: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geoip/cn.srs",
      i: `${ICON_QURE}China.png`,
      a: "MetaCubeX", s: "MetaCubeX", c: "network", k: "ruleset", repo: "MetaCubeX/meta-rules-dat"
    },
    {
      n: "lyc8503 sb-rules Geosite CN (.srs)",
      d: "基于 Loyalsoldier 增强数据每日构建的完整 .srs 规则集。",
      u: "https://raw.githubusercontent.com/lyc8503/sb-rules/rule-set-geosite/geosite-cn.srs",
      i: `${ICON_QURE}China.png`,
      a: "lyc8503", s: "sb-rules", c: "network", k: "ruleset", repo: "lyc8503/sb-rules"
    },
    {
      n: "DustinWin AI (.srs)",
      d: "日更 AI 服务 sing-box 二进制规则集。",
      u: "https://raw.githubusercontent.com/DustinWin/ruleset_geodata/sing-box-ruleset/ai.srs",
      i: `${ICON_QURE}AI.png`,
      a: "DustinWin", s: "DustinWin", c: "ai", k: "ruleset", repo: "DustinWin/ruleset_geodata"
    },
    {
      n: "MultiClientProxyCore 去广告 (.srs)",
      d: "每日自动编译的 sing-box 广告拦截二进制规则集。",
      u: "https://raw.githubusercontent.com/Valiumlove/MultiClientProxyCore/release/binary/SingBox/Advertising.srs",
      i: `${ICON_QURE}Advertising.png`,
      a: "Valiumlove", s: "MultiClientProxyCore", c: "adblock", k: "ruleset", repo: "Valiumlove/MultiClientProxyCore"
    },
    {
      n: "REIJI007 AdBlock (.srs)",
      d: "每 20 分钟自动构建的 sing-box 全量广告拦截集。",
      u: "https://raw.githubusercontent.com/REIJI007/AdBlock_Rule_For_Sing-box/main/adblock_reject.srs",
      i: `${ICON_QURE}Advertising.png`,
      a: "REIJI007", s: "REIJI007", c: "adblock", k: "ruleset", repo: "REIJI007/AdBlock_Rule_For_Sing-box"
    },
    {
      n: "SukkaW AI 非 IP (sing-box JSON)",
      d: "极小体积高性能 AI 服务 source 规则集。",
      u: "https://ruleset.skk.moe/sing-box/non_ip/ai.json",
      i: `${ICON_QURE}AI.png`,
      a: "SukkaW", s: "SukkaW Ruleset", c: "ai", k: "ruleset", repo: "SukkaW/Surge", home: "https://ruleset.skk.moe/"
    },
    {
      n: "GUI.for.SingBox",
      d: "高度插件化的桌面端 sing-box 图形客户端。",
      u: "https://github.com/GUI-for-Cores/GUI.for.SingBox",
      i: `${ICON_QURE}Proxy.png`,
      a: "GUI-for-Cores", s: "官方仓库", c: "dev", k: "tool", repo: "GUI-for-Cores/GUI.for.SingBox"
    },
    {
      n: "Karing 跨平台客户端",
      d: "简洁现代的跨平台客户端，同时兼容 Clash 与 sing-box。",
      u: "https://github.com/KaringX/karing",
      i: `${ICON_QURE}Proxy.png`,
      a: "KaringX", s: "官方仓库", c: "dev", k: "tool", repo: "KaringX/karing"
    },
    {
      n: "Hiddify 全平台客户端",
      d: "基于 sing-box 的开源跨平台图形代理客户端。",
      u: "https://github.com/hiddify/hiddify-app",
      i: `${ICON_QURE}Proxy.png`,
      a: "hiddify", s: "官方仓库", c: "dev", k: "tool", repo: "hiddify/hiddify-app"
    },
    {
      n: "SagerNet sing-geosite",
      d: "sing-box 官方 GeoSite 规则集数据源，cn 体积精简。",
      u: "https://github.com/SagerNet/sing-geosite",
      i: `${ICON_QURE}Global.png`,
      a: "SagerNet", s: "官方仓库", c: "network", k: "ruleset", repo: "SagerNet/sing-geosite"
    },
    {
      n: "SagerNet sing-geoip",
      d: "sing-box 官方 GeoIP rule-set 数据源，提供轻量 .srs。",
      u: "https://github.com/SagerNet/sing-geoip",
      i: `${ICON_QURE}Global.png`,
      a: "SagerNet", s: "官方仓库", c: "network", k: "ruleset", repo: "SagerNet/sing-geoip"
    },
    {
      n: "Loyalsoldier v2ray-rules-dat",
      d: "增强版 geoip.dat / geosite.dat 路由数据库。",
      u: "https://github.com/Loyalsoldier/v2ray-rules-dat",
      i: `${ICON_QURE}China.png`,
      a: "Loyalsoldier", s: "Loyalsoldier", c: "network", k: "ruleset", repo: "Loyalsoldier/v2ray-rules-dat"
    },
    {
      n: "217heidai 去广告 (.srs)",
      d: "每 8 小时自动聚合去重的 sing-box 二进制广告拦截规则集。",
      u: "https://github.com/217heidai/adblockfilters/releases/download/rule/adblocksingbox.srs",
      i: `${ICON_QURE}Advertising.png`,
      a: "217heidai", s: "217heidai", c: "adblock", k: "ruleset", repo: "217heidai/adblockfilters"
    },
    {
      n: "Cats-Team AdRules",
      d: "长期维护的全端广告与追踪拦截规则集。",
      u: "https://github.com/Cats-Team/AdRules",
      i: `${ICON_QURE}Advertising.png`,
      a: "Cats-Team", s: "Cats-Team", c: "adblock", k: "ruleset", repo: "Cats-Team/AdRules"
    },
    {
      n: "DustinWin CN (.srs)",
      d: "日更国内域名 sing-box 二进制规则集。",
      u: "https://raw.githubusercontent.com/DustinWin/ruleset_geodata/sing-box-ruleset/cn.srs",
      i: `${ICON_QURE}China.png`,
      a: "DustinWin", s: "DustinWin", c: "network", k: "ruleset", repo: "DustinWin/ruleset_geodata"
    },
    {
      n: "Lanlan13-14 Rules",
      d: "高频日更的多端分流规则集与 sing-box 配置参考。",
      u: "https://github.com/Lanlan13-14/Rules",
      i: `${ICON_QURE}Server.png`,
      a: "Lanlan13-14", s: "Lanlan13-14", c: "config", k: "config", repo: "Lanlan13-14/Rules"
    },
    {
      n: "YaNet 规则与覆写",
      d: "面向 mihomo / sing-box 的现代分流规则与模板仓库。",
      u: "https://github.com/dahaha-365/YaNet",
      i: `${ICON_QURE}Server.png`,
      a: "dahaha-365", s: "YaNet", c: "config", k: "config", repo: "dahaha-365/YaNet"
    },
    {
      n: "v2rayN 桌面端",
      d: "Windows / Linux / macOS 多内核客户端（支持 sing-box 核心）。",
      u: "https://github.com/2dust/v2rayN",
      i: `${ICON_QURE}Proxy.png`,
      a: "2dust", s: "官方仓库", c: "dev", k: "tool", repo: "2dust/v2rayN"
    },
    {
      n: "Zashboard Web 控制台",
      d: "设计现代、交互流畅的 sing-box / mihomo Web 管理面板。",
      u: "https://github.com/Zephyruso/zashboard",
      i: `${ICON_QURE}Speedtest.png`,
      a: "Zephyruso", s: "Zephyruso", c: "dev", k: "tool", repo: "Zephyruso/zashboard"
    },
    {
      n: "Sub-Store 订阅管理",
      d: "多端订阅聚合、重命名、地区过滤与 sing-box 格式转换工具。",
      u: "https://github.com/sub-store-org/Sub-Store",
      i: "https://raw.githubusercontent.com/fmz200/wool_scripts/main/icons/apps/SubStore.png",
      a: "sub-store-org", s: "Sub-Store 官方", c: "scripts", k: "tool", repo: "sub-store-org/Sub-Store"
    },
    {
      n: "Sublink Worker",
      d: "可部署至 Cloudflare Workers 的免服务器订阅转换工具。",
      u: "https://github.com/7Sageer/sublink-worker",
      i: `${ICON_QURE}Cloudflare.png`,
      a: "7Sageer", s: "7Sageer", c: "tools", k: "tool", repo: "7Sageer/sublink-worker"
    }
  ]);

  // ── Phase 12: Backfill genuine GitHub commit dates & write shards ──
  const clientShards = {
    surge: surgeItems,
    loon: loonItems,
    egern: egernItems,
    stash: stashItems,
    qx: qxItems,
    shadowrocket: shadowrocketItems,
    clash: clashItems,
    flclash: flclashItems,
    singbox: singboxItems,
    openclash: openclashItems
  };

  const reposNeedingDates = new Set(["Valiumlove/MultiClientProxyCore", "deezertidal/private"]);
  for (const list of Object.values(clientShards)) {
    for (const it of list) {
      if (!it.dt && it.repo) reposNeedingDates.add(it.repo);
    }
  }
  const repoDateMap = await fetchRepoDates([...reposNeedingDates]);
  const mcpcDate = repoDateMap.get("valiumlove/multiclientproxycore") || SYNCED_AT;
  const yfamilyDate = repoDateMap.get("deezertidal/private") || "";
  const egernBuildDate = normDate(egernHtmlRaw.match(/构建于\s*(\d{4}\/\d{1,2}\/\d{1,2})/)?.[1] || "");

  rulesetsCore.meta.updatedAt = mcpcDate;

  let backfilled = 0;
  for (const [cid, list] of Object.entries(clientShards)) {
    for (const it of list) {
      if (it.dt) continue;
      if (it.repo && repoDateMap.has(it.repo.toLowerCase())) {
        it.dt = repoDateMap.get(it.repo.toLowerCase());
        it.dts = "r";
        backfilled++;
      } else if (cid === "loon" && it.s === "YFamily" && yfamilyDate) {
        it.dt = yfamilyDate;
        it.dts = "r";
        backfilled++;
      } else if (cid === "egern" && it.s === "Egern Hub" && egernBuildDate) {
        it.dt = egernBuildDate;
        it.dts = "r";
        backfilled++;
      }
    }
  }
  console.log(`[OK] Backfilled ${backfilled} missing item date(s) from genuine upstream commit/build dates.`);

  const written = [];
  written.push(writeJsonFile("rulesets-core.json", rulesetsCore));

  const manifestClients = {};
  let totalResources = 0;
  for (const [cid, list] of Object.entries(clientShards)) {
    const file = `${cid}.json`;
    written.push(writeJsonFile(file, list));
    const total = list.length + rulesetItems.length;
    totalResources += total;
    const withDt = list.filter((x) => x.dt).length;
    manifestClients[cid] = {
      shard: `catalog/${file}`,
      items: list.length,
      rulesets: rulesetItems.length,
      total,
      withDate: withDt
    };
  }

  const totalUniqueItems = Object.values(clientShards).reduce((acc, a) => acc + a.length, 0) + rulesetItems.length;
  const manifest = {
    syncedAt: SYNCED_AT,
    rulesetCoreCount: rulesetItems.length,
    rulesetUpdatedAt: mcpcDate,
    egernBuildDate,
    totalUniqueItems,
    totalClientEntries: totalResources,
    clients: manifestClients,
    sources: sourceStats
  };
  written.push(writeJsonFile("manifest.json", manifest));

  const totalKB = written.reduce((a, w) => a + w.kb, 0);
  console.log(`\n[DONE] Synced catalog shards (${totalUniqueItems} unique resources, ${totalResources} total client entries, ${totalKB.toFixed(1)} KB uncompressed):`);
  for (const w of written) {
    console.log(`  - docs/catalog/${w.file.padEnd(20)} ${String(w.kb).padStart(7)} KB`);
  }
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
