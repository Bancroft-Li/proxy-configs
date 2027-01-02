// NodeAudit Ultimate v2.1.1 — Surge 6 全能节点深度体检模块脚本
// 双入口：
//   1) HTTP Request (^http://purity.test/report) -> 读取 $persistentStore 渲染最近一次完整可视化 HTML 深度报告（无 MITM）
//   2) Generic Panel -> 递归解析底层节点，并发执行两阶段锁定出口 IP 深度体检：
//      - 10 情报库交叉 (IPPure / IPQuery / Scamalytics / ipapi.is / IP2Location / ipwho / ip-api / IPinfo / DB-IP / ip.sb)
//      - BGP / RIR / RDAP (ip.guide / RIPEstat / RDAP.org)
//      - 20 项经 RFC 5782 验证的 DoH DNSBL 黑名单 (AliDNS + Cloudflare DoH)
//      - 双栈 IPv4/IPv6 + 直连对照 + EDNS 出口防泄漏
//      - 23 项 AI + 流媒体 + 社交真实解锁（CONC=6 错峰 + MINLEN 防截断 + 地区交叉校验）
//      - 链路延迟与抖动采样 + 5 场景适配结论

(function () {
  "use strict";

  var STORE_KEY = "node_audit_last_html";
  var UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
  var AI_BLOCK = { CN:1, HK:1, MO:1, RU:1, BY:1, IR:1, KP:1, SY:1, CU:1, VE:1, AF:1, TM:1 };
  var VIU_OK = { HK:1, TW:1, MO:1, SG:1, MY:1, TH:1, ID:1, PH:1 };
  var CN_ISP_RE = /(china\s*(telecom|unicom|mobile|broadnet|railcom|education)|chinanet|cernet|cstnet|中国电信|中国联通|中国移动|电信|联通|移动|广电|alibaba|aliyun|tencent|dnspod|114dns|baidu|huawei)/i;

  var DNSBL_ZONES = [
    { zone: "zen.spamhaus.org", name: "Spamhaus ZEN", provider: "ali", critical: true },
    { zone: "cbl.abuseat.org", name: "CBL Abuseat", provider: "ali", critical: true },
    { zone: "bl.spamcop.net", name: "SpamCop", provider: "cf", critical: false },
    { zone: "b.barracudacentral.org", name: "Barracuda", provider: "cf", critical: false },
    { zone: "bl.blocklist.de", name: "Blocklist.de", provider: "cf", critical: false },
    { zone: "dnsbl.dronebl.org", name: "DroneBL", provider: "cf", critical: true },
    { zone: "dnsbl-1.uceprotect.net", name: "UCEPROTECT L1", provider: "cf", critical: false },
    { zone: "dnsbl-2.uceprotect.net", name: "UCEPROTECT L2", provider: "cf", critical: false },
    { zone: "tor.dan.me.uk", name: "Tor Exit List", provider: "cf", critical: true },
    { zone: "bl.mailspike.net", name: "Mailspike", provider: "cf", critical: false },
    { zone: "psbl.surriel.com", name: "PSBL", provider: "cf", critical: false },
    { zone: "all.s5h.net", name: "S5H", provider: "cf", critical: false },
    { zone: "bl.0spam.org", name: "0spam", provider: "cf", critical: false },
    { zone: "bl.nordspam.com", name: "NordSpam", provider: "cf", critical: false },
    { zone: "bl.suomispam.net", name: "SuomiSpam", provider: "cf", critical: false },
    { zone: "dnsbl.justspam.org", name: "JustSpam", provider: "cf", critical: false },
    { zone: "dnsbl.spfbl.net", name: "SPFBL", provider: "cf", critical: false },
    { zone: "rbl.interserver.net", name: "InterServer RBL", provider: "cf", critical: false },
    { zone: "spam.dnsbl.anonmails.de", name: "Anonmails", provider: "cf", critical: false },
    { zone: "truncate.gbudb.net", name: "GBUdb Truncate", provider: "cf", critical: false }
  ];

  // ---------- 入口 1：本地 HTML 报告页 http://purity.test/report ----------
  if (typeof $request !== "undefined" && $request && /^http:\/\/purity\.test\/report/i.test(String($request.url || ""))) {
    var cached = "";
    try { cached = $persistentStore.read(STORE_KEY) || ""; } catch (e) { cached = ""; }
    if (!cached) {
      cached = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>暂无报告</title><style>body{font-family:-apple-system,sans-serif;padding:40px 20px;text-align:center;line-height:1.6}</style></head><body><h2>暂无检测报告</h2><p>请先在 Surge「策略」页的「全能节点深度体检」面板点击右上角 ⟳ 执行一次检测，再刷新此页面查看完整报告。</p></body></html>';
    }
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate"
        },
        body: cached
      }
    });
    return;
  }

  // ---------- 入口 2：Generic Panel 深度体检 ----------
  var finished = false;
  var startedAt = Date.now();

  function parseArgs(raw) {
    var out = {};
    if (typeof raw !== "string" || !raw.trim()) return out;
    var parts = raw.split("&");
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg) continue;
      var eq = seg.indexOf("=");
      var k = eq < 0 ? seg : seg.slice(0, eq);
      var v = eq < 0 ? "" : seg.slice(eq + 1);
      try { k = decodeURIComponent(k).trim(); } catch (e) { k = k.trim(); }
      try { v = decodeURIComponent(v).trim(); } catch (e) { v = v.trim(); }
      if (v.length >= 2 && v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') v = v.slice(1, -1);
      if (k) out[k] = v;
    }
    return out;
  }

  var args = parseArgs(typeof $argument === "string" ? $argument : "");
  var targetGroup = args.policy || "节点体检";
  if (targetGroup === "IP Check") targetGroup = "节点体检";
  var mode = String(args.mode || "full").toLowerCase() === "fast" ? "fast" : "full";
  var maskEnabled = String(args.mask || "false").toLowerCase() === "true";
  var doDnsbl = String(args.dnsbl || "true").toLowerCase() !== "false";
  var doUnlock = mode === "full" && String(args.unlock || "true").toLowerCase() !== "false";
  var doLatency = mode === "full" && String(args.latency || "true").toLowerCase() !== "false";
  var doSpeed = mode === "full" && String(args.speed || "true").toLowerCase() !== "false";
  var notifyReport = String(args.notify || "true").toLowerCase() !== "false";
  var abuseKey = String(args.abuseKey || "").trim();

  var globalTimer = setTimeout(function () {
    finish({
      title: "全能节点深度体检 · 超时",
      content: "策略：" + targetGroup + "\n节点响应超时（55s），请确认节点可用或改用 fast 模式重试。",
      icon: "exclamationmark.triangle.fill",
      "icon-color": "#FF9500"
    });
  }, 55000);

  function finish(payload) {
    if (finished) return;
    finished = true;
    try { clearTimeout(globalTimer); } catch (e) {}
    $done(payload);
  }

  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function safeJson(s) {
    try { return JSON.parse(s); } catch (e) { return null; }
  }

  function toNum(v) {
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function maskIp(ip) {
    if (!maskEnabled || !ip) return ip || "未知";
    var s = String(ip);
    if (s.indexOf(".") > 0) {
      var p = s.split(".");
      if (p.length === 4) return p[0] + "." + p[1] + ".*.*";
    }
    if (s.indexOf(":") >= 0) {
      var p6 = s.split(":");
      if (p6.length >= 3) return p6.slice(0, 3).join(":") + ":*";
    }
    return s;
  }

  function riCode(ch) {
    var cp = ch.toUpperCase().charCodeAt(0) - 65 + 0x1F1E6;
    var v = cp - 0x10000;
    return String.fromCharCode(0xD800 + (v >> 10), 0xDC00 + (v & 0x3FF));
  }

  function flagOf(cc) {
    var u = String(cc || "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(u)) return "";
    if (u === "TW") return "TW";
    return riCode(u.charAt(0)) + riCode(u.charAt(1));
  }

  function nowText() {
    var d = new Date();
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function resolveLeaf(groupName, depth, seen) {
    seen = seen || {};
    if (depth >= 4 || seen[groupName] || typeof $httpAPI !== "function") {
      return Promise.resolve(groupName);
    }
    seen[groupName] = 1;
    return new Promise(function (resolve) {
      try {
        $httpAPI("GET", "/v1/policy_groups/select", { group_name: groupName }, function (res) {
          var next = res && typeof res.policy === "string" ? res.policy : "";
          if (!next || next === groupName) { resolve(groupName); return; }
          resolveLeaf(next, depth + 1, seen).then(resolve);
        });
      } catch (e) {
        resolve(groupName);
      }
    });
  }

  var activeProxy = 0;
  var MAX_PROXY_CONC = 8;
  var proxyQueue = [];

  function pumpProxyQueue() {
    while (activeProxy < MAX_PROXY_CONC && proxyQueue.length) {
      activeProxy++;
      var run = proxyQueue.shift();
      run();
    }
  }

  function httpGet(url, opts) {
    opts = opts || {};
    var effectivePolicy = opts.policy !== null ? (opts.policy || targetGroup) : null;
    var isDirect = effectivePolicy === "DIRECT";
    return new Promise(function (resolve) {
      function execute() {
        var t0 = Date.now();
        var done = false;
        function settle(obj) {
          if (done) return;
          done = true;
          if (!isDirect) {
            activeProxy--;
            pumpProxyQueue();
          }
          resolve(obj);
        }
        var tm = (opts.timeout || 8);
        var req = {
          url: url,
          timeout: tm,
          headers: opts.headers || { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }
        };
        if (opts.binaryMode) req["binary-mode"] = true;
        if (effectivePolicy !== null) {
          req.policy = effectivePolicy;
        }
        try {
          $httpClient.get(req, function (err, resp, data) {
            if (err) {
              settle({ ok: false, status: 0, headers: {}, data: "", byteLength: 0, error: String(err), elapsedMs: Date.now() - t0 });
              return;
            }
            if (opts.binaryMode) {
              var bLen = data ? (data.byteLength || data.length || 0) : 0;
              data = null;
              settle({
                ok: true,
                status: resp && resp.status ? resp.status : 0,
                headers: (resp && resp.headers) || {},
                data: "",
                byteLength: bLen,
                error: null,
                elapsedMs: Date.now() - t0
              });
              return;
            }
            settle({
              ok: true,
              status: resp && resp.status ? resp.status : 0,
              headers: (resp && resp.headers) || {},
              data: typeof data === "string" ? data : "",
              byteLength: 0,
              error: null,
              elapsedMs: Date.now() - t0
            });
          });
        } catch (e) {
          settle({ ok: false, status: 0, headers: {}, data: "", byteLength: 0, error: String(e), elapsedMs: Date.now() - t0 });
        }
      }
      if (isDirect) execute();
      else {
        proxyQueue.push(execute);
        pumpProxyQueue();
      }
    });
  }

  function parseCfTrace(txt) {
    var out = {};
    var lines = String(txt || "").split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var idx = lines[i].indexOf("=");
      if (idx > 0) out[lines[i].slice(0, idx).trim()] = lines[i].slice(idx + 1).trim();
    }
    return out;
  }

  function parseScamalytics(html) {
    if (!html) return null;
    var data = null;
    var mPre = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    if (mPre) {
      var raw = mPre[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").trim();
      data = safeJson(raw);
    }
    var mSc = html.match(/Fraud Score:\s*(\d+)/i);
    var score = data ? toNum(data.score) : (mSc ? toNum(mSc[1]) : null);
    if (score === null && !data) return null;
    return {
      score: score,
      risk: (data && data.risk) || "",
      blacklistedExternal: data ? Boolean(data.is_blacklisted_external) : false
    };
  }

  function parseIpapiAbuser(j) {
    if (!j || !j.company || typeof j.company.abuser_score !== "string") return null;
    var m = j.company.abuser_score.match(/([0-9.]+)\s*\(([^)]+)\)/);
    if (!m) return { text: j.company.abuser_score, score: null };
    var ratio = toNum(m[1]);
    var level = m[2].trim();
    var pct = ratio !== null ? (Math.round(ratio * 10000) / 100) + "%" : "?";
    var map = { "Very Low": 5, "Low": 20, "Elevated": 50, "High": 75, "Very High": 92 };
    return { text: pct + " " + level, score: map[level] !== undefined ? map[level] : null };
  }

  function explainDnsblCodes(zone, codes) {
    if (!codes || !codes.length) return "";
    var maps = {
      "dnsbl.dronebl.org": {
        "127.0.0.3": "IRC无人机",
        "127.0.0.5": "僵尸网络",
        "127.0.0.6": "暴力破解",
        "127.0.0.7": "DDoS无人机",
        "127.0.0.8": "开放SOCKS代理",
        "127.0.0.9": "开放HTTP代理",
        "127.0.0.10": "代理链/滥用代理",
        "127.0.0.13": "暴力破解攻击",
        "127.0.0.14": "开放Wingate代理",
        "127.0.0.15": "受控僵尸主机",
        "127.0.0.17": "自动识别僵尸网",
        "127.0.0.19": "滥用代理"
      },
      "zen.spamhaus.org": {
        "127.0.0.2": "SBL垃圾邮件源",
        "127.0.0.3": "CSS雪鞋垃圾邮件",
        "127.0.0.4": "XBL感染/僵尸主机",
        "127.0.0.5": "XBL感染/僵尸主机",
        "127.0.0.6": "XBL感染/僵尸主机",
        "127.0.0.7": "XBL感染/僵尸主机"
      },
      "cbl.abuseat.org": {
        "127.0.0.2": "恶意感染/垃圾邮件"
      },
      "tor.dan.me.uk": {
        "127.0.0.100": "Tor出口节点"
      }
    };
    var table = maps[zone];
    if (!table) return "";
    var labels = [];
    for (var i = 0; i < codes.length; i++) {
      var lbl = table[codes[i]];
      if (lbl && labels.indexOf(lbl) < 0) labels.push(lbl);
    }
    return labels.join("/");
  }

  function isDroneblProxyOnly(codes) {
    if (!codes || !codes.length) return false;
    var proxyCodes = { "127.0.0.8": 1, "127.0.0.9": 1, "127.0.0.10": 1, "127.0.0.14": 1, "127.0.0.19": 1 };
    for (var i = 0; i < codes.length; i++) {
      if (!proxyCodes[codes[i]]) return false;
    }
    return true;
  }

  function buildScenarios(ctx) {
    var out = [];
    var unlocks = ctx.unlocks || [];
    var hasUnlocks = unlocks.length > 0;
    function findU(k) {
      for (var i = 0; i < unlocks.length; i++) if (unlocks[i].k === k) return unlocks[i];
      return null;
    }

    // 1. AI 服务
    if (hasUnlocks) {
      var aiList = unlocks.filter(function (u) { return u.g === "ai" && u.k !== "google"; });
      var aiOk = aiList.filter(function (u) { return u.s === "ok"; }).length;
      var aiTot = aiList.length;
      var aiRating = aiOk === aiTot && aiTot > 0 ? "推荐" : (aiOk >= Math.ceil(aiTot * 0.6) ? "可用" : (aiOk > 0 ? "慎用" : "不推荐"));
      var aiCls = aiRating === "推荐" ? "bg" : (aiRating === "可用" ? "bi" : (aiRating === "慎用" ? "bw" : "bb"));
      out.push({ name: "AI 服务", rating: aiRating, cls: aiCls, note: aiOk + "/" + aiTot + " 解锁（含 ChatGPT/Claude/Gemini）" });
    } else {
      out.push({ name: "AI 服务", rating: "未测", cls: "bw", note: "当前模式跳过解锁检测" });
    }

    // 2. 国际流媒体
    if (hasUnlocks) {
      var mainKeys = ["netflix", "disney", "youtube", "prime", "spotify"];
      var mOk = 0, mPart = 0, mNotes = [];
      for (var mi = 0; mi < mainKeys.length; mi++) {
        var mu = findU(mainKeys[mi]);
        if (!mu) continue;
        if (mu.s === "ok") mOk++;
        else if (mu.s === "part") mPart++;
      }
      var nf = findU("netflix");
      if (nf) mNotes.push("NF:" + (nf.s === "ok" ? "全解锁" : (nf.s === "part" ? "自制剧" : "受限")));
      var dp = findU("disney");
      if (dp) mNotes.push("D+:" + (dp.s === "ok" ? "解锁" : "受限"));
      var yt = findU("youtube");
      if (yt) mNotes.push("YT:" + (yt.s === "ok" ? "解锁" : "受限"));
      var mdRating = mOk >= 4 ? "推荐" : (mOk + mPart >= 3 ? "可用" : (mOk + mPart >= 1 ? "慎用" : "不推荐"));
      var mdCls = mdRating === "推荐" ? "bg" : (mdRating === "可用" ? "bi" : (mdRating === "慎用" ? "bw" : "bb"));
      out.push({ name: "国际流媒体", rating: mdRating, cls: mdCls, note: mNotes.join(" · ") || (mOk + "/5 核心解锁") });
    } else {
      out.push({ name: "国际流媒体", rating: "未测", cls: "bw", note: "当前模式跳过解锁检测" });
    }

    // 3. 社交与搜索
    if (hasUnlocks) {
      var gg = findU("google"), tt = findU("tiktok"), rd = findU("reddit");
      var sOk = 0, sNotes = [];
      if (gg) { if (gg.s === "ok") sOk++; sNotes.push("Google:" + gg.note); }
      if (tt) { if (tt.s === "ok") sOk++; sNotes.push("TikTok:" + tt.note); }
      if (rd) { if (rd.s === "ok") sOk++; sNotes.push("Reddit:" + rd.note); }
      var sRating = (sOk === 3 && (ctx.score === null || ctx.score <= 69)) ? "推荐" : (sOk >= 2 ? "可用" : (sOk >= 1 ? "慎用" : "不推荐"));
      var sCls = sRating === "推荐" ? "bg" : (sRating === "可用" ? "bi" : (sRating === "慎用" ? "bw" : "bb"));
      out.push({ name: "社交与搜索", rating: sRating, cls: sCls, note: sNotes.join(" · ") });
    } else {
      out.push({ name: "社交与搜索", rating: "未测", cls: "bw", note: "当前模式跳过解锁检测" });
    }

    // 4. 强风控金融 / 绑卡
    var fReasons = [];
    if (ctx.dnsLeaked) fReasons.push("DNS泄漏");
    if (ctx.isNative === false) fReasons.push("广播IP");
    if (ctx.isDC && !ctx.isRes) fReasons.push("机房IDC");
    if (ctx.ipHits && ctx.ipHits.length) {
      for (var fi = 0; fi < ctx.ipHits.length && fi < 2; fi++) {
        var fh = ctx.ipHits[fi];
        fReasons.push("命中" + fh.name + (fh.reason && fh.reason !== "命中" ? "(" + fh.reason + ")" : ""));
      }
    }
    var fRating = "不推荐";
    if (ctx.score !== null && ctx.score <= 35 && ctx.isNative !== false && !ctx.hardCrit && (!ctx.ipHits || ctx.ipHits.length === 0) && !ctx.dnsLeaked) {
      fRating = "推荐";
    } else if (ctx.score !== null && ctx.score <= 45 && !ctx.hardCrit && (!ctx.ipHits || ctx.ipHits.length === 0) && !ctx.dnsLeaked) {
      fRating = "可用";
    } else if (ctx.score !== null && ctx.score <= 69 && !ctx.hardCrit) {
      fRating = "慎用";
    }
    var fCls = fRating === "推荐" ? "bg" : (fRating === "可用" ? "bi" : (fRating === "慎用" ? "bw" : "bb"));
    var fNote = fReasons.length ? fReasons.join(" · ") : (fRating === "推荐" ? "原生低风控，黑名单干净" : "PayPal/银行/敏感新号建议低分原生IP");
    out.push({ name: "强风控金融/绑卡", rating: fRating, cls: fCls, note: fNote });

    // 5. 链路与速度
    var cf = ctx.latency && ctx.latency[0] && ctx.latency[0].medianMs !== null ? ctx.latency[0] : null;
    var spd = ctx.speed && ctx.speed.ok ? ctx.speed : null;
    var lRating = "未测", lNotes = [];
    if (cf) lNotes.push("CF " + cf.medianMs + "ms(抖动" + cf.jitterMs + "ms)");
    if (spd) lNotes.push(spd.mbps + " Mbps");
    if (cf || spd) {
      if ((spd && spd.mbps >= 80) && (!cf || (cf.medianMs <= 300 && cf.jitterMs <= 150))) lRating = "推荐";
      else if ((!spd || spd.mbps >= 25) && (!cf || cf.medianMs <= 600)) lRating = "可用";
      else if ((!spd || spd.mbps >= 10) && (!cf || cf.medianMs <= 1200)) lRating = "慎用";
      else lRating = "不推荐";
    }
    var lCls = lRating === "推荐" ? "bg" : (lRating === "可用" ? "bi" : (lRating === "慎用" ? "bw" : "bb"));
    out.push({ name: "链路与速度", rating: lRating, cls: lCls, note: lNotes.length ? lNotes.join(" · ") : "当前模式跳过测速" });
    return out;
  }

  function checkDnsblAll(ipv4) {
    if (!ipv4 || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ipv4)) {
      return Promise.resolve({ total: DNSBL_ZONES.length, checked: 0, listedCount: 0, policyCount: 0, cleanCount: 0, skippedCount: DNSBL_ZONES.length, criticalListed: false, listed: [], policy: [], items: [] });
    }
    var rev = ipv4.split(".").reverse().join(".");
    var tasks = DNSBL_ZONES.map(function (z) {
      var qname = rev + "." + z.zone;
      var url = z.provider === "ali"
        ? "https://dns.alidns.com/resolve?name=" + encodeURIComponent(qname) + "&type=A"
        : "https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(qname) + "&type=A";
      var hdr = z.provider === "ali" ? { Accept: "application/json" } : { Accept: "application/dns-json" };
      // 阿里 DoH 走直连，Cloudflare DoH 走目标策略避免国内直连被墙
      var dnsPolicy = z.provider === "ali" ? "DIRECT" : targetGroup;
      return httpGet(url, { policy: dnsPolicy, timeout: 6, headers: hdr }).then(function (r) {
        if (!r.ok || r.status !== 200) return { name: z.name, zone: z.zone, status: "skipped", codes: [], critical: z.critical, reason: "超时" };
        var j = safeJson(r.data);
        if (!j) return { name: z.name, zone: z.zone, status: "skipped", codes: [], critical: z.critical, reason: "无效JSON" };
        var ds = Number(j.Status);
        var ans = [];
        if (Array.isArray(j.Answer)) {
          for (var i = 0; i < j.Answer.length; i++) {
            if (Number(j.Answer[i].type) === 1 && j.Answer[i].data) ans.push(String(j.Answer[i].data).trim());
          }
        }
        if (ds === 3 || (ds === 0 && !ans.length)) return { name: z.name, zone: z.zone, status: "clean", codes: [], critical: z.critical, reason: "干净" };
        if (ds === 0 && ans.length) {
          var isRefused = false, isFake = false, hits = [];
          for (var k = 0; k < ans.length; k++) {
            if (/^127\.255\.255\./.test(ans[k])) isRefused = true;
            else if (/^198\.18\./.test(ans[k])) isFake = true;
            else if (/^127\.0\.\d+\.\d+$/.test(ans[k])) hits.push(ans[k]);
          }
          if (isRefused) return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "限流拒查" };
          if (isFake) return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "Fake-IP" };
          if (hits.length) {
            if (z.zone === "zen.spamhaus.org" && hits.every(function (c) { return c === "127.0.0.10" || c === "127.0.0.11"; })) {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "家宽邮件策略(PBL，非滥用)" };
            }
            if (z.zone === "dnsbl.spfbl.net" && hits.every(function (c) { return c === "127.0.0.4"; })) {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "家宽/NAT策略(非滥用)" };
            }
            if (z.zone === "dnsbl-2.uceprotect.net") {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "同/24邻段连坐" };
            }
            var desc = explainDnsblCodes(z.zone, hits);
            var isCrit = z.critical;
            if (z.zone === "dnsbl.dronebl.org" && isDroneblProxyOnly(hits)) {
              isCrit = false;
            }
            return { name: z.name, zone: z.zone, status: "listed", codes: hits, critical: isCrit, reason: desc || "命中" };
          }
        }
        return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "S" + ds };
      });
    });
    return Promise.all(tasks).then(function (items) {
      var listed = [], policy = [], clean = 0, skipped = 0, crit = false;
      for (var i = 0; i < items.length; i++) {
        if (items[i].status === "listed") { listed.push(items[i]); if (items[i].critical) crit = true; }
        else if (items[i].status === "policy") policy.push(items[i]);
        else if (items[i].status === "clean") clean++;
        else skipped++;
      }
      return { total: items.length, checked: clean + listed.length + policy.length, listedCount: listed.length, policyCount: policy.length, cleanCount: clean, skippedCount: skipped, criticalListed: crit, listed: listed, policy: policy, items: items };
    });
  }

  function runLatency() {
    var targets = [
      { name: "Cloudflare", url: "https://cp.cloudflare.com/generate_204" },
      { name: "Google", url: "https://www.google.com/generate_204" },
      { name: "GitHub", url: "https://api.github.com/zen" }
    ];
    return Promise.all(targets.map(function (t) {
      var samples = [];
      function hit(n) {
        if (n <= 0) {
          if (!samples.length) return Promise.resolve({ name: t.name, medianMs: null, jitterMs: null, ok: 0, total: 3 });
          var s = samples.slice().sort(function (a, b) { return a - b; });
          var med = s[Math.floor(s.length / 2)];
          var jit = 0;
          if (samples.length > 1) {
            for (var j = 1; j < samples.length; j++) jit += Math.abs(samples[j] - samples[j - 1]);
            jit = Math.round(jit / (samples.length - 1));
          }
          return Promise.resolve({ name: t.name, medianMs: med, jitterMs: jit, ok: samples.length, total: 3 });
        }
        return httpGet(t.url, { timeout: 5 }).then(function (r) {
          if (r.ok && r.status > 0 && r.status < 500) samples.push(r.elapsedMs);
          return hit(n - 1);
        });
      }
      return hit(3);
    }));
  }

  function runUnlocks(exitCC) {
    function trace(host, blockMap) {
      return httpGet("https://" + host + "/cdn-cgi/trace", { timeout: 7 }).then(function (r) {
        if (!r.ok) return { s: "fail", cc: "", note: "不可达" };
        var m = /(?:^|\n)loc=([A-Za-z]{2})/.exec(r.data);
        if (!m) return { s: "warn", cc: "", note: "异常" };
        var cc = m[1].toUpperCase();
        return { s: blockMap[cc] ? "no" : "ok", cc: cc, note: blockMap[cc] ? "地区限制" : "已解锁" };
      });
    }
    var defs = [
      { k: "gpt_ios", n: "ChatGPT iOS", g: "ai", f: function () {
        return httpGet("https://ios.chat.openai.com/public-api/mobile/server_status/v1", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: "", note: "连接失败" };
          if (r.status === 200) return { s: "ok", cc: exitCC, note: "API 正常" };
          if (r.status === 403) return { s: /unsupported_country/i.test(r.data) ? "no" : "warn", cc: exitCC, note: /unsupported_country/i.test(r.data) ? "地区限制" : "403风控" };
          return { s: "warn", cc: exitCC, note: "HTTP " + r.status };
        });
      }},
      { k: "gpt_web", n: "ChatGPT Web", g: "ai", f: function () { return trace("chatgpt.com", AI_BLOCK); } },
      { k: "claude", n: "Claude", g: "ai", f: function () { return trace("claude.ai", AI_BLOCK); } },
      { k: "gemini", n: "Gemini", g: "ai", f: function () {
        return httpGet("https://gemini.google.com/app?hl=en", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (/isn.?t available in your|Gemini is not available/i.test(r.data)) return { s: "no", cc: exitCC, note: "地区限制" };
          return { s: AI_BLOCK[exitCC] ? "no" : "ok", cc: exitCC, note: AI_BLOCK[exitCC] ? "地区限制" : "已解锁" };
        });
      }},
      { k: "grok", n: "Grok", g: "ai", f: function () { return trace("grok.com", AI_BLOCK); } },
      { k: "sora", n: "Sora", g: "ai", f: function () { return trace("sora.chatgpt.com", AI_BLOCK); } },
      { k: "perplexity", n: "Perplexity", g: "ai", f: function () { return trace("www.perplexity.ai", AI_BLOCK); } },
      { k: "google", n: "Google 搜索", g: "ai", f: function () {
        return httpGet("https://www.google.com/search?q=test&hl=en", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (r.status === 429 || /unusual traffic|recaptcha/i.test(r.data)) return { s: "no", cc: exitCC, note: "弹验证码" };
          return { s: "ok", cc: exitCC, note: "免验证" };
        });
      }},
      { k: "netflix", n: "Netflix", g: "media", f: function () {
        return httpGet("https://www.netflix.com/title/81280792", { timeout: 9 }).then(function (r) {
          if (r.ok && r.status === 200 && !/Oh no! This title currently isn.t available/i.test(r.data)) {
            var m = /requestCountry":\s*\{[^}]*?"id":"([A-Z]{2})"/.exec(r.data);
            return { s: "ok", cc: m ? m[1] : exitCC, note: "全解锁" };
          }
          if (r.ok && r.status === 403) return { s: "no", cc: exitCC, note: "IP屏蔽" };
          return httpGet("https://www.netflix.com/title/80018499", { timeout: 8 }).then(function (r2) {
            if (r2.ok && r2.status === 200 && !/Oh no! This title currently isn.t available/i.test(r2.data)) {
              var m2 = /requestCountry":\s*\{[^}]*?"id":"([A-Z]{2})"/.exec(r2.data);
              return { s: "part", cc: m2 ? m2[1] : exitCC, note: "仅自制剧" };
            }
            return { s: "no", cc: exitCC, note: "地区限制" };
          });
        });
      }},
      { k: "disney", n: "Disney+", g: "media", f: function () {
        return httpGet("https://www.disneyplus.com/", { timeout: 10 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (/not available in your/i.test(r.data)) return { s: "no", cc: exitCC, note: "地区限制" };
          var m = /"location":"([A-Za-z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1].toUpperCase(), note: "已解锁" } : { s: "warn", cc: exitCC, note: "未识别" };
        });
      }},
      { k: "youtube", n: "YouTube", g: "media", f: function () {
        return httpGet("https://www.youtube.com/premium?hl=en", { timeout: 9 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (/Premium is not available/i.test(r.data)) return { s: "no", cc: exitCC, note: "地区限制" };
          var m = /"countryCode":"([A-Z]{2})"/.exec(r.data) || /"GL":"([A-Z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1], note: "已解锁" } : { s: "warn", cc: exitCC, note: "未识别" };
        });
      }},
      { k: "prime", n: "Prime Video", g: "media", f: function () {
        return httpGet("https://www.primevideo.com/", { timeout: 9 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          var m = /"currentTerritory":"([A-Za-z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1].toUpperCase(), note: "已解锁" } : { s: "no", cc: exitCC, note: "地区限制" };
        });
      }},
      { k: "spotify", n: "Spotify", g: "media", f: function () {
        return httpGet("https://spclient.wg.spotify.com/signup/public/v1/account?validate=1&email=probe%40example.com", { timeout: 8 }).then(function (r) {
          var m = /"country":"([A-Z]{2})"/.exec(r.data || "");
          return m ? { s: "ok", cc: m[1], note: "已解锁" } : { s: r.ok ? "warn" : "fail", cc: exitCC, note: "未识别" };
        });
      }},
      { k: "hbo", n: "HBO Max", g: "media", f: function () {
        return httpGet("https://www.max.com/", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          var m = /"languageVariables":\{"lang":"([a-z]{2})","country":"([a-z]{2})"/.exec(r.data);
          if (!m) return { s: "no", cc: exitCC, note: "地区限制" };
          var page = m[2].toUpperCase();
          if (exitCC && page === "US" && exitCC !== "US") return { s: "no", cc: exitCC, note: "地区限制" };
          return { s: "ok", cc: page, note: "已解锁" };
        });
      }},
      { k: "hulu", n: "Hulu", g: "media", f: function () {
        return httpGet("https://www.hulu.com/", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          return exitCC === "US" ? { s: "ok", cc: "US", note: "已解锁" } : { s: "no", cc: exitCC, note: "仅限美区" };
        });
      }},
      { k: "paramount", n: "Paramount+", g: "media", f: function () {
        return httpGet("https://www.paramountplus.com/", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          var m = /"region":"([A-Z]{2})"/.exec(r.data);
          if (m) return { s: "ok", cc: m[1], note: "已解锁" };
          return r.data.length < 300000 ? { s: "no", cc: exitCC, note: "地区限制" } : { s: "warn", cc: exitCC, note: "未识别" };
        });
      }},
      { k: "peacock", n: "Peacock", g: "media", f: function () {
        return httpGet("https://www.peacocktv.com/", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (/not available in your/i.test(r.data) || r.data.length < 300000) return { s: "no", cc: exitCC, note: "仅限美区" };
          return { s: "ok", cc: "US", note: "已解锁" };
        });
      }},
      { k: "viu", n: "Viu", g: "media", f: function () {
        return httpGet("https://www.viu.com/", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          var m = /\/ott\/([a-z]{2})\//.exec(r.data);
          if (m) {
            var cc = m[1].toUpperCase();
            return { s: VIU_OK[cc] ? "ok" : "no", cc: cc, note: VIU_OK[cc] ? "已解锁" : "地区限制" };
          }
          return { s: "no", cc: exitCC, note: "地区限制" };
        });
      }},
      { k: "abema", n: "Abema", g: "media", f: function () {
        return httpGet("https://api.abema.io/v1/ip/check?device=android", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          var j = safeJson(r.data);
          if (j && j.isoCountryCode === "JP") return { s: "ok", cc: "JP", note: "已解锁" };
          return { s: "no", cc: (j && j.isoCountryCode) || exitCC, note: "仅限日区" };
        });
      }},
      { k: "bahamut", n: "巴哈动画疯", g: "media", f: function () {
        return httpGet("https://ani.gamer.com.tw/ajax/movie_updates.php", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          return r.status === 200 ? { s: "ok", cc: "TW", note: "已解锁" } : { s: "no", cc: exitCC, note: "仅限台区" };
        });
      }},
      { k: "bili", n: "B站港澳台", g: "media", f: function () {
        return httpGet("https://api.bilibili.com/x/web-interface/zone", { timeout: 9 }).then(function (r) {
          var j = safeJson(r.data);
          var cn = (j && j.data && j.data.country) || "";
          if (cn === "香港" || cn === "台湾" || cn === "澳门") {
            return { s: "ok", cc: cn === "香港" ? "HK" : cn === "台湾" ? "TW" : "MO", note: "已解锁" };
          }
          return { s: r.ok ? "no" : "fail", cc: exitCC, note: r.ok ? "版权限制" : "不可达" };
        });
      }},
      { k: "tiktok", n: "TikTok", g: "social", f: function () {
        return httpGet("https://www.tiktok.com/cdn-cgi/trace", { timeout: 7 }).then(function (r) {
          var m = r.ok && /(?:^|\n)loc=([A-Za-z]{2})/.exec(r.data);
          if (m) {
            var cc = m[1].toUpperCase();
            return { s: (cc === "CN" || cc === "HK") ? "no" : "ok", cc: cc, note: (cc === "CN" || cc === "HK") ? "地区限制" : "已解锁" };
          }
          return httpGet("https://www.tiktok.com/", { timeout: 7 }).then(function (r2) {
            return r2.ok && r2.status === 200 ? { s: "ok", cc: exitCC, note: "可访问" } : { s: "fail", cc: exitCC, note: "不可达" };
          });
        });
      }},
      { k: "reddit", n: "Reddit", g: "social", f: function () {
        return httpGet("https://www.reddit.com/", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "不可达" };
          if (r.status === 403 || /whoa there, pardner/i.test(r.data)) return { s: "no", cc: exitCC, note: "IP屏蔽" };
          return r.status < 400 ? { s: "ok", cc: exitCC, note: "已解锁" } : { s: "warn", cc: exitCC, note: "HTTP " + r.status };
        });
      }}
    ];

    return new Promise(function (resolve) {
      var results = new Array(defs.length);
      var idx = 0, running = 0, done = 0, CONC = 6;
      function pump() {
        while (running < CONC && idx < defs.length) {
          (function (i) {
            running++;
            defs[i].f().then(function (res) {
              results[i] = { k: defs[i].k, n: defs[i].n, g: defs[i].g, s: res.s, cc: res.cc || "", note: res.note || "" };
              running--;
              done++;
              if (done >= defs.length) resolve(results);
              else pump();
            });
          })(idx++);
        }
      }
      pump();
    });
  }

  function runSpeedTest() {
    function probe(bytes, timeoutSec) {
      var url = "https://speed.cloudflare.com/__down?bytes=" + bytes;
      return httpGet(url, { timeout: timeoutSec, binaryMode: true, headers: { "User-Agent": UA, "Cache-Control": "no-cache" } }).then(function (r) {
        var got = r.byteLength || 0;
        if (!r.ok || r.status !== 200 || got < 1024 || r.elapsedMs <= 0) {
          return { ok: false, bytes: got, elapsedMs: r.elapsedMs || 0 };
        }
        return { ok: true, bytes: got, elapsedMs: r.elapsedMs };
      });
    }
    function buildResult(p) {
      var sec = p.elapsedMs / 1000;
      var mbps = Number(((p.bytes * 8) / sec / 1e6).toFixed(1));
      var mbs = Number((p.bytes / sec / 1048576).toFixed(2));
      var label = mbps >= 100 ? "极速" : (mbps >= 30 ? "流畅" : (mbps >= 10 ? "一般" : "偏慢"));
      var cls = mbps >= 100 ? "bg" : (mbps >= 30 ? "bi" : (mbps >= 10 ? "bw" : "bb"));
      var sizeLabel = p.bytes >= 1048576 ? (Math.round((p.bytes / 1048576) * 10) / 10) + " MB" : Math.round(p.bytes / 1024) + " KB";
      return { ok: true, bytes: p.bytes, sizeLabel: sizeLabel, elapsedMs: p.elapsedMs, mbps: mbps, mbs: mbs, label: label, cls: cls };
    }
    return probe(2097152, 8).then(function (p1) {
      if (!p1.ok) return { ok: false, mbps: null, mbs: null, label: "失败", cls: "bw", sizeLabel: "" };
      if (p1.bytes >= 500000 && p1.elapsedMs < 1500) {
        return probe(4194304, 10).then(function (p2) {
          return p2.ok ? buildResult(p2) : buildResult(p1);
        });
      }
      return buildResult(p1);
    });
  }

  function buildHtml(rep) {
    function bCls(v) {
      if (/极净|推荐|ok|clean|已解锁|全解锁|免验证|API 正常|可访问/.test(v)) return "bg";
      if (/良好|可用|part|仅自制剧/.test(v)) return "bi";
      if (/中等|慎用|warn|skipped|未知/.test(v)) return "bw";
      return "bb";
    }
    var srcRows = rep.sources.map(function (s) {
      return "<tr><th>" + esc(s.name) + "</th><td class=m>" + (s.score !== null ? esc(s.score) : "—") + "</td><td>" + esc(s.cc || "—") + "</td><td>" + esc(s.detail) + "</td></tr>";
    }).join("");
    var dnsRows = rep.dnsbl ? rep.dnsbl.items.map(function (z) {
      var lbl = z.status === "listed" ? "命中" : (z.status === "policy" ? "策略提示" : (z.status === "clean" ? "干净" : "跳过"));
      var cls = z.status === "listed" ? (z.critical ? "bb" : "bw") : (z.status === "policy" ? "bi" : (z.status === "clean" ? "bg" : "bw"));
      var note = z.codes.length ? (z.codes.join(",") + (z.reason && z.reason !== "命中" && z.reason !== "干净" ? " (" + z.reason + ")" : "")) : z.reason;
      return "<tr><th>" + esc(z.name) + "</th><td class=m>" + esc(z.zone) + "</td><td><span class='b " + cls + "'>" + lbl + "</span></td><td class=m>" + esc(note) + "</td></tr>";
    }).join("") : "";
    var scRows = rep.scenarios ? rep.scenarios.map(function (sc) {
      return "<tr><th>" + esc(sc.name) + "</th><td><span class='b " + esc(sc.cls) + "'>" + esc(sc.rating) + "</span></td><td>" + esc(sc.note) + "</td></tr>";
    }).join("") : "";
    var uRows = rep.unlocks ? rep.unlocks.map(function (u) {
      var lbl = u.s === "ok" ? "解锁" : (u.s === "part" ? "部分" : (u.s === "no" ? "受限" : "异常"));
      var cls = u.s === "ok" ? "bg" : (u.s === "part" ? "bi" : (u.s === "no" ? "bb" : "bw"));
      return "<tr><th>" + esc(u.n) + "</th><td><span class='b " + cls + "'>" + lbl + "</span></td><td class=m>" + esc(u.cc || "—") + "</td><td>" + esc(u.note) + "</td></tr>";
    }).join("") : "";
    var lRows = rep.latency ? rep.latency.map(function (t) {
      return "<tr><th>" + esc(t.name) + "</th><td class=m>" + (t.medianMs !== null ? t.medianMs + "ms" : "—") + "</td><td class=m>" + (t.jitterMs !== null ? t.jitterMs + "ms" : "—") + "</td><td class=m>" + t.ok + "/" + t.total + "</td></tr>";
    }).join("") : "";

    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>NodeAudit · ' + esc(rep.ip) + '</title>' +
      '<style>:root{color-scheme:light dark;--bg:#f4f6f9;--sf:#fff;--bd:#dce3ec;--tx:#0f172a;--mt:#526071;--ac:#0b5fff;--gd:#0f7b4b;--wn:#b45309;--bad:#c81e1e}@media(prefers-color-scheme:dark){:root{--bg:#0e131b;--sf:#161d29;--bd:#283344;--tx:#e6ecf4;--mt:#94a3b8;--ac:#5b9bff;--gd:#34d399;--wn:#fbbf24;--bad:#f87171}}*{box-sizing:border-box}body{margin:0;padding:16px;font-family:-apple-system,sans-serif;background:var(--bg);color:var(--tx);line-height:1.5;font-size:14px}.card{background:var(--sf);border:1px solid var(--bd);border-radius:12px;padding:14px 16px;margin-bottom:12px}.m{font-family:ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums}.h{display:flex;justify-content:space-between;align-items:center;gap:12px}.sc{font-size:34px;font-weight:700;color:' + esc(rep.color) + '}.b{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--bd);white-space:nowrap}.bg{color:var(--gd)}.bi{color:var(--ac)}.bw{color:var(--wn)}.bb{color:var(--bad)}.basis{margin-top:8px;font-size:12px;color:var(--mt)}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:6px 4px;border-bottom:1px solid var(--bd);text-align:left;vertical-align:middle}td,.kv>div{overflow-wrap:anywhere;word-break:break-word}tr:last-child th,tr:last-child td{border-bottom:0}h3{margin:0 0 8px;font-size:15px}.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px}</style></head><body>' +
      '<div class="card"><div class="h"><div><div style="font-size:20px;font-weight:700" class="m">' + esc(rep.flag ? rep.flag + " " : "") + esc(rep.ip) + '</div><div style="color:var(--mt);font-size:13px">' + esc(rep.node) + ' · ' + esc(rep.loc) + '</div><div style="color:var(--mt);font-size:12px" class="m">' + esc(rep.asn) + '</div></div><div style="text-align:right"><div class="sc m">' + esc(rep.score !== null ? rep.score : "—") + '</div><div style="font-size:12px;font-weight:600;color:' + esc(rep.color) + '">' + esc(rep.grade) + '</div></div></div><div style="margin-top:8px"><span class="b">' + esc(rep.native) + '</span> <span class="b">' + esc(rep.type) + '</span> <span class="b ' + (rep.dnsbl && rep.dnsbl.listedCount === 0 ? "bg" : (rep.dnsbl && rep.dnsbl.criticalListed ? "bb" : "bw")) + '">黑名单 ' + (rep.dnsbl ? rep.dnsbl.listedCount + "/" + rep.dnsbl.checked : "跳过") + '</span></div>' + (rep.scoreBasis ? '<div class="basis"><b>评分依据：</b>' + esc(rep.scoreBasis) + '</div>' : '') + '</div>' +
      (scRows ? '<div class="card"><h3>5 场景适配评级</h3><table>' + scRows + '</table></div>' : '') +
      '<div class="card"><h3>拓扑与双栈</h3><div class="kv"><div><b>直连入口：</b><span class="m">' + esc(rep.direct) + '</span></div><div><b>IPv6：</b><span class="m">' + esc(rep.v6) + '</span></div><div><b>DNS 出口：</b><span class="m">' + esc(rep.dns) + '</span></div><div><b>BGP/RIR：</b><span class="m">' + esc(rep.bgp) + '</span></div></div></div>' +
      '<div class="card"><h3>多库风控交叉（' + rep.sourcesOk + '/' + rep.sources.length + '）</h3><table>' + srcRows + '</table></div>' +
      (dnsRows ? '<div class="card"><h3>20 项 DNSBL 黑名单（' + rep.dnsbl.listedCount + ' 滥用命中' + (rep.dnsbl.policyCount ? ' · ' + rep.dnsbl.policyCount + ' 策略提示' : '') + '）</h3><table>' + dnsRows + '</table></div>' : '') +
      (uRows ? '<div class="card"><h3>23 项 AI / 流媒体 / 社交解锁</h3><table>' + uRows + '</table></div>' : '') +
      ((lRows || rep.speed) ? '<div class="card"><h3>链路延迟、抖动与下载测速</h3>' +
        (rep.speed ? (rep.speed.ok ? '<div style="margin-bottom:8px;font-size:14px;"><b>下载速率：</b><span class="m" style="font-weight:700;">' + esc(rep.speed.mbps) + ' Mbps</span> <span class="b ' + esc(rep.speed.cls) + '">' + esc(rep.speed.label) + '</span> <span style="color:var(--mt);font-size:12px;">(' + esc(rep.speed.mbs) + ' MB/s · 样本 ' + esc(rep.speed.sizeLabel) + ')</span></div>' : '<div style="margin-bottom:8px;font-size:13px;color:var(--mt);"><b>下载速率：</b>测速失败/超时</div>') : '') +
        (lRows ? '<table>' + lRows + '</table>' : '') + '</div>' : '') +
      '<div style="text-align:center;color:var(--mt);font-size:12px">NodeAudit Ultimate · ' + esc(rep.time) + ' · 耗时 ' + esc(rep.elapsed) + '</div></body></html>';
  }

  // ---------- 两阶段执行 ----------
  Promise.all([
    resolveLeaf(targetGroup, 0),
    httpGet("https://my.ippure.com/v1/info", { timeout: 8 }),
    httpGet("https://1.1.1.1/cdn-cgi/trace", { timeout: 6 }),
    httpGet("https://api6.ipify.org?format=json", { timeout: 5 }),
    httpGet("https://myip.ipip.net/json", { policy: "DIRECT", timeout: 6 }),
    httpGet("https://edns.ip-api.com/json", { timeout: 6 })
  ]).then(function (s1) {
    var actualNode = s1[0];
    var ippure = s1[1].ok && s1[1].status === 200 ? safeJson(s1[1].data) : null;
    var cf = s1[2].ok && s1[2].status === 200 ? parseCfTrace(s1[2].data) : {};
    var v6j = s1[3].ok && s1[3].status === 200 ? safeJson(s1[3].data) : null;
    var dirj = s1[4].ok && s1[4].status === 200 ? safeJson(s1[4].data) : null;
    var ednsj = s1[5].ok && s1[5].status === 200 ? safeJson(s1[5].data) : null;

    var ip = (ippure && ippure.ip) || cf.ip || "";
    if (!ip) {
      finish({
        title: "全能节点深度体检 · 失败",
        content: "策略：" + targetGroup + " → " + actualNode + "\n无法获取出口 IP，请检查节点是否在线。",
        icon: "wifi.exclamationmark",
        "icon-color": "#FF3B30"
      });
      return;
    }

    var prelimCC = ((ippure && ippure.countryCode) || cf.loc || "").toUpperCase();
    var enc = encodeURIComponent(ip);

    var tasks = [
      httpGet("https://api.ipquery.io/" + enc + "?format=json", { timeout: 8 }),
      httpGet("https://scamalytics.com/ip/" + enc, { timeout: 9 }),
      httpGet("https://api.ipapi.is/?q=" + enc, { timeout: 8 }),
      httpGet("https://api.ip2location.io/?ip=" + enc, { timeout: 8 }),
      httpGet("https://ipwho.is/" + enc, { timeout: 8 }),
      httpGet("http://ip-api.com/json/" + enc + "?lang=zh-CN&fields=status,country,countryCode,regionName,city,isp,org,as,mobile,proxy,hosting,reverse,query", { timeout: 8 }),
      httpGet("https://ipinfo.io/" + enc + "/json", { timeout: 8 }),
      httpGet("https://api.db-ip.com/v2/free/" + enc, { timeout: 8 }),
      httpGet("https://api.ip.sb/geoip/" + enc, { timeout: 8 }),
      httpGet("https://stat.ripe.net/data/network-info/data.json?resource=" + enc, { timeout: 8 }),
      httpGet("https://rdap.org/ip/" + enc, { timeout: 8 }),
      abuseKey ? httpGet("https://api.abuseipdb.com/api/v2/check?ipAddress=" + enc + "&maxAgeInDays=90", { timeout: 8, headers: { Key: abuseKey, Accept: "application/json" } }) : Promise.resolve(null),
      doDnsbl ? checkDnsblAll(ip) : Promise.resolve(null),
      doUnlock ? runUnlocks(prelimCC) : Promise.resolve(null),
      doLatency ? runLatency() : Promise.resolve(null)
    ];

    return Promise.all(tasks).then(function (s2) {
      return (doSpeed ? runSpeedTest() : Promise.resolve(null)).then(function (speed) {
      var ipquery = s2[0].ok && s2[0].status === 200 ? safeJson(s2[0].data) : null;
      var scam = s2[1].ok && s2[1].status === 200 ? parseScamalytics(s2[1].data) : null;
      var ipapiIs = s2[2].ok && s2[2].status === 200 ? safeJson(s2[2].data) : null;
      var ip2loc = s2[3].ok && s2[3].status === 200 ? safeJson(s2[3].data) : null;
      var ipwho = s2[4].ok && s2[4].status === 200 ? safeJson(s2[4].data) : null;
      var ipApi = s2[5].ok && s2[5].status === 200 ? safeJson(s2[5].data) : null;
      if (ipApi && ipApi.status !== "success") ipApi = null;
      var ipinfo = s2[6].ok && s2[6].status === 200 ? safeJson(s2[6].data) : null;
      var dbip = s2[7].ok && s2[7].status === 200 ? safeJson(s2[7].data) : null;
      var ipsb = s2[8].ok && s2[8].status === 200 ? safeJson(s2[8].data) : null;
      var ripe = s2[9].ok && s2[9].status === 200 ? safeJson(s2[9].data) : null;
      var rdap = s2[10].ok && s2[10].status === 200 ? safeJson(s2[10].data) : null;
      var abuseJ = s2[11] && s2[11].ok && s2[11].status === 200 ? safeJson(s2[11].data) : null;
      var abuse = abuseJ && abuseJ.data ? abuseJ.data : null;
      var dnsbl = s2[12];
      var unlocks = s2[13];
      var latency = s2[14];

      var cc = ((ippure && ippure.countryCode) || (ipApi && ipApi.countryCode) || (ipquery && ipquery.location && ipquery.location.country_code) || prelimCC || "").toUpperCase();
      var country = (ipApi && ipApi.country) || (ippure && ippure.country) || cc || "未知";
      var city = (ipApi && ipApi.city) || (ippure && ippure.city) || "";
      var loc = (flagOf(cc) ? flagOf(cc) + " " : "") + country + (city && city !== country ? " · " + city : "");

      var asnNum = (ippure && ippure.asn) || (ipapiIs && ipapiIs.asn && ipapiIs.asn.asn) || (ripe && ripe.data && ripe.data.asns && ripe.data.asns[0]) || "";
      var asnOrg = (ippure && ippure.asOrganization) || (ipapiIs && ipapiIs.asn && ipapiIs.asn.org) || (ipApi && ipApi.isp) || (ipwho && ipwho.connection && ipwho.connection.isp) || "";
      var asnStr = asnNum ? ("AS" + asnNum + (asnOrg ? " " + asnOrg : "")) : (asnOrg || "未知");

      var regCC = (rdap && rdap.country ? String(rdap.country) : "").toUpperCase();
      var nativeStr = "未知";
      var isNative = null;
      if (ippure && typeof ippure.isBroadcast === "boolean") {
        isNative = !ippure.isBroadcast;
        nativeStr = isNative ? "原生 IP" : ("广播 IP" + (regCC && regCC !== cc ? "(注册" + regCC + ")" : ""));
      } else if (regCC && cc) {
        isNative = regCC === cc;
        nativeStr = isNative ? "原生 IP" : "广播 IP(注册" + regCC + ")";
      }

      var isMobile = (ipquery && ipquery.risk && ipquery.risk.is_mobile) || (ipapiIs && ipapiIs.is_mobile) || (ipApi && ipApi.mobile);
      var isRes = (ippure && ippure.isResidential === true) || (ipwho && ipwho.connection && ipwho.connection.type === "isp");
      var isDC = (ippure && ippure.isResidential === false) || (ipquery && ipquery.risk && ipquery.risk.is_datacenter) || (ipapiIs && ipapiIs.is_datacenter) || (ipApi && ipApi.hosting);
      var typeStr = isMobile ? "移动蜂窝" : (isRes && !isDC ? "住宅家宽" : (isRes && isDC ? "家宽/混播" : (isDC ? "机房 IDC" : "类型未知")));

      var abuseParsed = parseIpapiAbuser(ipapiIs);
      var sources = [
        { name: "IPPure", score: ippure ? toNum(ippure.fraudScore) : null, cc: ippure && ippure.countryCode || "", detail: ippure ? ((ippure.isResidential ? "住宅" : "机房") + "/" + (ippure.isBroadcast ? "广播" : "原生")) : "超时" },
        { name: "IPQuery", score: ipquery && ipquery.risk ? toNum(ipquery.risk.risk_score) : null, cc: ipquery && ipquery.location && ipquery.location.country_code || "", detail: ipquery && ipquery.risk ? (([ipquery.risk.is_vpn && "VPN", ipquery.risk.is_proxy && "Proxy", ipquery.risk.is_tor && "Tor", ipquery.risk.is_datacenter && "机房"].filter(Boolean).join("/")) || "干净") : "超时" },
        { name: "Scamalytics", score: scam ? scam.score : null, cc: "", detail: scam ? (scam.risk + (scam.blacklistedExternal ? "/黑名单" : "")) : "超时" },
        { name: "ipapi.is", score: abuseParsed ? abuseParsed.score : null, cc: ipapiIs && ipapiIs.location && ipapiIs.location.country_code || "", detail: abuseParsed ? abuseParsed.text : "超时" },
        { name: "IP2Location", score: null, cc: ip2loc && ip2loc.country_code || "", detail: ip2loc ? (ip2loc.is_proxy ? "Proxy" : "未标代理") : "超时" },
        { name: "ipwho.is", score: null, cc: ipwho && ipwho.country_code || "", detail: ipwho && ipwho.connection ? ("类型:" + (ipwho.connection.type || "—")) : "超时" },
        { name: "ip-api", score: null, cc: ipApi && ipApi.countryCode || "", detail: ipApi ? (([ipApi.hosting && "IDC", ipApi.proxy && "Proxy", ipApi.mobile && "Mobile"].filter(Boolean).join("/")) || "普通") : "超时" },
        { name: "IPinfo", score: null, cc: ipinfo && ipinfo.country || "", detail: ipinfo ? (ipinfo.hostname ? "PTR:" + ipinfo.hostname : (ipinfo.org || "正常")) : "超时" },
        { name: "DB-IP", score: null, cc: dbip && dbip.countryCode || "", detail: dbip ? (dbip.countryCode || "正常") : "超时" },
        { name: "ip.sb", score: null, cc: ipsb && ipsb.country_code || "", detail: ipsb ? ("AS" + (ipsb.asn || "?")) : "超时" }
      ];
      if (abuse) {
        sources.push({ name: "AbuseIPDB", score: toNum(abuse.abuseConfidenceScore), cc: abuse.countryCode || "", detail: "举报 " + (abuse.totalReports || 0) + " 次" });
      }
      var sourcesOk = sources.filter(function (s) { return s.detail !== "超时"; }).length;

      var nums = [];
      for (var i = 0; i < sources.length; i++) {
        if (sources[i].score !== null && isFinite(sources[i].score)) nums.push(sources[i].score);
      }
      var baseScore = null;
      if (nums.length) {
        var mx = Math.max.apply(null, nums);
        var avg = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
        baseScore = Math.round(mx * 0.6 + avg * 0.4);
      }
      var score = baseScore;
      var ipHits = dnsbl ? dnsbl.listed : [];
      var critNames = ipHits.filter(function (x) { return x.critical; }).map(function (x) {
        return x.name + (x.reason && x.reason !== "命中" ? "(" + x.reason + ")" : "");
      });
      var escReasons = [];
      var hasTor = (ipquery && ipquery.risk && ipquery.risk.is_tor) || (ipapiIs && ipapiIs.is_tor) || ipHits.some(function (x) { return x.zone === "tor.dan.me.uk"; });
      if (hasTor) escReasons.push("Tor出口");
      if (ipapiIs && ipapiIs.is_abuser) escReasons.push("ipapi.is滥用标记");
      if (scam && scam.blacklistedExternal) escReasons.push("Scamalytics外部黑名单");
      if (dnsbl && dnsbl.criticalListed && critNames.length) escReasons.push("核心黑名单(" + critNames.join("/") + ")");
      var hardCrit = hasTor || (ipapiIs && ipapiIs.is_abuser) || (scam && scam.blacklistedExternal) || (dnsbl && dnsbl.criticalListed);
      var neighborHit = dnsbl && dnsbl.policy ? dnsbl.policy.some(function (x) { return x.zone === "dnsbl-2.uceprotect.net"; }) : false;

      if (hardCrit || ipHits.length >= 2) {
        if (ipHits.length >= 2 && !hardCrit) escReasons.push("多库黑名单命中(" + ipHits.length + "项)");
        if (score === null || score < 80) score = 80;
      } else if (ipHits.length === 1) {
        var singleHit = ipHits[0];
        escReasons.push(singleHit.name + (singleHit.reason && singleHit.reason !== "命中" ? "(" + singleHit.reason + ")" : ""));
        if (score === null || score < 55) score = 55;
      } else if (neighborHit) {
        escReasons.push("邻段连坐(UCEPROTECT L2)");
        if (score === null || score < 28) score = 28;
      }

      var escalated = escReasons.length > 0 && (baseScore === null || score > baseScore);
      var scoreBasis = escalated
        ? ("基础分 " + (baseScore !== null ? baseScore : "—") + " · 触发 " + escReasons.join(" + ") + " → 保底 " + score)
        : (nums.length ? ("多库加权评分（最高×0.6 + 均值×0.4，共 " + nums.length + " 库参与，无黑名单加权）") : "暂无可用评分库");

      var grade = "未知", icon = "shield.lefthalf.filled", color = "#8E8E93";
      if (score !== null) {
        if (score <= 15 && !hardCrit) { grade = "极净"; icon = "checkmark.shield.fill"; color = "#34C759"; }
        else if (score <= 39 && !hardCrit) { grade = "良好"; icon = "checkmark.shield"; color = "#30D158"; }
        else if (score <= 69) { grade = "中等风险"; icon = "exclamationmark.shield.fill"; color = "#FF9500"; }
        else { grade = "高风险"; icon = "xmark.shield.fill"; color = "#FF3B30"; }
      }

      var directStr = dirj && dirj.ret === "ok" && dirj.data ? (maskIp(dirj.data.ip) + " " + (dirj.data.location || []).filter(Boolean).slice(0, 3).join("")) : "未获取";
      var v6Str = v6j && v6j.ip && String(v6j.ip).indexOf(":") >= 0 ? maskIp(v6j.ip) : "仅 IPv4";
      var dnsLeaked = Boolean(ednsj && ednsj.dns && ednsj.dns.geo && cc !== "CN" && CN_ISP_RE.test(ednsj.dns.geo));
      var dnsStr = ednsj && ednsj.dns ? (maskIp(ednsj.dns.ip) + " · " + (ednsj.dns.geo || "")) : "未获取";
      if (dnsLeaked) dnsStr += " ⚠️泄漏";
      var bgpStr = ((ripe && ripe.data && ripe.data.prefix) || "—") + (regCC ? " · " + regCC : "");

      var scenarios = buildScenarios({
        unlocks: unlocks,
        score: score,
        isNative: isNative,
        isRes: Boolean(isRes),
        isDC: Boolean(isDC),
        hardCrit: Boolean(hardCrit),
        ipHits: ipHits,
        dnsLeaked: dnsLeaked,
        latency: latency,
        speed: speed
      });

      var elapsed = ((Date.now() - startedAt) / 1000).toFixed(1) + "s";
      var html = buildHtml({
        ip: maskIp(ip), flag: flagOf(cc), loc: loc, node: actualNode, asn: asnStr,
        native: nativeStr, type: typeStr, score: score, scoreBasis: scoreBasis, scenarios: scenarios, grade: grade, color: color,
        direct: directStr, v6: v6Str, dns: dnsStr, bgp: bgpStr,
        sources: sources, sourcesOk: sourcesOk, dnsbl: dnsbl, unlocks: unlocks, latency: latency, speed: speed,
        time: nowText(), elapsed: elapsed
      });
      try { $persistentStore.write(html, STORE_KEY); } catch (e) {}

      var scoreSummary = [];
      for (var sIdx = 0; sIdx < Math.min(4, sources.length); sIdx++) {
        if (sources[sIdx].score !== null) scoreSummary.push(sources[sIdx].name + " " + sources[sIdx].score);
      }

      var lines = [];
      lines.push("节点：" + actualNode);
      lines.push("出口：" + maskIp(ip) + " · " + loc);
      lines.push("网络：" + asnStr);
      lines.push("属性：" + nativeStr + " · " + typeStr);
      lines.push("评分：" + (scoreSummary.length ? scoreSummary.join(" | ") : "无评分") + "（" + sourcesOk + "/" + sources.length + "库）");
      if (escalated) lines.push("依据：" + scoreBasis);
      if (dnsbl) lines.push("黑名单：" + (dnsbl.listedCount === 0 ? "✅ " : (dnsbl.criticalListed ? "🚨 " : "⚠️ ")) + dnsbl.listedCount + "/" + dnsbl.checked + " 滥用" + (dnsbl.listed.length ? " (" + dnsbl.listed.map(function (x) { return x.name + (x.reason && x.reason !== "命中" ? "(" + x.reason + ")" : ""); }).slice(0, 3).join(",") + ")" : "") + (dnsbl.policy && dnsbl.policy.length ? "（策略提示: " + dnsbl.policy.map(function (x) { return x.name; }).join(",") + "）" : ""));
      lines.push("双栈/DNS：" + v6Str + " | DNS " + (ednsj && ednsj.dns ? ednsj.dns.geo : "—"));
      if (unlocks) {
        var aiOk = unlocks.filter(function (u) { return u.g === "ai" && u.s === "ok"; }).length;
        var aiTot = unlocks.filter(function (u) { return u.g === "ai"; }).length;
        var mdOk = unlocks.filter(function (u) { return u.g !== "ai" && (u.s === "ok" || u.s === "part"); }).length;
        var mdTot = unlocks.filter(function (u) { return u.g !== "ai"; }).length;
        lines.push("解锁：AI " + aiOk + "/" + aiTot + " · 影音社交 " + mdOk + "/" + mdTot);
      }
      if (speed) {
        lines.push("测速：" + (speed.ok ? (speed.mbps + " Mbps (" + speed.mbs + " MB/s · " + speed.label + ")") : "失败/超时"));
      }
      if (latency && latency[0] && latency[0].medianMs !== null) {
        lines.push("延迟：CF " + latency[0].medianMs + "ms (抖动 " + latency[0].jitterMs + "ms)");
      }
      lines.push("报告：http://purity.test/report · " + elapsed + " · " + nowText());

      if (notifyReport && typeof $notification !== "undefined" && $notification.post) {
        try {
          $notification.post(
            "节点体检 · " + grade + (score !== null ? " (" + score + ")" : ""),
            actualNode + " · " + maskIp(ip),
            "点击查看完整可视化深度报告（10库 + 20黑名单 + 23解锁）",
            { action: "open-url", url: "http://purity.test/report" }
          );
        } catch (e) {}
      }

      finish({
        title: "全能体检 · " + grade + (score !== null ? " (" + score + "/100)" : ""),
        content: lines.join("\n"),
        icon: icon,
        "icon-color": color
      });
      });
    });
  }).catch(function (e) {
    finish({
      title: "全能节点深度体检 · 异常",
      content: "策略：" + targetGroup + "\n错误：" + String(e && e.message ? e.message : e),
      icon: "exclamationmark.triangle.fill",
      "icon-color": "#FF3B30"
    });
  });
})();
