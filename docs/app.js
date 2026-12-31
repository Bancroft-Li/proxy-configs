(function () {
  "use strict";

  const DATA = window.PROXY_HUB_DATA;
  const SOURCE_KEY = "proxy-hub-source";
  const DRAWER_INITIAL_LINES = 600;
  const IS_MAC = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

  let currentSource = "cdn";
  try {
    const saved = localStorage.getItem(SOURCE_KEY);
    if (saved === "raw" || saved === "cdn") currentSource = saved;
  } catch {}

  const templateCache = new Map(); // path -> { text, origin }
  let lastAnnounced = "";
  const copyTimers = new WeakMap();

  const normSearch = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

  // ---------- Safe DOM Helper ----------
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "className") node.className = v;
      else if (k === "textContent") node.textContent = v;
      else if (k === "dataset") Object.assign(node.dataset, v);
      else if (k === "style" && typeof v === "object") {
        for (const [sk, sv] of Object.entries(v)) {
          if (sk.startsWith("--")) node.style.setProperty(sk, String(sv));
          else node.style[sk] = sv;
        }
      }
      else if (k === "checked" && "checked" in node) node.checked = Boolean(v);
      else if (k === "value" && "value" in node) node.value = String(v);
      else node.setAttribute(k, String(v));
    }
    for (const c of Array.isArray(children) ? children : [children]) {
      if (c === null || c === undefined || c === false) continue;
      node.append(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  }

  function svgEl(tag, attrs = {}, children = []) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    for (const c of children) node.append(c);
    return node;
  }

  function createClientEmblem(id) {
    const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    switch (id) {
      case "surge":
        return svgEl("svg", base, [svgEl("path", { d: "M13 2L4.5 13H11l-1 9 8.5-11H12l1-9z" })]);
      case "loon":
      case "loon-lite":
        return svgEl("svg", base, [
          svgEl("path", { d: "M12 3a6 6 0 0 0-6 6c0 3.8 3.2 7 6 9 2.8-2 6-5.2 6-9a6 6 0 0 0-6-6z" }),
          svgEl("path", { d: "M10.5 21h3" })
        ]);
      case "egern":
        return svgEl("svg", base, [
          svgEl("path", { d: "M4 17L12 5l8 12-8-3-8 3z" })
        ]);
      case "stash":
        return svgEl("svg", base, [
          svgEl("path", { d: "M12 3l9 4.5-9 4.5-9-4.5L12 3z" }),
          svgEl("path", { d: "M3 12l9 4.5 9-4.5" }),
          svgEl("path", { d: "M3 16.5L12 21l9-4.5" })
        ]);
      case "qx":
        return svgEl("svg", base, [
          svgEl("rect", { x: 4, y: 4, width: 16, height: 16, rx: 4 }),
          svgEl("path", { d: "M9 9l6 6M15 9l-6 6" })
        ]);
      case "shadowrocket":
        return svgEl("svg", base, [
          svgEl("path", { d: "M5 19l4-4M14 4c3 0 6 3 6 6-3 3-6 6-9 7l-4-4c1-3 4-6 7-9z" }),
          svgEl("circle", { cx: 14.5, cy: 9.5, r: 1.5, fill: "currentColor", stroke: "none" })
        ]);
      case "clash-ios":
        return svgEl("svg", base, [
          svgEl("path", { d: "M12 3l8 4v5c0 4.8-3.4 8.2-8 9-4.6-.8-8-4.2-8-9V7l8-4z" }),
          svgEl("path", { d: "M9.5 12.2l1.8 1.8 3.6-4" })
        ]);
      case "flclash":
      default:
        return svgEl("svg", base, [
          svgEl("rect", { x: 3, y: 4, width: 18, height: 13, rx: 2.5 }),
          svgEl("path", { d: "M8 21h8M12 17v4" }),
          svgEl("path", { d: "M12.8 7.5l-2.6 3.5h2l-.8 3 2.6-3.5h-2l.8-3z" })
        ]);
    }
  }

  function getUrl(pathOrExternal) {
    if (!pathOrExternal) return "";
    if (/^https?:\/\//.test(pathOrExternal)) return pathOrExternal;
    return DATA.repo.sources[currentSource].baseUrl + pathOrExternal;
  }

  function resolveIconUrl(url) {
    if (!url) return "";
    if (currentSource === "cdn") {
      const m = url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
      if (m) {
        return `https://fastly.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}`;
      }
    }
    return url;
  }

  function resolveUpstreamUrl(url) {
    return resolveIconUrl(url);
  }

  function getGitHubBlobUrl(relPath) {
    return `${DATA.repo.githubUrl}/blob/${DATA.repo.branch}/${relPath}`;
  }

  // ---------- Smart File Loader (local repo -> active mirror -> fallback) ----------
  async function loadRepoFile(relPath, forceReload = false) {
    if (!forceReload && templateCache.has(relPath)) {
      return templateCache.get(relPath);
    }

    const candidates = [];
    // When served from repo root `/docs/` or similar, ../<path> works even for Private repos!
    if (/^https?:$/i.test(location.protocol) && /\/docs(?:\/|$)/i.test(location.pathname)) {
      candidates.push({ url: `../${relPath}`, origin: "本地仓库" });
    }
    const primarySource = currentSource;
    const secondarySource = primarySource === "cdn" ? "raw" : "cdn";
    candidates.push({
      url: DATA.repo.sources[primarySource].baseUrl + relPath,
      origin: DATA.repo.sources[primarySource].shortLabel
    });
    candidates.push({
      url: DATA.repo.sources[secondarySource].baseUrl + relPath,
      origin: DATA.repo.sources[secondarySource].shortLabel
    });

    let lastErr = null;
    for (const c of candidates) {
      try {
        const res = await fetch(c.url, { cache: forceReload ? "reload" : "default" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (/^\s*<!doctype html/i.test(text) && !relPath.endsWith(".html")) {
          throw new Error("Unexpected HTML response");
        }
        const entry = { text, origin: c.origin };
        templateCache.set(relPath, entry);
        return entry;
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(
      `无法拉取 ${relPath}（若仓库为 Private，请切回 Public 或点击「载入本地文件」）。${lastErr ? " " + lastErr.message : ""}`
    );
  }

  // ---------- Light-dismiss fallback for <dialog closedby="any"> ----------
  function attachDialogFallback(dlg) {
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
      dlg.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e)) dlg.close(); });
    }
    dlg.addEventListener("close", () => { dlg.returnValue = ""; });
  }

  // ---------- Theme Toggle (dark-first) ----------
  function syncThemeMeta() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    try {
      const stored = localStorage.getItem("color-scheme");
      meta.content = stored === "light" || stored === "dark" ? stored : "dark";
    } catch {
      meta.content = "dark";
    }
  }

  function toggleTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const next = meta.content === "dark" ? "light" : "dark";
    meta.content = next;
    try { localStorage.setItem("color-scheme", next); } catch {}
  }

  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") syncThemeMeta();
    if (e.key === SOURCE_KEY && (e.newValue === "cdn" || e.newValue === "raw")) {
      setSource(e.newValue, false);
    }
  });

  // ---------- Copy Utility ----------
  function legacyCopy(text) {
    const prev = document.activeElement;
    const field = Object.assign(document.createElement("textarea"), { value: text });
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
    document.body.append(field);
    field.select();
    try {
      return document.execCommand("copy");
    } finally {
      field.remove();
      prev?.focus({ preventScroll: true });
    }
  }

  function reportCopy(button, ok) {
    const status = button.nextElementSibling;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    let msg = ok ? "已复制" : "复制失败";
    if (msg === lastAnnounced) msg += "\u00A0";
    lastAnnounced = msg;

    if (!button.dataset.origLabel) button.dataset.origLabel = button.textContent;
    button.setAttribute(ok ? "data-copied" : "data-failed", "");
    button.textContent = ok ? "已复制" : "失败";
    if (status) {
      status.textContent = "";
      requestAnimationFrame(() => { status.textContent = msg; });
    }

    copyTimers.set(
      button,
      setTimeout(() => {
        button.removeAttribute("data-copied");
        button.removeAttribute("data-failed");
        button.textContent = button.dataset.origLabel;
        if (status) status.textContent = "";
      }, 1700)
    );
  }

  async function performCopy(button, text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      reportCopy(button, true);
    } catch {
      reportCopy(button, legacyCopy(text));
    }
  }

  function makeCopyControl(getText, label = "复制", ariaLabel = "复制链接", small = true) {
    const btn = el("button", {
      type: "button",
      className: `btn btn-copy${small ? " btn-sm" : ""}`,
      "aria-label": ariaLabel,
      textContent: label
    });
    const status = el("span", { className: "sr-only", role: "status" });
    btn.addEventListener("click", () => performCopy(btn, getText()));
    return el("span", { className: "copy-wrap" }, [btn, status]);
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Safe Syntax Highlighter (zero innerHTML) ----------
  function appendTokenizedLine(container, lineText) {
    const trimmed = lineText.trim();
    if (!trimmed) {
      container.append(document.createTextNode(" "));
      return;
    }
    if (trimmed.startsWith("#!")) {
      container.append(el("span", { className: "tok-meta", textContent: lineText }));
      return;
    }
    if (trimmed.startsWith("#") || trimmed.startsWith(";") || trimmed.startsWith("//")) {
      container.append(el("span", { className: "tok-cmt", textContent: lineText }));
      return;
    }
    if (/^\[[^\]]+\]\s*$/.test(trimmed)) {
      container.append(el("span", { className: "tok-sec", textContent: lineText }));
      return;
    }

    const tokenRe = /(REPLACE_WITH_[A-Z0-9_]+|https?:\/\/[^\s,"')]+)/g;
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(lineText)) !== null) {
      if (m.index > lastIdx) {
        container.append(document.createTextNode(lineText.slice(lastIdx, m.index)));
      }
      const val = m[0];
      const cls = val.startsWith("REPLACE_WITH_") ? "tok-ph" : "tok-url";
      container.append(el("span", { className: cls, textContent: val }));
      lastIdx = m.index + val.length;
    }
    if (lastIdx < lineText.length) {
      container.append(document.createTextNode(lineText.slice(lastIdx)));
    }
  }

  // ---------- Source Code Inspector Drawer ----------
  const drawer = document.getElementById("drawer-dialog");
  const drawerTitle = document.getElementById("drawer-title");
  const drawerMeta = document.getElementById("drawer-meta");
  const drawerBody = document.getElementById("drawer-body");
  const drawerSearch = document.getElementById("drawer-search");
  const drawerMatchCount = document.getElementById("drawer-match-count");
  const drawerPrev = document.getElementById("drawer-prev-match");
  const drawerNext = document.getElementById("drawer-next-match");
  const drawerCopyBtn = document.getElementById("drawer-copy-btn");
  const drawerDownloadBtn = document.getElementById("drawer-download-btn");
  const drawerCustomizeBtn = document.getElementById("drawer-customize-btn");
  const drawerGithubLink = document.getElementById("drawer-github-link");

  attachDialogFallback(drawer);

  let drawerState = {
    path: "",
    fileName: "",
    text: "",
    lines: [],
    expanded: false,
    clientId: "",
    matches: [],
    matchCursor: -1
  };

  function renderDrawerCode() {
    drawerBody.replaceChildren();
    const lines = drawerState.lines;
    const q = drawerSearch.value.trim().toLowerCase();
    const shouldExpand = drawerState.expanded || Boolean(q) || lines.length <= DRAWER_INITIAL_LINES;
    const visibleCount = shouldExpand ? lines.length : DRAWER_INITIAL_LINES;

    drawerState.matches = [];
    if (q) {
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) drawerState.matches.push(i);
      }
    }
    const matchSet = new Set(drawerState.matches);
    if (drawerState.matches.length === 0) {
      drawerState.matchCursor = -1;
      drawerMatchCount.textContent = q ? "0 命中" : "";
    } else {
      if (drawerState.matchCursor < 0 || drawerState.matchCursor >= drawerState.matches.length) {
        drawerState.matchCursor = 0;
      }
      drawerMatchCount.textContent = `${drawerState.matchCursor + 1}/${drawerState.matches.length}`;
    }

    const codeWrap = el("div", { className: "code-lines" });
    const frag = document.createDocumentFragment();
    for (let i = 0; i < visibleCount; i++) {
      const isMatch = matchSet.has(i);
      const isActive = isMatch && drawerState.matches[drawerState.matchCursor] === i;
      const lineNode = el("div", {
        className: `code-line${isMatch ? " match" : ""}${isActive ? " match-active" : ""}`,
        dataset: { lineIdx: String(i) }
      });
      lineNode.append(el("span", { className: "ln", textContent: String(i + 1) }));
      const lc = el("span", { className: "lc" });
      appendTokenizedLine(lc, lines[i]);
      lineNode.append(lc);
      frag.append(lineNode);
    }
    codeWrap.append(frag);
    drawerBody.append(codeWrap);

    if (!shouldExpand && lines.length > DRAWER_INITIAL_LINES) {
      const bar = el("div", { className: "expand-code-bar" }, [
        el("span", { textContent: `已显示前 ${DRAWER_INITIAL_LINES} 行（共 ${lines.length} 行）` }),
        (() => {
          const btn = el("button", { type: "button", className: "btn btn-sm btn-primary", textContent: `展开全部 ${lines.length} 行` });
          btn.addEventListener("click", () => {
            drawerState.expanded = true;
            renderDrawerCode();
          });
          return btn;
        })()
      ]);
      drawerBody.append(bar);
    }
  }

  function jumpDrawerMatch(delta) {
    if (!drawerState.matches.length) return;
    drawerState.matchCursor = (drawerState.matchCursor + delta + drawerState.matches.length) % drawerState.matches.length;
    drawerMatchCount.textContent = `${drawerState.matchCursor + 1}/${drawerState.matches.length}`;
    drawerBody.querySelectorAll(".code-line.match-active").forEach((n) => n.classList.remove("match-active"));
    const lineIdx = drawerState.matches[drawerState.matchCursor];
    const target = drawerBody.querySelector(`.code-line[data-line-idx="${lineIdx}"]`);
    if (target) {
      target.classList.add("match-active");
      target.scrollIntoView({ block: "center" });
    }
  }

  drawerSearch.addEventListener("input", () => {
    drawerState.matchCursor = 0;
    renderDrawerCode();
    if (drawerState.matches.length) {
      const lineIdx = drawerState.matches[0];
      drawerBody.querySelector(`.code-line[data-line-idx="${lineIdx}"]`)?.scrollIntoView({ block: "center" });
    }
  });
  drawerPrev.addEventListener("click", () => jumpDrawerMatch(-1));
  drawerNext.addEventListener("click", () => jumpDrawerMatch(1));
  drawerCopyBtn.addEventListener("click", () => performCopy(drawerCopyBtn, drawerState.text));
  drawerDownloadBtn.addEventListener("click", () => {
    if (drawerState.text) downloadTextFile(drawerState.fileName, drawerState.text);
  });
  drawerCustomizeBtn.addEventListener("click", () => {
    const cid = drawerState.clientId;
    drawer.close();
    if (cid) openBuilderForClient(cid);
  });

  async function openSourceDrawer(opts) {
    // opts: { path, fileName, clientId?, updatedAt?, sizeKB?, initialText?, originLabel? }
    drawerState = {
      path: opts.path,
      fileName: opts.fileName || opts.path.split("/").pop(),
      text: "",
      lines: [],
      expanded: false,
      clientId: opts.clientId || "",
      matches: [],
      matchCursor: -1
    };

    drawerTitle.textContent = opts.path;
    drawerSearch.value = "";
    drawerMatchCount.textContent = "";
    drawerGithubLink.href = getGitHubBlobUrl(opts.path);
    drawerCustomizeBtn.hidden = !opts.clientId;
    drawerCopyBtn.disabled = true;
    drawerDownloadBtn.disabled = true;
    drawerMeta.replaceChildren(el("span", { textContent: "正在加载源码…" }));
    drawerBody.replaceChildren(el("div", { className: "drawer-state", textContent: "正在读取文件内容…" }));

    if (!drawer.open) drawer.showModal();

    try {
      let text;
      let origin;
      if (typeof opts.initialText === "string") {
        text = opts.initialText;
        origin = opts.originLabel || "本地生成预览";
      } else {
        const res = await loadRepoFile(opts.path);
        text = res.text;
        origin = res.origin;
      }
      drawerState.text = text;
      drawerState.lines = text.split("\n");
      const kb = (new Blob([text]).size / 1024).toFixed(1);
      drawerMeta.replaceChildren(
        el("span", { className: "badge badge-ok", textContent: `来源：${origin}` }),
        el("span", { textContent: `${drawerState.lines.length} 行` }),
        el("span", { textContent: `${kb} KB` }),
        opts.updatedAt ? el("span", { textContent: `更新于 ${opts.updatedAt}` }) : null
      );
      drawerCopyBtn.disabled = false;
      drawerDownloadBtn.disabled = false;
      renderDrawerCode();
    } catch (err) {
      drawerMeta.replaceChildren(el("span", { className: "badge badge-warn", textContent: "未能在线读取" }));
      drawerBody.replaceChildren(
        el("div", { className: "drawer-state" }, [
          el("p", { textContent: err.message, style: { margin: 0 } }),
          el("a", { className: "btn btn-primary btn-sm", href: getGitHubBlobUrl(opts.path), target: "_blank", rel: "noopener", textContent: "前往 GitHub 查看" })
        ])
      );
    }
  }

  // ---------- Info Dialog ----------
  const infoDialog = document.getElementById("info-dialog");
  const infoTitle = document.getElementById("info-dialog-title");
  const infoBody = document.getElementById("info-dialog-body");
  const infoOpenBuilder = document.getElementById("info-open-builder");
  const infoOpenGithub = document.getElementById("info-open-github");
  let infoClientId = "";

  attachDialogFallback(infoDialog);
  infoOpenBuilder.addEventListener("click", () => {
    infoDialog.close();
    if (infoClientId) openBuilderForClient(infoClientId);
  });

  function openClientInfoDialog(client) {
    infoClientId = client.id;
    infoTitle.textContent = `${client.name} · 导入说明`;
    infoBody.replaceChildren();

    infoBody.append(
      el("div", { className: "dialog-block" }, [
        el("h3", { textContent: `当前地址（${DATA.repo.sources[currentSource].label}）` }),
        el("div", { className: "url-box" }, [
          el("code", { textContent: getUrl(client.path) }),
          makeCopyControl(() => getUrl(client.path), "复制", `复制 ${client.name} 链接`)
        ])
      ])
    );

    if (client.placeholders && client.placeholders.length) {
      infoBody.append(
        el("div", { className: "dialog-block" }, [
          el("h3", { textContent: "必填项与占位符" }),
          el(
            "ul",
            { className: "kv-list" },
            client.placeholders.map((p) =>
              el("li", {}, [
                el("strong", { textContent: p.key }),
                " → ",
                el("code", { textContent: p.value }),
                el("div", { textContent: p.note, style: { color: "var(--ink-2)", marginBlockStart: "3px" } })
              ])
            )
          )
        ])
      );
    }

    infoBody.append(
      el("div", { className: "dialog-block" }, [
        el("h3", { textContent: "导入步骤" }),
        el("ol", { className: "step-list" }, client.steps.map((s) => el("li", { textContent: s })))
      ])
    );

    if (client.notes) {
      infoBody.append(
        el("div", { className: "dialog-block" }, [
          el("h3", { textContent: "补充说明" }),
          el("p", { textContent: client.notes, style: { margin: 0, fontSize: "13px", color: "var(--ink-2)" } })
        ])
      );
    }

    infoOpenGithub.href = getGitHubBlobUrl(client.path);
    infoDialog.showModal();
  }

  // ---------- Render Ecosystem Directory ----------
  const ECO_CAT_META = {
    rulesets: { color: "#38bdf8", paths: ["M12 3l8 4v6c0 4.5-3.4 7.5-8 8-4.6-.5-8-3.5-8-8V7l8-4z"] },
    enhance: { color: "#a78bfa", paths: ["M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8-4.2-4.1 5.9-.9L12 3z"] },
    adblock: { color: "#fb7185", paths: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9 9l6 6M15 9l-6 6"] },
    overrides: { color: "#34d399", paths: ["M8 6l-6 6 6 6", "M16 6l6 6-6 6", "M14 4l-4 16"] },
    tools: { color: "#fbbf24", paths: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"] },
    icons: { color: "#f472b6", paths: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"] },
    clients: { color: "#60a5fa", paths: ["M3 5h18v12H3z", "M8 21h8M12 17v4"] }
  };

  function createEcoIcon(catId) {
    const meta = ECO_CAT_META[catId] || ECO_CAT_META.clients;
    return svgEl(
      "svg",
      { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      meta.paths.map((d) => svgEl("path", { d }))
    );
  }

  const ecoDialog = document.getElementById("eco-dialog");
  const ecoDialogTitle = document.getElementById("eco-dialog-title");
  const ecoDialogBody = document.getElementById("eco-dialog-body");
  const ecoDialogFoot = document.getElementById("eco-dialog-foot");
  attachDialogFallback(ecoDialog);

  function openEcoDialog(item) {
    ecoDialogTitle.textContent = item.name;
    ecoDialogBody.replaceChildren();
    ecoDialogFoot.replaceChildren();

    ecoDialogBody.append(
      el("p", { textContent: item.summary, style: { margin: 0, fontSize: "13px", color: "var(--ink-2)" } })
    );
    if (item.note) {
      ecoDialogBody.append(el("p", { className: "eco-note", textContent: item.note }));
    }

    if (item.installs && item.installs.length) {
      ecoDialogBody.append(
        el("div", { className: "dialog-block" }, [
          el("h3", { textContent: `多端一键安装（当前源：${DATA.repo.sources[currentSource].shortLabel}）` }),
          el(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "8px" } },
            item.installs.map((ins) => {
              const resolved = resolveUpstreamUrl(ins.url);
              return el("div", { className: "eco-install-row" }, [
                el("div", { className: "eco-install-info" }, [
                  el("strong", { textContent: ins.client }),
                  el("code", { textContent: resolved, title: resolved })
                ]),
                el("div", { className: "actions" }, [
                  ins.schemePrefix
                    ? el("a", {
                        className: "btn btn-sm btn-primary",
                        dataset: { schemePrefix: ins.schemePrefix, rawUrl: ins.url },
                        href: ins.schemePrefix + encodeURIComponent(resolved),
                        textContent: ins.label
                      })
                    : null,
                  makeCopyControl(() => resolveUpstreamUrl(ins.url), "复制", `复制 ${item.name} ${ins.client} 链接`)
                ])
              ]);
            })
          )
        ])
      );
    }

    if (item.copyUrl && !(item.installs && item.installs.length)) {
      ecoDialogBody.append(
        el("div", { className: "dialog-block" }, [
          el("h3", { textContent: "直链地址" }),
          el("div", { className: "url-box" }, [
            el("code", { textContent: resolveUpstreamUrl(item.copyUrl) }),
            makeCopyControl(() => resolveUpstreamUrl(item.copyUrl), "复制", `复制 ${item.name} 直链`)
          ])
        ])
      );
    }

    if (item.snippets && item.snippets.length) {
      ecoDialogBody.append(
        el("div", { className: "dialog-block" }, [
          el("h3", { textContent: "即用配置片段" }),
          el(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            item.snippets.map((sn) =>
              el("div", { className: "snippet-box" }, [
                el("div", { className: "snippet-head" }, [
                  el("span", { textContent: sn.label }),
                  makeCopyControl(() => sn.code, "复制", `复制 ${sn.label}`)
                ]),
                el("pre", { className: "snippet-pre" }, [el("code", { textContent: sn.code })])
              ])
            )
          )
        ])
      );
    }

    if (item.telegram) {
      ecoDialogFoot.append(el("a", { className: "btn btn-sm", href: item.telegram, target: "_blank", rel: "noopener", textContent: "Telegram 社区" }));
    }
    if (item.homepage) {
      ecoDialogFoot.append(el("a", { className: "btn btn-sm", href: item.homepage, target: "_blank", rel: "noopener", textContent: "官方网站" }));
    }
    if (item.repo) {
      ecoDialogFoot.append(el("a", { className: "btn btn-sm btn-primary", href: `https://github.com/${item.repo}`, target: "_blank", rel: "noopener", textContent: "GitHub 仓库" }));
    }
    ecoDialog.showModal();
  }

  let ecoClient = "all";
  let ecoCat = "all";
  let ecoQuery = "";

  const ECO_CLIENT_SHORT = {
    surge: "Surge",
    loon: "Loon",
    egern: "Egern",
    stash: "Stash",
    qx: "QX",
    shadowrocket: "Rocket",
    clash: "Clash",
    flclash: "FlClash",
    singbox: "sing-box",
    router: "OpenClash"
  };

  function ecoCatLabel(catId) {
    return (DATA.ecosystem.categories.find((c) => c.id === catId) || {}).label || catId;
  }

  function renderEcoGrid() {
    const grid = document.getElementById("eco-grid");
    const countEl = document.getElementById("eco-count");
    const items = DATA.ecosystem.items || [];
    const q = normSearch(ecoQuery);
    const filtered = items.filter((it) => {
      if (ecoClient !== "all" && !(it.clients || []).includes(ecoClient)) return false;
      if (ecoCat !== "all" && it.category !== ecoCat) return false;
      if (q && !normSearch(it.name + it.author + (it.repo || "") + it.summary + (it.note || "") + (it.clients || []).join(" ") + ecoCatLabel(it.category)).includes(q)) {
        return false;
      }
      return true;
    });

    countEl.textContent = `显示 ${filtered.length} / ${items.length} 个已测活活跃项目 · 上游直链不二次搬运，定期 CI 巡检 HTTP 200`;
    if (!filtered.length) {
      grid.replaceChildren(el("div", { className: "empty-state", textContent: "未找到匹配的生态项目，请更换关键词或切换客户端/分类筛选。" }));
      return;
    }

    grid.replaceChildren(
      ...filtered.map((item) => {
        const meta = ECO_CAT_META[item.category] || ECO_CAT_META.clients;
        const footBtns = [];

        if (item.installs && item.installs.length === 1) {
          const ins = item.installs[0];
          footBtns.push(
            el("a", {
              className: "btn btn-sm btn-primary",
              dataset: { schemePrefix: ins.schemePrefix, rawUrl: ins.url },
              href: ins.schemePrefix + encodeURIComponent(resolveUpstreamUrl(ins.url)),
              textContent: ins.label
            })
          );
          footBtns.push(makeCopyControl(() => resolveUpstreamUrl(ins.url), "复制", `复制 ${item.name} 链接`));
        } else if (item.installs && item.installs.length > 1) {
          const b = el("button", { type: "button", className: "btn btn-sm btn-primary", textContent: `一键安装 (${item.installs.length} 端)` });
          b.addEventListener("click", () => openEcoDialog(item));
          footBtns.push(b);
        }

        if (item.snippets && item.snippets.length) {
          const b = el("button", { type: "button", className: `btn btn-sm${!(item.installs && item.installs.length) ? " btn-primary" : ""}`, textContent: "用法 / 片段" });
          b.addEventListener("click", () => openEcoDialog(item));
          footBtns.push(b);
        }

        if (item.copyUrl && !(item.installs && item.installs.length === 1)) {
          footBtns.push(makeCopyControl(() => resolveUpstreamUrl(item.copyUrl), "复制直链", `复制 ${item.name} 直链`));
        }

        if (item.repo) {
          footBtns.push(el("a", { className: "btn btn-sm", href: `https://github.com/${item.repo}`, target: "_blank", rel: "noopener", textContent: "GitHub" }));
        }
        if (item.homepage) {
          const hasPrimary = footBtns.some((n) => n.classList?.contains("btn-primary"));
          footBtns.push(el("a", { className: `btn btn-sm${!hasPrimary ? " btn-primary" : ""}`, href: item.homepage, target: "_blank", rel: "noopener", textContent: "官网" }));
        }
        if (item.telegram) {
          footBtns.push(el("a", { className: "btn btn-sm", href: item.telegram, target: "_blank", rel: "noopener", textContent: "TG" }));
        }

        const clientTags = (item.clients || []).slice(0, 6).map((cid) => {
          const tag = el("button", {
            type: "button",
            className: "eco-tag",
            textContent: ECO_CLIENT_SHORT[cid] || cid,
            title: `筛选 ${ECO_CLIENT_SHORT[cid] || cid}`
          });
          tag.addEventListener("click", () => {
            ecoClient = cid;
            syncEcoFilterChips();
            renderEcoGrid();
          });
          return tag;
        });
        if ((item.clients || []).length > 6) {
          clientTags.push(el("span", { className: "eco-tag", textContent: `+${item.clients.length - 6}`, style: { cursor: "default" } }));
        }

        return el("article", { className: "eco-card" }, [
          el("div", { className: "eco-head" }, [
            el("div", { className: "eco-icon", style: { "--eco-color": meta.color } }, [createEcoIcon(item.category)]),
            el("div", { className: "eco-title-wrap" }, [
              el("h3", { textContent: item.name }),
              el("div", { className: "eco-sub", textContent: item.repo ? `${item.author} · ${item.repo}` : item.author, title: item.repo || item.author })
            ])
          ]),
          el("div", { className: "eco-meta-row" }, [
            el("span", { className: "badge", textContent: ecoCatLabel(item.category) }),
            item.updatedAt ? el("span", { className: "eco-date", textContent: item.updatedAt, title: "最近提交日期" }) : null
          ]),
          el("p", { className: "eco-desc", textContent: item.summary }),
          item.note ? el("p", { className: "eco-note", textContent: item.note }) : null,
          el("div", { className: "eco-clients" }, clientTags),
          el("div", { className: "eco-foot" }, footBtns)
        ]);
      })
    );
  }

  function syncEcoFilterChips() {
    document.querySelectorAll("#eco-client-chips .chip").forEach((ch) => {
      ch.setAttribute("aria-pressed", ch.dataset.val === ecoClient ? "true" : "false");
    });
    document.querySelectorAll("#eco-cat-chips .chip").forEach((ch) => {
      ch.setAttribute("aria-pressed", ch.dataset.val === ecoCat ? "true" : "false");
    });
  }

  function initEcosystem() {
    if (!DATA.ecosystem) return;
    const cChips = document.getElementById("eco-client-chips");
    cChips.replaceChildren(
      ...DATA.ecosystem.clientFilters.map((cf) => {
        const b = el("button", {
          type: "button",
          className: "chip",
          dataset: { val: cf.id },
          "aria-pressed": cf.id === "all" ? "true" : "false",
          textContent: cf.label
        });
        b.addEventListener("click", () => {
          ecoClient = cf.id;
          syncEcoFilterChips();
          renderEcoGrid();
        });
        return b;
      })
    );

    const catChips = document.getElementById("eco-cat-chips");
    catChips.replaceChildren(
      ...DATA.ecosystem.categories.map((cat) => {
        const cnt = cat.id === "all"
          ? DATA.ecosystem.items.length
          : DATA.ecosystem.items.filter((x) => x.category === cat.id).length;
        const b = el("button", {
          type: "button",
          className: "chip",
          dataset: { val: cat.id },
          "aria-pressed": cat.id === "all" ? "true" : "false",
          textContent: `${cat.label} (${cnt})`
        });
        b.addEventListener("click", () => {
          ecoCat = cat.id;
          syncEcoFilterChips();
          renderEcoGrid();
        });
        return b;
      })
    );

    document.getElementById("eco-search").addEventListener("input", (e) => {
      ecoQuery = e.target.value;
      renderEcoGrid();
    });
    renderEcoGrid();
  }

  // ---------- Render Clients View ----------
  let activeTrack = "all";

  function renderTrackFilters() {
    const root = document.getElementById("track-filter-chips");
    const counts = {
      all: DATA.clients.length,
      apple: DATA.clients.filter((c) => c.track === "apple").length,
      mrs: DATA.clients.filter((c) => c.track === "mrs").length,
      win: DATA.clients.filter((c) => c.track === "win").length
    };
    const items = [
      { id: "all", label: `全部 (${counts.all})` },
      { id: "apple", label: `Apple 原生线 (${counts.apple})` },
      { id: "mrs", label: `MRS 低内存线 (${counts.mrs})` },
      { id: "win", label: `Windows 桌面线 (${counts.win})` }
    ];
    root.replaceChildren(
      ...items.map((it) => {
        const b = el("button", {
          type: "button",
          className: "chip",
          "aria-pressed": activeTrack === it.id ? "true" : "false",
          textContent: it.label
        });
        b.addEventListener("click", () => {
          activeTrack = it.id;
          root.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
          renderClientsGrid();
        });
        return b;
      })
    );
  }

  function renderClientsGrid() {
    const grid = document.getElementById("clients-grid");
    const list = activeTrack === "all" ? DATA.clients : DATA.clients.filter((c) => c.track === activeTrack);
    grid.replaceChildren(
      ...list.map((c) => {
        const footActions = [];
        if (c.schemePrefix) {
          footActions.push(
            el("a", {
              className: "btn btn-sm btn-primary",
              dataset: { schemePrefix: c.schemePrefix, targetPath: c.path },
              href: c.schemePrefix + encodeURIComponent(getUrl(c.path)),
              textContent: c.schemeLabel
            })
          );
        } else {
          const cfgBtn = el("button", { type: "button", className: "btn btn-sm btn-primary", textContent: "配置助手" });
          cfgBtn.addEventListener("click", () => openBuilderForClient(c.id));
          footActions.push(cfgBtn);
        }

        footActions.push(makeCopyControl(() => getUrl(c.path), "复制", `复制 ${c.name} 链接`));

        const srcBtn = el("button", { type: "button", className: "btn btn-sm", textContent: "源码" });
        srcBtn.addEventListener("click", () =>
          openSourceDrawer({ path: c.path, fileName: c.fileName, clientId: c.id, updatedAt: c.updatedAt, sizeKB: c.sizeKB })
        );
        footActions.push(srcBtn);

        if (c.schemePrefix) {
          const cfgBtn = el("button", { type: "button", className: "btn btn-sm", textContent: "定制" });
          cfgBtn.addEventListener("click", () => openBuilderForClient(c.id));
          footActions.push(cfgBtn);
        } else {
          const infoBtn = el("button", { type: "button", className: "btn btn-sm", textContent: "说明" });
          infoBtn.addEventListener("click", () => openClientInfoDialog(c));
          footActions.push(infoBtn);
        }

        return el("article", { className: "client-card" }, [
          el("div", { className: "client-card-head" }, [
            el("div", { className: "client-emblem", style: { "--emblem-color": c.accent } }, [createClientEmblem(c.id)]),
            el("div", { className: "client-title-block" }, [
              el("h3", {}, [
                c.name,
                el("span", { className: "badge", textContent: c.format })
              ]),
              el("div", { className: "client-platform", textContent: c.platform })
            ])
          ]),
          el("div", { className: "client-metrics" }, [
            el("span", { textContent: `${c.groups} 组 · ${c.rules}` }),
            el("span", { className: "dot-sep", "aria-hidden": "true" }),
            el("span", { textContent: `${c.sizeKB} KB` }),
            el("span", { className: "dot-sep", "aria-hidden": "true" }),
            el("span", { textContent: c.updatedAt })
          ]),
          el("div", { className: "spec-box" }, [
            el("div", { className: "spec-item" }, [
              el("span", { className: "spec-k", textContent: "DNS" }),
              el("span", { className: "spec-v", textContent: c.dns, title: c.dns })
            ]),
            el("div", { className: "spec-item" }, [
              el("span", { className: "spec-k", textContent: "Tailscale" }),
              el("span", { className: "spec-v", textContent: c.tailscale, title: c.tailscale })
            ]),
            el("div", { className: "spec-item full" }, [
              el("span", { className: "spec-k", textContent: "订阅位置" }),
              el("span", { className: "spec-v", textContent: c.subLocation, title: c.subLocation })
            ])
          ]),
          el("div", { className: "client-card-foot" }, footActions)
        ]);
      })
    );
  }

  function renderTracks() {
    const root = document.getElementById("tracks-grid");
    root.replaceChildren(
      ...DATA.tracks.map((t) =>
        el("div", { className: "track-item" }, [
          el("div", { className: "track-top" }, [
            el("span", { className: "track-title", textContent: t.title }),
            el("span", { className: "track-count", textContent: t.count })
          ]),
          el("p", { className: "track-desc", textContent: t.summary })
        ])
      )
    );
  }

  // ---------- Render Surge View ----------
  function renderSurgeModules() {
    const grid = document.getElementById("surge-modules-grid");
    grid.replaceChildren(
      ...DATA.surgeModules.map((m) => {
        const actions = [
          el("a", {
            className: "btn btn-sm btn-primary",
            dataset: { schemePrefix: "surge:///install-module?url=", targetPath: m.path },
            href: "surge:///install-module?url=" + encodeURIComponent(getUrl(m.path)),
            textContent: "导入 Surge"
          })
        ];
        if (m.egernName) {
          const ep = `egern:/modules/new?name=${encodeURIComponent(m.egernName)}&url=`;
          actions.push(
            el("a", {
              className: "btn btn-sm",
              dataset: { schemePrefix: ep, targetPath: m.path },
              href: ep + encodeURIComponent(getUrl(m.path)),
              textContent: "导入 Egern"
            })
          );
        }
        actions.push(makeCopyControl(() => getUrl(m.path), "复制", `复制 ${m.name} 模块链接`));
        const srcBtn = el("button", { type: "button", className: "btn btn-sm", textContent: "源码" });
        srcBtn.addEventListener("click", () =>
          openSourceDrawer({ path: m.path, fileName: m.fileName, updatedAt: m.updatedAt, sizeKB: m.sizeKB })
        );
        actions.push(srcBtn);

        return el("article", { className: "module-card" }, [
          el("div", { className: "module-card-head" }, [
            el("h3", { textContent: m.name }),
            el("div", { className: "module-badges" }, [
              el("span", { className: "badge", textContent: m.badge }),
              m.requiresMitm
                ? el("span", { className: "badge badge-warn", textContent: "需 MITM" })
                : el("span", { className: "badge badge-ok", textContent: "零 MITM" }),
              m.version ? el("span", { className: "badge", textContent: `v${m.version}` }) : null
            ])
          ]),
          el("p", { className: "module-desc", textContent: m.summary }),
          el("div", { className: "module-meta", textContent: `${m.sizeKB} KB · ${m.lines} 行 · 更新于 ${m.updatedAt}` }),
          el("div", { className: "module-card-foot" }, actions)
        ]);
      })
    );
  }

  let surgeCat = "全部";
  let surgeZeroOnly = false;
  let surgeQuery = "";

  function renderSurgeBundleGrid() {
    const grid = document.getElementById("surge-bundle-grid");
    const countEl = document.getElementById("surge-bundle-count");
    const q = normSearch(surgeQuery);
    const filtered = DATA.surgeBundleItems.filter((item) => {
      if (surgeCat !== "全部" && item.category !== surgeCat) return false;
      if (surgeZeroOnly && !item.zeroJs) return false;
      if (q && !normSearch(item.name + item.category + item.counts + item.summary + (item.keywords || "")).includes(q)) return false;
      return true;
    });

    countEl.textContent = `显示 ${filtered.length} / ${DATA.surgeBundleItems.length} 项`;
    if (!filtered.length) {
      grid.replaceChildren(el("div", { className: "empty-state", textContent: "没有匹配的子模块，请更换关键词或清除筛选条件。" }));
      return;
    }
    grid.replaceChildren(
      ...filtered.map((item) =>
        el("article", { className: "bundle-card" }, [
          el("div", { className: "bundle-card-top" }, [
            el("strong", { textContent: item.name }),
            el("div", { className: "actions" }, [
              el("span", { className: "badge", textContent: item.category }),
              item.zeroJs
                ? el("span", { className: "badge badge-ok", textContent: "零 JS 原生" })
                : el("span", { className: "badge", textContent: "规则 + 脚本" })
            ])
          ]),
          el("p", { textContent: item.summary }),
          el("div", { className: "bundle-counts", textContent: item.counts })
        ])
      )
    );
  }

  function initSurgeFilters() {
    const cats = ["全部", ...new Set(DATA.surgeBundleItems.map((x) => x.category))];
    const chips = document.getElementById("surge-cat-chips");
    chips.replaceChildren(
      ...cats.map((c) => {
        const b = el("button", { type: "button", className: "chip", "aria-pressed": c === "全部" ? "true" : "false", textContent: c });
        b.addEventListener("click", () => {
          surgeCat = c;
          chips.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
          renderSurgeBundleGrid();
        });
        return b;
      })
    );
    const zeroCount = DATA.surgeBundleItems.filter((x) => x.zeroJs).length;
    const zeroBtn = document.getElementById("surge-zerojs-toggle");
    zeroBtn.textContent = `仅看零 JS 原生 (${zeroCount})`;
    zeroBtn.addEventListener("click", () => {
      surgeZeroOnly = !surgeZeroOnly;
      zeroBtn.setAttribute("aria-pressed", String(surgeZeroOnly));
      renderSurgeBundleGrid();
    });
    document.getElementById("surge-search").addEventListener("input", (e) => {
      surgeQuery = e.target.value;
      renderSurgeBundleGrid();
    });
    renderSurgeBundleGrid();
  }

  // ---------- Render Loon View ----------
  let loonCat = "全部";
  let loonZeroOnly = false;
  let loonQuery = "";

  function makeAppIconNode(plugin) {
    const box = el("div", { className: "app-icon-box" });
    const fallbackChar = (plugin.name || "L").trim().slice(0, 1);
    const fallback = el("span", { className: "app-icon-fallback", textContent: fallbackChar, "aria-hidden": "true" });

    if (plugin.icon) {
      const img = el("img", {
        src: resolveIconUrl(plugin.icon),
        alt: "",
        loading: "lazy",
        decoding: "async",
        referrerpolicy: "no-referrer",
        dataset: { rawIcon: plugin.icon }
      });
      img.addEventListener("error", () => {
        if (img.dataset.fallbackTried !== "1" && img.src !== plugin.icon) {
          img.dataset.fallbackTried = "1";
          img.src = plugin.icon;
        } else {
          box.replaceChildren(fallback);
        }
      });
      box.append(img);
    } else {
      box.append(fallback);
    }
    return box;
  }

  function renderLoonPlugins() {
    const grid = document.getElementById("loon-plugins-grid");
    const countEl = document.getElementById("loon-plugin-count");
    const q = normSearch(loonQuery);
    const filtered = DATA.loonPlugins.filter((p) => {
      if (loonCat !== "全部" && p.category !== loonCat) return false;
      if (loonZeroOnly && !p.zeroJs) return false;
      if (q && !normSearch(p.name + p.file + p.category + p.summary + (p.author || "") + (p.keywords || "")).includes(q)) return false;
      return true;
    });

    countEl.textContent = `显示 ${filtered.length} / ${DATA.loonPlugins.length} 套 · 自动读取 #!icon、作者与规则统计`;
    if (!filtered.length) {
      grid.replaceChildren(el("div", { className: "empty-state", textContent: "没有匹配的插件，请更换关键词或清除筛选条件。" }));
      return;
    }

    grid.replaceChildren(
      ...filtered.map((p) => {
        const target = p.externalUrl || p.path;
        const footBtns = [
          el("a", {
            className: "btn btn-sm btn-primary",
            dataset: { schemePrefix: "loon://import?plugin=", targetPath: target },
            href: "loon://import?plugin=" + encodeURIComponent(getUrl(target)),
            textContent: "导入 Loon"
          }),
          makeCopyControl(() => getUrl(target), "复制", `复制 ${p.name} 插件链接`)
        ];
        if (!p.isExternal && p.path) {
          const srcBtn = el("button", { type: "button", className: "btn btn-sm", textContent: "源码" });
          srcBtn.addEventListener("click", () =>
            openSourceDrawer({ path: p.path, fileName: p.file, updatedAt: p.date || p.updatedAt, sizeKB: p.sizeKB })
          );
          footBtns.push(srcBtn);
        } else if (p.externalUrl) {
          footBtns.push(el("a", { className: "btn btn-sm", href: p.externalUrl, target: "_blank", rel: "noopener", textContent: "上游" }));
        }

        return el("article", { className: "plugin-card" }, [
          el("div", { className: "plugin-head" }, [
            makeAppIconNode(p),
            el("div", { className: "plugin-title-wrap" }, [
              el("h3", { textContent: p.name, title: p.name }),
              el("div", { className: "plugin-file", textContent: p.file, title: p.file })
            ])
          ]),
          el("div", { className: "module-badges" }, [
            el("span", { className: "badge", textContent: p.category }),
            p.zeroJs ? el("span", { className: "badge badge-ok", textContent: "零 JS" }) : null,
            p.isExternal ? el("span", { className: "badge badge-accent", textContent: "官方活仓" }) : null
          ]),
          el("p", { className: "plugin-desc", textContent: p.summary }),
          el("div", { className: "plugin-meta" }, [
            el("span", { textContent: p.counts, title: p.counts }),
            el("span", { textContent: p.date || p.author || "", title: p.author || "" })
          ]),
          el("div", { className: "plugin-foot" }, footBtns)
        ]);
      })
    );
  }

  function initLoonFilters() {
    const cats = ["全部", ...new Set(DATA.loonPlugins.map((x) => x.category))];
    const chips = document.getElementById("loon-cat-chips");
    chips.replaceChildren(
      ...cats.map((c) => {
        const b = el("button", { type: "button", className: "chip", "aria-pressed": c === "全部" ? "true" : "false", textContent: c });
        b.addEventListener("click", () => {
          loonCat = c;
          chips.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
          renderLoonPlugins();
        });
        return b;
      })
    );
    const zeroCount = DATA.loonPlugins.filter((x) => x.zeroJs).length;
    const zeroBtn = document.getElementById("loon-zerojs-toggle");
    zeroBtn.textContent = `仅看零 JS (${zeroCount})`;
    zeroBtn.addEventListener("click", () => {
      loonZeroOnly = !loonZeroOnly;
      zeroBtn.setAttribute("aria-pressed", String(loonZeroOnly));
      renderLoonPlugins();
    });
    document.getElementById("loon-search").addEventListener("input", (e) => {
      loonQuery = e.target.value;
      renderLoonPlugins();
    });
    renderLoonPlugins();
  }

  // ---------- Render FAQ ----------
  function renderFaq() {
    const root = document.getElementById("faq-list");
    root.replaceChildren(
      ...DATA.faqs.map((item) => {
        const chevron = svgEl("svg", {
          width: 16,
          height: 16,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          class: "faq-chevron",
          "aria-hidden": "true"
        }, [svgEl("path", { d: "m6 9 6 6 6-6" })]);
        return el("details", {}, [
          el("summary", {}, [el("span", { textContent: item.q }), chevron]),
          el("p", { className: "faq-answer", textContent: item.a })
        ]);
      })
    );
  }

  // ---------- Local Config Builder (100% Client-Side) ----------
  const builderSelect = document.getElementById("builder-client-select");
  const builderStatus = document.getElementById("builder-template-status");
  const builderStatusText = document.getElementById("builder-status-text");
  const builderControls = document.getElementById("builder-controls");
  const builderSteps = document.getElementById("builder-steps-list");
  const builderOutputName = document.getElementById("builder-output-name");
  const builderDiffBadge = document.getElementById("builder-diff-badge");
  const builderDiffView = document.getElementById("builder-diff-view");
  const builderCopyBtn = document.getElementById("builder-copy-output");
  const builderDownloadBtn = document.getElementById("builder-download-btn");
  const builderPreviewFullBtn = document.getElementById("builder-preview-full");
  const builderReloadBtn = document.getElementById("builder-reload-btn");
  const builderLocalFile = document.getElementById("builder-local-file");

  let builderState = {
    clientId: "surge",
    templateText: "",
    origin: "",
    outputText: "",
    form: {
      subUrl: "",
      backupSubUrl: "",
      apiKey: "",
      removeTailscale: false,
      caPassphrase: "",
      caP12: "",
      loonParser: false,
      qxParser: false,
      srMitm: false,
      clashCompactGroups: false,
      clashDnsIPv6: false,
      clashBlockAds: true,
      clashBlockTrackers: false,
      clashBlockProgramAds: false,
      clashForceFp: false,
      flIPv6: false,
      flBlockQuic: true,
      flSmartGroup: false,
      flRuleMirror: "raw"
    }
  };

  function randomApiKey(len = 24) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return [...arr].map((n) => chars[n % chars.length]).join("");
  }

  function currentBuilderClient() {
    return DATA.clients.find((c) => c.id === builderState.clientId) || DATA.clients[0];
  }

  function applyBuilderTransform(clientId, srcText, f) {
    if (!srcText) return "";
    let out = srcText.replace(/\r\n/g, "\n");
    const sub = f.subUrl.trim();
    const backup = f.backupSubUrl.trim();

    if (clientId === "surge") {
      if (sub) {
        out = out.replace(
          /policy-path\s*=\s*REPLACE_WITH_SUBSCRIPTION_URL/,
          (m) => m.replace("REPLACE_WITH_SUBSCRIPTION_URL", sub)
        );
      }
      if (f.apiKey.trim()) {
        out = out.replace(/^(http-api\s*=\s*)REPLACE_WITH_HTTP_API_KEY(@)/m, `$1${f.apiKey.trim()}$2`);
      }
      if (f.caPassphrase.trim()) {
        out = out.replace(/^(ca-passphrase\s*=\s*)REPLACE_WITH_CA_PASSPHRASE$/m, `$1${f.caPassphrase.trim()}`);
      }
      if (f.caP12.trim()) {
        out = out.replace(/^(ca-p12\s*=\s*)REPLACE_WITH_CA_P12_BASE64$/m, `$1${f.caP12.trim()}`);
      }
      if (f.removeTailscale) {
        out = out.replace(/^Tailnet\s*=\s*tailscale.*\n/m, "");
        out = out.replace(/\n?\[Tailscale home\][\s\S]*?(?=\n\[|$)/m, "\n");
      }
    } else if (clientId === "loon" || clientId === "loon-lite") {
      if (sub) {
        out = out.replace(
          /^(Subscription\s*=\s*)https:\/\/example\.com\/REPLACE_WITH_SUBSCRIPTION_URL(.*?)enabled=false/m,
          (_, p1, mid) => {
            let m = mid;
            if (f.loonParser) m = m.replace(/parser-enabled=false/, "parser-enabled=true");
            return `${p1}${sub}${m}enabled=true`;
          }
        );
      } else if (f.loonParser) {
        out = out.replace(/^(Subscription\s*=.*?)parser-enabled=false/m, "$1parser-enabled=true");
      }
      if (backup) {
        const lineMatch = out.match(/^Subscription\s*=.*$/m);
        if (lineMatch) {
          const secondLine = lineMatch[0]
            .replace(/^Subscription\s*=\s*[^,]+/, `Subscription2 = ${backup}`)
            .replace(/enabled=false/, "enabled=true");
          out = out.replace(lineMatch[0], `${lineMatch[0]}\n${secondLine}`);
        }
      }
    } else if (clientId === "egern") {
      if (sub) {
        out = out.replace(/"REPLACE_WITH_SUBSCRIPTION_URL"/, `"${sub}"`);
      }
    } else if (clientId === "stash") {
      if (sub) {
        out = out.replace(/'https:\/\/example\.com\/REPLACE_WITH_SUBSCRIPTION_URL'/, `'${sub}'`);
      }
    } else if (clientId === "qx") {
      if (sub) {
        out = out.replace(
          /^https:\/\/example\.com\/REPLACE_WITH_QX_SUBSCRIPTION(.*?)enabled=false/m,
          (_, mid) => {
            let m = mid;
            if (f.qxParser) m = m.replace(/opt-parser=false/, "opt-parser=true");
            return `${sub}${m}enabled=true`;
          }
        );
      } else if (f.qxParser) {
        out = out.replace(/^(https:\/\/example\.com\/REPLACE_WITH_QX_SUBSCRIPTION.*?)opt-parser=false/m, "$1opt-parser=true");
      }
    } else if (clientId === "shadowrocket") {
      if (f.srMitm) {
        out = out.replace(/(\[MITM\][\s\S]*?^enable\s*=\s*)false/m, "$1true");
      }
    } else if (clientId === "clash-ios") {
      const boolSet = (key, val) => {
        out = out.replace(new RegExp(`^(\\s*${key}\\s*:\\s*)(?:true|false)`, "m"), `$1${val}`);
      };
      boolSet("compactGroups", f.clashCompactGroups);
      boolSet("dnsIPv6", f.clashDnsIPv6);
      boolSet("blockAds", f.clashBlockAds);
      boolSet("blockTrackers", f.clashBlockTrackers);
      boolSet("blockProgramAds", f.clashBlockProgramAds);
      boolSet("forceClientFingerprint", f.clashForceFp);
    } else if (clientId === "flclash") {
      const boolSet = (key, val) => {
        out = out.replace(new RegExp(`^(\\s*${key}\\s*:\\s*)(?:true|false)`, "m"), `$1${val}`);
      };
      boolSet("enableIPv6", f.flIPv6);
      boolSet("blockProxyQuic", f.flBlockQuic);
      boolSet("useSmartGroup", f.flSmartGroup);
      const rawRuleBase = "https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash";
      const cdnRuleBase = "https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/Clash";
      if (f.flRuleMirror === "cdn") {
        out = out.replace(`ruleBaseUrl: '${rawRuleBase}',`, `ruleBaseUrl: '${cdnRuleBase}',`);
      } else {
        out = out.replace(`ruleBaseUrl: '${cdnRuleBase}',`, `ruleBaseUrl: '${rawRuleBase}',`);
      }
    }

    return out;
  }

  function computeLineDiff(beforeText, afterText) {
    const a = beforeText.replace(/\r\n/g, "\n").split("\n");
    const b = afterText.replace(/\r\n/g, "\n").split("\n");
    if (beforeText === afterText) return [];

    // Fast O(N) anchor-based line diff so edits spanning 1,000+ lines stay pinpoint-accurate
    const posA = new Map();
    const posB = new Map();
    for (let k = 0; k < a.length; k++) {
      if (!posA.has(a[k])) posA.set(a[k], []);
      posA.get(a[k]).push(k);
    }
    for (let k = 0; k < b.length; k++) {
      if (!posB.has(b[k])) posB.set(b[k], []);
      posB.get(b[k]).push(k);
    }
    const nextPos = (map, line, minIdx) => {
      const arr = map.get(line);
      if (!arr) return -1;
      for (let t = 0; t < arr.length; t++) {
        if (arr[t] >= minIdx) return arr[t];
      }
      return -1;
    };

    const entries = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        entries.push({ type: "ctx", ln: j + 1, text: b[j] });
        i++;
        j++;
        continue;
      }
      // 1-to-1 line replacement fast path
      if (i + 1 < a.length && j + 1 < b.length && a[i + 1] === b[j + 1]) {
        entries.push({ type: "rem", ln: i + 1, text: a[i] });
        entries.push({ type: "add", ln: j + 1, text: b[j] });
        i++;
        j++;
        continue;
      }
      // Find nearest non-empty re-sync anchor for deletions (b[j] later in a) or insertions (a[i] later in b)
      const syncA = j < b.length && b[j] !== "" ? nextPos(posA, b[j], i + 1) : -1;
      const syncB = i < a.length && a[i] !== "" ? nextPos(posB, a[i], j + 1) : -1;
      const dA = syncA !== -1 && syncA - i <= 80 ? syncA - i : Infinity;
      const dB = syncB !== -1 && syncB - j <= 80 ? syncB - j : Infinity;

      if (dA < dB && dA !== Infinity) {
        while (i < syncA) { entries.push({ type: "rem", ln: i + 1, text: a[i] }); i++; }
      } else if (dB <= dA && dB !== Infinity) {
        while (j < syncB) { entries.push({ type: "add", ln: j + 1, text: b[j] }); j++; }
      } else {
        if (i < a.length) { entries.push({ type: "rem", ln: i + 1, text: a[i] }); i++; }
        if (j < b.length) { entries.push({ type: "add", ln: j + 1, text: b[j] }); j++; }
      }
    }

    const show = new Array(entries.length).fill(false);
    entries.forEach((e, idx) => {
      if (e.type !== "ctx") {
        for (let k = Math.max(0, idx - 1); k <= Math.min(entries.length - 1, idx + 1); k++) show[k] = true;
      }
    });
    const hunks = [];
    let cur = null;
    for (let idx = 0; idx < entries.length; idx++) {
      if (!show[idx]) {
        cur = null;
        continue;
      }
      if (!cur) {
        cur = { line: entries[idx].ln, lines: [] };
        hunks.push(cur);
      }
      cur.lines.push(entries[idx]);
    }
    return hunks;
  }

  function updateBuilderOutput() {
    const client = currentBuilderClient();
    builderOutputName.textContent = client.fileName;
    if (!builderState.templateText) {
      builderDiffBadge.textContent = "等待模板";
      builderDiffBadge.className = "badge";
      builderCopyBtn.disabled = true;
      builderDownloadBtn.disabled = true;
      builderPreviewFullBtn.disabled = true;
      return;
    }

    builderState.outputText = applyBuilderTransform(builderState.clientId, builderState.templateText, builderState.form);
    builderCopyBtn.disabled = false;
    builderDownloadBtn.disabled = false;
    builderPreviewFullBtn.disabled = false;

    const hunks = computeLineDiff(builderState.templateText, builderState.outputText);
    const changeCount = hunks.reduce((sum, h) => sum + h.lines.filter((l) => l.type !== "ctx").length, 0);

    builderDiffView.replaceChildren();
    if (!changeCount) {
      builderDiffBadge.textContent = "原始模板（未改动）";
      builderDiffBadge.className = "badge";

      const lines = builderState.templateText.split("\n");
      const keyLines = [];
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        if (!t || t.startsWith("#") || t.startsWith(";")) continue;
        if (/REPLACE_WITH_|^(compactGroups|dnsIPv6|blockAds|blockTrackers|blockProgramAds|forceClientFingerprint|enableIPv6|blockProxyQuic|useSmartGroup|ruleBaseUrl)\s*:|^enable\s*=\s*false/.test(t)) {
          keyLines.push({ ln: i + 1, text: lines[i] });
        }
      }
      builderDiffView.append(
        el("div", { className: "diff-empty", textContent: "在左侧填写订阅链接或切换开关，此处将实时显示精准 Diff 变更。以下为模板内检测到的可定制行：" })
      );
      if (keyLines.length) {
        for (const kl of keyLines.slice(0, 18)) {
          builderDiffView.append(
            el("div", { className: "diff-line ctx" }, [
              el("span", { className: "diff-ln", textContent: String(kl.ln) }),
              el("span", { className: "diff-sig", textContent: "·" }),
              (() => {
                const span = el("span");
                appendTokenizedLine(span, kl.text);
                return span;
              })()
            ])
          );
        }
      }
      return;
    }

    builderDiffBadge.textContent = `已修改 ${changeCount} 行`;
    builderDiffBadge.className = "badge badge-ok";
    for (const h of hunks) {
      builderDiffView.append(el("div", { className: "diff-hunk-head", textContent: `@@ 第 ${h.line} 行附近 @@` }));
      for (const l of h.lines) {
        const sig = l.type === "add" ? "+" : l.type === "rem" ? "-" : " ";
        builderDiffView.append(
          el("div", { className: `diff-line ${l.type}` }, [
            el("span", { className: "diff-ln", textContent: String(l.ln) }),
            el("span", { className: "diff-sig", textContent: sig }),
            el("span", { textContent: l.text })
          ])
        );
      }
    }
  }

  function makeToggleRow(title, desc, checked, onChange) {
    const cb = el("input", { type: "checkbox", checked });
    cb.addEventListener("change", () => {
      onChange(cb.checked);
      updateBuilderOutput();
    });
    return el("label", { className: "toggle-row" }, [
      el("span", { className: "toggle-text" }, [
        el("strong", { textContent: title }),
        el("span", { textContent: desc })
      ]),
      cb
    ]);
  }

  function renderBuilderControls() {
    const c = currentBuilderClient();
    const f = builderState.form;
    builderControls.replaceChildren();
    const grp = el("div", { className: "builder-controls-group" });

    if (c.id === "surge") {
      const subInput = el("input", { type: "url", className: "text-input", placeholder: "https://your-airport.example/surge.conf", value: f.subUrl });
      subInput.addEventListener("input", () => { f.subUrl = subInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "Surge 订阅链接 (policy-path)" }),
        subInput,
        el("span", { className: "builder-hint", textContent: "填写 Surge 格式订阅链接（Clash 订阅可先用 Sub-Store 转换）。" })
      ]));

      const keyInput = el("input", { type: "text", className: "text-input mono", placeholder: "留空保留占位符，或点右侧随机生成", value: f.apiKey });
      keyInput.addEventListener("input", () => { f.apiKey = keyInput.value; updateBuilderOutput(); });
      const genBtn = el("button", { type: "button", className: "btn", textContent: "随机生成" });
      genBtn.addEventListener("click", () => {
        f.apiKey = randomApiKey(24);
        keyInput.value = f.apiKey;
        updateBuilderOutput();
      });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "HTTP API 控制密钥 (http-api)" }),
        el("div", { className: "input-group" }, [keyInput, genBtn])
      ]));

      grp.append(makeToggleRow("不使用 Tailscale", "自动移除 [Proxy] 的 Tailnet 行与末尾 [Tailscale home] 段", f.removeTailscale, (v) => { f.removeTailscale = v; }));

      const caPass = el("input", { type: "text", className: "text-input mono", placeholder: "可选，建议在 Surge UI 生成", value: f.caPassphrase });
      caPass.addEventListener("input", () => { f.caPassphrase = caPass.value; updateBuilderOutput(); });
      const caP12 = el("input", { type: "text", className: "text-input mono", placeholder: "可选，Base64 证书内容", value: f.caP12 });
      caP12.addEventListener("input", () => { f.caP12 = caP12.value; updateBuilderOutput(); });
      grp.append(el("details", { className: "builder-details" }, [
        el("summary", { textContent: "可选：自定义 CA 证书字段" }),
        el("div", { className: "builder-controls-group", style: { marginBlockStart: "8px" } }, [
          el("div", { className: "builder-field" }, [el("label", { textContent: "ca-passphrase" }), caPass]),
          el("div", { className: "builder-field" }, [el("label", { textContent: "ca-p12" }), caP12])
        ])
      ]));
    } else if (c.id === "loon" || c.id === "loon-lite") {
      const subInput = el("input", { type: "url", className: "text-input", placeholder: "https://your-airport.example/sub", value: f.subUrl });
      subInput.addEventListener("input", () => { f.subUrl = subInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "主订阅链接 (Subscription)" }),
        subInput,
        el("span", { className: "builder-hint", textContent: "填入后自动把 enabled=false 改为 enabled=true。" })
      ]));
      const bInput = el("input", { type: "url", className: "text-input", placeholder: "可选：第二家机场自动合并", value: f.backupSubUrl });
      bInput.addEventListener("input", () => { f.backupSubUrl = bInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "备用订阅链接（可选）" }),
        bInput
      ]));
      grp.append(makeToggleRow("启用订阅解析器", "将 parser-enabled=false 切换为 true（非原生订阅用）", f.loonParser, (v) => { f.loonParser = v; }));
    } else if (c.id === "egern") {
      const subInput = el("input", { type: "url", className: "text-input", placeholder: "https://your-airport.example/egern.yaml", value: f.subUrl });
      subInput.addEventListener("input", () => { f.subUrl = subInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "Egern 订阅链接 (Subscription.urls)" }),
        subInput,
        el("span", { className: "builder-hint", textContent: "支持 Egern YAML / Surge / Clash 格式订阅。" })
      ]));
    } else if (c.id === "stash") {
      const subInput = el("input", { type: "url", className: "text-input", placeholder: "https://your-airport.example/clash.yaml", value: f.subUrl });
      subInput.addEventListener("input", () => { f.subUrl = subInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "Stash YAML 订阅链接" }),
        subInput,
        el("span", { className: "builder-hint", textContent: "必须为 YAML 格式订阅，不能填 Base64 混合订阅。" })
      ]));
    } else if (c.id === "qx") {
      const subInput = el("input", { type: "url", className: "text-input", placeholder: "https://your-airport.example/qx", value: f.subUrl });
      subInput.addEventListener("input", () => { f.subUrl = subInput.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "QX 订阅链接 ([server_remote])" }),
        subInput,
        el("span", { className: "builder-hint", textContent: "填入后自动把 enabled=false 改为 enabled=true。" })
      ]));
      grp.append(makeToggleRow("开启资源解析器 (opt-parser=true)", "使用 Clash / V2Ray / Shadowrocket 非原生订阅时勾选", f.qxParser, (v) => { f.qxParser = v; }));
    } else if (c.id === "shadowrocket") {
      grp.append(el("span", { className: "builder-hint", textContent: "Shadowrocket 配置无需填写订阅占位符，直接在 App 首页「+ → Subscribe」添加订阅即可跨订阅筛选。" }));
      grp.append(makeToggleRow("开启 [MITM] enable = true", "仅在已在客户端生成并信任 CA 证书后开启", f.srMitm, (v) => { f.srMitm = v; }));
    } else if (c.id === "clash-ios") {
      grp.append(makeToggleRow("精简策略组 (compactGroups)", "合并同类服务策略组（约 40 → 23 组）", f.clashCompactGroups, (v) => { f.clashCompactGroups = v; }));
      grp.append(makeToggleRow("返回 IPv6 AAAA (dnsIPv6)", "若个别 App 首连转圈请保持关闭", f.clashDnsIPv6, (v) => { f.clashDnsIPv6 = v; }));
      grp.append(makeToggleRow("广告拦截 (blockAds)", "AdvertisingLite 订阅集 + 内置硬拦", f.clashBlockAds, (v) => { f.clashBlockAds = v; }));
      grp.append(makeToggleRow("隐私追踪拦截 (blockTrackers)", "误杀功能接口风险较高，默认关闭", f.clashBlockTrackers, (v) => { f.clashBlockTrackers = v; }));
      grp.append(makeToggleRow("国产 App 广告拦截 (blockProgramAds)", "ACL4SSR BanProgramAD，默认关闭", f.clashBlockProgramAds, (v) => { f.clashBlockProgramAds = v; }));
      grp.append(makeToggleRow("强制 Chrome uTLS 指纹", "部分老旧机场节点可能不兼容，默认关闭", f.clashForceFp, (v) => { f.clashForceFp = v; }));
    } else if (c.id === "flclash") {
      grp.append(makeToggleRow("启用 IPv6 (enableIPv6)", "Windows 11 默认推荐关闭防 TUN 超时", f.flIPv6, (v) => { f.flIPv6 = v; }));
      grp.append(makeToggleRow("阻断代理 QUIC (blockProxyQuic)", "拦截 YouTube/Google UDP 443 防浏览器断流", f.flBlockQuic, (v) => { f.flBlockQuic = v; }));
      grp.append(makeToggleRow("启用 Smart 智能组 (useSmartGroup)", "需要 FlClash v0.9.6+ Concord 内核", f.flSmartGroup, (v) => { f.flSmartGroup = v; }));
      const sel = el("select", { className: "select-input" }, [
        el("option", { value: "raw", textContent: "GitHub Raw（海外或代理环境推荐）" }),
        el("option", { value: "cdn", textContent: "jsDelivr CDN（国内直连拉取更快）" })
      ]);
      sel.value = f.flRuleMirror;
      sel.addEventListener("change", () => { f.flRuleMirror = sel.value; updateBuilderOutput(); });
      grp.append(el("div", { className: "builder-field" }, [
        el("label", { textContent: "规则集镜像源 (ruleBaseUrl)" }),
        sel
      ]));
    }

    builderControls.append(grp);
    builderSteps.replaceChildren(...c.steps.map((s) => el("li", { textContent: s })));
  }

  async function loadBuilderTemplate(forceReload = false) {
    const c = currentBuilderClient();
    builderStatus.dataset.state = "loading";
    builderStatusText.textContent = `正在加载 ${c.fileName}…`;
    builderState.templateText = "";
    updateBuilderOutput();

    try {
      const res = await loadRepoFile(c.path, forceReload);
      builderState.templateText = res.text;
      builderState.origin = res.origin;
      const kb = (new Blob([res.text]).size / 1024).toFixed(1);
      builderStatus.dataset.state = "ok";
      builderStatusText.textContent = `已载入 ${c.fileName} · ${kb} KB · 来自 ${res.origin}`;
      updateBuilderOutput();
    } catch (err) {
      builderStatus.dataset.state = "error";
      builderStatusText.textContent = `拉取失败（可点「载入本地文件」手动选择 ${c.fileName}）`;
      builderDiffView.replaceChildren(el("div", { className: "diff-empty", textContent: err.message }));
    }
  }

  function initBuilder() {
    builderSelect.replaceChildren(
      ...DATA.clients.map((c) => el("option", { value: c.id, textContent: `${c.name}（${c.fileName}）` }))
    );
    builderSelect.value = builderState.clientId;
    builderSelect.addEventListener("change", () => {
      builderState.clientId = builderSelect.value;
      renderBuilderControls();
      loadBuilderTemplate();
    });

    builderReloadBtn.addEventListener("click", () => loadBuilderTemplate(true));
    builderLocalFile.addEventListener("change", async () => {
      const file = builderLocalFile.files?.[0];
      if (!file) return;
      const text = await file.text();
      builderState.templateText = text;
      builderState.origin = `本地文件 ${file.name}`;
      builderStatus.dataset.state = "ok";
      builderStatusText.textContent = `已载入 ${file.name} · ${(file.size / 1024).toFixed(1)} KB · 来自本地文件`;
      updateBuilderOutput();
      builderLocalFile.value = "";
    });

    builderCopyBtn.addEventListener("click", () => performCopy(builderCopyBtn, builderState.outputText));
    builderDownloadBtn.addEventListener("click", () => {
      const c = currentBuilderClient();
      if (builderState.outputText) downloadTextFile(c.fileName, builderState.outputText);
    });
    builderPreviewFullBtn.addEventListener("click", () => {
      const c = currentBuilderClient();
      if (!builderState.outputText) return;
      openSourceDrawer({
        path: c.path,
        fileName: c.fileName,
        initialText: builderState.outputText,
        originLabel: "本地配置助手输出预览"
      });
    });

    renderBuilderControls();
  }

  function openBuilderForClient(clientId) {
    builderState.clientId = clientId;
    builderSelect.value = clientId;
    renderBuilderControls();
    activateTab(document.getElementById("tab-builder"), true);
    loadBuilderTemplate();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- Global Command Palette (Cmd+K / Ctrl+K) ----------
  const cmdDialog = document.getElementById("cmd-dialog");
  const cmdInput = document.getElementById("cmd-input");
  const cmdResults = document.getElementById("cmd-results");
  attachDialogFallback(cmdDialog);

  let cmdFlatItems = [];
  let cmdActiveIdx = 0;

  function buildCommandCatalog() {
    const items = [];
    for (const ec of (DATA.ecosystem?.items || [])) {
      items.push({
        group: "全网生态库",
        title: ec.name,
        sub: `${ec.author} · ${ecoCatLabel(ec.category)}${ec.updatedAt ? " · " + ec.updatedAt : ""}`,
        keywords: `${ec.name} ${ec.author} ${ec.repo || ""} ${ec.summary} ${(ec.clients || []).join(" ")} ${ecoCatLabel(ec.category)} ${ec.telegram ? "tg telegram" : ""}`,
        badge: ec.installs?.length ? "可直装" : ec.snippets?.length ? "片段" : "生态",
        run: () => {
          if ((ec.installs && ec.installs.length) || (ec.snippets && ec.snippets.length) || ec.copyUrl) {
            openEcoDialog(ec);
          } else {
            activateTab(document.getElementById("tab-ecosystem"), true);
            const inp = document.getElementById("eco-search");
            ecoClient = "all";
            ecoCat = "all";
            ecoQuery = ec.name;
            inp.value = ec.name;
            syncEcoFilterChips();
            renderEcoGrid();
            inp.scrollIntoView({ block: "center" });
          }
        }
      });
    }
    for (const c of DATA.clients) {
      items.push({
        group: "客户端配置",
        title: c.name,
        sub: `${c.platform} · ${c.fileName} · ${c.groups} 组`,
        keywords: `${c.name} ${c.shortName} ${c.platform} ${c.fileName} ${c.format}`,
        badge: "源码",
        run: () => openSourceDrawer({ path: c.path, fileName: c.fileName, clientId: c.id, updatedAt: c.updatedAt, sizeKB: c.sizeKB })
      });
    }
    for (const m of DATA.surgeModules) {
      items.push({
        group: "Surge 模块",
        title: m.name,
        sub: `${m.fileName} · ${m.badge}`,
        keywords: `${m.name} ${m.fileName} ${m.summary} surge module`,
        badge: "模块",
        run: () => {
          activateTab(document.getElementById("tab-surge"), true);
          openSourceDrawer({ path: m.path, fileName: m.fileName, updatedAt: m.updatedAt, sizeKB: m.sizeKB });
        }
      });
    }
    for (const b of DATA.surgeBundleItems) {
      items.push({
        group: "Surge 30 合 1 子项",
        title: b.name,
        sub: `${b.category} · ${b.counts}`,
        keywords: `${b.name} ${b.category} ${b.summary} ${b.keywords || ""} surge`,
        badge: b.zeroJs ? "零 JS" : "子模块",
        run: () => {
          activateTab(document.getElementById("tab-surge"), true);
          const inp = document.getElementById("surge-search");
          surgeQuery = b.name;
          inp.value = b.name;
          surgeCat = "全部";
          surgeZeroOnly = false;
          document.getElementById("surge-zerojs-toggle").setAttribute("aria-pressed", "false");
          document.querySelectorAll("#surge-cat-chips .chip").forEach((ch, idx) => ch.setAttribute("aria-pressed", idx === 0 ? "true" : "false"));
          renderSurgeBundleGrid();
          inp.scrollIntoView({ block: "center" });
        }
      });
    }
    for (const p of DATA.loonPlugins) {
      items.push({
        group: "Loon 插件",
        title: p.name,
        sub: `${p.file} · ${p.counts}`,
        keywords: `${p.name} ${p.file} ${p.category} ${p.summary} ${p.keywords || ""} loon`,
        badge: p.zeroJs ? "零 JS" : "插件",
        run: () => {
          activateTab(document.getElementById("tab-loon"), true);
          const inp = document.getElementById("loon-search");
          loonQuery = p.name;
          inp.value = p.name;
          loonCat = "全部";
          loonZeroOnly = false;
          document.getElementById("loon-zerojs-toggle").setAttribute("aria-pressed", "false");
          document.querySelectorAll("#loon-cat-chips .chip").forEach((ch, idx) => ch.setAttribute("aria-pressed", idx === 0 ? "true" : "false"));
          renderLoonPlugins();
          inp.scrollIntoView({ block: "center" });
        }
      });
    }
    items.push(
      {
        group: "快捷操作",
        title: "打开本地配置助手",
        sub: "纯前端替换订阅与选项开关并导出",
        keywords: "builder config helper 生成 定制 订阅 配置助手",
        badge: "工具",
        run: () => {
          activateTab(document.getElementById("tab-builder"), true);
          loadBuilderTemplate();
        }
      },
      {
        group: "快捷操作",
        title: "切换下载源（国内加速 / GitHub Raw）",
        sub: `当前：${DATA.repo.sources[currentSource].label}`,
        keywords: "source cdn raw jsdelivr 镜像 切换源",
        badge: "切换",
        run: () => setSource(currentSource === "cdn" ? "raw" : "cdn")
      },
      {
        group: "快捷操作",
        title: "切换浅色 / 深色主题",
        sub: "立即反转工作台配色",
        keywords: "theme dark light 主题 深色 浅色",
        badge: "主题",
        run: toggleTheme
      }
    );
    for (const fq of DATA.faqs) {
      items.push({
        group: "常见问题",
        title: fq.q,
        sub: fq.a,
        keywords: `${fq.q} ${fq.a} faq`,
        badge: "FAQ",
        run: () => activateTab(document.getElementById("tab-faq"), true)
      });
    }
    return items;
  }

  function renderCmdResults() {
    const q = normSearch(cmdInput.value);
    const catalog = buildCommandCatalog();
    const matched = q ? catalog.filter((it) => normSearch(it.title + it.sub + it.keywords).includes(q)) : catalog.slice(0, 14);
    cmdFlatItems = matched.slice(0, 28);
    cmdActiveIdx = cmdFlatItems.length ? 0 : -1;

    cmdResults.replaceChildren();
    if (!cmdFlatItems.length) {
      cmdResults.append(el("div", { className: "empty-state", textContent: "未找到匹配项，试试输入 Surge、B站、NodeAudit 或 主题。" }));
      return;
    }

    let lastGroup = "";
    cmdFlatItems.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        cmdResults.append(el("div", { className: "cmd-group-label", textContent: lastGroup }));
      }
      const btn = el("button", {
        type: "button",
        role: "option",
        className: "cmd-item",
        "aria-selected": idx === cmdActiveIdx ? "true" : "false",
        dataset: { cmdIdx: String(idx) }
      }, [
        el("div", { className: "cmd-item-main" }, [
          el("strong", { textContent: item.title }),
          el("span", { textContent: item.sub })
        ]),
        el("span", { className: "badge", textContent: item.badge })
      ]);
      btn.addEventListener("mouseenter", () => setCmdActive(idx));
      btn.addEventListener("click", () => {
        cmdDialog.close();
        item.run();
      });
      cmdResults.append(btn);
    });
  }

  function setCmdActive(idx) {
    cmdActiveIdx = idx;
    cmdResults.querySelectorAll(".cmd-item").forEach((n) => {
      n.setAttribute("aria-selected", Number(n.dataset.cmdIdx) === idx ? "true" : "false");
    });
  }

  function openCmdPalette() {
    cmdInput.value = "";
    renderCmdResults();
    if (!cmdDialog.open) cmdDialog.showModal();
    cmdInput.focus();
  }

  cmdInput.addEventListener("input", renderCmdResults);
  cmdInput.addEventListener("keydown", (e) => {
    if (!cmdFlatItems.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (cmdActiveIdx + 1) % cmdFlatItems.length;
      setCmdActive(next);
      cmdResults.querySelector(`.cmd-item[data-cmd-idx="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = (cmdActiveIdx - 1 + cmdFlatItems.length) % cmdFlatItems.length;
      setCmdActive(prev);
      cmdResults.querySelector(`.cmd-item[data-cmd-idx="${prev}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && cmdActiveIdx >= 0) {
      e.preventDefault();
      const picked = cmdFlatItems[cmdActiveIdx];
      cmdDialog.close();
      picked.run();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdDialog.open) cmdDialog.close();
      else openCmdPalette();
    }
  });

  document.getElementById("cmd-trigger").addEventListener("click", openCmdPalette);
  document.getElementById("hero-open-cmd").addEventListener("click", openCmdPalette);
  document.getElementById("hero-open-builder").addEventListener("click", () => openBuilderForClient(builderState.clientId));

  // ---------- Source Switcher ----------
  function refreshDynamicLinks() {
    document.getElementById("current-source-url").textContent = DATA.repo.sources[currentSource].baseUrl;
    document.querySelectorAll("[data-source-btn]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.sourceBtn === currentSource ? "true" : "false");
    });
    document.querySelectorAll("a[data-scheme-prefix][data-target-path]").forEach((a) => {
      a.href = a.dataset.schemePrefix + encodeURIComponent(getUrl(a.dataset.targetPath));
    });
    document.querySelectorAll("a[data-scheme-prefix][data-raw-url]").forEach((a) => {
      a.href = a.dataset.schemePrefix + encodeURIComponent(resolveUpstreamUrl(a.dataset.rawUrl));
    });
    document.querySelectorAll("img[data-raw-icon]").forEach((img) => {
      const raw = img.dataset.rawIcon;
      img.dataset.fallbackTried = "0";
      img.src = resolveIconUrl(raw);
    });
  }

  function setSource(id, persist = true) {
    currentSource = id;
    if (persist) {
      try { localStorage.setItem(SOURCE_KEY, id); } catch {}
    }
    refreshDynamicLinks();
  }

  document.querySelectorAll("[data-source-btn]").forEach((btn) => {
    btn.addEventListener("click", () => setSource(btn.dataset.sourceBtn));
  });

  // ---------- Accessible Tabs ----------
  const tabBtns = [...document.querySelectorAll('[role="tab"]')];
  const tabPanels = [...document.querySelectorAll('[role="tabpanel"]')];

  function activateTab(tab, pushHash = false) {
    for (const b of tabBtns) {
      const selected = b === tab;
      b.setAttribute("aria-selected", String(selected));
      b.tabIndex = selected ? 0 : -1;
    }
    for (const p of tabPanels) {
      const active = p.getAttribute("aria-labelledby") === tab.id;
      p.hidden = !active;
      if (active) p.removeAttribute("tabindex");
    }
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (tab.id === "tab-builder" && !builderState.templateText) {
      loadBuilderTemplate();
    }
    if (pushHash && tab.dataset.hash) {
      history.replaceState(null, "", `#${tab.dataset.hash}`);
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener("click", () => activateTab(btn, true));
    btn.addEventListener("keydown", (e) => {
      const idx = tabBtns.indexOf(btn);
      let next = null;
      if (e.key === "ArrowRight") next = tabBtns[(idx + 1) % tabBtns.length];
      else if (e.key === "ArrowLeft") next = tabBtns[(idx - 1 + tabBtns.length) % tabBtns.length];
      else if (e.key === "Home") next = tabBtns[0];
      else if (e.key === "End") next = tabBtns[tabBtns.length - 1];
      if (next) {
        e.preventDefault();
        next.focus();
        activateTab(next, true);
      }
    });
  }

  function syncTabFromHash() {
    const h = location.hash.replace(/^#/, "");
    const matched = tabBtns.find((b) => b.dataset.hash === h);
    if (matched) activateTab(matched, false);
  }
  window.addEventListener("hashchange", syncTabFromHash);

  document.getElementById("brand-home").addEventListener("click", (e) => {
    e.preventDefault();
    activateTab(document.getElementById("tab-ecosystem"), true);
    window.scrollTo({ top: 0, behavior: "instant" });
  });

  // ---------- Init ----------
  const kbdLabel = IS_MAC ? "⌘K" : "Ctrl K";
  document.getElementById("cmd-kbd").textContent = kbdLabel;
  document.getElementById("hero-kbd").textContent = kbdLabel;
  document.getElementById("repo-updated-text").textContent = `同步于 ${DATA.repo.updatedAt}`;
  if (DATA.ecosystem?.items) {
    document.getElementById("stat-eco").textContent = String(DATA.ecosystem.items.length);
  }
  document.getElementById("stat-configs").textContent = String(DATA.clients.length);
  document.getElementById("stat-surge-items").textContent = String(DATA.surgeBundleItems.length);
  document.getElementById("stat-loon-plugins").textContent = String(DATA.loonPlugins.length);

  initEcosystem();
  renderTrackFilters();
  renderClientsGrid();
  renderTracks();
  renderSurgeModules();
  initSurgeFilters();
  initLoonFilters();
  renderFaq();
  initBuilder();
  refreshDynamicLinks();
  syncTabFromHash();
})();
