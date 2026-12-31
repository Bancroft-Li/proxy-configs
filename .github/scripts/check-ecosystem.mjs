import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());
const CATALOG_PATH = path.join(ROOT, ".github", "scripts", "ecosystem-catalog.json");
const UPDATE_DATES = process.argv.includes("--update-dates");
const CONCURRENCY = 12;
const UA = "Mozilla/5.0 (proxy-configs ecosystem checker)";

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const items = catalog.items || [];

const tasks = [];
const urlSeen = new Set();

for (const item of items) {
  if (item.repo) {
    tasks.push({ type: "repo", item, target: item.repo });
  }
  const urls = [];
  if (item.homepage) urls.push(item.homepage);
  if (item.telegram) urls.push(item.telegram);
  if (item.copyUrl) urls.push(item.copyUrl);
  for (const ins of item.installs || []) {
    if (ins.url) urls.push(ins.url);
  }
  for (const u of urls) {
    if (urlSeen.has(u)) continue;
    urlSeen.add(u);
    tasks.push({ type: "url", item, target: u });
  }
}

const failures = [];
let checkedRepos = 0;
let checkedUrls = 0;
let updatedDateCount = 0;

async function checkRepo(task) {
  checkedRepos++;
  const repoUrl = `https://github.com/${task.target}`;
  const atomUrl = `https://github.com/${task.target}/commits.atom`;
  try {
    const [pageRes, atomRes] = await Promise.all([
      fetch(repoUrl, { headers: { "User-Agent": UA }, redirect: "follow" }),
      fetch(atomUrl, { headers: { "User-Agent": UA }, redirect: "follow" })
    ]);
    if (!pageRes.ok) {
      failures.push(`[REPO ${pageRes.status}] ${task.item.id}: ${task.target}`);
      return;
    }
    const html = await pageRes.text();
    if (/This repository has been archived by the owner/i.test(html)) {
      failures.push(`[ARCHIVED] ${task.item.id}: ${task.target}`);
      return;
    }
    if (atomRes.ok) {
      const atom = await atomRes.text();
      const dateMatch = atom.match(/<updated>(\d{4}-\d{2}-\d{2})/);
      if (dateMatch && UPDATE_DATES && task.item.updatedAt !== dateMatch[1]) {
        task.item.updatedAt = dateMatch[1];
        updatedDateCount++;
      }
    }
  } catch (err) {
    failures.push(`[REPO ERR] ${task.item.id}: ${task.target} (${err.message})`);
  }
}

async function checkUrl(task) {
  checkedUrls++;
  try {
    let res = await fetch(task.target, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": UA }
    });
    if (res.status === 405 || res.status === 403 || res.status === 400) {
      res = await fetch(task.target, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": UA }
      });
    }
    if (!res.ok) {
      failures.push(`[URL ${res.status}] ${task.item.id}: ${task.target}`);
    }
  } catch (err) {
    failures.push(`[URL ERR] ${task.item.id}: ${task.target} (${err.message})`);
  }
}

async function main() {
  const queue = [...tasks];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (queue.length) {
        const t = queue.shift();
        if (t.type === "repo") await checkRepo(t);
        else await checkUrl(t);
      }
    })
  );

  if (UPDATE_DATES) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    console.log(`[UPDATED] Refreshed ${updatedDateCount} repo commit date(s) in ecosystem-catalog.json.`);
  }

  if (failures.length > 0) {
    console.error(`[FAIL] Ecosystem check found ${failures.length} issue(s) (${checkedRepos} repos, ${checkedUrls} URLs checked):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }

  console.log(`[PASS] Ecosystem check passed (${items.length} items, ${checkedRepos} repos, ${checkedUrls} URLs verified HTTP 200).`);
}

main();
