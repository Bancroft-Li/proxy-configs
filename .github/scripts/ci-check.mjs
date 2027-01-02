import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const rootArgIdx = process.argv.indexOf("--root");
const rootDir =
  rootArgIdx !== -1 && process.argv[rootArgIdx + 1]
    ? path.resolve(process.argv[rootArgIdx + 1])
    : path.resolve(process.cwd());

const REPO_OWNER = "Bancroft-Li";
const REPO_NAME = "proxy-configs";
const REPO_BRANCH = "main";
const RAW_BASE = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}`;
const EXPECTED_RAW_SURGE_AUDIT = `${RAW_BASE}/Surge/Scripts/node-audit.js`;
const EXPECTED_RAW_LOON_AUDIT = `${RAW_BASE}/Loon/Scripts/node-audit.js`;

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico",
  ".pdf", ".zip", ".7z", ".tar", ".gz", ".exe", ".dll",
  ".woff", ".woff2"
]);

const FORBIDDEN_LITERALS = [
  { label: "Windows user path", re: /C:[\\/]Users[\\/]/i },
  { label: "macOS user path", re: /\/Users\/[A-Za-z0-9._-]+\// },
  { label: "Local iCloud Drive path", re: /iCloud Drive/i },
  { label: "Personal username marker", re: /\bGigaByte\b/i },
  { label: "Private endpoint domain", re: /wautesrv/i },
  { label: "Personal local tool marker", re: /cockpit[-_.]tools/i },
  { label: "Deprecated personal brand", re: /苏菲/ },
  { label: "Forbidden brand wording", re: /半城|富抵半城/ },
  { label: "Airport-specific node filter", re: /Mitce|HongKong 02|ShaTin 02|Taipei 01|Banqiao 02|Los Angeles 0\[13\]/i }
];

const violations = [];
let scannedCount = 0;

function addViolation(rel, lineNum, rule) {
  violations.push(lineNum > 0 ? `${rel}:L${lineNum} - ${rule}` : `${rel} - ${rule}`);
}

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(rootDir, full).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (rel === ".git") continue;
      walk(full);
    } else if (entry.isFile()) {
      scanFile(full, rel, entry.name);
    }
  }
}

function validateClashOverride(rel, content) {
  const sandbox = {
    console: { log() {}, warn() {}, error() {} }
  };
  let out;
  try {
    vm.createContext(sandbox);
    vm.runInContext(content, sandbox, { filename: rel, timeout: 10000 });
    if (typeof sandbox.main !== "function") {
      addViolation(rel, 0, "Missing main(config) entrypoint");
      return;
    }
    const mockConfig = {
      "mixed-port": 7890,
      proxies: [
        { name: "HK 01", type: "vless", server: "hk1.example.net", port: 443, uuid: "11111111-1111-1111-1111-111111111111", tls: true },
        { name: "TW 01", type: "trojan", server: "tw1.example.net", port: 443, password: "pw" },
        { name: "JP 01", type: "vless", server: "jp1.example.net", port: 443, uuid: "11111111-1111-1111-1111-111111111111", tls: true },
        { name: "KR 01", type: "ss", server: "kr1.example.net", port: 443, cipher: "aes-128-gcm", password: "pw" },
        { name: "US 01", type: "vless", server: "us1.example.net", port: 443, uuid: "11111111-1111-1111-1111-111111111111", tls: true },
        { name: "SG 01", type: "trojan", server: "sg1.example.net", port: 443, password: "pw" },
        { name: "UK 01", type: "trojan", server: "uk1.example.net", port: 443, password: "pw" },
        { name: "📢 剩余流量：100GB", type: "ss", server: "127.0.0.1", port: 1, cipher: "aes-128-gcm", password: "x" }
      ],
      "proxy-groups": [],
      rules: []
    };
    out = sandbox.main(mockConfig);
  } catch (err) {
    addViolation(rel, 0, `Override dry-run failed: ${err && err.message ? err.message : String(err)}`);
    return;
  }

  if (!out || typeof out !== "object") {
    addViolation(rel, 0, "main(config) did not return a config object");
    return;
  }

  const groups = Array.isArray(out["proxy-groups"]) ? out["proxy-groups"] : [];
  const providers = out["rule-providers"] && typeof out["rule-providers"] === "object" ? out["rule-providers"] : {};
  const rules = Array.isArray(out.rules) ? out.rules : [];
  const groupNames = new Set(groups.map((g) => g && g.name).filter(Boolean));
  const proxyNames = new Set((Array.isArray(out.proxies) ? out.proxies : []).map((p) => p && p.name).filter(Boolean));
  const builtins = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", "PASS-RULE", "COMPATIBLE", "GLOBAL"]);

  for (const g of groups) {
    if (!g || !Array.isArray(g.proxies)) continue;
    for (const member of g.proxies) {
      if (!groupNames.has(member) && !proxyNames.has(member) && !builtins.has(member)) {
        addViolation(rel, 0, `Dangling proxy-group reference: ${g.name} -> ${member}`);
      }
    }
  }

  for (const rawRule of rules) {
    const s = String(rawRule).trim();
    if (!s) continue;
    let target = "";
    if (s.startsWith("MATCH,")) {
      target = s.split(",")[1]?.trim() || "";
    } else if (/^(?:AND|OR|NOT),\(/.test(s)) {
      const m = s.match(/,([^,]+)$/);
      target = m ? m[1].trim() : "";
    } else {
      const parts = s.split(",");
      if (parts[0].trim().toUpperCase() === "RULE-SET" && !Object.prototype.hasOwnProperty.call(providers, parts[1]?.trim())) {
        addViolation(rel, 0, `Dangling RULE-SET provider: ${parts[1]?.trim()}`);
      }
      if (parts.length >= 3) target = parts[2].trim();
    }
    if (target && !groupNames.has(target) && !proxyNames.has(target) && !builtins.has(target)) {
      addViolation(rel, 0, `Dangling rule policy target: ${target}`);
    }
  }
}

function scanFile(fullPath, rel, name) {
  scannedCount++;
  const ext = path.extname(name).toLowerCase();

  // 1. Forbidden filenames
  if (/^tailscale\.conf$/i.test(name)) {
    addViolation(rel, 0, "Forbidden live config filename (Tailscale.conf)");
  }
  if (/^loon-lite\.conf$/i.test(name)) {
    addViolation(rel, 0, "Deprecated config filename (Loon-Lite.conf must remain removed)");
  }
  if (/\.(p12|pfx|pem|key|bak|bat|ps1)$/i.test(name)) {
    addViolation(rel, 0, "Forbidden sensitive, backup, or local script extension");
  }
  if (/\.local\./i.test(name)) {
    addViolation(rel, 0, "Forbidden local-only file");
  }
  if (/secrets.*\.json$/i.test(name)) {
    addViolation(rel, 0, "Forbidden secrets JSON file");
  }

  if (BINARY_EXTS.has(ext)) return;

  // 2. Encoding & trailing LF check for all client configs, modules, plugins, YAML, JS & web hub
  const mustBeLfNoBom = /^(Surge|Loon|Egern|Stash|QuantumultX|Shadowrocket|Clash)\/.*\.(conf|sgmodule|lpx|yaml|yml|js)$|^docs\/(index\.html|styles\.css|qr\.js|app\.js|data\.js)$|^docs\/assets\/icons\/.*\.svg$|^docs\/catalog\/.*\.json$|^\.github\/scripts\/(build-hub-data\.mjs|check-ecosystem\.mjs|sync-catalog\.mjs|retarget-repo\.mjs|ecosystem-catalog\.json|bancroft-icons-catalog\.json)$/.test(rel);
  const buf = fs.readFileSync(fullPath);
  if (mustBeLfNoBom) {
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      addViolation(rel, 0, "UTF-8 BOM detected (must be UTF-8 without BOM)");
    }
    if (buf.includes(0x0d)) {
      addViolation(rel, 0, "CRLF/CR line ending detected (must be LF)");
    }
    if (buf.length > 0 && buf[buf.length - 1] !== 0x0a) {
      addViolation(rel, 0, "Missing trailing LF newline");
    }
  }

  if (rel === ".github/scripts/ci-check.mjs") return;

  const content = buf.toString("utf8");

  // 3. Remote Raw script/plugin path checks
  if (rel === "Surge/Modules/NodeAudit.sgmodule") {
    if (/^.*script-path\s*=\s*node-audit(?:-surge)?\.js(?:\s*,|\s*$)/m.test(content)) {
      addViolation(rel, 0, "Local script-path detected (must use GitHub Raw URL)");
    }
    if (!content.includes(`script-path=${EXPECTED_RAW_SURGE_AUDIT}`)) {
      addViolation(rel, 0, "NodeAudit.sgmodule missing expected GitHub Raw script-path");
    }
  }
  if (rel === "Loon/Plugins/NodeAudit.lpx") {
    if (/script\("node-audit(?:-loon)?\.js"/.test(content)) {
      addViolation(rel, 0, "Local script path detected (must use GitHub Raw URL)");
    }
    if (!content.includes(`script("${EXPECTED_RAW_LOON_AUDIT}"`)) {
      addViolation(rel, 0, "NodeAudit.lpx missing expected GitHub Raw script URL");
    }
  }
  if (/^Surge\/Modules\/.*\.sgmodule$/.test(rel) || /^Loon\/Plugins\/.*\.lpx$/.test(rel)) {
    if (!/^#!name\s*=/m.test(content)) addViolation(rel, 0, "Missing #!name= metadata header");
    if (!/^#!desc\s*=/m.test(content)) addViolation(rel, 0, "Missing #!desc= metadata header");
    if (/^Loon\/Plugins\/.*\.lpx$/.test(rel) && /script\(\s*["'](?!https?:\/\/)/i.test(content)) {
      addViolation(rel, 0, "Local non-HTTPS script path detected in Loon plugin");
    }
    if (/^Surge\/Modules\/.*\.sgmodule$/.test(rel) && /script-path\s*=\s*(?!https?:\/\/)/i.test(content)) {
      addViolation(rel, 0, "Local non-HTTPS script-path detected in Surge module");
    }
  }

  const lines = content.split(/\r?\n/);
  const isConfigOrDoc = [".conf", ".sgmodule", ".lpx", ".yaml", ".yml", ".md", ".json"].includes(ext);
  const isSurgeConf = /^Surge\/.*\.conf$/.test(rel);
  const isLoonConf = /^Loon\/.*\.conf$/.test(rel);
  const isQxConf = /^QuantumultX\/.*\.conf$/.test(rel);
  const isShadowrocketConf = /^Shadowrocket\/.*\.conf$/.test(rel);
  const isEgernYaml = /^Egern\/.*\.ya?ml$/.test(rel);
  const isStashYaml = /^Stash\/.*\.ya?ml$/.test(rel);
  const isClashJs = /^Clash\/.*\.js$/.test(rel);

  // Collect defined policies for Surge / Loon / QX / Shadowrocket .conf files
  const definedPolicies = new Set();
  if (isSurgeConf) {
    ["DIRECT", "REJECT", "REJECT-TINYGIF", "REJECT-DROP", "REJECT-NO-DROP", "COMPATIBLE"].forEach((p) => definedPolicies.add(p));
    let sec = "";
    for (const rawLine of lines) {
      const t = rawLine.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) { sec = sm[1].trim().toLowerCase(); continue; }
      if (!t || t.startsWith("#")) continue;
      if (sec === "proxy" || sec === "proxy group") {
        const eqIdx = t.indexOf("=");
        if (eqIdx > 0) definedPolicies.add(t.slice(0, eqIdx).trim());
      }
    }
  } else if (isLoonConf) {
    ["DIRECT", "REJECT", "REJECT-NO-DROP", "REJECT-DROP", "REJECT-IMG", "REJECT-TINYGIF"].forEach((p) => definedPolicies.add(p));
    let sec = "";
    for (const rawLine of lines) {
      const t = rawLine.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) { sec = sm[1].trim().toLowerCase(); continue; }
      if (!t || t.startsWith("#")) continue;
      if (sec === "proxy" || sec === "proxy group") {
        const eqIdx = t.indexOf("=");
        if (eqIdx > 0) definedPolicies.add(t.slice(0, eqIdx).trim());
      }
    }
  } else if (isShadowrocketConf) {
    ["DIRECT", "REJECT", "PROXY", "TAILSCALE", "REJECT-TINYGIF", "REJECT-DROP", "REJECT-NO-DROP", "REJECT-IMG"].forEach((p) => definedPolicies.add(p));
    let sec = "";
    for (const rawLine of lines) {
      const t = rawLine.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) { sec = sm[1].trim().toLowerCase(); continue; }
      if (!t || t.startsWith("#")) continue;
      if (sec === "proxy group") {
        const eqIdx = t.indexOf("=");
        if (eqIdx > 0) definedPolicies.add(t.slice(0, eqIdx).trim());
      }
    }
  } else if (isQxConf) {
    ["direct", "reject", "proxy"].forEach((p) => definedPolicies.add(p));
    let sec = "";
    for (const rawLine of lines) {
      const t = rawLine.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) { sec = sm[1].trim().toLowerCase(); continue; }
      if (!t || t.startsWith("#") || t.startsWith(";")) continue;
      if (sec === "policy") {
        const m = t.match(/^[a-z-]+\s*=\s*([^,]+)/i);
        if (m) definedPolicies.add(m[1].trim());
      }
    }
  }

  let currentSection = "";
  let inEgernSubGroup = false;
  let inEgernSubUrls = false;
  let inStashProxyProviders = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];
    const trimmed = line.trim();

    if (ext === ".conf") {
      const secMatch = trimmed.match(/^\[([^\]]+)\]\s*$/);
      if (secMatch) {
        currentSection = secMatch[1].trim().toLowerCase();
        continue;
      }
    }

    for (const f of FORBIDDEN_LITERALS) {
      if (f.re.test(line)) {
        addViolation(rel, lineNum, `Forbidden leak marker (${f.label})`);
      }
    }

    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) {
      addViolation(rel, lineNum, "PEM private key header detected");
    }
    if (/\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,})\b/.test(line)) {
      addViolation(rel, lineNum, "GitHub token pattern detected");
    }
    if (/\btskey-(?:auth|api|client)-[A-Za-z0-9_-]+\b/.test(line)) {
      addViolation(rel, lineNum, "Tailscale auth key detected");
    }

    if (!trimmed || trimmed.startsWith("#") || (isQxConf && trimmed.startsWith(";"))) {
      continue;
    }

    // --- Surge .conf checks ---
    if (isSurgeConf) {
      if (currentSection === "rule") {
        let targetPolicy = "";
        const finalMatch = trimmed.match(/^FINAL,([^,]+)/);
        const logicMatch = trimmed.match(/^(?:AND|OR|NOT),\(.+\),([^,]+)/);
        if (finalMatch) targetPolicy = finalMatch[1].trim();
        else if (logicMatch) targetPolicy = logicMatch[1].trim();
        else {
          const parts = trimmed.split(",");
          if (parts.length >= 3) targetPolicy = parts[2].trim();
        }
        if (targetPolicy && !definedPolicies.has(targetPolicy)) {
          addViolation(rel, lineNum, `Dangling rule policy target: ${targetPolicy}`);
        }
      }

      if (currentSection === "proxy" && trimmed.includes("=")) {
        const rhs = trimmed.split("=", 2)[1].trim();
        if (!/^(tailscale|direct|reject|reject-tinygif|reject-drop|reject-no-drop)\b/i.test(rhs)) {
          addViolation(rel, lineNum, "Unexpected plaintext proxy node in [Proxy] section");
        }
      }

      const rxMatch = line.match(
        /policy-regex-filter=(.+?)(?:,\s*(?:evaluate-before-use|policy-priority|icon-url|category)=|$)/
      );
      if (rxMatch) {
        let rxStr = rxMatch[1].trim();
        let flags = "";
        if (rxStr.startsWith("(?i)")) { rxStr = rxStr.slice(4); flags = "i"; }
        try { new RegExp(rxStr, flags); } catch {
          addViolation(rel, lineNum, "Invalid policy-regex-filter syntax");
        }
      }
    }

    // --- Loon .conf checks ---
    if (isLoonConf) {
      if (currentSection === "remote proxy" && trimmed.includes("=")) {
        if (!/REPLACE_WITH_SUBSCRIPTION_URL/.test(trimmed)) {
          addViolation(rel, lineNum, "Loon [Remote Proxy] must use REPLACE_WITH_SUBSCRIPTION_URL placeholder");
        }
        if (!/enabled\s*=\s*false\b/i.test(trimmed)) {
          addViolation(rel, lineNum, "Loon [Remote Proxy] placeholder must stay enabled=false");
        }
      }
      if (currentSection === "plugin") {
        if (!/^https:\/\//i.test(trimmed)) {
          addViolation(rel, lineNum, "Loon [Plugin] entry must be a remote https:// URL");
        } else if (trimmed.startsWith(`${RAW_BASE}/`)) {
          const urlPath = trimmed.split(",")[0].trim().slice(RAW_BASE.length + 1);
          if (!fs.existsSync(path.join(rootDir, urlPath))) {
            addViolation(rel, lineNum, `Loon [Plugin] points to missing repo file: ${urlPath}`);
          }
        }
      }
      if (currentSection === "remote filter") {
        const m = trimmed.match(/FilterKey\s*=\s*"(.+)"$/);
        if (m) {
          let rx = m[1], fl = "";
          if (rx.startsWith("(?i)")) { rx = rx.slice(4); fl = "i"; }
          try { new RegExp(rx, fl); } catch {
            addViolation(rel, lineNum, "Invalid Loon FilterKey regex syntax");
          }
        }
      }
      if (currentSection === "rule") {
        let targetPolicy = "";
        if (trimmed.startsWith("FINAL,")) targetPolicy = trimmed.split(",")[1]?.trim() || "";
        else if (/^(?:AND|OR|NOT),\(/.test(trimmed)) {
          const m = trimmed.match(/^(?:AND|OR|NOT),\(.+\),([^,]+)/);
          targetPolicy = m ? m[1].trim() : "";
        } else {
          const parts = trimmed.split(",");
          if (parts.length >= 3) targetPolicy = parts[2].trim();
        }
        if (targetPolicy && !definedPolicies.has(targetPolicy)) {
          addViolation(rel, lineNum, `Dangling Loon rule policy target: ${targetPolicy}`);
        }
      }
      if (currentSection === "remote rule") {
        const m = trimmed.match(/policy\s*=\s*([^,]+)/);
        if (m && !definedPolicies.has(m[1].trim())) {
          addViolation(rel, lineNum, `Dangling Loon remote rule policy target: ${m[1].trim()}`);
        }
      }
    }

    // --- Shadowrocket .conf checks ---
    if (isShadowrocketConf) {
      if (currentSection === "proxy") {
        addViolation(rel, lineNum, "Active plaintext proxy node detected in Shadowrocket [Proxy]");
      }
      if (currentSection === "proxy group") {
        const rm = trimmed.match(/policy-regex-filter=(.+)$/);
        if (rm) {
          let rx = rm[1].trim();
          if (rx.includes(",")) {
            addViolation(rel, lineNum, "Comma detected inside Shadowrocket policy-regex-filter");
          }
          let fl = "";
          if (rx.startsWith("(?i)")) { rx = rx.slice(4); fl = "i"; }
          try { new RegExp(rx, fl); } catch {
            addViolation(rel, lineNum, "Invalid Shadowrocket policy-regex-filter syntax");
          }
        }
      }
      if (currentSection === "rule") {
        let targetPolicy = "";
        if (trimmed.startsWith("FINAL,")) targetPolicy = trimmed.split(",")[1]?.trim() || "";
        else if (/^(?:AND|OR|NOT),\(/.test(trimmed)) {
          const m = trimmed.match(/^(?:AND|OR|NOT),\(.+\),([^,]+)/);
          targetPolicy = m ? m[1].trim() : "";
        } else {
          const parts = trimmed.split(",");
          if (parts.length >= 3) targetPolicy = parts[2].trim();
        }
        if (targetPolicy && !definedPolicies.has(targetPolicy)) {
          addViolation(rel, lineNum, `Dangling Shadowrocket rule policy target: ${targetPolicy}`);
        }
      }
    }

    // --- Quantumult X .conf checks ---
    if (isQxConf) {
      if (currentSection === "server_remote") {
        if (!/REPLACE_WITH_QX_SUBSCRIPTION/.test(trimmed)) {
          addViolation(rel, lineNum, "QX [server_remote] must use REPLACE_WITH_QX_SUBSCRIPTION placeholder");
        }
        if (!/enabled\s*=\s*false\b/i.test(trimmed)) {
          addViolation(rel, lineNum, "QX [server_remote] placeholder must stay enabled=false");
        }
      }
      if (currentSection === "server_local") {
        addViolation(rel, lineNum, "Active plaintext proxy node detected in QX [server_local]");
      }
      if (currentSection === "mitm") {
        if (/^(?:p12|passphrase)\s*=\s*\S+/i.test(trimmed)) {
          addViolation(rel, lineNum, "Unredacted QX MITM p12/passphrase");
        }
      }
      if (currentSection === "policy") {
        const rm = trimmed.match(/server-tag-regex=([^,]+(?:,[^=]+)*?)(?:,\s*(?:check-interval|alive-checking|tolerance|img-url)=|$)/);
        if (rm) {
          let rx = rm[1].trim();
          if (rx.includes(",")) {
            addViolation(rel, lineNum, "Comma detected inside QX server-tag-regex");
          }
          let fl = "";
          if (rx.startsWith("(?i)")) { rx = rx.slice(4); fl = "i"; }
          try { new RegExp(rx, fl); } catch {
            addViolation(rel, lineNum, "Invalid QX server-tag-regex syntax");
          }
        }
      }
      if (currentSection === "filter_local") {
        const parts = trimmed.split(",").map((s) => s.trim());
        const target = parts[0].toLowerCase() === "final" ? parts[1] : (parts.length >= 3 ? parts[2] : "");
        if (target && !definedPolicies.has(target)) {
          addViolation(rel, lineNum, `Dangling QX filter_local policy target: ${target}`);
        }
      }
      if (currentSection === "filter_remote") {
        const m = trimmed.match(/force-policy\s*=\s*([^,]+)/i);
        if (m && !definedPolicies.has(m[1].trim())) {
          addViolation(rel, lineNum, `Dangling QX filter_remote policy target: ${m[1].trim()}`);
        }
      }
    }

    // --- Egern YAML sensitive field checks ---
    if (isEgernYaml) {
      if (/^\s*name:\s*Subscription\s*$/.test(line)) inEgernSubGroup = true;
      else if (/^\s*-\s+[a-z_]+:\s*$/.test(line)) { inEgernSubGroup = false; inEgernSubUrls = false; }
      if (inEgernSubGroup && /^\s*urls:\s*$/.test(line)) inEgernSubUrls = true;
      else if (inEgernSubUrls && /^\s*-\s*/.test(line)) {
        const urlVal = line.replace(/^\s*-\s*/, "").replace(/^["']|["']$/g, "").trim();
        if (urlVal && urlVal !== "REPLACE_WITH_SUBSCRIPTION_URL") {
          addViolation(rel, lineNum, "Unredacted Egern Subscription URL");
        }
      } else if (inEgernSubUrls && !/^\s*-/.test(line)) {
        inEgernSubUrls = false;
      }

      let em;
      if ((em = line.match(/^\s*ca_p12\s*:\s*(.*)$/))) {
        const v = em[1].replace(/^["']|["']$/g, "").trim();
        if (v && !v.startsWith("REPLACE_WITH_")) addViolation(rel, lineNum, "Unredacted Egern ca_p12");
      }
      if ((em = line.match(/^\s*ca_passphrase\s*:\s*(.*)$/))) {
        const v = em[1].replace(/^["']|["']$/g, "").trim();
        if (v && !v.startsWith("REPLACE_WITH_")) addViolation(rel, lineNum, "Unredacted Egern ca_passphrase");
      }
      if ((em = line.match(/^\s*auth_key\s*:\s*(.*)$/))) {
        const v = em[1].replace(/^["']|["']$/g, "").trim();
        if (v && !v.startsWith("REPLACE_WITH_")) addViolation(rel, lineNum, "Unredacted Egern tailscale auth_key");
      }
    }

    // --- Stash YAML sensitive field checks ---
    if (isStashYaml) {
      if (/^proxy-providers:\s*$/.test(line)) {
        inStashProxyProviders = true;
      } else if (/^[A-Za-z0-9_-]+:/.test(line)) {
        inStashProxyProviders = false;
      }
      if (inStashProxyProviders) {
        const um = line.match(/^\s*url\s*:\s*(.*)$/);
        if (um) {
          const urlVal = um[1].replace(/^["']|["']$/g, "").trim();
          if (urlVal && !urlVal.includes("REPLACE_WITH_SUBSCRIPTION_URL")) {
            addViolation(rel, lineNum, "Unredacted Stash proxy-providers URL");
          }
        }
      }
    }

    // --- Clash / FlClash JS sensitive field checks ---
    if (isClashJs) {
      const tm = line.match(/tailscaleAuthKey\s*:\s*["']([^"']*)["']/);
      if (tm && tm[1] && !tm[1].startsWith("REPLACE_WITH_")) {
        addViolation(rel, lineNum, "Unredacted tailscaleAuthKey in Clash override JS");
      }
    }

    // --- Shared Surge/generic sensitive directives ---
    let m;
    if ((m = line.match(/^\s*ca-p12\s*=(.*)$/i))) {
      const v = m[1].trim();
      if (v && v !== "REPLACE_WITH_CA_P12_BASE64") {
        addViolation(rel, lineNum, "Unredacted ca-p12 certificate data");
      }
    }
    if ((m = line.match(/^\s*ca-passphrase\s*=(.*)$/i))) {
      const v = m[1].trim();
      if (v && v !== "REPLACE_WITH_CA_PASSPHRASE") {
        addViolation(rel, lineNum, "Unredacted ca-passphrase");
      }
    }
    if ((m = line.match(/^\s*http-api\s*=(.*)$/i))) {
      const v = m[1].trim();
      if (v && !v.startsWith("REPLACE_WITH_HTTP_API_KEY@")) {
        addViolation(rel, lineNum, "Unredacted http-api key");
      }
    }
    if ((m = line.match(/policy-path\s*=([^,\r\n]*)/i))) {
      const v = m[1].trim();
      if (v && v !== "REPLACE_WITH_SUBSCRIPTION_URL") {
        addViolation(rel, lineNum, "Unredacted policy-path subscription URL");
      }
    }
    if (/https?:\/\/sub\.store\/(?!REPLACE_WITH_)/i.test(line)) {
      addViolation(rel, lineNum, "Unredacted sub.store URL");
    }
    if (/AbuseIPDBKey\s*:\s*"[^"]+"/i.test(line)) {
      addViolation(rel, lineNum, "Non-empty AbuseIPDBKey in module arguments");
    }
    if (/订阅URL[1-6]:(?!填写URL(?:,|$))/.test(line)) {
      addViolation(rel, lineNum, "Filled subscription URL in module arguments");
    }
    if (/private-key\s*=\s*(?!REPLACE_WITH_)[A-Za-z0-9+/=]{20,}/i.test(line)) {
      addViolation(rel, lineNum, "Unredacted WireGuard/proxy private-key");
    }

    if (
      isConfigOrDoc &&
      /\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com\b|example\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(line)
    ) {
      addViolation(rel, lineNum, "Potential email address detected");
    }
  }

  if (isClashJs) {
    validateClashOverride(rel, content);
  }

  // Validate every repo path referenced in docs/data.js exists with exact case
  if (rel === "docs/data.js") {
    try {
      const ctx = { window: {} };
      vm.createContext(ctx);
      vm.runInContext(content, ctx, { filename: rel, timeout: 5000 });
      const data = ctx.window.PROXY_HUB_DATA;
      if (!data) {
        addViolation(rel, 0, "Missing window.PROXY_HUB_DATA");
      } else {
        const checkExact = (p, label) => {
          const parts = p.split("/").filter(Boolean);
          let cur = rootDir;
          for (const part of parts) {
            if (!fs.existsSync(cur) || !fs.statSync(cur).isDirectory()) {
              addViolation(rel, 0, `Broken path in ${label}: ${p}`);
              return;
            }
            if (!fs.readdirSync(cur).includes(part)) {
              addViolation(rel, 0, `Missing or wrong-case path in ${label}: ${p}`);
              return;
            }
            cur = path.join(cur, part);
          }
        };
        for (const c of data.clients || []) if (c.path) checkExact(c.path, `clients:${c.id}`);
        for (const m of data.surgeModules || []) if (m.path) checkExact(m.path, `surgeModules:${m.id}`);
        for (const p of data.loonPlugins || []) if (p.path) checkExact(p.path, `loonPlugins:${p.file}`);
        if (!data.ecosystem || !Array.isArray(data.ecosystem.items) || data.ecosystem.items.length < 60) {
          addViolation(rel, 0, "Missing or incomplete data.ecosystem.items catalog (expected >= 60)");
        }
        const manifestPath = path.join(rootDir, "docs", "catalog", "manifest.json");
        if (!fs.existsSync(manifestPath)) {
          addViolation(rel, 0, "Missing docs/catalog/manifest.json");
        } else {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
          const expectedClients = ["surge", "loon", "egern", "stash", "qx", "shadowrocket", "clash", "flclash", "singbox", "openclash"];
          for (const cid of expectedClients) {
            const entry = manifest.clients && manifest.clients[cid];
            if (!entry || !entry.shard) {
              addViolation("docs/catalog/manifest.json", 0, `Missing client entry: ${cid}`);
              continue;
            }
            const shardFull = path.join(rootDir, "docs", entry.shard);
            if (!fs.existsSync(shardFull)) {
              addViolation("docs/catalog/manifest.json", 0, `Missing shard file: docs/${entry.shard}`);
              continue;
            }
            const parsed = JSON.parse(fs.readFileSync(shardFull, "utf8"));
            if (!Array.isArray(parsed) || parsed.length === 0) {
              addViolation(`docs/${entry.shard}`, 0, `Empty or invalid shard array for ${cid}`);
            }
          }
          for (const cid of expectedClients) {
            const iconRel = `docs/assets/clients/${cid}.png`;
            const iconFull = path.join(rootDir, iconRel);
            if (!fs.existsSync(iconFull)) {
              addViolation(iconRel, 0, `Missing client official icon for ${cid}`);
              continue;
            }
            const iconBuf = fs.readFileSync(iconFull);
            if (iconBuf.length < 500 || iconBuf[0] !== 0x89 || iconBuf[1] !== 0x50 || iconBuf[2] !== 0x4e || iconBuf[3] !== 0x47) {
              addViolation(iconRel, 0, `Invalid or corrupt PNG client icon for ${cid}`);
            }
          }
          const brandAssets = [
            "crest.jpg",
            "crest-64.png",
            "hero-desktop.jpg",
            "hero-mobile.jpg",
            "banner-sym.jpg",
            "banner-compass.jpg"
          ];
          for (const bf of brandAssets) {
            const bRel = `docs/assets/brand/${bf}`;
            const bFull = path.join(rootDir, bRel);
            if (!fs.existsSync(bFull) || fs.statSync(bFull).size < 500) {
              addViolation(bRel, 0, `Missing or too-small brand asset: ${bf}`);
            }
          }
          const corePath = path.join(rootDir, "docs", "catalog", "rulesets-core.json");
          if (!fs.existsSync(corePath)) {
            addViolation("docs/catalog/rulesets-core.json", 0, "Missing rulesets-core.json");
          } else {
            const core = JSON.parse(fs.readFileSync(corePath, "utf8"));
            if (!core || !Array.isArray(core.items) || core.items.length < 500) {
              addViolation("docs/catalog/rulesets-core.json", 0, "rulesets-core.json missing or too small (<500)");
            }
          }
        }
      }
    } catch (err) {
      addViolation(rel, 0, `Failed to evaluate docs/data.js: ${err && err.message ? err.message : String(err)}`);
    }
  }
}

walk(rootDir);

// Cross-file consistency checks (Surge modules -> Surge.conf policies, Loon plugins -> Loon.conf mounts)
function runCrossFileChecks() {
  const surgeConfPath = path.join(rootDir, "Surge", "Surge.conf");
  if (fs.existsSync(surgeConfPath)) {
    const surgeLines = fs.readFileSync(surgeConfPath, "utf8").split(/\r?\n/);
    const surgePolicies = new Set(["DIRECT", "REJECT", "REJECT-TINYGIF", "REJECT-DROP", "REJECT-NO-DROP", "COMPATIBLE"]);
    let sec = "";
    for (const raw of surgeLines) {
      const t = raw.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) { sec = sm[1].trim().toLowerCase(); continue; }
      if (!t || t.startsWith("#")) continue;
      if (sec === "proxy" || sec === "proxy group") {
        const eq = t.indexOf("=");
        if (eq > 0) surgePolicies.add(t.slice(0, eq).trim());
      }
    }

    const nodeAuditMod = path.join(rootDir, "Surge", "Modules", "NodeAudit.sgmodule");
    if (fs.existsSync(nodeAuditMod)) {
      const txt = fs.readFileSync(nodeAuditMod, "utf8");
      const pm = txt.match(/Policy\s*:\s*"([^"]+)"/);
      if (pm && !surgePolicies.has(pm[1].trim())) {
        addViolation("Surge/Modules/NodeAudit.sgmodule", 0, `Default Policy "${pm[1]}" not defined in Surge/Surge.conf`);
      }
    }

    const adblockMod = path.join(rootDir, "Surge", "Modules", "AdBlock-Bundle.sgmodule");
    if (fs.existsSync(adblockMod)) {
      const lines = fs.readFileSync(adblockMod, "utf8").split(/\r?\n/);
      let mSec = "";
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        const sm = t.match(/^\[([^\]]+)\]\s*$/);
        if (sm) { mSec = sm[1].trim().toLowerCase(); continue; }
        if (!t || t.startsWith("#") || mSec !== "rule") continue;
        let pol = "";
        if (/^(?:AND|OR|NOT),\(/.test(t)) {
          const lm = t.match(/\)\s*,\s*([^,]+)$/);
          pol = lm ? lm[1].trim() : "";
        } else {
          const parts = t.split(",");
          if (parts.length >= 3) pol = parts[2].trim();
        }
        if (pol && !surgePolicies.has(pol)) {
          addViolation("Surge/Modules/AdBlock-Bundle.sgmodule", i + 1, `Module rule target "${pol}" not defined in Surge/Surge.conf`);
        }
      }
    }
  }

  const loonConfPath = path.join(rootDir, "Loon", "Loon.conf");
  const loonPlugDir = path.join(rootDir, "Loon", "Plugins");
  if (fs.existsSync(loonConfPath) && fs.existsSync(loonPlugDir)) {
    const loonTxt = fs.readFileSync(loonConfPath, "utf8");
    for (const f of fs.readdirSync(loonPlugDir)) {
      if (!f.endsWith(".lpx")) continue;
      if (!loonTxt.includes(`Loon/Plugins/${f}`)) {
        addViolation(`Loon/Plugins/${f}`, 0, "Orphaned Loon plugin not mounted in Loon/Loon.conf");
      }
    }
  }
}
runCrossFileChecks();

if (violations.length > 0) {
  console.error(`[FAIL] CI check found ${violations.length} violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[PASS] CI check passed (${scannedCount} files scanned).`);
