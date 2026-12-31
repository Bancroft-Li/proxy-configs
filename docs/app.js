(function () {
  "use strict";

  const DATA = window.PROXY_HUB_DATA;
  const SOURCE_KEY = "proxy-hub-source";
  let currentSource = "cdn";
  try {
    const saved = localStorage.getItem(SOURCE_KEY);
    if (saved === "raw" || saved === "cdn") currentSource = saved;
  } catch {}

  let lastAnnounced = "";
  const copyTimers = new WeakMap();
  const normSearch = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "className") node.className = v;
      else if (k === "textContent") node.textContent = v;
      else if (k === "dataset") Object.assign(node.dataset, v);
      else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
      else node.setAttribute(k, String(v));
    }
    for (const c of Array.isArray(children) ? children : [children]) {
      if (c === null || c === undefined || c === false) continue;
      node.append(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  };

  function getUrl(pathOrExternal) {
    if (!pathOrExternal) return "";
    if (/^https?:\/\//.test(pathOrExternal)) return pathOrExternal;
    return DATA.repo.sources[currentSource].baseUrl + pathOrExternal;
  }

  function getGitHubBlobUrl(relPath) {
    return `${DATA.repo.githubUrl}/blob/${DATA.repo.branch}/${relPath}`;
  }

  // ---------- Theme Toggle (strictly following dark-mode-toggle guidance) ----------
  function getRenderedScheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta.content === "dark" || meta.content === "light") return meta.content;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function getSystemScheme() {
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function syncThemeMeta() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    try {
      const stored = localStorage.getItem("color-scheme");
      meta.content = stored === "dark" || stored === "light" ? stored : "light dark";
    } catch {
      meta.content = "light dark";
    }
  }

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const target = getRenderedScheme() === "dark" ? "light" : "dark";
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (target === getSystemScheme()) {
      try { localStorage.removeItem("color-scheme"); } catch {}
      meta.content = "light dark";
    } else {
      try { localStorage.setItem("color-scheme", target); } catch {}
      meta.content = target;
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "color-scheme") syncThemeMeta();
    if (event.key === SOURCE_KEY && (event.newValue === "cdn" || event.newValue === "raw")) {
      setSource(event.newValue, false);
    }
  });

  // ---------- Copy Button Logic ----------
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
    const tip = button.nextElementSibling;
    clearTimeout(copyTimers.get(button));
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    let msg = ok ? "已复制" : "复制失败";
    if (msg === lastAnnounced) msg += "\u00A0";
    lastAnnounced = msg;

    if (tip) tip.textContent = "";
    void button.offsetWidth;
    button.setAttribute(ok ? "data-copied" : "data-failed", "");
    if (tip) requestAnimationFrame(() => { tip.textContent = msg; });

    const origText = button.dataset.label || button.textContent;
    if (!button.dataset.label) button.dataset.label = origText;
    button.textContent = ok ? "已复制" : "失败";

    copyTimers.set(
      button,
      setTimeout(() => {
        button.removeAttribute("data-copied");
        button.removeAttribute("data-failed");
        button.textContent = button.dataset.label;
        if (tip) tip.textContent = "";
      }, 1800)
    );
  }

  async function performCopy(button, text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      reportCopy(button, true);
    } catch {
      const ok = legacyCopy(text);
      reportCopy(button, ok);
    }
  }

  function makeCopyControl(getText, label = "复制链接", ariaLabel = "复制链接") {
    const btn = el("button", {
      type: "button",
      className: "btn btn-copy",
      "aria-label": ariaLabel,
      textContent: label
    });
    const tip = el("span", { className: "sr-only", role: "status" });
    btn.addEventListener("click", () => performCopy(btn, getText()));
    return el("span", { className: "copy-wrap" }, [btn, tip]);
  }

  // ---------- Native Modal Dialog ----------
  const dialog = document.getElementById("detail-dialog");
  const dialogTitle = document.getElementById("dialog-title");
  const dialogBody = document.getElementById("dialog-body");
  const dialogActionLink = document.getElementById("dialog-open-source");

  // Safari fallback for closedby="any"
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e); });
    dialog.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e)) dialog.close(); });
  }

  dialog.addEventListener("close", () => {
    dialog.returnValue = "";
  });

  function openClientDialog(client) {
    dialogTitle.textContent = `${client.name} · 导入与配置说明`;
    dialogBody.replaceChildren();

    const currentUrl = getUrl(client.path);
    const urlCode = el("code", { textContent: currentUrl });
    const urlBlock = el("div", { className: "dialog-block" }, [
      el("h2", { textContent: `当前地址（${DATA.repo.sources[currentSource].label}）` }),
      el("div", { className: "url-box" }, [
        urlCode,
        makeCopyControl(() => getUrl(client.path), "复制", `复制 ${client.name} 链接`)
      ])
    ]);
    dialogBody.append(urlBlock);

    if (client.placeholders && client.placeholders.length) {
      const phItems = client.placeholders.map((p) =>
        el("li", {}, [
          el("strong", { textContent: p.key }),
          " → ",
          el("code", { textContent: p.value }),
          el("div", { className: "muted", textContent: p.note, style: { marginBlockStart: "3px" } })
        ])
      );
      dialogBody.append(
        el("div", { className: "dialog-block" }, [
          el("h2", { textContent: "必填项与占位符" }),
          el("ul", { className: "kv-list" }, phItems)
        ])
      );
    }

    dialogBody.append(
      el("div", { className: "dialog-block" }, [
        el("h2", { textContent: "导入步骤" }),
        el("ol", { className: "step-list" }, client.steps.map((s) => el("li", { textContent: s })))
      ])
    );

    if (client.notes) {
      dialogBody.append(
        el("div", { className: "dialog-block" }, [
          el("h2", { textContent: "补充说明" }),
          el("p", { textContent: client.notes, className: "muted", style: { margin: 0, fontSize: "13px" } })
        ])
      );
    }

    dialogActionLink.href = getGitHubBlobUrl(client.path);
    dialog.showModal();
  }

  // ---------- Render Sections ----------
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

  function renderClientTable() {
    const tbody = document.getElementById("clients-tbody");
    tbody.replaceChildren(
      ...DATA.clients.map((c) => {
        const actions = [];
        if (c.schemePrefix) {
          actions.push(
            el("a", {
              className: "btn btn-primary",
              dataset: { schemePrefix: c.schemePrefix, targetPath: c.path },
              href: c.schemePrefix + encodeURIComponent(getUrl(c.path)),
              textContent: c.schemeLabel
            })
          );
        }
        actions.push(makeCopyControl(() => getUrl(c.path), "复制", `复制 ${c.name} 链接`));
        const detailBtn = el("button", { type: "button", className: "btn", textContent: "说明" });
        detailBtn.addEventListener("click", () => openClientDialog(c));
        actions.push(detailBtn);

        return el("tr", {}, [
          el("th", { scope: "row" }, [
            el("span", { className: "client-cell" }, [
              el("span", { className: "dot", style: { background: c.dotColor }, "aria-hidden": "true" }),
              c.name
            ])
          ]),
          el("td", { dataset: { label: "平台" }, className: "muted", textContent: c.platform }),
          el("td", { dataset: { label: "规模" }, className: "mono", textContent: `${c.groups} 组 · ${c.rules}` }),
          el("td", { dataset: { label: "DNS" }, textContent: c.dns }),
          el("td", { dataset: { label: "Tailscale" } }, [
            c.tailscale === "—"
              ? el("span", { className: "muted", textContent: "—" })
              : el("span", { className: "badge", textContent: c.tailscale })
          ]),
          el("td", { className: "actions-cell" }, [el("div", { className: "actions" }, actions)])
        ]);
      })
    );
  }

  function renderSurgeModules() {
    const list = document.getElementById("surge-modules-list");
    list.replaceChildren(
      ...DATA.surgeModules.map((m) => {
        const btns = [
          el("a", {
            className: "btn btn-primary",
            dataset: { schemePrefix: "surge:///install-module?url=", targetPath: m.path },
            href: "surge:///install-module?url=" + encodeURIComponent(getUrl(m.path)),
            textContent: "导入 Surge"
          })
        ];
        if (m.egernName) {
          const egernPrefix = `egern:/modules/new?name=${encodeURIComponent(m.egernName)}&url=`;
          btns.push(
            el("a", {
              className: "btn",
              dataset: { schemePrefix: egernPrefix, targetPath: m.path },
              href: egernPrefix + encodeURIComponent(getUrl(m.path)),
              textContent: "导入 Egern"
            })
          );
        }
        btns.push(makeCopyControl(() => getUrl(m.path), "复制", `复制 ${m.name} 模块链接`));
        btns.push(el("a", { className: "btn", href: getGitHubBlobUrl(m.path), target: "_blank", rel: "noopener", textContent: "源码" }));

        return el("div", { className: "module-row" }, [
          el("div", {}, [
            el("div", { className: "module-title-line" }, [
              el("strong", { textContent: m.name }),
              el("span", { className: "badge", textContent: m.badge }),
              m.requiresMitm
                ? el("span", { className: "badge badge-warn", textContent: "需 MITM" })
                : el("span", { className: "badge badge-ok", textContent: "零 MITM" })
            ]),
            el("p", { className: "module-desc", textContent: m.summary })
          ]),
          el("div", { className: "actions" }, btns)
        ]);
      })
    );
  }

  // Surge 30-in-1 Filterable Table
  let surgeCat = "全部";
  let surgeZeroOnly = false;
  let surgeQuery = "";

  function renderSurgeBundleTable() {
    const tbody = document.getElementById("surge-bundle-tbody");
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
      tbody.replaceChildren(
        el("tr", { className: "empty-row" }, [
          el("td", { colspan: "4", textContent: "没有匹配的子模块，请更换关键词或清除筛选。" })
        ])
      );
      return;
    }

    tbody.replaceChildren(
      ...filtered.map((item) =>
        el("tr", {}, [
          el("th", { scope: "row", textContent: item.name }),
          el("td", { dataset: { label: "分类" }, className: "muted", textContent: item.category }),
          el("td", { dataset: { label: "方式" } }, [
            item.zeroJs
              ? el("span", { className: "badge badge-ok", textContent: "零 JS 原生" })
              : el("span", { className: "badge", textContent: "规则 + 脚本" })
          ]),
          el("td", { dataset: { label: "说明" } }, [
            el("div", { textContent: item.summary }),
            el("div", { className: "mono muted", textContent: item.counts, style: { marginBlockStart: "2px", fontSize: "11.5px" } })
          ])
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
          renderSurgeBundleTable();
        });
        return b;
      })
    );
    const zeroBtn = document.getElementById("surge-zerojs-toggle");
    zeroBtn.addEventListener("click", () => {
      surgeZeroOnly = !surgeZeroOnly;
      zeroBtn.setAttribute("aria-pressed", String(surgeZeroOnly));
      renderSurgeBundleTable();
    });
    document.getElementById("surge-search").addEventListener("input", (e) => {
      surgeQuery = e.target.value;
      renderSurgeBundleTable();
    });
    renderSurgeBundleTable();
  }

  // Loon 26 Plugins Filterable Table
  let loonCat = "全部";
  let loonQuery = "";

  function renderLoonPlugins() {
    const tbody = document.getElementById("loon-plugins-tbody");
    const countEl = document.getElementById("loon-plugin-count");
    const q = normSearch(loonQuery);
    const filtered = DATA.loonPlugins.filter((p) => {
      if (loonCat !== "全部" && p.category !== loonCat) return false;
      if (q && !normSearch(p.name + p.file + p.category + p.summary + (p.keywords || "")).includes(q)) return false;
      return true;
    });

    countEl.textContent = `显示 ${filtered.length} / ${DATA.loonPlugins.length} 套`;
    if (!filtered.length) {
      tbody.replaceChildren(
        el("tr", { className: "empty-row" }, [
          el("td", { colspan: "4", textContent: "没有匹配的插件，请更换关键词或清除筛选。" })
        ])
      );
      return;
    }

    tbody.replaceChildren(
      ...filtered.map((p) => {
        const target = p.externalUrl || p.path;
        return el("tr", {}, [
          el("th", { scope: "row" }, [
            el("div", { textContent: p.name }),
            el("div", { className: "mono muted", textContent: p.file, style: { fontWeight: 400, fontSize: "11.5px" } })
          ]),
          el("td", { dataset: { label: "分类" } }, [
            el("span", { className: "badge", textContent: p.category }),
            p.zeroJs ? el("span", { className: "badge badge-ok", textContent: "零 JS", style: { marginInlineStart: "4px" } }) : null
          ]),
          el("td", { dataset: { label: "说明" } }, [
            el("div", { textContent: p.summary }),
            el("div", { className: "mono muted", textContent: p.counts, style: { marginBlockStart: "2px", fontSize: "11.5px" } })
          ]),
          el("td", { className: "actions-cell" }, [
            el("div", { className: "actions" }, [
              el("a", {
                className: "btn btn-primary",
                dataset: { schemePrefix: "loon://import?plugin=", targetPath: target },
                href: "loon://import?plugin=" + encodeURIComponent(getUrl(target)),
                textContent: "导入"
              }),
              makeCopyControl(() => getUrl(target), "复制", `复制 ${p.name} 插件链接`)
            ])
          ])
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
    document.getElementById("loon-search").addEventListener("input", (e) => {
      loonQuery = e.target.value;
      renderLoonPlugins();
    });
    renderLoonPlugins();
  }

  function renderClashOverrides() {
    const clashClients = DATA.clients.filter((c) => c.id === "clash-ios" || c.id === "flclash");
    const list = document.getElementById("clash-overrides-list");
    list.replaceChildren(
      ...clashClients.map((c) => {
        const detailBtn = el("button", { type: "button", className: "btn btn-primary", textContent: "配置说明" });
        detailBtn.addEventListener("click", () => openClientDialog(c));
        return el("div", { className: "module-row" }, [
          el("div", {}, [
            el("div", { className: "module-title-line" }, [
              el("strong", { textContent: `${c.name}（${c.platform}）` }),
              el("span", { className: "badge", textContent: `${c.groups} 组 · ${c.rules}` }),
              el("span", { className: "badge badge-ok", textContent: c.format })
            ]),
            el("p", { className: "module-desc", textContent: c.notes })
          ]),
          el("div", { className: "actions" }, [
            detailBtn,
            makeCopyControl(() => getUrl(c.path), "复制", `复制 ${c.name} 链接`),
            el("a", { className: "btn", href: getGitHubBlobUrl(c.path), target: "_blank", rel: "noopener", textContent: "源码" })
          ])
        ]);
      })
    );
  }

  function renderFaq() {
    const root = document.getElementById("faq-list");
    root.replaceChildren(
      ...DATA.faqs.map((item) =>
        el("details", {}, [
          el("summary", { textContent: item.q }),
          el("p", { className: "faq-answer", textContent: item.a })
        ])
      )
    );
  }

  // ---------- Source Switcher ----------
  function refreshDynamicLinks() {
    document.getElementById("current-source-url").textContent = DATA.repo.sources[currentSource].baseUrl;
    document.querySelectorAll("[data-source-btn]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.sourceBtn === currentSource ? "true" : "false");
    });
    document.querySelectorAll("a[data-scheme-prefix][data-target-path]").forEach((a) => {
      a.href = a.dataset.schemePrefix + encodeURIComponent(getUrl(a.dataset.targetPath));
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

  // Quick jump button for Surge/Loon from overview
  document.querySelectorAll("[data-jump-tab]").forEach((a) => {
    a.addEventListener("click", (e) => {
      const target = document.getElementById(a.dataset.jumpTab);
      if (target) {
        e.preventDefault();
        activateTab(target, true);
        target.focus();
      }
    });
  });

  // Init
  renderTracks();
  renderClientTable();
  renderSurgeModules();
  initSurgeFilters();
  initLoonFilters();
  renderClashOverrides();
  renderFaq();
  refreshDynamicLinks();

  // Apply initial tab from URL hash and sync on hashchange / brand click
  function syncTabFromHash() {
    const h = location.hash.replace(/^#/, "");
    const matched = tabBtns.find((b) => b.dataset.hash === h);
    if (matched) activateTab(matched, false);
  }
  window.addEventListener("hashchange", syncTabFromHash);
  syncTabFromHash();

  document.querySelector(".brand")?.addEventListener("click", (e) => {
    const overviewTab = document.getElementById("tab-overview");
    if (overviewTab) {
      e.preventDefault();
      activateTab(overviewTab, true);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  });
})();
