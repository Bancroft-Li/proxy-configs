import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(process.cwd());
const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const branchIdx = args.indexOf("--branch");
const NEXT_BRANCH = branchIdx !== -1 && args[branchIdx + 1] ? args[branchIdx + 1].trim() : "main";
const targetArg = args.find((a) => !a.startsWith("--") && (branchIdx === -1 || a !== args[branchIdx + 1]));

if (!targetArg || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(targetArg)) {
  console.error("Usage: node .github/scripts/retarget-repo.mjs <owner>/<repo> [--branch main] [--dry-run]");
  process.exit(1);
}

const [NEXT_OWNER, NEXT_NAME] = targetArg.split("/");
const buildScriptPath = path.join(ROOT, ".github", "scripts", "build-hub-data.mjs");
const buildText = fs.readFileSync(buildScriptPath, "utf8");
const curOwner = (buildText.match(/const REPO_OWNER = "([^"]+)"/) || [])[1];
const curName = (buildText.match(/const REPO_NAME = "([^"]+)"/) || [])[1];
const curBranch = (buildText.match(/const REPO_BRANCH = "([^"]+)"/) || [])[1] || "main";

if (!curOwner || !curName) {
  console.error("[FAIL] Could not read REPO_OWNER / REPO_NAME from .github/scripts/build-hub-data.mjs");
  process.exit(1);
}

const CUR_SLUG = `${curOwner}/${curName}`;
const NEXT_SLUG = `${NEXT_OWNER}/${NEXT_NAME}`;
const CUR_PAGES = `https://${curOwner.toLowerCase()}.github.io/${curName}/`;
const NEXT_PAGES = `https://${NEXT_OWNER.toLowerCase()}.github.io/${NEXT_NAME}/`;

const TARGET_FILES = [
  ".github/scripts/build-hub-data.mjs",
  ".github/scripts/ci-check.mjs",
  "README.md",
  "NOTICE.md",
  "Surge/README.md",
  "Surge/Modules/NodeAudit.sgmodule",
  "Loon/README.md",
  "Loon/Loon.conf",
  "Loon/Plugins/NodeAudit.lpx",
  "Egern/Egern.yaml",
  "Clash/README.md",
  "docs/index.html"
];

function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function retargetContent(rel, text) {
  let out = text;

  if (rel === ".github/scripts/build-hub-data.mjs" || rel === ".github/scripts/ci-check.mjs") {
    out = out
      .replace(/const REPO_OWNER = "[^"]+"/, `const REPO_OWNER = "${NEXT_OWNER}"`)
      .replace(/const REPO_NAME = "[^"]+"/, `const REPO_NAME = "${NEXT_NAME}"`)
      .replace(/const REPO_BRANCH = "[^"]+"/, `const REPO_BRANCH = "${NEXT_BRANCH}"`);
  }

  out = out.replace(
    new RegExp(`https://raw\\.githubusercontent\\.com/${escRe(CUR_SLUG)}/${escRe(curBranch)}/`, "g"),
    `https://raw.githubusercontent.com/${NEXT_SLUG}/${NEXT_BRANCH}/`
  );
  out = out.replace(
    new RegExp(`https://fastly\\.jsdelivr\\.net/gh/${escRe(CUR_SLUG)}@${escRe(curBranch)}/`, "g"),
    `https://fastly.jsdelivr.net/gh/${NEXT_SLUG}@${NEXT_BRANCH}/`
  );
  out = out.replace(
    new RegExp(`https://github\\.com/${escRe(CUR_SLUG)}/blob/${escRe(curBranch)}/`, "g"),
    `https://github.com/${NEXT_SLUG}/blob/${NEXT_BRANCH}/`
  );
  out = out.replace(new RegExp(escRe(CUR_PAGES), "gi"), NEXT_PAGES);
  out = out.replace(new RegExp(`https://github\\.com/${escRe(CUR_SLUG)}`, "g"), `https://github.com/${NEXT_SLUG}`);
  out = out.replace(new RegExp(`/${escRe(CUR_SLUG)}\\?`, "g"), `/${NEXT_SLUG}?`);

  if (rel === "README.md") {
    out = out.replace(new RegExp(`<h1>${escRe(curName)}</h1>`), `<h1>${NEXT_NAME}</h1>`);
  }

  return out;
}

console.log(
  `[RETARGET] ${CUR_SLUG}@${curBranch} -> ${NEXT_SLUG}@${NEXT_BRANCH}` +
  ` (${CUR_PAGES} -> ${NEXT_PAGES})${DRY_RUN ? " [DRY-RUN]" : ""}`
);

let changedFiles = 0;
for (const rel of TARGET_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    console.warn(`  [SKIP] Missing file: ${rel}`);
    continue;
  }
  const orig = fs.readFileSync(full, "utf8");
  const next = retargetContent(rel, orig);
  if (next !== orig) {
    changedFiles++;
    const origLines = orig.split("\n");
    const nextLines = next.split("\n");
    let diffCount = 0;
    for (let i = 0; i < Math.max(origLines.length, nextLines.length); i++) {
      if (origLines[i] !== nextLines[i]) diffCount++;
    }
    console.log(`  ${DRY_RUN ? "[WOULD UPDATE]" : "[UPDATED]"} ${rel} (${diffCount} line(s))`);
    if (!DRY_RUN) {
      fs.writeFileSync(full, next, "utf8");
    }
  } else {
    console.log(`  [UNCHANGED] ${rel}`);
  }
}

if (DRY_RUN) {
  console.log(`[DRY-RUN COMPLETE] ${changedFiles} file(s) would be updated, plus docs/data.js & asset hashes.`);
  process.exit(0);
}

console.log("[REBUILD] Running build-hub-data.mjs ...");
execFileSync(process.execPath, [path.join(ROOT, ".github", "scripts", "build-hub-data.mjs")], {
  cwd: ROOT,
  stdio: "inherit"
});

console.log("[VERIFY] Running ci-check.mjs ...");
execFileSync(process.execPath, [path.join(ROOT, ".github", "scripts", "ci-check.mjs")], {
  cwd: ROOT,
  stdio: "inherit"
});

console.log(`[DONE] Repository retargeted to ${NEXT_SLUG}@${NEXT_BRANCH}.`);
