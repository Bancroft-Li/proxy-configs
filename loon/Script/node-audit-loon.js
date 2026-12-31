// NodeAudit Ultimate v2.0.0 — Loon 3.5+ 原生终极节点体检脚本
// 兼容 Loon Script v2 对象参数 ({${maskIP}, ...}) 与字符串参数 ("mode=fast" / "mode=unlock")
// 直接通过 $done({ title, htmlMessage }) 弹出高颜值自适应深浅色完整报告。

(function () {
  "use strict";

  var startedAt = Date.now();
  var finished = false;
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

  // 参数解析：兼容 Object 与 String
  var cfg = {
    mode: "full",
    maskIP: false,
    checkDNSBL: true,
    checkUnlock: true,
    checkLatency: true,
    checkSpeed: true,
    notify: false,
    abuseKey: ""
  };
  if (typeof $argument !== "undefined" && $argument !== null) {
    if (typeof $argument === "object") {
      if ($argument.mode) cfg.mode = String($argument.mode).toLowerCase();
      if ($argument.maskIP !== undefined) cfg.maskIP = Boolean($argument.maskIP);
      if ($argument.checkDNSBL !== undefined) cfg.checkDNSBL = Boolean($argument.checkDNSBL);
      if ($argument.checkUnlock !== undefined) cfg.checkUnlock = Boolean($argument.checkUnlock);
      if ($argument.checkLatency !== undefined) cfg.checkLatency = Boolean($argument.checkLatency);
      if ($argument.checkSpeed !== undefined) cfg.checkSpeed = Boolean($argument.checkSpeed);
      if ($argument.notify !== undefined) cfg.notify = Boolean($argument.notify);
      if ($argument.abuseKey) cfg.abuseKey = String($argument.abuseKey).trim();
    } else {
      var raw = String($argument);
      var pairs = raw.split("&");
      for (var i = 0; i < pairs.length; i++) {
        var eq = pairs[i].indexOf("=");
        if (eq > 0) {
          var k = pairs[i].slice(0, eq).trim();
          var v = pairs[i].slice(eq + 1).trim();
          if (k === "mode") cfg.mode = v.toLowerCase();
          if (k === "maskIP") cfg.maskIP = v === "true";
          if (k === "checkSpeed") cfg.checkSpeed = v !== "false";
        }
      }
    }
  }
  if (cfg.mode === "fast") {
    cfg.checkUnlock = false;
    cfg.checkLatency = false;
    cfg.checkSpeed = false;
  } else if (cfg.mode === "unlock") {
    cfg.checkDNSBL = false;
    cfg.checkLatency = false;
    cfg.checkSpeed = false;
    cfg.checkUnlock = true;
  }

  // 读取 Loon 运行上下文
  var env = typeof $environment !== "undefined" && $environment ? $environment : {};
  var params = typeof env.params === "string" ? { node: env.params } : (env.params || {});
  var nodeInfo = params.nodeInfo || {};
  var targetNode = params.node || nodeInfo.name || params.policyGroup || "";
  var nodeServer = nodeInfo.address ? (nodeInfo.address + (nodeInfo.port ? ":" + nodeInfo.port : "") + (nodeInfo.type ? " · " + nodeInfo.type : "")) : "未提供入口地址";

  var globalTimer = setTimeout(function () {
    finish({
      title: " ",
      htmlMessage: '<div style="margin:0;padding:0;font-family:-apple-system;font-size:13px;text-align:center;"><b style="font-size:15px;color:#d97706;">节点体检超时</b><br><br><span style="color:#6b7280;">目标节点 ' + esc(targetNode || "当前节点") + ' 响应过慢，请更换节点或改用「极速纯净度体检」。</span></div>'
    });
  }, cfg.mode === "fast" ? 40000 : 80000);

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
    if (!cfg.maskIP || !ip) return ip || "未知";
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
    var isDirect = opts.node === "DIRECT";
    return new Promise(function (resolve) {
      function execute() {
        var t0 = Date.now();
        var done = false;
        function settle(o) {
          if (done) return;
          done = true;
          if (!isDirect) {
            activeProxy--;
            pumpProxyQueue();
          }
          resolve(o);
        }
        var tmMs = (opts.timeout || 8) * 1000;
        var req = {
          url: url,
          timeout: tmMs,
          headers: opts.headers || { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }
        };
        if (/^https:/i.test(url)) req.alpn = "h2";
        if (opts.binaryMode) req["binary-mode"] = true;
        if (isDirect) req.node = "DIRECT";
        else if (targetNode) req.node = targetNode;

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
    return { score: score, risk: (data && data.risk) || "", blacklistedExternal: data ? Boolean(data.is_blacklisted_external) : false };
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

  function checkDnsblAll(ipv4) {
    if (!ipv4 || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ipv4)) {
      return Promise.resolve({ total: DNSBL_ZONES.length, checked: 0, listedCount: 0, policyCount: 0, cleanCount: 0, skippedCount: DNSBL_ZONES.length, criticalListed: false, listed: [], policy: [], items: [] });
    }
    var rev = ipv4.split(".").reverse().join(".");
    return Promise.all(DNSBL_ZONES.map(function (z) {
      var qname = rev + "." + z.zone;
      var url = z.provider === "ali"
        ? "https://dns.alidns.com/resolve?name=" + encodeURIComponent(qname) + "&type=A"
        : "https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(qname) + "&type=A";
      var hdr = z.provider === "ali" ? { Accept: "application/json" } : { Accept: "application/dns-json" };
      // 阿里 DoH 走直连，Cloudflare DoH 走目标节点避免国内直连被墙
      return httpGet(url, { node: z.provider === "ali" ? "DIRECT" : undefined, timeout: 5, headers: hdr }).then(function (r) {
        if (!r.ok || r.status !== 200) return { name: z.name, zone: z.zone, status: "skipped", codes: [], critical: z.critical, reason: "超时" };
        var j = safeJson(r.data);
        if (!j) return { name: z.name, zone: z.zone, status: "skipped", codes: [], critical: z.critical, reason: "解析错" };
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
          if (isRefused) return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "限流" };
          if (isFake) return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "Fake-IP" };
          if (hits.length) {
            if (z.zone === "zen.spamhaus.org" && hits.every(function (c) { return c === "127.0.0.10" || c === "127.0.0.11"; })) {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "家宽策略(PBL)" };
            }
            if (z.zone === "dnsbl.spfbl.net" && hits.every(function (c) { return c === "127.0.0.4"; })) {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "家宽/NAT策略" };
            }
            if (z.zone === "dnsbl-2.uceprotect.net") {
              return { name: z.name, zone: z.zone, status: "policy", codes: hits, critical: false, reason: "同/24邻段连坐" };
            }
            return { name: z.name, zone: z.zone, status: "listed", codes: hits, critical: z.critical, reason: "命中" };
          }
        }
        return { name: z.name, zone: z.zone, status: "skipped", codes: ans, critical: z.critical, reason: "S" + ds };
      });
    })).then(function (items) {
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
      var arr = [];
      function step(n) {
        if (n <= 0) {
          if (!arr.length) return Promise.resolve({ name: t.name, med: null, jit: null, ok: 0 });
          var s = arr.slice().sort(function (a, b) { return a - b; });
          var med = s[Math.floor(s.length / 2)];
          var jit = 0;
          if (arr.length > 1) {
            for (var j = 1; j < arr.length; j++) jit += Math.abs(arr[j] - arr[j - 1]);
            jit = Math.round(jit / (arr.length - 1));
          }
          return Promise.resolve({ name: t.name, med: med, jit: jit, ok: arr.length });
        }
        return httpGet(t.url, { timeout: 5 }).then(function (r) {
          if (r.ok && r.status > 0 && r.status < 500) arr.push(r.elapsedMs);
          return step(n - 1);
        });
      }
      return step(3);
    }));
  }

  function speedGrade(mbps) {
    if (mbps >= 100) return { label: "极速", color: "#16a34a" };
    if (mbps >= 30) return { label: "流畅", color: "#0284c7" };
    if (mbps >= 10) return { label: "一般", color: "#d97706" };
    return { label: "偏慢", color: "#dc2626" };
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
      var g = speedGrade(mbps);
      var sizeLabel = p.bytes >= 1048576 ? (Math.round((p.bytes / 1048576) * 10) / 10) + "MB" : Math.round(p.bytes / 1024) + "KB";
      return { ok: true, bytes: p.bytes, sizeLabel: sizeLabel, elapsedMs: p.elapsedMs, mbps: mbps, mbs: mbs, label: g.label, color: g.color };
    }
    return probe(2097152, 8).then(function (p1) {
      if (!p1.ok) return { ok: false, mbps: null, mbs: null, label: "失败", color: "#6b7280", sizeLabel: "" };
      if (p1.bytes >= 500000 && p1.elapsedMs < 1500) {
        return probe(8388608, 10).then(function (p2) {
          return p2.ok ? buildResult(p2) : buildResult(p1);
        });
      }
      return buildResult(p1);
    });
  }

  function runUnlocks(exitCC) {
    function trace(host, blk) {
      return httpGet("https://" + host + "/cdn-cgi/trace", { timeout: 7 }).then(function (r) {
        if (!r.ok) return { s: "fail", cc: "", note: "不可达" };
        var m = /(?:^|\n)loc=([A-Za-z]{2})/.exec(r.data);
        if (!m) return { s: "warn", cc: "", note: "异常" };
        var cc = m[1].toUpperCase();
        return { s: blk[cc] ? "no" : "ok", cc: cc, note: blk[cc] ? "受限" : "解锁" };
      });
    }
    var defs = [
      { n: "ChatGPT iOS", g: "ai", f: function () {
        return httpGet("https://ios.chat.openai.com/public-api/mobile/server_status/v1", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: "", note: "失败" };
          if (r.status === 200) return { s: "ok", cc: exitCC, note: "正常" };
          return { s: "no", cc: exitCC, note: r.status === 403 ? "风控/受限" : "HTTP " + r.status };
        });
      }},
      { n: "ChatGPT Web", g: "ai", f: function () { return trace("chatgpt.com", AI_BLOCK); } },
      { n: "Claude", g: "ai", f: function () { return trace("claude.ai", AI_BLOCK); } },
      { n: "Gemini", g: "ai", f: function () {
        return httpGet("https://gemini.google.com/app?hl=en", { timeout: 8 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "失败" };
          if (/isn.?t available in your|Gemini is not available/i.test(r.data)) return { s: "no", cc: exitCC, note: "受限" };
          return { s: AI_BLOCK[exitCC] ? "no" : "ok", cc: exitCC, note: AI_BLOCK[exitCC] ? "受限" : "解锁" };
        });
      }},
      { n: "Grok", g: "ai", f: function () { return trace("grok.com", AI_BLOCK); } },
      { n: "Sora", g: "ai", f: function () { return trace("sora.chatgpt.com", AI_BLOCK); } },
      { n: "Perplexity", g: "ai", f: function () { return trace("www.perplexity.ai", AI_BLOCK); } },
      { n: "Google 搜索", g: "ai", f: function () {
        return httpGet("https://www.google.com/search?q=test&hl=en", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "失败" };
          if (r.status === 429 || /unusual traffic|recaptcha/i.test(r.data)) return { s: "no", cc: exitCC, note: "验证码" };
          return { s: "ok", cc: exitCC, note: "免验证" };
        });
      }},
      { n: "Netflix", g: "media", f: function () {
        return httpGet("https://www.netflix.com/title/81280792", { timeout: 9 }).then(function (r) {
          if (r.ok && r.status === 200 && !/Oh no! This title currently isn.t available/i.test(r.data)) {
            var m = /requestCountry":\s*\{[^}]*?"id":"([A-Z]{2})"/.exec(r.data);
            return { s: "ok", cc: m ? m[1] : exitCC, note: "全解锁" };
          }
          if (r.ok && r.status === 403) return { s: "no", cc: exitCC, note: "屏蔽" };
          return httpGet("https://www.netflix.com/title/80018499", { timeout: 8 }).then(function (r2) {
            if (r2.ok && r2.status === 200 && !/Oh no! This title currently isn.t available/i.test(r2.data)) {
              var m2 = /requestCountry":\s*\{[^}]*?"id":"([A-Z]{2})"/.exec(r2.data);
              return { s: "part", cc: m2 ? m2[1] : exitCC, note: "仅自制" };
            }
            return { s: "no", cc: exitCC, note: "受限" };
          });
        });
      }},
      { n: "Disney+", g: "media", f: function () {
        return httpGet("https://www.disneyplus.com/", { timeout: 10 }).then(function (r) {
          var m = r.ok && /"location":"([A-Za-z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1].toUpperCase(), note: "解锁" } : { s: r.ok ? "no" : "fail", cc: exitCC, note: r.ok ? "受限" : "失败" };
        });
      }},
      { n: "YouTube", g: "media", f: function () {
        return httpGet("https://www.youtube.com/premium?hl=en", { timeout: 9 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "失败" };
          if (/Premium is not available/i.test(r.data)) return { s: "no", cc: exitCC, note: "受限" };
          var m = /"countryCode":"([A-Z]{2})"/.exec(r.data) || /"GL":"([A-Z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1], note: "解锁" } : { s: "warn", cc: exitCC, note: "未知" };
        });
      }},
      { n: "Prime Video", g: "media", f: function () {
        return httpGet("https://www.primevideo.com/", { timeout: 9 }).then(function (r) {
          var m = r.ok && /"currentTerritory":"([A-Za-z]{2})"/.exec(r.data);
          return m ? { s: "ok", cc: m[1].toUpperCase(), note: "解锁" } : { s: "no", cc: exitCC, note: "受限" };
        });
      }},
      { n: "Spotify", g: "media", f: function () {
        return httpGet("https://spclient.wg.spotify.com/signup/public/v1/account?validate=1&email=probe%40example.com", { timeout: 8 }).then(function (r) {
          var m = /"country":"([A-Z]{2})"/.exec(r.data || "");
          return m ? { s: "ok", cc: m[1], note: "解锁" } : { s: "warn", cc: exitCC, note: "未知" };
        });
      }},
      { n: "HBO Max", g: "media", f: function () {
        return httpGet("https://www.max.com/", { timeout: 8 }).then(function (r) {
          var m = r.ok && /"languageVariables":\{"lang":"([a-z]{2})","country":"([a-z]{2})"/.exec(r.data);
          if (!m) return { s: "no", cc: exitCC, note: "受限" };
          var pg = m[2].toUpperCase();
          if (exitCC && pg === "US" && exitCC !== "US") return { s: "no", cc: exitCC, note: "受限" };
          return { s: "ok", cc: pg, note: "解锁" };
        });
      }},
      { n: "Hulu", g: "media", f: function () {
        return httpGet("https://www.hulu.com/", { timeout: 7 }).then(function (r) {
          return (r.ok && exitCC === "US") ? { s: "ok", cc: "US", note: "解锁" } : { s: "no", cc: exitCC, note: "仅美区" };
        });
      }},
      { n: "Paramount+", g: "media", f: function () {
        return httpGet("https://www.paramountplus.com/", { timeout: 8 }).then(function (r) {
          var m = r.ok && /"region":"([A-Z]{2})"/.exec(r.data);
          if (m) return { s: "ok", cc: m[1], note: "解锁" };
          return { s: "no", cc: exitCC, note: "受限" };
        });
      }},
      { n: "Peacock", g: "media", f: function () {
        return httpGet("https://www.peacocktv.com/", { timeout: 8 }).then(function (r) {
          return (r.ok && r.data.length >= 300000 && !/not available in your/i.test(r.data)) ? { s: "ok", cc: "US", note: "解锁" } : { s: "no", cc: exitCC, note: "仅美区" };
        });
      }},
      { n: "Viu", g: "media", f: function () {
        return httpGet("https://www.viu.com/", { timeout: 8 }).then(function (r) {
          var m = r.ok && /\/ott\/([a-z]{2})\//.exec(r.data);
          if (m) { var cc = m[1].toUpperCase(); return { s: VIU_OK[cc] ? "ok" : "no", cc: cc, note: VIU_OK[cc] ? "解锁" : "受限" }; }
          return { s: "no", cc: exitCC, note: "受限" };
        });
      }},
      { n: "Abema", g: "media", f: function () {
        return httpGet("https://abema.tv/", { timeout: 7 }).then(function (r) {
          var m = r.ok && /__CLIENT_REGION__\s*=\s*\{[^}]*"isoCountryCode":"([A-Z]{2})"/.exec(r.data);
          return (m && m[1] === "JP") ? { s: "ok", cc: "JP", note: "解锁" } : { s: "no", cc: exitCC, note: "仅日区" };
        });
      }},
      { n: "巴哈动画疯", g: "media", f: function () {
        return httpGet("https://ani.gamer.com.tw/ajax/movie_updates.php", { timeout: 7 }).then(function (r) {
          return (r.ok && r.status === 200) ? { s: "ok", cc: "TW", note: "解锁" } : { s: "no", cc: exitCC, note: "仅台区" };
        });
      }},
      { n: "B站港澳台", g: "media", f: function () {
        return httpGet("https://api.bilibili.com/x/web-interface/zone", { timeout: 7 }).then(function (r) {
          var j = safeJson(r.data);
          var cn = (j && j.data && j.data.country) || "";
          if (cn === "香港" || cn === "台湾" || cn === "澳门") return { s: "ok", cc: cn === "香港" ? "HK" : cn === "台湾" ? "TW" : "MO", note: "解锁" };
          return { s: "no", cc: exitCC, note: "版权限" };
        });
      }},
      { n: "TikTok", g: "social", f: function () {
        return httpGet("https://www.tiktok.com/cdn-cgi/trace", { timeout: 7 }).then(function (r) {
          var m = r.ok && /(?:^|\n)loc=([A-Za-z]{2})/.exec(r.data);
          if (m) { var cc = m[1].toUpperCase(); return { s: (cc === "CN" || cc === "HK") ? "no" : "ok", cc: cc, note: (cc === "CN" || cc === "HK") ? "受限" : "解锁" }; }
          return httpGet("https://www.tiktok.com/", { timeout: 7 }).then(function (r2) {
            return (r2.ok && r2.status === 200) ? { s: "ok", cc: exitCC, note: "可达" } : { s: "fail", cc: exitCC, note: "失败" };
          });
        });
      }},
      { n: "Reddit", g: "social", f: function () {
        return httpGet("https://www.reddit.com/", { timeout: 7 }).then(function (r) {
          if (!r.ok) return { s: "fail", cc: exitCC, note: "失败" };
          if (r.status === 403 || /whoa there, pardner/i.test(r.data)) return { s: "no", cc: exitCC, note: "屏蔽" };
          return r.status < 400 ? { s: "ok", cc: exitCC, note: "解锁" } : { s: "warn", cc: exitCC, note: "HTTP" + r.status };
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
              results[i] = { n: defs[i].n, g: defs[i].g, s: res.s, cc: res.cc || "", note: res.note || "" };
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

  // ---------- 执行主流程 ----------
  Promise.all([
    httpGet("https://my.ippure.com/v1/info", { timeout: 8 }),
    httpGet("https://1.1.1.1/cdn-cgi/trace", { timeout: 6 }),
    cfg.mode === "unlock" ? Promise.resolve({ ok: false }) : httpGet("https://api6.ipify.org?format=json", { timeout: 5 }),
    cfg.mode === "unlock" ? Promise.resolve({ ok: false }) : httpGet("https://myip.ipip.net/json", { node: "DIRECT", timeout: 6 }),
    cfg.mode === "unlock" ? Promise.resolve({ ok: false }) : httpGet("https://edns.ip-api.com/json", { timeout: 6 })
  ]).then(function (s1) {
    var ippure = s1[0].ok && s1[0].status === 200 ? safeJson(s1[0].data) : null;
    var cf = s1[1].ok && s1[1].status === 200 ? parseCfTrace(s1[1].data) : {};
    var v6j = s1[2].ok && s1[2].status === 200 ? safeJson(s1[2].data) : null;
    var dirj = s1[3].ok && s1[3].status === 200 ? safeJson(s1[3].data) : null;
    var ednsj = s1[4].ok && s1[4].status === 200 ? safeJson(s1[4].data) : null;

    var ip = (ippure && ippure.ip) || cf.ip || "";
    if (!ip) {
      finish({
        title: " ",
        htmlMessage: '<div style="margin:0;padding:0;font-family:-apple-system;font-size:13px;text-align:center;"><b style="font-size:15px;color:#dc2626;">节点体检失败</b><br><br><span style="color:#6b7280;">无法获取出口 IP，节点 ' + esc(targetNode || "当前节点") + ' 连接失败或超时，请先确认节点可用。</span></div>'
      });
      return;
    }

    var prelimCC = ((ippure && ippure.countryCode) || cf.loc || "").toUpperCase();
    var enc = encodeURIComponent(ip);

    var fetchIntel = cfg.mode !== "unlock";
    var tasks = [
      fetchIntel ? httpGet("https://api.ipquery.io/" + enc + "?format=json", { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://scamalytics.com/ip/" + enc, { timeout: 8 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://api.ipapi.is/?q=" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://api.ip2location.io/?ip=" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://ipwho.is/" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("http://ip-api.com/json/" + enc + "?lang=zh-CN&fields=status,country,countryCode,regionName,city,isp,org,as,mobile,proxy,hosting,reverse,query", { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://ipinfo.io/" + enc + "/json", { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://api.db-ip.com/v2/free/" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://api.ip.sb/geoip/" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://stat.ripe.net/data/network-info/data.json?resource=" + enc, { timeout: 7 }) : Promise.resolve(null),
      fetchIntel ? httpGet("https://rdap.org/ip/" + enc, { timeout: 7 }) : Promise.resolve(null),
      (fetchIntel && cfg.abuseKey) ? httpGet("https://api.abuseipdb.com/api/v2/check?ipAddress=" + enc + "&maxAgeInDays=90", { timeout: 7, headers: { Key: cfg.abuseKey, Accept: "application/json" } }) : Promise.resolve(null),
      cfg.checkDNSBL ? checkDnsblAll(ip) : Promise.resolve(null),
      cfg.checkUnlock ? runUnlocks(prelimCC) : Promise.resolve(null),
      cfg.checkLatency ? runLatency() : Promise.resolve(null)
    ];

    return Promise.all(tasks).then(function (s2) {
      return (cfg.checkSpeed ? runSpeedTest() : Promise.resolve(null)).then(function (speed) {
      function gJson(r) { return r && r.ok && r.status === 200 ? safeJson(r.data) : null; }
      var ipquery = gJson(s2[0]);
      var scam = s2[1] && s2[1].ok && s2[1].status === 200 ? parseScamalytics(s2[1].data) : null;
      var ipapiIs = gJson(s2[2]);
      var ip2loc = gJson(s2[3]);
      var ipwho = gJson(s2[4]);
      var ipApi = gJson(s2[5]); if (ipApi && ipApi.status !== "success") ipApi = null;
      var ipinfo = gJson(s2[6]);
      var dbip = gJson(s2[7]);
      var ipsb = gJson(s2[8]);
      var ripe = gJson(s2[9]);
      var rdap = gJson(s2[10]);
      var abuseJ = gJson(s2[11]); var abuse = abuseJ && abuseJ.data ? abuseJ.data : null;
      var dnsbl = s2[12];
      var unlocks = s2[13];
      var latency = s2[14];

      var cc = ((ippure && ippure.countryCode) || (ipApi && ipApi.countryCode) || prelimCC || "").toUpperCase();
      var country = (ipApi && ipApi.country) || (ippure && ippure.country) || cc || "未知";
      var city = (ipApi && ipApi.city) || (ippure && ippure.city) || "";
      var asnNum = (ippure && ippure.asn) || (ipapiIs && ipapiIs.asn && ipapiIs.asn.asn) || (ripe && ripe.data && ripe.data.asns && ripe.data.asns[0]) || "";
      var asnOrg = (ippure && ippure.asOrganization) || (ipapiIs && ipapiIs.asn && ipapiIs.asn.org) || (ipApi && ipApi.isp) || "";
      var regCC = (rdap && rdap.country ? String(rdap.country) : "").toUpperCase();

      var nativeStr = "未知";
      if (ippure && typeof ippure.isBroadcast === "boolean") {
        nativeStr = ippure.isBroadcast ? ("广播 IP" + (regCC && regCC !== cc ? " (注册" + regCC + ")" : "")) : "原生 IP";
      } else if (regCC && cc) {
        nativeStr = regCC === cc ? "原生 IP" : "广播 IP (注册" + regCC + ")";
      }
      var isMobile = (ipquery && ipquery.risk && ipquery.risk.is_mobile) || (ipapiIs && ipapiIs.is_mobile) || (ipApi && ipApi.mobile);
      var isRes = (ippure && ippure.isResidential === true) || (ipwho && ipwho.connection && ipwho.connection.type === "isp");
      var isDC = (ippure && ippure.isResidential === false) || (ipquery && ipquery.risk && ipquery.risk.is_datacenter) || (ipapiIs && ipapiIs.is_datacenter) || (ipApi && ipApi.hosting);
      var typeStr = isMobile ? "移动蜂窝" : (isRes && !isDC ? "住宅家宽" : (isRes && isDC ? "家宽/混播" : (isDC ? "机房 IDC" : "类型未知")));

      var sources = [];
      if (fetchIntel) {
        var ab = parseIpapiAbuser(ipapiIs);
        sources = [
          { n: "IPPure", s: ippure ? toNum(ippure.fraudScore) : null, d: ippure ? ((ippure.isResidential ? "住宅" : "机房") + "/" + (ippure.isBroadcast ? "广播" : "原生")) : "超时" },
          { n: "IPQuery", s: ipquery && ipquery.risk ? toNum(ipquery.risk.risk_score) : null, d: ipquery && ipquery.risk ? (([ipquery.risk.is_vpn && "VPN", ipquery.risk.is_proxy && "Proxy", ipquery.risk.is_tor && "Tor", ipquery.risk.is_datacenter && "IDC"].filter(Boolean).join("/")) || "干净") : "超时" },
          { n: "Scamalytics", s: scam ? scam.score : null, d: scam ? (scam.risk + (scam.blacklistedExternal ? "/黑名单" : "")) : "超时" },
          { n: "ipapi.is", s: ab ? ab.score : null, d: ab ? ab.text : "超时" },
          { n: "IP2Location", s: null, d: ip2loc ? (ip2loc.is_proxy ? "Proxy" : "未标代理") : "超时" },
          { n: "ipwho.is", s: null, d: ipwho && ipwho.connection ? (ipwho.connection.type || "正常") : "超时" },
          { n: "ip-api", s: null, d: ipApi ? (([ipApi.hosting && "IDC", ipApi.proxy && "Proxy", ipApi.mobile && "Mobile"].filter(Boolean).join("/")) || "普通") : "超时" },
          { n: "IPinfo", s: null, d: ipinfo ? (ipinfo.hostname || ipinfo.country || "正常") : "超时" },
          { n: "DB-IP", s: null, d: dbip ? (dbip.countryCode || "正常") : "超时" },
          { n: "ip.sb", s: null, d: ipsb ? ("AS" + (ipsb.asn || "?")) : "超时" }
        ];
        if (abuse) sources.push({ n: "AbuseIPDB", s: toNum(abuse.abuseConfidenceScore), d: "举报 " + (abuse.totalReports || 0) + " 次" });
      }

      var nums = sources.map(function (x) { return x.s; }).filter(function (x) { return x !== null && isFinite(x); });
      var score = null;
      if (nums.length) {
        score = Math.round(Math.max.apply(null, nums) * 0.6 + (nums.reduce(function (a, b) { return a + b; }, 0) / nums.length) * 0.4);
      }
      var hardCrit = (ipquery && ipquery.risk && ipquery.risk.is_tor) || (ipapiIs && (ipapiIs.is_tor || ipapiIs.is_abuser)) || (scam && scam.blacklistedExternal) || (dnsbl && dnsbl.criticalListed);
      var ipHits = dnsbl ? dnsbl.listed : [];
      var neighborHit = dnsbl && dnsbl.policy ? dnsbl.policy.some(function (x) { return x.zone === "dnsbl-2.uceprotect.net"; }) : false;
      if (hardCrit || ipHits.length >= 2) { if (score === null || score < 80) score = 80; }
      else if (ipHits.length === 1) { if (score === null || score < 50) score = 50; }
      else if (neighborHit) { if (score === null || score < 28) score = 28; }

      var grade = "解锁专测", color = "#0284c7";
      if (score !== null) {
        if (score <= 15 && !hardCrit) { grade = "极净"; color = "#16a34a"; }
        else if (score <= 39 && !hardCrit) { grade = "良好"; color = "#0284c7"; }
        else if (score <= 69) { grade = "中等风险"; color = "#d97706"; }
        else { grade = "高风险"; color = "#dc2626"; }
      }

      var hasDnsLeak = Boolean(ednsj && ednsj.dns && ednsj.dns.geo && cc !== "CN" && CN_ISP_RE.test(ednsj.dns.geo));
      var directStr = dirj && dirj.ret === "ok" && dirj.data ? (maskIp(dirj.data.ip) + " · " + (dirj.data.location || []).filter(Boolean).slice(0, 3).join("")) : "—";
      var v6Str = v6j && v6j.ip && String(v6j.ip).indexOf(":") >= 0 ? maskIp(v6j.ip) : "仅 IPv4";
      var dnsStr = ednsj && ednsj.dns ? (maskIp(ednsj.dns.ip) + " · " + (ednsj.dns.geo || "")) : "—";
      if (hasDnsLeak) dnsStr += " [泄漏]";
      var elapsed = ((Date.now() - startedAt) / 1000).toFixed(1) + "s";

      function findU(name) {
        if (!unlocks) return null;
        for (var ui = 0; ui < unlocks.length; ui++) if (unlocks[ui].n === name) return unlocks[ui];
        return null;
      }
      function scColor(val) {
        if (val === null) return "#6b7280";
        if (val <= 15) return "#16a34a";
        if (val <= 39) return "#0284c7";
        if (val <= 69) return "#d97706";
        return "#dc2626";
      }
      function secTitle(t) {
        return '<div style="margin-top:10px;margin-bottom:2px;font-size:13px;font-weight:700;color:#0284c7;">▎' + esc(t) + '</div>';
      }
      function badgeIcon(v) {
        if (v === "推荐") return "✅";
        if (v === "可用") return "🟢";
        if (v === "慎用") return "🟡";
        return "❌";
      }
      function badgeClr(v) {
        if (v === "推荐") return "#16a34a";
        if (v === "可用") return "#0284c7";
        if (v === "慎用") return "#d97706";
        return "#dc2626";
      }

      // 5 场景适配评级
      var scenarios = [];
      if (fetchIntel) {
        var uGptWeb = findU("ChatGPT Web"), uGptIos = findU("ChatGPT iOS"), uClaude = findU("Claude"), uGemini = findU("Gemini"), uGoogle = findU("Google 搜索");
        var uNf = findU("Netflix"), uDis = findU("Disney+"), uYt = findU("YouTube"), uTk = findU("TikTok"), uRd = findU("Reddit");
        var isIdcOnly = isDC && !isRes && !isMobile;
        var isResOrMob = (isRes && !isDC) || isMobile;
        var captchaBad = Boolean(uGoogle && uGoogle.s === "no");
        var dnsblHits = dnsbl ? dnsbl.listedCount : 0;
        var aiOkCnt = unlocks ? unlocks.filter(function (u) { return u.g === "ai" && u.s === "ok"; }).length : 0;
        var mdOkCnt = unlocks ? unlocks.filter(function (u) { return u.g !== "ai" && (u.s === "ok" || u.s === "part"); }).length : 0;
        var mdTotCnt = unlocks ? unlocks.filter(function (u) { return u.g !== "ai"; }).length : 0;

        var vAi = "可用";
        if (cc && AI_BLOCK[cc]) vAi = "不推荐";
        else if (uGptWeb && uGptWeb.s === "ok" && uClaude && uClaude.s === "ok" && (!uGemini || uGemini.s !== "no")) {
          if (score !== null && score < 35 && !captchaBad && dnsblHits === 0) vAi = "推荐";
          else if (score !== null && score >= 70) vAi = "慎用";
          else vAi = "可用";
        } else if ((uGptIos && uGptIos.s === "ok") || (uGptWeb && uGptWeb.s === "ok") || (uClaude && uClaude.s === "ok")) vAi = "慎用";
        else if (unlocks && aiOkCnt === 0) vAi = "不推荐";

        var vMedia = "可用";
        if (!unlocks) vMedia = "可用";
        else if (uNf && uNf.s === "ok" && ((uDis && uDis.s === "ok") || (uYt && uYt.s === "ok"))) vMedia = "推荐";
        else if (uNf && uNf.s === "part") vMedia = "可用";
        else if (mdOkCnt >= 4) vMedia = "可用";
        else vMedia = "慎用";

        var vSocial = "可用";
        if (uTk && uTk.s === "no") vSocial = "不推荐";
        else if (dnsblHits >= 2 || (isIdcOnly && uRd && uRd.s === "no")) vSocial = "不推荐";
        else if (isResOrMob && dnsblHits === 0 && (score === null || score < 35)) vSocial = "推荐";
        else if (isIdcOnly) vSocial = "慎用";

        var vPay = "可用";
        if (dnsblHits > 0 || isIdcOnly) vPay = "不推荐";
        else if (hasDnsLeak) vPay = "慎用";
        else if (isResOrMob && nativeStr === "原生 IP" && score !== null && score < 30) vPay = "推荐";
        else if (score !== null && score < 45 && !isIdcOnly) vPay = "可用";
        else vPay = "慎用";

        var vDaily = "可用";
        var cfLat = latency && latency[0] ? latency[0] : null;
        if (cfLat && cfLat.ok === 0) vDaily = "不推荐";
        else if (captchaBad) vDaily = "慎用";
        else if ((!cfLat || cfLat.ok === 3) && (!cfLat || cfLat.med === null || cfLat.med < 350) && (score === null || score < 55)) vDaily = "推荐";

        scenarios = [
          { name: "AI 办公", label: vAi, icon: badgeIcon(vAi), clr: badgeClr(vAi) },
          { name: "流媒体", label: vMedia, icon: badgeIcon(vMedia), clr: badgeClr(vMedia) },
          { name: "社媒养号", label: vSocial, icon: badgeIcon(vSocial), clr: badgeClr(vSocial) },
          { name: "跨境金融", label: vPay, icon: badgeIcon(vPay), clr: badgeClr(vPay) },
          { name: "日常开发", label: vDaily, icon: badgeIcon(vDaily), clr: badgeClr(vDaily) }
        ];
      }

      // 专为 Loon iOS 液态玻璃定制：title 留单空格避开圆角顶边，正文单层扁平 div，分组内联排版零锯齿
      function sec(t) {
        return '<br><br><b style="font-size:12.5px;color:#0284c7;">▎' + esc(t) + '</b><br>';
      }
      var ipPrefix = cc === "TW" ? "[TW] " : (flagOf(cc) ? flagOf(cc) + " " : "");
      var nativeClr = nativeStr === "原生 IP" ? "#16a34a" : (nativeStr.indexOf("广播") >= 0 ? "#d97706" : "#6b7280");
      var typeClr = (typeStr === "住宅家宽" || typeStr === "移动蜂窝") ? "#16a34a" : (typeStr.indexOf("机房") >= 0 ? "#dc2626" : "#d97706");
      var blClr = dnsbl ? (dnsbl.listedCount === 0 ? "#16a34a" : "#dc2626") : "#6b7280";

      var out = [];
      out.push('<div style="margin:0;padding:0;font-family:-apple-system;font-size:12.5px;text-align:left;">');

      // 1. 头部：IP + 评级同行，紧跟地区/ASN 与属性摘要
      var gradeTag = score !== null ? (grade + " " + score + "/100") : grade;
      out.push('<b style="font-size:16px;">' + esc(ipPrefix + maskIp(ip)) + '</b>&nbsp;&nbsp;<b style="font-size:13px;color:' + color + ';">' + esc(gradeTag) + '</b><br>');
      out.push('<span style="font-size:12px;color:#6b7280;">' + esc(country + (city ? " · " + city : "") + (asnNum ? " · AS" + asnNum : "") + (asnOrg ? " " + asnOrg : "")) + '</span><br>');
      out.push('<span style="font-size:12px;font-weight:600;color:' + nativeClr + ';">' + esc(nativeStr) + '</span>' +
        '<span style="color:#6b7280;"> · </span>' +
        '<span style="font-size:12px;font-weight:600;color:' + typeClr + ';">' + esc(typeStr) + '</span>' +
        (dnsbl ? '<span style="color:#6b7280;"> · </span><span style="font-size:12px;font-weight:600;color:' + blClr + ';">黑名单 ' + dnsbl.listedCount + '/' + dnsbl.checked + '</span>' : ''));

      // 2. 场景适配（按结论分组内联，1–2 行紧凑对齐）
      if (scenarios.length) {
        out.push(sec("场景适配"));
        var scOrder = ["推荐", "可用", "慎用", "不推荐"];
        var scClr = { "推荐": "#16a34a", "可用": "#0284c7", "慎用": "#d97706", "不推荐": "#dc2626" };
        var scRows = [];
        for (var oi = 0; oi < scOrder.length; oi++) {
          var vKey = scOrder[oi];
          var names = scenarios.filter(function (s) { return s.label === vKey; }).map(function (s) { return s.name; });
          if (names.length) {
            scRows.push('<b>' + esc(vKey) + '</b>：<span style="color:' + scClr[vKey] + ';font-weight:600;">' + esc(names.join(" · ")) + '</span>');
          }
        }
        out.push(scRows.join("<br>"));
      }

      // 3. 拓扑信息（5 行紧凑布局）
      out.push(sec("拓扑信息"));
      var topo = ['<b>节点</b>：' + esc(targetNode || "当前节点"), '<b>入口</b>：' + esc(nodeServer)];
      if (fetchIntel) {
        var bgpStr = ((ripe && ripe.data && ripe.data.prefix) || "—") + (regCC ? " · " + regCC : "");
        topo.push('<b>直连</b>：' + esc(directStr));
        topo.push('<b>双栈</b>：' + esc(v6Str) + '<span style="color:#6b7280;"> · </span><b>路由</b>：' + esc(bgpStr));
        topo.push('<b>DNS</b>：' + (hasDnsLeak ? '<span style="color:#dc2626;">' + esc(dnsStr) + '</span>' : esc(dnsStr)));
      }
      out.push(topo.join("<br>"));

      // 4. 多库风控（主库双项同行，辅助库仅列成功项）
      if (sources.length) {
        var okSrc = sources.filter(function (x) { return x.d !== "超时"; }).length;
        out.push(sec("多库风控（" + okSrc + "/" + sources.length + "）"));
        var primaryNames = { IPPure: 1, IPQuery: 1, Scamalytics: 1, "ipapi.is": 1, AbuseIPDB: 1 };
        var prim = sources.filter(function (x) { return primaryNames[x.n]; });
        var aux = sources.filter(function (x) { return !primaryNames[x.n]; });
        var primLines = [];
        for (var pi = 0; pi < prim.length; pi += 2) {
          primLines.push(prim.slice(pi, pi + 2).map(function (x) {
            if (x.s !== null) {
              return '<b>' + esc(x.n) + '</b> <b style="color:' + scColor(x.s) + ';">' + esc(x.s) + '</b><span style="color:#6b7280;">(' + esc(x.d) + ')</span>';
            }
            return '<b>' + esc(x.n) + '</b> <span style="color:#6b7280;">' + esc(x.d === "超时" ? "超时" : x.d) + '</span>';
          }).join('<span style="color:#6b7280;"> · </span>'));
        }
        out.push(primLines.join("<br>"));
        if (aux.length) {
          var shortDb = { IP2Location: "IP2Loc", "ipwho.is": "ipwho" };
          var auxOk = [];
          var auxTm = 0;
          for (var ai = 0; ai < aux.length; ai++) {
            if (aux[ai].d === "超时") auxTm++;
            else auxOk.push((shortDb[aux[ai].n] || aux[ai].n) + "(" + aux[ai].d + ")");
          }
          if (auxTm > 0) auxOk.push(auxTm + "项超时");
          out.push('<br><span style="font-size:11.5px;color:#6b7280;">辅助库：' + esc(auxOk.join(" · ")) + '</span>');
        }
      }

      // 5. 黑名单检查（清爽符号，无大块 emoji）
      if (dnsbl) {
        out.push(sec("黑名单检查（" + dnsbl.total + " 项）"));
        var blHtml = "";
        if (dnsbl.listedCount === 0) {
          blHtml = '<span style="color:#16a34a;font-weight:600;">✓ 滥用黑名单 0/' + dnsbl.checked + ' 全干净</span>';
        } else {
          blHtml = '<span style="color:#dc2626;font-weight:600;">✕ 命中 ' + dnsbl.listedCount + ' 项：' + esc(dnsbl.listed.map(function (z) { return z.name; }).join("、")) + '</span>';
        }
        if (dnsbl.skippedCount > 0) blHtml += '<span style="font-size:11.5px;color:#6b7280;">（跳过 ' + dnsbl.skippedCount + '）</span>';
        if (dnsbl.policy && dnsbl.policy.length > 0) {
          var shortPol = dnsbl.policy.map(function (z) {
            var rs = z.zone === "zen.spamhaus.org" ? "PBL" : (z.zone === "dnsbl.spfbl.net" ? "住宅/NAT" : "/24邻段");
            return z.name + "(" + rs + ")";
          }).join("、");
          blHtml += '<br><span style="font-size:11.5px;color:#6b7280;">策略提示(非滥用)：' + esc(shortPol) + '</span>';
        }
        out.push(blHtml);
      }

      // 6. 解锁矩阵（按状态内联分组，彻底去掉 14 行锯齿图标墙）
      if (unlocks) {
        var shortUnlock = {
          "ChatGPT iOS": "GPT App",
          "ChatGPT Web": "GPT Web",
          "Google 搜索": "Google",
          "Prime Video": "Prime",
          "Paramount+": "Paramount",
          "巴哈姆特动画疯": "巴哈",
          "Bilibili 港澳台": "B站港澳台"
        };
        function renderGroup(label, list, showRegion) {
          var okArr = [], partArr = [], noArr = [], failArr = [];
          for (var gi = 0; gi < list.length; gi++) {
            var u = list[gi];
            var nm = shortUnlock[u.n] || u.n;
            if (u.s === "ok") {
              var okLabel = (showRegion && u.cc) ? (nm + "(" + u.cc + ")") : (u.cc && u.cc !== cc ? (nm + "(" + u.cc + ")") : nm);
              okArr.push(okLabel);
            } else if (u.s === "part") {
              partArr.push(nm + (u.note === "仅自制剧" ? "(自制)" : (u.cc ? "(" + u.cc + ")" : "")));
            } else if (u.s === "no") {
              noArr.push(nm + (u.note === "验证码" ? "(验证)" : ""));
            } else {
              failArr.push(nm);
            }
          }
          var lines = [];
          if (okArr.length) {
            lines.push('<b>' + esc(label) + '</b> <span style="color:#16a34a;font-weight:600;">✓</span> ' + esc(okArr.join(" · ")));
          } else {
            lines.push('<b>' + esc(label) + '</b> <span style="color:#6b7280;">无已解锁</span>');
          }
          if (partArr.length) lines.push('<span style="color:#0284c7;">◐ 部分：</span>' + esc(partArr.join(" · ")));
          if (noArr.length) lines.push('<span style="color:#6b7280;">✕ 未解锁：' + esc(noArr.join(" · ")) + '</span>');
          if (failArr.length) lines.push('<span style="color:#d97706;">△ 超时：' + esc(failArr.join(" · ")) + '</span>');
          return lines.join("<br>");
        }
        var aiList = unlocks.filter(function (u) { return u.g === "ai"; });
        var mdList = unlocks.filter(function (u) { return u.g !== "ai"; });
        var aiOk = aiList.filter(function (u) { return u.s === "ok"; }).length;
        var mdOk = mdList.filter(function (u) { return u.s === "ok" || u.s === "part"; }).length;
        out.push(sec("解锁矩阵（AI " + aiOk + "/" + aiList.length + " · 影音 " + mdOk + "/" + mdList.length + "）"));
        out.push('<span style="font-size:12px;">' + renderGroup("AI", aiList, false) + '<br>' + renderGroup("影音", mdList, true) + '</span>');
      }

      // 7. 链路与测速（下载测速 + 延迟抖动）
      if (speed || latency) {
        out.push(sec("链路与测速"));
        var netLines = [];
        if (speed) {
          if (speed.ok) {
            netLines.push('<b>下载</b>：<b style="color:' + speed.color + ';">' + esc(speed.mbps) + ' Mbps</b> <span style="color:#6b7280;">(' + esc(speed.mbs) + ' MB/s · ' + esc(speed.label) + ' · ' + esc(speed.sizeLabel) + ')</span>');
          } else {
            netLines.push('<b>下载</b>：<span style="color:#6b7280;">测速失败/超时</span>');
          }
        }
        if (latency) {
          var latTxt = latency.map(function (t) {
            var nm = t.name === "Cloudflare" ? "CF" : t.name;
            return t.med !== null ? (nm + " " + t.med + "ms(±" + (t.jit !== null ? t.jit : 0) + ")") : (nm + " 超时");
          }).join(" · ");
          netLines.push('<b>延迟</b>：' + esc(latTxt));
        }
        out.push(netLines.join("<br>"));
      }

      out.push('<br><br><span style="font-size:11px;color:#6b7280;">NodeAudit Ultimate · 耗时 ' + elapsed + '</span>');
      out.push('</div>');

      var notifyTitle = "节点体检 · " + grade + (score !== null ? " (" + score + "/100)" : "");
      if (cfg.notify && typeof $notification !== "undefined" && $notification.post) {
        try {
          $notification.post(notifyTitle, (targetNode || "当前节点") + " · " + maskIp(ip), nativeStr + " · " + typeStr + (speed && speed.ok ? " · " + speed.mbps + " Mbps" : "") + (dnsbl ? " · 黑名单 " + dnsbl.listedCount + "/" + dnsbl.checked : ""));
        } catch (e) {}
      }
      finish({ title: " ", htmlMessage: out.join("") });
      });
    });
  }).catch(function (e) {
    finish({
      title: " ",
      htmlMessage: '<div style="margin:0;padding:0;font-family:-apple-system;font-size:13px;text-align:center;"><b style="font-size:15px;color:#dc2626;">节点体检异常</b><br><br><span style="color:#6b7280;">' + esc(e && e.message ? e.message : e) + '</span></div>'
    });
  });
})();
