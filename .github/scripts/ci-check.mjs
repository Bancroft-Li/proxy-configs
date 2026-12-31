import fs from "node:fs";
import path from "node:path";

const rootArgIdx = process.argv.indexOf("--root");
const rootDir =
  rootArgIdx !== -1 && process.argv[rootArgIdx + 1]
    ? path.resolve(process.argv[rootArgIdx + 1])
    : path.resolve(process.cwd());

const EXPECTED_RAW_AUDIT =
  "https://raw.githubusercontent.com/Bancroft-Li/proxy-configs/main/surge/Script/node-audit-surge.js";

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico",
  ".pdf", ".zip", ".7z", ".tar", ".gz", ".exe", ".dll",
  ".woff", ".woff2"
]);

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

function scanFile(fullPath, rel, name) {
  scannedCount++;
  const ext = path.extname(name).toLowerCase();

  // 1. Forbidden filenames (keep repo strictly pure online configs/modules/scripts)
  if (/^tailscale\.conf$/i.test(name)) {
    addViolation(rel, 0, "Forbidden live config filename (Tailscale.conf)");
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

  // 2. Encoding check for Surge configs, modules, and scripts (UTF-8 no BOM + LF)
  const mustBeLfNoBom =
    /^surge\/(Conf|Module)\/.*\.(conf|sgmodule)$/.test(rel) ||
    /^surge\/Script\/.*\.js$/.test(rel);
  const buf = fs.readFileSync(fullPath);
  if (mustBeLfNoBom) {
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      addViolation(rel, 0, "UTF-8 BOM detected (must be UTF-8 without BOM)");
    }
    if (buf.includes(0x0d)) {
      addViolation(rel, 0, "CRLF/CR line ending detected (must be LF)");
    }
  }

  // Skip self for regex literal patterns
  if (rel === ".github/scripts/ci-check.mjs") return;

  const content = buf.toString("utf8");

  // 3. Remote script-path check on Node-Audit-Pro.sgmodule
  if (rel.toLowerCase() === "surge/module/node-audit-pro.sgmodule") {
    if (/^.*script-path\s*=\s*node-audit-surge\.js(?:\s*,|\s*$)/m.test(content)) {
      addViolation(rel, 0, "Local script-path detected (must use GitHub Raw URL)");
    }
    if (!content.includes(`script-path=${EXPECTED_RAW_AUDIT}`)) {
      addViolation(rel, 0, "Node-Audit-Pro.sgmodule missing expected GitHub Raw script-path");
    }
  }

  const lines = content.split(/\r?\n/);
  let currentSection = "";
  const isConfigOrDoc = [".conf", ".sgmodule", ".md", ".json"].includes(ext);

  // Collect defined policies in .conf files for dangling [Rule] target check
  const definedPolicies = new Set([
    "DIRECT",
    "REJECT",
    "REJECT-TINYGIF",
    "REJECT-DROP",
    "REJECT-NO-DROP",
    "COMPATIBLE"
  ]);
  if (ext === ".conf") {
    let sec = "";
    for (const rawLine of lines) {
      const t = rawLine.trim();
      const sm = t.match(/^\[([^\]]+)\]\s*$/);
      if (sm) {
        sec = sm[1].trim().toLowerCase();
        continue;
      }
      if (!t || t.startsWith("#")) continue;
      if (sec === "proxy" || sec === "proxy group") {
        const eqIdx = t.indexOf("=");
        if (eqIdx > 0) {
          definedPolicies.add(t.slice(0, eqIdx).trim());
        }
      }
    }
  }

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

    const inProxySection = currentSection === "proxy";
    const inRuleSection = currentSection === "rule";

    // Secret patterns across all lines including comments
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) {
      addViolation(rel, lineNum, "PEM private key header detected");
    }
    if (/\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,})\b/.test(line)) {
      addViolation(rel, lineNum, "GitHub token pattern detected");
    }
    if (/\btskey-(?:auth|api|client)-[A-Za-z0-9_-]+\b/.test(line)) {
      addViolation(rel, lineNum, "Tailscale auth key detected");
    }

    if (trimmed.startsWith("#")) continue;

    // Validate [Rule] targets exist in [Proxy], [Proxy Group], or built-ins
    if (ext === ".conf" && inRuleSection && trimmed) {
      let targetPolicy = "";
      const finalMatch = trimmed.match(/^FINAL,([^,]+)/);
      const logicMatch = trimmed.match(/^(?:AND|OR|NOT),\(.+\),([^,]+)/);
      if (finalMatch) {
        targetPolicy = finalMatch[1].trim();
      } else if (logicMatch) {
        targetPolicy = logicMatch[1].trim();
      } else {
        const parts = trimmed.split(",");
        if (parts.length >= 3) {
          targetPolicy = parts[2].trim();
        }
      }
      if (targetPolicy && !definedPolicies.has(targetPolicy)) {
        addViolation(rel, lineNum, `Dangling rule policy target: ${targetPolicy}`);
      }
    }

    // Surge sensitive directives (never print matched values)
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

    // Plaintext nodes in [Proxy] section
    if (inProxySection && trimmed && trimmed.includes("=")) {
      const rhs = trimmed.split("=", 2)[1].trim();
      if (!/^(tailscale|direct|reject|reject-tinygif|reject-drop|reject-no-drop)\b/i.test(rhs)) {
        addViolation(rel, lineNum, "Unexpected plaintext proxy node in [Proxy] section");
      }
    }

    // Validate policy-regex-filter syntax (strip leading PCRE (?i) for JS RegExp check)
    if (ext === ".conf") {
      const rxMatch = line.match(
        /policy-regex-filter=(.+?)(?:,\s*(?:evaluate-before-use|policy-priority|icon-url|category)=|$)/
      );
      if (rxMatch) {
        let rxStr = rxMatch[1].trim();
        let flags = "";
        if (rxStr.startsWith("(?i)")) {
          rxStr = rxStr.slice(4);
          flags = "i";
        }
        try {
          new RegExp(rxStr, flags);
        } catch {
          addViolation(rel, lineNum, "Invalid policy-regex-filter syntax");
        }
      }
    }

    // Personal email addresses in non-comment config/doc lines
    if (
      isConfigOrDoc &&
      /\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com\b|example\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(line)
    ) {
      addViolation(rel, lineNum, "Potential email address detected");
    }
  }
}

walk(rootDir);

if (violations.length > 0) {
  console.error(`[FAIL] CI check found ${violations.length} violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[PASS] CI check passed (${scannedCount} files scanned).`);
