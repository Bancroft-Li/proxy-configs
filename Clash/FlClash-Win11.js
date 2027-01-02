/**
 * FlClash (Windows 11) 专属配置覆写脚本
 *
 * 适用环境：
 *   - 客户端：FlClash Windows 11 v0.9.7（Concord 内核，兼容 v0.9.6+）
 *   - 引擎：FlClash 内置 QuickJS (rquickjs) 覆写引擎，入口函数 `main(config)`
 *   - 官方仓库：https://github.com/concord-net/FlClash
 *
 * 核心设计（对齐跨端分流架构 + Windows 11 专项适配）：
 *   1. Windows 11 TUN / DNS / 内核专项适配：
 *      - 自动清理 Mihomo v1.19+ 已移除的 `global-client-fingerprint`，改为按协议写入单节点 `client-fingerprint`
 *      - 不覆写 FlClash GUI 托管字段（mixed-port / allow-lan / external-controller / secret / interface-name / tun.enable / tun.stack），避免与桌面端设置冲突
 *      - 合并配置 Win11 TUN 参数（strict-route、auto-detect-interface、mtu: 1500、WSL2/Hyper-V/mDNS/SSDP 排除路由）
 *      - 修复 Windows 11 24H2/25H2 TUN 模式下缺少 fake-ip-range6 导致的超时问题（#1993）
 *      - 开启 use-system-hosts / respect-rules / cache-algorithm: arc，nameserver-policy 使用已声明的 rule-set:ChinaMax 并前置固定防泄漏检测走海外 DoH
 *   2. 双重假节点过滤 + 节点筛选与倍率控制（QuickJS 检查内联节点，内核按名称筛选 provider 节点）：
 *      - 结构级过滤：自动剔除 type 为 direct/reject 及指向 127.0.0.1/0.0.0.0/localhost 的机场占位假节点（防止测速误选直连占位项）
 *      - 名称级过滤：剔除 ℹ️/📢/⚠️ 公告标识、拉取时间戳（如 拉取于->2026-11-21 20:41）、分组说明（如 E组为不优化）及账单公告
 *      - 6 大地区手动组 + 全球手动节点：全倍率收入（含 >3x 高倍率专线），方便手动切换
 *      - 6 大地区自动测速组 + 全球自动策略 + 故障转移：剔除 >3x 高倍率与游戏/校园节点，保留无倍率及 <=3x 节点
 *      - Concord 不支持 `override-expr`。`http` / `file` 下载前无法核验回环地址及前置，故仅在「全球手动节点」中提供。
 *   3. 规则模式下的地区筛选：
 *      - Gemini / ChatGPT / 人工智能 / Tiktok / Talkatone / 验证与语音 / 故障转移 排除名称可识别的港节点及含此类前置的线路（手选「全球手动节点」时可用全部有效节点）
 *      - 空地区组安全降级为 REJECT（绝不静默直连），且锁区组自动优先排列非空非港地区并保留末尾 REJECT 兜底
 *   4. 高频分流与全套策略组彩色图标（Qure Color）：
 *      - 40 个策略组全部配置彩色图标（icon），彻底替换默认单字灰色方块
 */

// ==================== 用户可按需调整的顶层开关 ====================
const OPTIONS = {
  // 是否开启 IPv6（Windows 11 默认推荐 false，避免双栈环境下的 TUN 超时与泄漏）
  enableIPv6: false,
  // 是否拦截 YouTube / Google 的 UDP 443 (QUIC / HTTP3)，防止 Win11 Chrome/Edge 走 QUIC 断流
  blockProxyQuic: true,
  // 是否启用 smart 策略组（v0.9.6+ Concord 支持，默认沿用 url-test）
  useSmartGroup: false,
  // 单节点 uTLS 指纹（Mihomo v1.19+ 已移除 global-client-fingerprint，改为写入支持的节点；留空 '' 则不修改）
  proxyClientFingerprint: 'chrome',
  // 自动测速配置
  urlTestUrl: 'https://www.gstatic.com/generate_204',
  urlTestInterval: 300,
  urlTestTolerance: 50,
  urlTestTimeout: 5000,
  // 规则集镜像前缀（如 GitHub raw 拉取缓慢，可切换为 jsDelivr CDN）
  ruleBaseUrl: 'https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash',
  // ruleBaseUrl: 'https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/Clash',
  ruleInterval: 86400,
  // 策略组彩色图标库（Koolson/Qure Color，默认走 jsDelivr CDN 加载更快）
  iconBaseUrl: 'https://cdn.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color',
  // iconBaseUrl: 'https://raw.githubusercontent.com/Koolson/Qure/master/IconSet/Color',
};

// 支持写入 client-fingerprint 的代理协议类型
// （mihomo 仅 VMess/VLESS/Trojan/AnyTLS 支持；VMess/VLESS 仅在启用 TLS/Reality 时才有意义）
const UTLS_SUPPORTED_TYPES = new Set(['vless', 'vmess', 'trojan', 'anytls']);

// mihomo 内置策略名（节点 / 策略组不可与之重名）
const BUILTIN_PROXIES = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'PASS-RULE', 'COMPATIBLE']);
const BUILTIN_POLICIES = new Set([...BUILTIN_PROXIES, 'GLOBAL']);

// 机场公告/占位假节点常用的非代理协议与本地占位地址
const FAKE_PROXY_TYPES = new Set(['direct', 'reject', 'reject-drop', 'pass', 'pass-rule', 'compatible', 'dns', 'rematch']);
const FAKE_PROXY_SERVER_RE = /^(?:127(?:\.\d{1,3}){3}|0\.0\.0\.0|localhost\.?|(?:\[)?(?:::1?|::ffff:127(?:\.\d{1,3}){3})(?:\])?)$/i;

// ==================== 策略组图标映射（Koolson/Qure Color） ====================
function iconUrl(fileName) {
  return `${OPTIONS.iconBaseUrl}/${fileName}`;
}

const GROUP_ICONS = {
  默认代理: iconUrl('Proxy.png'),
  自动选择: iconUrl('Auto.png'),
  故障转移: iconUrl('Available.png'),
  Gemini: iconUrl('Bot.png'),
  ChatGPT: iconUrl('ChatGPT.png'),
  人工智能: iconUrl('Copilot.png'),
  验证与语音: iconUrl('Cloudflare.png'),
  Tiktok: iconUrl('TikTok.png'),
  Talkatone: iconUrl('ForeignMedia.png'),
  Google: iconUrl('Google_Search.png'),
  YouTube: iconUrl('YouTube.png'),
  电报消息: iconUrl('Telegram.png'),
  GitHub: iconUrl('GitHub.png'),
  Twitter: iconUrl('Twitter.png'),
  Instagram: iconUrl('Instagram.png'),
  Whatsapp: iconUrl('Line.png'), // Qure 仓库无 WhatsApp.png，使用同风格绿色聊天图标避免 404 灰色占位
  Facebook: iconUrl('Facebook.png'),
  流媒体: iconUrl('Streaming.png'),
  Speedtest: iconUrl('Speedtest.png'),
  国外网站: iconUrl('Global.png'),
  JavDB: iconUrl('Global.png'),
  微软服务: iconUrl('Microsoft.png'),
  苹果服务: iconUrl('Apple.png'),
  国内直连: iconUrl('Domestic.png'),
  广告拦截: iconUrl('Advertising.png'),
  漏网之鱼: iconUrl('Final.png'),
  全球手动节点: iconUrl('World_Map.png'),
  全球自动策略: iconUrl('Auto.png'),
  香港手动节点: iconUrl('Hong_Kong.png'),
  香港自动策略: iconUrl('Hong_Kong.png'),
  台湾手动节点: iconUrl('Taiwan.png'),
  台湾自动策略: iconUrl('Taiwan.png'),
  日本手动节点: iconUrl('Japan.png'),
  日本自动策略: iconUrl('Japan.png'),
  韩国手动节点: iconUrl('Korea.png'),
  韩国自动策略: iconUrl('Korea.png'),
  美国手动节点: iconUrl('United_States.png'),
  美国自动策略: iconUrl('United_States.png'),
  新加坡手动节点: iconUrl('Singapore.png'),
  新加坡自动策略: iconUrl('Singapore.png'),
};

// ==================== 节点筛选正则（QuickJS 完整支持前瞻/后瞻） ====================
// 1. 假节点 / 订阅公告 / 拉取时间戳 / 分组说明过滤（精准复合词与英文单词边界，避免误杀 [大流量]、[无限流量]、[VIP Channel]、[官方原生]）
const INFO_EXCLUDE_RE = new RegExp(
  '(?:ℹ️|ℹ|📢|⚠️|⚠|🚨|📌|🔔|💬|💡|❗|❓|剩余|剩餘|已用|总计|總計|可用流量|总流量|總流量|套餐流量|流量\\s*[:：=]|流量(?:剩余|剩餘|已用|重置|到期|不足|耗尽)|套餐|到期|过期|過期|重置|续费|續費|官网|官網|官方网址|官方群|官方频道|永久地址|永久网址|最新地址|最新网址|备用地址|防失联|发布页|教程|群组|群組|频道|頻道|客服|通知|公告|维护|維護|失联|邀请|返利|倍率说明|过滤|测试节点|全红更新订阅|更新订阅|拉取于|拉取时间|更新时间|同步于|不优化|组为|使用说明|节点说明|线路说明|分组说明|温馨提示|注意事项|\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}|(?<![A-Za-z])(?:expire[sd]?|traffic|remaining|reset|renew|website|telegram\\s*group|(?:tg|telegram|official)\\s*channel|support\\s*group|billing|account)(?![A-Za-z]))',
  'i'
);

// 2. 自动测速与故障转移额外剔除：>3x 高倍率节点（保留 <=3x 及无倍率）、游戏/校园专线
//    - (?<![A-Za-z])...(?![A-Za-z]) 防止误杀 Phoenix 4 / LAX 5 / Redundant (含 edu) / Schedule
//    - (?<![0-9.]) 防止误杀 10.5x 的局部数字或版本号
//    - 数字间的逗号作小数点，其余逗号作分隔符，区分 0,5x 与 JP,5x。
const MULTIPLIER_OVER_3 = '[0０]*(?:[3３][.,．，][0０]*[1-9１-９][0-9０-９]*|[4-9４-９](?:[.,．，][0-9０-９]+)?|[1-9１-９][0-9０-９]+(?:[.,．，][0-9０-９]+)?)';
const HIGH_MULTIPLIER_OR_GAME_RE = new RegExp(
  `(?<![0-9０-９.．])(?<![0-9０-９][,，])${MULTIPLIER_OVER_3}(?:\\s*(?:倍(?:率)?|[×ｘＸ])|x|\\s+x(?![A-Za-z]))|(?:倍率[:：\\s]*|(?<![A-Za-z])[xｘＸ×]\\s*)${MULTIPLIER_OVER_3}(?![0-9０-９]|[.,．，][0-9０-９])|游戏|遊戲|(?<![A-Za-z])(?:game|gaming|edu)(?![A-Za-z])|校园|校園|下载专用|(?<![A-Za-z])bt\\s*专用`,
  'i'
);

// 3. 六大核心地区识别正则
//    - 香港：豁免「成田空港 / 桃园空港」（(?<!空)港），精准识别沪港/深港/粤港
//    - 台湾：同时覆盖「台湾 / 臺灣 / 台灣」三种简繁写法及 TPE / HiNet
//    - 美国：覆盖美西/美东/美中/矽谷，机场代码带严格字母边界；移除易与东南亚（Southeast Asia）冲突的裸 SEA
const REGION_DEFS = [
  {
    key: 'HK',
    manualName: '香港手动节点',
    autoName: '香港自动策略',
    regex: /(?:🇭🇰|香港|(?<!空)港|沪港|深港|粤港|(?<![A-Za-z])H[\s.．_-]*K(?:G)?(?![A-Za-z])|Hong[\s._‐‑–—-]*Kong)/i,
  },
  {
    key: 'TW',
    manualName: '台湾手动节点',
    autoName: '台湾自动策略',
    regex: /(?:🇹🇼|台湾|臺灣|台灣|台北|臺北|新北|高雄|台中|臺中|台南|臺南|新竹|彰化|桃园|桃園|HiNet|(?<![A-Za-z])(?:TW|TPE)(?![A-Za-z])|Taiwan|Taipei)/i,
  },
  {
    key: 'JP',
    manualName: '日本手动节点',
    autoName: '日本自动策略',
    regex: /(?:🇯🇵|日本|东京|東京|大阪|埼玉|京都|名古屋|北海道|冲绳|沖繩|福冈|福岡|横滨|橫濱|成田|(?<![A-Za-z])(?:JP(?:N)?|TYO|NRT|HND|KIX)(?![A-Za-z])|Japan|Tokyo|Osaka)/i,
  },
  {
    key: 'KR',
    manualName: '韩国手动节点',
    autoName: '韩国自动策略',
    regex: /(?:🇰🇷|韩国|韓國|首尔|首爾|春川|釜山|仁川|(?<![A-Za-z])(?:KR|KOR|ICN)(?![A-Za-z])|Korea|Seoul)/i,
  },
  {
    key: 'US',
    manualName: '美国手动节点',
    autoName: '美国自动策略',
    regex: /(?:🇺🇸|美国|美國|美西|美东|美東|美中|洛杉矶|洛杉磯|圣何塞|聖何塞|硅谷|矽谷|西雅图|西雅圖|纽约|紐約|达拉斯|達拉斯|芝加哥|凤凰城|鳳凰城|迈阿密|邁阿密|阿什本|波特兰|波特蘭|拉斯维加斯|圣克拉拉|聖克拉拉|俄勒冈|俄勒岡|弗吉尼亚|弗吉尼亞|亚特兰大|亞特蘭大|(?<![A-Za-z])(?:US(?:A)?|LAX|SJC|SFO|NYC|ORD|DFW|IAD|EWR|PDX|ATL|DEN)(?![A-Za-z])|United\s*States|(?<!(?:South|Latin|Central)\s*)America|Los\s*Angeles|San\s*Jose|Seattle|New\s*York|Dallas|Chicago|Phoenix|Miami)/i,
  },
  {
    key: 'SG',
    manualName: '新加坡手动节点',
    autoName: '新加坡自动策略',
    regex: /(?:🇸🇬|新加坡|狮城|獅城|(?<![A-Za-z])SG(?:P)?(?![A-Za-z])|Singapore)/i,
  },
];

// provider 排除正则（mihomo v1.19.34 / Concord 使用 regexp2，支持此处后顾）
const RE2_INFO_EXCLUDE =
  `(?i)${INFO_EXCLUDE_RE.source}`;
const RE2_HIGH_MULT_EXCLUDE =
  `(?i)(?:${INFO_EXCLUDE_RE.source}|${HIGH_MULTIPLIER_OR_GAME_RE.source})`;

// ==================== 工具函数 ====================
function uniqueList(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function isFakeProxyObject(proxy) {
  if (!proxy || typeof proxy !== 'object') return true;
  const name = typeof proxy.name === 'string' ? proxy.name.trim() : '';
  if (!name) return true;
  const type = typeof proxy.type === 'string' ? proxy.type.trim().toLowerCase() : '';
  if (!type || FAKE_PROXY_TYPES.has(type)) return true;
  const server = typeof proxy.server === 'string' ? proxy.server.trim().toLowerCase() : '';
  if (FAKE_PROXY_SERVER_RE.test(server)) return true;
  return INFO_EXCLUDE_RE.test(name);
}

function attachIcon(group) {
  const icon = GROUP_ICONS[group.name];
  return icon ? { ...group, icon } : group;
}

function makeUrlTestGroup(name, proxies, providerFallback, emptyFallback = 'REJECT') {
  const base = OPTIONS.useSmartGroup
    ? {
        name,
        type: 'smart',
        url: OPTIONS.urlTestUrl,
        interval: OPTIONS.urlTestInterval,
        lazy: true,
      }
    : {
        name,
        type: 'url-test',
        url: OPTIONS.urlTestUrl,
        interval: OPTIONS.urlTestInterval,
        tolerance: OPTIONS.urlTestTolerance,
        timeout: OPTIONS.urlTestTimeout,
        lazy: true,
      };
  if ((proxies && proxies.length > 0) || providerFallback) {
    return attachIcon({
      ...base,
      ...providerFallback,
      ...(proxies && proxies.length ? { proxies } : {}),
    });
  }
  return attachIcon({ name, type: 'select', proxies: [emptyFallback] });
}

function makeFallbackGroup(name, proxies, providerFallback, emptyFallback = 'REJECT') {
  const base = {
    name,
    type: 'fallback',
    url: OPTIONS.urlTestUrl,
    interval: OPTIONS.urlTestInterval,
    timeout: OPTIONS.urlTestTimeout,
    lazy: true,
  };
  if ((proxies && proxies.length > 0) || providerFallback) {
    return attachIcon({
      ...base,
      ...providerFallback,
      ...(proxies && proxies.length ? { proxies } : {}),
    });
  }
  return attachIcon({ name, type: 'select', proxies: [emptyFallback] });
}

function makeSelectGroup(name, proxies, providerFallback, emptyFallback = 'REJECT') {
  if ((proxies && proxies.length > 0) || providerFallback) {
    return attachIcon({
      name,
      type: 'select',
      ...providerFallback,
      ...(proxies && proxies.length ? { proxies: uniqueList(proxies) } : {}),
    });
  }
  return attachIcon({ name, type: 'select', proxies: [emptyFallback] });
}

function buildRuleProvider(pathSuffix, behavior = 'classical') {
  return {
    type: 'http',
    behavior,
    format: 'yaml',
    url: `${OPTIONS.ruleBaseUrl}/${pathSuffix}`,
    path: `./ruleset/blackmatrix7_${pathSuffix.replace(/\//g, '_')}`,
    interval: OPTIONS.ruleInterval,
  };
}

// 遍历并按需重写 dialer-proxy / proxy / empty-fallback 引用（含 tunnels 字符串简写）。
const NON_REF_KEYS = new Set(['header', 'headers', 'hosts', 'dns', 'rules', 'rule-providers', 'sniffer', 'profile', 'geox-url']);
function visitReferences(config, rewrite) {
  if (!config || typeof config !== 'object') return;
  if (Array.isArray(config.tunnels)) {
    config.tunnels = config.tunnels.map((item) => {
      if (typeof item === 'string') {
        const parts = item.split(',');
        if (parts.length === 4 && parts[3].trim()) {
          parts[3] = rewrite(parts[3].trim());
          return parts.join(',');
        }
      }
      return item;
    });
  }
  function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const el of value) walk(el);
      return;
    }
    for (const key of Object.keys(value)) {
      if (NON_REF_KEYS.has(key)) continue;
      if ((key === 'dialer-proxy' || key === 'proxy' || key === 'empty-fallback') && typeof value[key] === 'string' && value[key]) {
        value[key] = rewrite(value[key], key);
      } else {
        walk(value[key]);
      }
    }
  }
  walk(config);
}

// 订阅内若存在同名节点，mihomo 会直接报 proxy xxx is the duplicate name；此处为重复节点追加唯一序号保留全部节点
function deduplicateProxyNames(config) {
  if (!Array.isArray(config.proxies)) return;
  const allNames = new Set();
  for (const proxy of config.proxies) {
    if (proxy && typeof proxy === 'object' && typeof proxy.name === 'string' && proxy.name.trim()) {
      allNames.add(proxy.name);
    }
  }
  const seen = new Set();
  const nextIndex = new Map();
  for (const proxy of config.proxies) {
    if (!proxy || typeof proxy !== 'object' || typeof proxy.name !== 'string' || !proxy.name.trim()) continue;
    if (!seen.has(proxy.name)) {
      seen.add(proxy.name);
      continue;
    }
    let idx = nextIndex.get(proxy.name) || 2;
    let candidate = `${proxy.name} #${idx}`;
    while (allNames.has(candidate) || seen.has(candidate)) {
      idx += 1;
      candidate = `${proxy.name} #${idx}`;
    }
    allNames.add(candidate);
    seen.add(candidate);
    nextIndex.set(proxy.name, idx + 1);
    proxy.name = candidate;
  }
}

// 订阅节点若与脚本策略组 / 内置策略重名，mihomo 会报重复名称错误；此处为节点自动改名并同步更新全局引用
function renameCollidingProxies(config, reservedNames) {
  if (!Array.isArray(config.proxies)) return;
  const occupied = new Set(
    config.proxies
      .filter((p) => p && typeof p === 'object' && typeof p.name === 'string')
      .map((p) => p.name)
  );
  for (const name of reservedNames) occupied.add(name);
  const renamed = new Map();
  for (const proxy of config.proxies) {
    if (!proxy || typeof proxy !== 'object' || typeof proxy.name !== 'string') continue;
    if (!reservedNames.has(proxy.name) && !BUILTIN_POLICIES.has(proxy.name.toUpperCase())) continue;
    let target = `${proxy.name} (节点)`;
    while (occupied.has(target)) target = `${target}′`;
    occupied.add(target);
    renamed.set(proxy.name, target);
    proxy.name = target;
  }
  if (renamed.size === 0) return;
  const rewrite = (name) => BUILTIN_POLICIES.has(name) ? name : renamed.get(name) || name;
  visitReferences(config, rewrite);
  if (Array.isArray(config['proxy-groups'])) {
    for (const group of config['proxy-groups']) {
      if (group && typeof group === 'object' && Array.isArray(group.proxies)) {
        group.proxies = group.proxies.map((item) => (typeof item === 'string' ? rewrite(item) : item));
      }
    }
  }
}

function preserveReferencedGroups(config, proxyGroups, validManualNodes, originals, rawProxyByName) {
  const required = new Set();
  const keepNames = new Set(validManualNodes);
  const pending = validManualNodes.map((name) => rawProxyByName.get(name));
  const requirePolicy = (name, key) => {
    // 删除失效前置会让节点绕过指定链路，改为只阻断受影响的节点。
    if (key === 'dialer-proxy' && !originals.has(name) && !rawProxyByName.has(name) && !BUILTIN_PROXIES.has(name)) return 'REJECT';
    if (originals.has(name) && !required.has(name)) {
      required.add(name);
      pending.push(originals.get(name));
    } else if (rawProxyByName.has(name) && !keepNames.has(name)) {
      keepNames.add(name);
      pending.push(rawProxyByName.get(name));
    }
    return name;
  };
  visitReferences({ ...config, proxies: [], 'proxy-groups': [] }, requirePolicy);
  for (let index = 0; index < pending.length; index += 1) {
    const policy = pending[index];
    visitReferences(policy, requirePolicy);
    if (Array.isArray(policy.proxies)) {
      for (const member of policy.proxies) requirePolicy(member);
    }
  }
  if (required.size === 0) return keepNames;

  const occupied = new Set([
    ...proxyGroups.map((group) => group.name),
    ...rawProxyByName.keys(),
    ...originals.keys(),
  ]);
  const renamed = new Map();
  for (const name of required) {
    let target = name;
    if (proxyGroups.some((group) => group.name === name)) {
      target = `订阅前置 · ${name}`;
      while (occupied.has(target)) target = `订阅前置 · ${target}`;
    }
    occupied.add(target);
    renamed.set(name, target);
  }
  const rewrite = (name) => renamed.get(name) || name;
  visitReferences(config, rewrite);

  const finalGroupNames = new Set([
    ...proxyGroups.map((g) => g.name),
    ...Array.from(required).map(rewrite),
  ]);

  for (const name of required) {
    const original = { ...originals.get(name) };
    // 清理 Mihomo v1.19+ 已移除的组级字段，防止报错
    delete original['interface-name'];
    delete original['routing-mark'];

    const targetName = rewrite(name);
    const hasGroupProviders =
      (Array.isArray(original.use) && original.use.length > 0) ||
      original['include-all'] === true ||
      original['include-all-proxies'] === true ||
      original['include-all-providers'] === true;

    const cleanedProxies = Array.isArray(original.proxies)
      ? uniqueList(
          original.proxies
            .filter((x) => typeof x === 'string')
            .map(rewrite)
            .filter((t) => keepNames.has(t) || finalGroupNames.has(t) || BUILTIN_PROXIES.has(t))
        )
      : [];

    if (cleanedProxies.length > 0) {
      proxyGroups.push({ ...original, name: targetName, proxies: cleanedProxies });
    } else if (hasGroupProviders) {
      delete original.proxies;
      proxyGroups.push({ ...original, name: targetName });
    } else {
      proxyGroups.push({ name: targetName, type: 'select', proxies: ['REJECT'] });
    }
  }
  return keepNames;
}

// ==================== 主覆写入口（FlClash QuickJS） ====================
function main(config) {
  if (!config || typeof config !== 'object') {
    return config;
  }

  // ---------- 1. 基础内核参数（不覆写 FlClash GUI 托管的端口/控制器/interface-name） ----------
  // 清理 Mihomo v1.19+ 已移除的全局指纹字段，避免内核报错
  delete config['global-client-fingerprint'];

  // 脚本已整体替换 rules（不使用 SUB-RULE），订阅自带 sub-rules 可能引用已被移除的 rule-providers，一并清理
  delete config['sub-rules'];

  // 先处理订阅内重复同名节点，再处理节点与脚本策略组 / 内置策略的重名冲突
  deduplicateProxyNames(config);
  renameCollidingProxies(config, new Set(Object.keys(GROUP_ICONS)));

  config.mode = config.mode || 'rule';
  config['log-level'] = config['log-level'] || 'warning';
  config.ipv6 = OPTIONS.enableIPv6;
  config['unified-delay'] = true;
  config['tcp-concurrent'] = true;
  config['find-process-mode'] = 'strict';
  config['keep-alive-idle'] = 15;
  config['keep-alive-interval'] = 15;
  config['geodata-mode'] = true;
  config['geo-auto-update'] = true;
  config['geo-update-interval'] = 24;
  config.profile = {
    ...(config.profile || {}),
    'store-selected': true,
    'store-fake-ip': true,
  };

  // 按 Mihomo v1.19+ / Concord 规范，补全单节点 uTLS client-fingerprint，并规范 Hysteria2 旧字段 mport
  const normalizeProxy = (proxy) => {
    if (!proxy || typeof proxy !== 'object' || typeof proxy.type !== 'string') return;
    const proxyType = proxy.type.toLowerCase();
    if (proxyType === 'hysteria2' && proxy.mport !== undefined) {
      if (!proxy.ports && proxy.mport !== null && proxy.mport !== '') {
        proxy.ports = String(proxy.mport);
      }
      delete proxy.mport;
    }
    if (OPTIONS.proxyClientFingerprint) {
      const usesTls =
        proxyType === 'trojan' ||
        proxyType === 'anytls' ||
        proxy.tls === true ||
        (proxy['reality-opts'] && typeof proxy['reality-opts'] === 'object');
      if (UTLS_SUPPORTED_TYPES.has(proxyType) && usesTls && !proxy['client-fingerprint']) {
        proxy['client-fingerprint'] = OPTIONS.proxyClientFingerprint;
      }
    }
  };
  if (Array.isArray(config.proxies)) {
    for (const proxy of config.proxies) normalizeProxy(proxy);
  }

  // ---------- 2. Windows 11 专属 TUN 合并配置 ----------
  // 注意：tun.enable / tun.device / tun.stack / tun.auto-route 由 FlClash 网络设置接管，此处只合并 Windows 11 稳定性字段
  const existingTun = config.tun && typeof config.tun === 'object' ? { ...config.tun } : {};
  // 清理旧订阅可能残留的 Mihomo 废弃路由字段
  for (const field of ['route-address', 'route-exclude-address']) {
    const oldKeys = [`inet4-${field}`, `inet6-${field}`];
    if (oldKeys.some((key) => Array.isArray(existingTun[key]))) {
      existingTun[field] = uniqueList([existingTun[field], ...oldKeys.map((key) => existingTun[key])].filter(Array.isArray).flat());
    }
    for (const key of oldKeys) delete existingTun[key];
  }

  const win11ExcludeRoutes = uniqueList([
    ...(Array.isArray(existingTun['route-exclude-address']) ? existingTun['route-exclude-address'] : []),
    '10.0.0.0/8',
    '100.64.0.0/10',
    '127.0.0.0/8',
    '169.254.0.0/16',
    '172.16.0.0/12',
    '192.168.0.0/16',
    '224.0.0.251/32', // mDNS
    '239.255.255.250/32', // SSDP / UPnP
    'fc00::/7',
    'fe80::/10',
    'ff02::fb/128', // IPv6 mDNS
  ]);

  config.tun = {
    ...existingTun,
    'auto-detect-interface': true,
    'strict-route': true,
    mtu: 1500,
    'dns-hijack': ['any:53', 'tcp://any:53'],
    'route-exclude-address': win11ExcludeRoutes,
  };

  // ---------- 3. Windows 11 专属 DNS（防泄漏、修 #1993、内置 DoH 静态 Bootstrap 免污染、兼容 Win11 NCSI / hosts / iCloud） ----------
  // 为核心国内外 DoH 域名提供静态 Bootstrap IP，防止无 hosts 的订阅在 UDP 53 解析 DoH 域名时遭抢答污染
  config.hosts = {
    'doh.pub': ['1.12.12.12', '120.53.53.53'],
    'dns.alidns.com': ['223.5.5.5', '223.6.6.6'],
    'cloudflare-dns.com': ['1.1.1.1', '1.0.0.1'],
    'dns.google': ['8.8.8.8', '8.8.4.4'],
    ...(config.hosts && typeof config.hosts === 'object' ? config.hosts : {}),
  };

  const domesticDoH = [
    'https://doh.pub/dns-query',
    'https://dns.alidns.com/dns-query',
  ];
  const remoteDoH = [
    'https://cloudflare-dns.com/dns-query',
    'https://dns.google/dns-query',
  ];

  const originalDns = config.dns && typeof config.dns === 'object' && !Array.isArray(config.dns) ? config.dns : {};
  // 剥离旧订阅的 fallback / fallback-filter（避免触发废弃 geosite 警告或引入已删策略组引用）
  const {
    fallback: _dropFallback,
    'fallback-filter': _dropFallbackFilter,
    'fallback-lazy-query': _dropFallbackLazyQuery,
    ...preservedDns
  } = originalDns;

  // 清洗继承的 DNS 服务器 URL：移除已失效的 #旧策略组名 片段与 rcode:// 黑洞，保留合法附加参数
  const DNS_KNOWN_FLAGS = new Set(['h3', 'skip-cert-verify', 'ecs-override', 'disable-ipv4', 'disable-ipv6', 'raw']);
  const validDnsGroups = new Set(['DIRECT', 'RULES', ...Object.keys(GROUP_ICONS)]);
  const isRcodeDns = (entry) => typeof entry === 'string' && /^rcode:\/\//i.test(entry.trim());
  function sanitizeDnsServer(entry, allowProxyGroup = true) {
    if (typeof entry !== 'string') return null;
    const trimmed = entry.trim();
    if (!trimmed || isRcodeDns(trimmed)) return null;
    const hashIdx = trimmed.indexOf('#');
    if (hashIdx === -1) return trimmed;
    const base = trimmed.slice(0, hashIdx);
    if (!base) return null;
    const fragment = trimmed.slice(hashIdx + 1);
    if (!fragment) return base;
    const parts = fragment.split('&').filter(Boolean);
    if (!parts.length) return base;
    let policy = null;
    const params = [];
    for (const part of parts) {
      const isKnownParam =
        part.includes('=') ||
        DNS_KNOWN_FLAGS.has(part.toLowerCase()) ||
        /^disable-qtype-\d+$/i.test(part);
      if (isKnownParam) {
        params.push(part);
        continue;
      }
      if (policy !== null) continue;
      let decoded = part;
      try {
        decoded = decodeURIComponent(part);
      } catch {
        decoded = part;
      }
      const isAllowedPolicy = allowProxyGroup
        ? validDnsGroups.has(decoded) || validDnsGroups.has(decoded.toUpperCase())
        : decoded.toUpperCase() === 'DIRECT';
      if (isAllowedPolicy) policy = part;
    }
    const kept = policy ? [policy, ...params] : params;
    return kept.length ? `${base}#${kept.join('&')}` : base;
  }
  function sanitizeDnsServers(value, allowProxyGroup = true) {
    if (typeof value === 'string') {
      const cleaned = sanitizeDnsServer(value, allowProxyGroup);
      return cleaned ? [cleaned] : [];
    }
    if (Array.isArray(value)) {
      return uniqueList(value.map((item) => sanitizeDnsServer(item, allowProxyGroup)));
    }
    return [];
  }

  // 同时提供 DoH 时移除重复的公共明文解析器，保留订阅私有 DNS 与引导解析。
  const cleanedNodeDns = sanitizeDnsServers(originalDns['proxy-server-nameserver'], false);
  const nodeResolvers = cleanedNodeDns.length ? cleanedNodeDns : domesticDoH;
  const filteredNodeResolvers = nodeResolvers.some((s) => /^https:\/\/[^/\s]+/i.test(s))
    ? nodeResolvers.filter((s) => s !== '223.5.5.5' && s !== '119.29.29.29')
    : nodeResolvers;
  const cleanedDirectDns = sanitizeDnsServers(originalDns['direct-nameserver'], false);
  // Windows 桌面端只需本机 DNS，保留订阅指定的端口及显式绑定地址。
  const wildcardListen = typeof originalDns.listen === 'string' && /^(?:0\.0\.0\.0|\*|\[::\])?:(\d+)$/.exec(originalDns.listen.trim());
  const fixedDnsPolicy = {
    // 前置固定防泄漏检测域名走海外 DoH（规避 ChinaMax / geosite:cn 误判）
    '+.browserleaks.com': remoteDoH,
    'whoami.akamai.net': remoteDoH,
    'whatismyip.akamai.com': remoteDoH,
    '+.icloud.com': domesticDoH,
    '+.icloud-content.com': domesticDoH,
    '+.msftconnecttest.com': domesticDoH,
    '+.msftncsi.com': domesticDoH,
  };
  const originalNsPolicy =
    originalDns['nameserver-policy'] && typeof originalDns['nameserver-policy'] === 'object' && !Array.isArray(originalDns['nameserver-policy'])
      ? originalDns['nameserver-policy']
      : {};
  // 保留订阅有效分流策略（含 rule-set:/geosite:，悬空 rule-set 随后由 keepProvider 清理），剔除 rcode:// 黑洞与失效片段
  const extraDnsPolicy = Object.entries(originalNsPolicy).flatMap(([selector, servers]) => {
    const rawSelector = selector.trim();
    const domain = rawSelector.toLowerCase().replace(/\.$/, '');
    if (!domain) return [];
    const coveredByFixed = Object.keys(fixedDnsPolicy).some((key) => {
      const k = key.toLowerCase();
      if (!k.startsWith('+.')) return domain === k;
      return domain === k.slice(2) || domain.endsWith(k.slice(1));
    });
    if (coveredByFixed) return [];
    const cleaned = sanitizeDnsServers(servers, true);
    return cleaned.length ? [[rawSelector, cleaned]] : [];
  });
  if (preservedDns['proxy-server-nameserver-policy'] !== undefined) {
    const rawPsPolicy = preservedDns['proxy-server-nameserver-policy'];
    if (rawPsPolicy && typeof rawPsPolicy === 'object' && !Array.isArray(rawPsPolicy)) {
      const cleanedEntries = Object.entries(rawPsPolicy).flatMap(([selector, servers]) => {
        const rawSelector = selector.trim();
        if (!rawSelector) return [];
        const cleaned = sanitizeDnsServers(servers, false);
        return cleaned.length ? [[rawSelector, cleaned]] : [];
      });
      if (cleanedEntries.length) {
        preservedDns['proxy-server-nameserver-policy'] = Object.fromEntries(cleanedEntries);
      } else {
        delete preservedDns['proxy-server-nameserver-policy'];
      }
    } else {
      delete preservedDns['proxy-server-nameserver-policy'];
    }
  }

  const win11FakeIpRealList = uniqueList([
    // 本地与局域网（使用 +. 匹配多级子域，防止 _smb._tcp.local 等多级 mDNS/Bonjour 被下发 Fake-IP）
    'localhost',
    '+.lan',
    '+.local',
    '+.localhost',
    '+.home.arpa',
    '+.localdomain',
    // Tailscale MagicDNS（配合 use-system-hosts 与 Tailscale hosts 同步，不下发 Fake-IP）
    '+.ts.net',
    'localhost.ptlogin2.qq.com',
    'localhost.sec.qq.com',
    // Windows 11 联网状态检测（防止任务栏出现无网络地球图标）
    '+.msftconnecttest.com',
    '+.msftncsi.com',
    // Windows / Apple / 公共 NTP 授时
    'time.windows.com',
    'time.apple.com',
    'time-ios.apple.com',
    'time.*.com',
    'time.*.gov',
    'time.*.edu.cn',
    'time.*.apple.com',
    'ntp.*.com',
    '+.pool.ntp.org',
    '+.ntp.org.cn',
    // Apple 推送与国区 iCloud（对齐跨端防转圈习惯）
    'captive.apple.com',
    '+.push.apple.com',
    '+.apple-dns.net',
    '+.icloud.com',
    '+.icloud-content.com',
    // Windows 11 游戏 / Xbox / WebRTC STUN / P2P
    'stun.l.google.com',
    'stun1.l.google.com',
    'stun2.l.google.com',
    'stun3.l.google.com',
    'stun4.l.google.com',
    'stun.cloudflare.com',
    '+.stun.*.*',
    '+.stun.*.*.*',
    '+.stun.*.*.*.*',
    'lens.l.google.com',
    'xbox.*.microsoft.com',
    'xnotify.xboxlive.com',
    '+.battlenet.com.cn',
    '+.wotgame.cn',
    '+.wggames.cn',
    '+.wowsgame.cn',
    '+.wtpcontent.com',
    '+.mcdn.bilivideo.cn',
    '+.market.xiaomi.com',
  ]);
  const toRealIpRule = (pattern) => {
    if (pattern.startsWith('+.') && pattern.includes('*')) {
      const body = pattern.slice(2).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '[^.]+');
      return `DOMAIN-REGEX,(?:^|\\.)${body}$,real-ip`;
    }
    if (pattern.includes('*')) return `DOMAIN-WILDCARD,${pattern},real-ip`;
    if (pattern.startsWith('+.')) return `DOMAIN-SUFFIX,${pattern.slice(2)},real-ip`;
    return `DOMAIN,${pattern},real-ip`;
  };
  const tokenizeDomainPattern = (pattern) => {
    const normalized = pattern.trim().toLowerCase().replace(/(?<!\+)\.$/, '');
    if (!normalized || normalized === '.') return null;
    if (normalized === '+' || normalized === '+.' || normalized === '**') return [{ k: 'MULTI' }];
    let prefix = [];
    let body = normalized;
    if (normalized.startsWith('+.')) {
      prefix = [{ k: 'MULTI' }];
      body = normalized.slice(2);
    } else if (normalized.startsWith('.')) {
      prefix = [{ k: 'MULTI' }, { k: 'SINGLE' }];
      body = normalized.slice(1);
    }
    const rawLabels = body.split('.');
    if (rawLabels.some((label) => !label)) return null;
    const labels = rawLabels.map((label) => {
      if (label === '*') return { k: 'SINGLE' };
      if (label === '**') return { k: 'MULTI' };
      if (label.includes('*') || label.includes('?')) return { k: 'GLOB', v: label };
      return { k: 'LIT', v: label };
    });
    return [...prefix, ...labels];
  };
  const globMatchesLiteral = (glob, literal) => {
    const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`).test(literal);
  };
  const labelsOverlap = (a, b) => {
    if (a.k === 'SINGLE' || b.k === 'SINGLE') return true;
    if (a.k === 'LIT' && b.k === 'LIT') return a.v === b.v;
    if (a.k === 'GLOB' && b.k === 'LIT') return globMatchesLiteral(a.v, b.v);
    if (a.k === 'LIT' && b.k === 'GLOB') return globMatchesLiteral(b.v, a.v);
    return true;
  };
  const labelSubsumes = (parent, child) => {
    if (parent.k === 'SINGLE') return true;
    if (child.k === 'SINGLE') return false;
    if (parent.k === 'LIT' && child.k === 'LIT') return parent.v === child.v;
    if (parent.k === 'GLOB' && child.k === 'LIT') return globMatchesLiteral(parent.v, child.v);
    return parent.k === 'GLOB' && child.k === 'GLOB' && parent.v === child.v;
  };
  const tokensOverlap = (a, b) => {
    const memo = new Map();
    const dp = (i, j) => {
      const key = `${i},${j}`;
      if (memo.has(key)) return memo.get(key);
      let res = false;
      if (i === a.length && j === b.length) {
        res = true;
      } else if (i < a.length && a[i].k === 'MULTI') {
        res = dp(i + 1, j) || (j < b.length && dp(i, j + 1));
      } else if (j < b.length && b[j].k === 'MULTI') {
        res = dp(i, j + 1) || (i < a.length && dp(i + 1, j));
      } else if (i < a.length && j < b.length && labelsOverlap(a[i], b[j])) {
        res = dp(i + 1, j + 1);
      }
      memo.set(key, res);
      return res;
    };
    return dp(0, 0);
  };
  const tokensSubsumes = (parent, child) => {
    const memo = new Map();
    const dp = (i, j) => {
      const key = `${i},${j}`;
      if (memo.has(key)) return memo.get(key);
      let res = false;
      if (i === parent.length && j === child.length) {
        res = true;
      } else if (i < parent.length && parent[i].k === 'MULTI') {
        res = dp(i + 1, j) || (j < child.length && dp(i, j + 1));
      } else if (j < child.length && child[j].k === 'MULTI') {
        res = false;
      } else if (i < parent.length && j < child.length && labelSubsumes(parent[i], child[j])) {
        res = dp(i + 1, j + 1);
      }
      memo.set(key, res);
      return res;
    };
    return dp(0, 0);
  };
  const rawFilterMode = typeof originalDns['fake-ip-filter-mode'] === 'string'
    ? originalDns['fake-ip-filter-mode'].trim().toLowerCase()
    : 'blacklist';
  const originalFilterMode = rawFilterMode === 'rule' || rawFilterMode === 'whitelist' ? rawFilterMode : 'blacklist';
  const originalFilter = Array.isArray(originalDns['fake-ip-filter']) ? originalDns['fake-ip-filter'] : [];
  // 显式 whitelist 即使过滤后为空也必须维持 whitelist（全 real-ip），避免二次覆写翻转为 blacklist
  const effectiveFilterMode =
    originalFilterMode === 'whitelist' || (originalFilterMode === 'rule' && originalFilter.length > 0)
      ? originalFilterMode
      : 'blacklist';
  let mergedFakeIpFilter;
  if (effectiveFilterMode === 'rule') {
    mergedFakeIpFilter = uniqueList([
      ...win11FakeIpRealList.map(toRealIpRule),
      ...originalFilter,
    ]);
  } else if (effectiveFilterMode === 'whitelist') {
    // whitelist 模式下未列出的域名默认 real-ip；剔除与 Win11 保护列表冲突的精确项、父/子域及通配符
    const protectedPatterns = win11FakeIpRealList.map((pattern) => ({
      hasStar: pattern.includes('*'),
      tokens: tokenizeDomainPattern(pattern),
    }));
    mergedFakeIpFilter = uniqueList(
      originalFilter
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim())
        .filter((trimmed) => {
          if (!trimmed) return false;
          if (/^(?:rule-set|geosite):/i.test(trimmed)) return true;
          const candidate = tokenizeDomainPattern(trimmed);
          if (!candidate) return false;
          return !protectedPatterns.some(({ hasStar, tokens }) =>
            hasStar
              ? tokensSubsumes(tokens, candidate) || tokensSubsumes(candidate, tokens)
              : tokensOverlap(candidate, tokens)
          );
        })
    );
  } else {
    mergedFakeIpFilter = uniqueList([
      ...originalFilter,
      ...win11FakeIpRealList,
    ]);
  }

  config.dns = {
    ...preservedDns,
    ...(wildcardListen ? { listen: `127.0.0.1:${wildcardListen[1]}` } : {}),
    enable: true,
    ipv6: OPTIONS.enableIPv6,
    'prefer-h3': false,
    'use-hosts': true,
    'use-system-hosts': true,
    'respect-rules': true,
    'cache-algorithm': 'arc',
    'enhanced-mode': 'fake-ip',
    'fake-ip-range': '198.18.0.1/16',
    'fake-ip-range6': 'fdfe:dcba:9876::1/64', // 修复 Win11 TUN + IPv6 场景超时 (#1993)
    'fake-ip-filter-mode': effectiveFilterMode,
    'fake-ip-filter': mergedFakeIpFilter,
    'default-nameserver': ['223.5.5.5', '119.29.29.29'],
    'proxy-server-nameserver': filteredNodeResolvers.length ? filteredNodeResolvers : domesticDoH,
    'direct-nameserver': cleanedDirectDns.length ? cleanedDirectDns : domesticDoH,
    'direct-nameserver-follow-policy': true,
    nameserver: remoteDoH,
    'nameserver-policy': { ...fixedDnsPolicy, ...Object.fromEntries(extraDnsPolicy) },
  };

  // ---------- 4. 域名嗅探（Win11 TUN 模式保证 Telegram / Electron / 浏览器精确命中域名规则） ----------
  config.sniffer = {
    enable: true,
    'force-dns-mapping': true,
    'parse-pure-ip': true,
    'override-destination': true,
    sniff: {
      HTTP: {
        ports: [80, '8080-8880'],
        'override-destination': true,
      },
      TLS: {
        ports: [443, 8443],
      },
      QUIC: {
        ports: [443, 8443],
      },
    },
    'skip-domain': ['Mijia Cloud', '+.push.apple.com'],
  };

  // ---------- 5. 节点提取与双重过滤（结构级 + 名称级） ----------
  const rawProxies = Array.isArray(config.proxies) ? config.proxies : [];
  const proxyProviders = config['proxy-providers'] || {};
  // 内核拒绝空 inline 池，须在生成 use 引用前移除。远程池可在加载后补充节点。
  for (const [name, provider] of Object.entries(proxyProviders)) {
    if (Array.isArray(provider?.payload)) {
      provider.payload = provider.payload.filter((node) => !isFakeProxyObject(node));
      for (const node of provider.payload) normalizeProxy(node);
    }
    if (provider?.type === 'inline' && !provider.payload?.length) delete proxyProviders[name];
  }
  const providerEntries = Object.entries(proxyProviders);
  const hasProviders = providerEntries.length > 0;

  // 所有有效节点（剔除 direct/reject/本地占位节点及公告/时间戳假节点，保留全部倍率）
  const validProxyObjects = rawProxies.filter((p) => !isFakeProxyObject(p));
  const validManualNodes = uniqueList(validProxyObjects.map((p) => p.name));

  // 有 proxy-providers 即纳入远程节点，与 inline proxies 同时使用
  const useProviderFallback = hasProviders;
  const hkRegex = REGION_DEFS[0].regex;
  const rawProxyByName = new Map(
    rawProxies.filter((p) => p && typeof p.name === 'string' && typeof p.type === 'string').map((p) => [p.name, p])
  );
  const originalGroups = new Map(
    (Array.isArray(config['proxy-groups']) ? config['proxy-groups'] : [])
      .filter((g) => typeof g?.name === 'string' && g.name.trim())
      .map((g) => [g.name, g])
  );
  for (const group of originalGroups.values()) {
    // Concord 仅允许节点和内置出站作空池兜底，须在检查前置链和收集引用前清理。
    const fallback = group['empty-fallback'];
    if (fallback && !BUILTIN_PROXIES.has(fallback) && !rawProxyByName.has(fallback)) {
      group['empty-fallback'] = 'REJECT';
    }
    if (Array.isArray(group.use)) {
      group.use = group.use.filter((key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(proxyProviders, key));
      if (!group.use.length) delete group.use;
    }
    if (!hasProviders) delete group['include-all-providers'];
    if (Array.isArray(group.proxies)) {
      group.proxies = group.proxies.filter((name) => BUILTIN_PROXIES.has(name) || rawProxyByName.has(name) || originalGroups.has(name));
    }
  }
  // 全球自动池可用港线，非港手动池可用高倍率线，两种前置检查须分别缓存。
  const autoChains = new Map();
  const nonHkChains = new Map();
  function safeChain(name, automatic, visiting = new Set()) {
    if (!name || name === 'DIRECT') return true;
    // shortcut: 过深的订阅前置链视为未知，需要支持时改用迭代遍历。
    if (visiting.has(name) || visiting.size >= 128) return false;
    const safeChains = automatic ? autoChains : nonHkChains;
    if (safeChains.has(name)) return safeChains.get(name);
    if (automatic ? HIGH_MULTIPLIER_OR_GAME_RE.test(name) : hkRegex.test(name)) return false;
    const node = rawProxyByName.get(name);
    const policy = node || originalGroups.get(name);
    if (!policy || policy.use?.length || policy['include-all'] || policy['include-all-providers'] || policy['include-all-proxies']) return false;
    const members = Array.isArray(policy.proxies) ? policy.proxies.filter((p) => p && p !== 'REJECT' && p !== 'REJECT-DROP') : [];
    if (!node && !members.length) return false;
    if (node && ['reject', 'reject-drop'].includes(node.type.toLowerCase())) return false;
    visiting.add(name);
    const fallback = policy['empty-fallback'];
    if (fallback && fallback !== 'REJECT' && fallback !== 'REJECT-DROP') members.push(fallback);
    if (policy['dialer-proxy']) members.push(policy['dialer-proxy']);
    const safe = members.every((member) => safeChain(member, automatic, visiting));
    visiting.delete(name);
    safeChains.set(name, safe);
    return safe;
  }
  // 自动测速可用节点（再剔除 >3x 高倍率与游戏/校园节点）
  const validAutoNodes = validManualNodes.filter((name) => safeChain(name, true));
  const unsafeProviderNodes = new Set();
  const manualProviderNodes = new Set();
  const inspectableProviders = [];
  const inlineProviders = [];
  const inlineProviderNames = [];
  for (const [name, provider] of providerEntries) {
    // ponytail: QuickJS cannot inspect downloaded nodes. Verify a provider snapshot before enabling it for locked groups.
    if (provider?.type !== 'inline' || !provider.payload?.length) continue;
    inlineProviders.push(name);
    if (provider.override?.['override-expr'] || provider.override?.['proxy-name']) continue;
    const override = provider.override || {};
    for (const node of provider.payload) {
      const displayName = `${override['additional-prefix'] || ''}${node.name}${override['additional-suffix'] || ''}`;
      const dialers = [override['dialer-proxy'], provider['dialer-proxy'], node['dialer-proxy']];
      if (!HIGH_MULTIPLIER_OR_GAME_RE.test(displayName) &&
          (HIGH_MULTIPLIER_OR_GAME_RE.test(node.name) || !dialers.every((dialer) => safeChain(dialer, true)))) {
        manualProviderNodes.add(displayName);
      }
      if (hkRegex.test(node.name) || !dialers.every((dialer) => safeChain(dialer, false))) {
        unsafeProviderNodes.add(displayName);
      } else if (!provider.filter && !provider['exclude-filter'] && !provider['exclude-type']) {
        inlineProviderNames.push(displayName);
      }
    }
    inspectableProviders.push(name);
  }
  const providerNameFilter = (names) => [...names].map((name) => name.replace(/[.*+?^${}()|[\]\\`]/g, (char) => char === '`' ? '\\x60' : `\\${char}`));
  const unsafeProviderFilter = providerNameFilter(unsafeProviderNodes);
  const manualProviderFilter = providerNameFilter(manualProviderNodes);
  function providerOptions(filter, automatic, excludeHk = false) {
    if (!hasProviders) return null;
    const globalManual = !filter && !automatic;
    const use = excludeHk ? inspectableProviders : inlineProviders;
    if (!globalManual && !use.length) return null;
    const excludes = [automatic ? RE2_HIGH_MULT_EXCLUDE : RE2_INFO_EXCLUDE];
    if (automatic && manualProviderFilter.length) excludes.push('^(?:' + manualProviderFilter.join('|') + ')$');
    if (excludeHk) {
      excludes.push(`(?i)${hkRegex.source}`);
      if (unsafeProviderFilter.length) excludes.push(`^(?:${unsafeProviderFilter.join('|')})$`);
    }
    return {
      ...(globalManual ? { 'include-all-providers': true } : { use }),
      'empty-fallback': 'REJECT',
      'exclude-type': 'direct|reject|reject-drop|rejectdrop|pass|pass-rule|compatible|dns|rematch',
      ...(filter ? { filter } : {}),
      'exclude-filter': excludes.join('`'),
    };
  }

  const regionManualMap = {};
  const regionAutoMap = {};
  const regionGroups = [];

  for (const region of REGION_DEFS) {
    const inRegion = (name) => region.regex.test(name) && (region.key === 'HK' || !hkRegex.test(name));
    const eligible = (name) => inRegion(name) && (region.key === 'HK' || safeChain(name, false));
    const manualNodes = validManualNodes.filter(eligible);
    const autoNodes = validAutoNodes.filter(eligible);

    regionManualMap[region.key] = manualNodes;
    regionAutoMap[region.key] = autoNodes;

    if (useProviderFallback) {
      regionGroups.push(
        makeSelectGroup(region.manualName, manualNodes,
          providerOptions(`(?i)${region.regex.source}`, false, region.key !== 'HK'))
      );
      regionGroups.push(
        makeUrlTestGroup(region.autoName, autoNodes,
          providerOptions(`(?i)${region.regex.source}`, true, region.key !== 'HK'))
      );
    } else {
      // 空地区组统一安全降级为 REJECT（绝不降级为 DIRECT，避免锁区组意外直连）
      regionGroups.push(makeSelectGroup(region.manualName, manualNodes, null, 'REJECT'));
      regionGroups.push(makeUrlTestGroup(region.autoName, autoNodes, null, 'REJECT'));
    }
  }

  // 非香港自动节点（供「故障转移」使用：<=3x、按美/日/台/新/韩优先）
  const nonHkAutoPriorityOrder = ['US', 'JP', 'TW', 'SG', 'KR'];
  const nonHkAutoNodes = uniqueList(
    nonHkAutoPriorityOrder.flatMap((k) => regionAutoMap[k] || [])
  );

  // 地区策略组名称集合（用于组装服务策略组）
  const regionByKey = Object.fromEntries(REGION_DEFS.map((r) => [r.key, r]));
  const allAutoGroupNames = REGION_DEFS.map((r) => r.autoName);
  const regionPairs = (keys) => keys.flatMap((key) => [regionByKey[key].autoName, regionByKey[key].manualName]);
  const allRegionPairs = regionPairs(REGION_DEFS.map((r) => r.key));
  const availableInline = inlineProviderNames.filter((name) => !hkRegex.test(name) && !INFO_EXCLUDE_RE.test(name) && !unsafeProviderNodes.has(name));

  // 动态构建锁区非香港候选列表：非空地区组排在前面，避免默认选中空地区组，末尾统一保留 REJECT 断网兜底
  function buildLockedCandidates(keyOrder, fallback = '故障转移') {
    const available = (key, automatic) => {
      const local = automatic ? regionAutoMap : regionManualMap;
      return local[key].length || availableInline.some((name) => regionByKey[key].regex.test(name) &&
        (!automatic || (!manualProviderNodes.has(name) && !HIGH_MULTIPLIER_OR_GAME_RE.test(name))));
    };
    const ready = [];
    const manualOnly = [];
    const empty = [];
    for (const key of keyOrder) {
      if (available(key, true)) ready.push(key);
      else if (available(key, false)) manualOnly.push(key);
      else empty.push(key);
    }

    // select 默认取首项。自动池为空时走指定兜底组，池空则 REJECT，保留手动入口。
    // 低倍率池为空时，由用户选手动组，以免自动使用高倍率线路。
    const pairs = regionPairs(ready.length ? [...ready, ...manualOnly, ...empty] : keyOrder);
    if (!ready.length && fallback !== pairs[0]) {
      return [fallback, '全球手动节点', ...pairs, 'REJECT'];
    }
    return [...pairs, '全球手动节点', 'REJECT'];
  }

  const nonHkAiCandidates = buildLockedCandidates(['JP', 'US', 'SG', 'TW', 'KR']);
  const nonHkUsFirstCandidates = buildLockedCandidates(['US', 'JP', 'SG', 'TW', 'KR']);
  const javdbCandidates = buildLockedCandidates(['US', 'SG', 'TW', 'KR'], '美国自动策略');

  // 标准代理候选列表
  const standardProxyCandidates = [
    '默认代理',
    '故障转移',
    ...regionPairs(['HK', 'JP', 'US', 'SG', 'TW', 'KR']),
    '全球自动策略',
    '全球手动节点',
    'DIRECT',
  ];

  // ---------- 6. 构建完整策略组（对齐跨端 40 组习惯 + 全套彩色图标） ----------
  const proxyGroups = [
    // 顶层核心组
    makeSelectGroup('默认代理', [
      '自动选择',
      '故障转移',
      ...allRegionPairs,
      '全球自动策略',
      '全球手动节点',
      'DIRECT',
    ]),
    makeSelectGroup('自动选择', ['全球自动策略', ...allAutoGroupNames]),
    useProviderFallback
      ? makeFallbackGroup('故障转移', nonHkAutoNodes, providerOptions(
          nonHkAutoPriorityOrder.map((key) => `(?i)${REGION_DEFS.find((region) => region.key === key).regex.source}`).join('`'),
          true, true))
      : makeFallbackGroup('故障转移', nonHkAutoNodes),

    // AI 与锁区组（可核查地区优先，保留 REJECT 兜底）。
    makeSelectGroup('Gemini', nonHkAiCandidates),
    makeSelectGroup('ChatGPT', nonHkAiCandidates),
    makeSelectGroup('人工智能', nonHkAiCandidates),
    makeSelectGroup('验证与语音', nonHkAiCandidates),
    makeSelectGroup('Tiktok', nonHkUsFirstCandidates),
    makeSelectGroup('Talkatone', nonHkUsFirstCandidates),

    // 核心海外服务组
    makeSelectGroup('Google', standardProxyCandidates),
    makeSelectGroup('YouTube', standardProxyCandidates),
    makeSelectGroup('电报消息', standardProxyCandidates),
    makeSelectGroup('GitHub', standardProxyCandidates),
    makeSelectGroup('Twitter', standardProxyCandidates),
    makeSelectGroup('Instagram', standardProxyCandidates),
    makeSelectGroup('Whatsapp', standardProxyCandidates),
    makeSelectGroup('Facebook', standardProxyCandidates),
    makeSelectGroup('流媒体', standardProxyCandidates),
    makeSelectGroup('Speedtest', standardProxyCandidates),
    makeSelectGroup('国外网站', standardProxyCandidates),
    makeSelectGroup('JavDB', javdbCandidates),

    // 微软 / 苹果 / 直连 / 广告 / 兜底
    makeSelectGroup('微软服务', ['DIRECT', '默认代理', ...allRegionPairs, '全球手动节点']),
    makeSelectGroup('苹果服务', ['DIRECT', '默认代理', ...allRegionPairs, '全球手动节点']),
    makeSelectGroup('国内直连', ['DIRECT', '默认代理']),
    makeSelectGroup('广告拦截', ['REJECT', 'DIRECT']),
    makeSelectGroup('漏网之鱼', [
      '默认代理',
      '自动选择',
      ...allRegionPairs,
      '故障转移',
      '全球手动节点',
      'DIRECT',
    ]),

    // 全球节点池（手动全倍率 / 自动 <=3x）
    useProviderFallback
      ? makeSelectGroup('全球手动节点', validManualNodes, providerOptions(null, false))
      : makeSelectGroup('全球手动节点', validManualNodes, null, 'REJECT'),
    useProviderFallback
      ? makeUrlTestGroup('全球自动策略', validAutoNodes, providerOptions(null, true))
      : makeUrlTestGroup('全球自动策略', validAutoNodes, null, 'REJECT'),

    // 六大地区手动组 + 自动测速组
    ...regionGroups,
  ];

  const keepNames = preserveReferencedGroups(config, proxyGroups, validManualNodes, originalGroups, rawProxyByName);

  // 从 config.proxies 中移除假节点；但仍被保留的订阅前置组 / dialer-proxy 引用的节点一律保留，避免悬空引用
  if (Array.isArray(config.proxies)) {
    config.proxies = rawProxies.filter(
      (p) =>
        p &&
        typeof p === 'object' &&
        typeof p.name === 'string' &&
        typeof p.type === 'string' &&
        keepNames.has(p.name)
    );
  }
  config['proxy-groups'] = proxyGroups;

  // ---------- 7. 远程规则集（blackmatrix7 Clash Classical YAML；被拆分的大规则集必须用完整 *_Classical.yaml） ----------
  // 保留 TUN 与 DNS 仍引用的订阅规则集。其余旧规则集随 rules 替换。
  const originalRuleProviders =
    config['rule-providers'] && typeof config['rule-providers'] === 'object' && !Array.isArray(config['rule-providers'])
      ? config['rule-providers']
      : {};
  config['rule-providers'] = {
    AdvertisingLite: buildRuleProvider('AdvertisingLite/AdvertisingLite_Classical.yaml'),
    Gemini: buildRuleProvider('Gemini/Gemini.yaml'),
    OpenAI: buildRuleProvider('OpenAI/OpenAI.yaml'),
    Claude: buildRuleProvider('Claude/Claude.yaml'),
    Copilot: buildRuleProvider('Copilot/Copilot.yaml'),
    TikTok: buildRuleProvider('TikTok/TikTok.yaml'),
    YouTube: buildRuleProvider('YouTube/YouTube.yaml'),
    Google: buildRuleProvider('Google/Google.yaml'),
    Telegram: buildRuleProvider('Telegram/Telegram.yaml'),
    GitHub: buildRuleProvider('GitHub/GitHub.yaml'),
    Twitter: buildRuleProvider('Twitter/Twitter.yaml'),
    Instagram: buildRuleProvider('Instagram/Instagram.yaml'),
    Whatsapp: buildRuleProvider('Whatsapp/Whatsapp.yaml'),
    Facebook: buildRuleProvider('Facebook/Facebook.yaml'),
    GlobalMedia: buildRuleProvider('GlobalMedia/GlobalMedia_Classical.yaml'),
    OneDrive: buildRuleProvider('OneDrive/OneDrive.yaml'),
    Microsoft: buildRuleProvider('Microsoft/Microsoft.yaml'),
    iCloud: buildRuleProvider('iCloud/iCloud.yaml'),
    Apple: buildRuleProvider('Apple/Apple_Classical.yaml'),
    Speedtest: buildRuleProvider('Speedtest/Speedtest.yaml'),
    Proxy: buildRuleProvider('Proxy/Proxy_Classical.yaml'),
    ChinaMax: buildRuleProvider('ChinaMax/ChinaMax_Classical.yaml'),
  };
  const retainedProviders = new Map();
  const hasOwn = (map, name) => Object.prototype.hasOwnProperty.call(map, name);
  function keepProvider(name) {
    if (typeof name !== 'string' || !name) return null;
    if (retainedProviders.has(name)) return retainedProviders.get(name);
    const previous = hasOwn(originalRuleProviders, name) ? originalRuleProviders[name] : null;
    const replacement = hasOwn(config['rule-providers'], name) ? config['rule-providers'][name] : null;
    if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return replacement ? name : null;
    if (replacement && Object.keys(replacement).length === Object.keys(previous).length &&
        Object.keys(replacement).every((key) => replacement[key] === previous[key])) return name;

    let target = name;
    if (replacement) {
      do { target = `订阅_${target}`; }
      while (hasOwn(config['rule-providers'], target) || hasOwn(originalRuleProviders, target));
    }
    // 原生规则集的下载策略可能已随订阅分流被覆盖。
    const { proxy, ...provider } = previous;
    Object.defineProperty(config['rule-providers'], target, { value: provider, enumerable: true, writable: true, configurable: true });
    retainedProviders.set(name, target);
    return target;
  }
  for (const key of ['route-address-set', 'route-exclude-address-set']) {
    if (!Array.isArray(config.tun[key])) continue;
    config.tun[key] = uniqueList(config.tun[key].map(keepProvider));
    if (!config.tun[key].length) delete config.tun[key];
  }
  for (const key of ['nameserver-policy', 'proxy-server-nameserver-policy']) {
    if (!config.dns[key] || typeof config.dns[key] !== 'object' || Array.isArray(config.dns[key])) {
      delete config.dns[key];
      continue;
    }
    const entries = Object.entries(config.dns[key]).flatMap(([selector, servers]) => {
      const rsMatch = /^rule-set:/i.exec(selector);
      if (!rsMatch) return [[selector, servers]];
      const names = uniqueList(selector.slice(rsMatch[0].length).split(',').map((name) => keepProvider(name.trim())));
      return names.length ? [[`${rsMatch[0]}${names.join(',')}`, servers]] : [];
    });
    if (entries.length || key === 'nameserver-policy') {
      config.dns[key] = Object.fromEntries(entries);
    } else {
      delete config.dns[key];
    }
  }
  if (!Object.keys(config.dns['nameserver-policy']).some((k) => k.toLowerCase() === 'rule-set:chinamax')) {
    config.dns['nameserver-policy']['rule-set:ChinaMax'] = domesticDoH;
  }
  config.dns['fake-ip-filter'] = config.dns['fake-ip-filter'].flatMap((item) => {
    if (typeof item !== 'string') return [];
    const trimmed = item.trim();
    if (!trimmed) return [];
    const rsPrefix = /^rule-set:/i.exec(trimmed);
    if (rsPrefix) {
      const names = uniqueList(
        trimmed.slice(rsPrefix[0].length).split(',').map((name) => keepProvider(name.trim()))
      );
      return names.length ? [`${rsPrefix[0]}${names.join(',')}`] : [];
    }
    const ruleMatch = /^(RULE-SET,)([^,]+)(.*)$/i.exec(trimmed);
    if (ruleMatch) {
      const retained = keepProvider(ruleMatch[2].trim());
      return retained ? [`${ruleMatch[1]}${retained}${ruleMatch[3]}`] : [];
    }
    return [trimmed];
  });

  // ---------- 8. 分流规则（严格保持跨端优先级顺序；所有 Classical RULE-SET 统一加 no-resolve 杜绝 Fake-IP 抢先解析） ----------
  const rules = [
    // === 1. 本机 / 局域网 / NTP 授时 / Windows 11 联网检测 / 核心 DoH 路由 ===
    'DST-PORT,123,DIRECT',
    'DOMAIN,time.windows.com,DIRECT',
    'DOMAIN,time.apple.com,DIRECT',
    'DOMAIN,time-ios.apple.com,DIRECT',
    'DOMAIN-SUFFIX,msftconnecttest.com,DIRECT',
    'DOMAIN-SUFFIX,msftncsi.com,DIRECT',
    'DOMAIN,captive.apple.com,DIRECT',
    'DOMAIN,doh.pub,DIRECT',
    'DOMAIN,dns.alidns.com,DIRECT',
    'DOMAIN,cloudflare-dns.com,默认代理',
    'DOMAIN,dns.google,默认代理',
    'IP-CIDR,127.0.0.0/8,DIRECT,no-resolve',
    'IP-CIDR,10.0.0.0/8,DIRECT,no-resolve',
    'IP-CIDR,172.16.0.0/12,DIRECT,no-resolve',
    'IP-CIDR,192.168.0.0/16,DIRECT,no-resolve',
    'IP-CIDR,100.64.0.0/10,DIRECT,no-resolve',
    'IP-CIDR,169.254.0.0/16,DIRECT,no-resolve',
    'IP-CIDR6,::1/128,DIRECT,no-resolve',
    'IP-CIDR6,fc00::/7,DIRECT,no-resolve',
    'IP-CIDR6,fe80::/10,DIRECT,no-resolve',

    // === 2. QUIC / HTTP3 代理侧拦截（防止 Win11 Chrome/Edge 走 YouTube UDP 443 断流） ===
    ...(OPTIONS.blockProxyQuic
      ? [
          'AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,googlevideo.com)),REJECT',
          'AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,youtube.com)),REJECT',
          'AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,youtu.be)),REJECT',
          'AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,google.com)),REJECT',
        ]
      : []),

    // === 3. 广告前置放行（必须排在 AdvertisingLite 之前） ===
    'DOMAIN,static.doubleclick.net,Gemini',
    'DOMAIN,ilce.alicdn.com,DIRECT',
    'DOMAIN,hatch.metaaivm.com,人工智能',

    // === 4. 字节 / 抖音 与 TikTok 精准分离（必须排在 AdvertisingLite / TikTok 之前） ===
    'DOMAIN-SUFFIX,ibyteimg.com,Tiktok',
    'DOMAIN,log.snssdk.com,广告拦截',
    'DOMAIN,mon.snssdk.com,广告拦截',
    'DOMAIN,ad.zijieapi.com,广告拦截',
    'DOMAIN-SUFFIX,sourcecdn.bytegecko.com,DIRECT',
    'DOMAIN-REGEX,^[a-z0-9-]+-sourcecdn\\.bytegecko\\.com$,DIRECT',
    'DOMAIN-SUFFIX,keyhub.zijieapi.com,DIRECT',
    'DOMAIN,i.snssdk.com,DIRECT',
    'DOMAIN,abtest-ch.snssdk.com,DIRECT',
    'DOMAIN-SUFFIX,snssdk.com,DIRECT',
    'DOMAIN-SUFFIX,byteimg.com,DIRECT',
    'DOMAIN-SUFFIX,douyin.com,DIRECT',
    'DOMAIN-SUFFIX,douyinpic.com,DIRECT',
    'DOMAIN-SUFFIX,douyinstatic.com,DIRECT',
    'DOMAIN-SUFFIX,douyinvod.com,DIRECT',
    'DOMAIN-SUFFIX,douyincdn.com,DIRECT',
    'DOMAIN-SUFFIX,amemv.com,DIRECT',
    'DOMAIN-SUFFIX,bdurl.net,DIRECT',
    'DOMAIN-SUFFIX,ixigua.com,DIRECT',

    // === 5. 防泄漏检测与交易所豁免（先于 AdvertisingLite、Gemini 与 ChinaMax） ===
    'DOMAIN-SUFFIX,javdb.com,JavDB',
    'DOMAIN-SUFFIX,jdbstatic.com,JavDB',
    'DOMAIN-SUFFIX,gemini.com,漏网之鱼',
    'DOMAIN-SUFFIX,browserleaks.com,漏网之鱼',
    'DOMAIN,whoami.akamai.net,漏网之鱼',
    'DOMAIN,whatismyip.akamai.com,漏网之鱼',

    // === 6. 遥测拦截与去广告 ===
    'DOMAIN,metrics.icloud.com,广告拦截',
    'RULE-SET,AdvertisingLite,广告拦截,no-resolve',

    // 验证与语音（Cloudflare Turnstile / WorkOS / LiveKit / hCaptcha）
    'DOMAIN,challenges.cloudflare.com,验证与语音',
    'DOMAIN,cdn.workos.com,验证与语音',
    'DOMAIN,images.workoscdn.com,验证与语音',
    'DOMAIN,turn.livekit.cloud,验证与语音',
    'DOMAIN-SUFFIX,livekit.cloud,验证与语音',
    'DOMAIN-SUFFIX,hcaptcha.com,验证与语音',

    // === 7. AI 锁区服务（必须排在 Google / 微软服务 / GitHub 之前） ===
    // Gemini（与常规 Google 解耦）
    'DOMAIN-SUFFIX,aistudio.google.com,Gemini',
    'DOMAIN-SUFFIX,notebooklm.google.com,Gemini',
    'DOMAIN-SUFFIX,generativelanguage.googleapis.com,Gemini',
    'DOMAIN-SUFFIX,clients6.google.com,Gemini',
    'DOMAIN-SUFFIX,gemini.google.com,Gemini',
    'DOMAIN-SUFFIX,labs.google,Gemini',
    'DOMAIN-SUFFIX,flow.google,Gemini',
    'DOMAIN-SUFFIX,jules.google,Gemini',
    'DOMAIN-SUFFIX,opal.google,Gemini',
    'DOMAIN-SUFFIX,deepmind.com,Gemini',
    'DOMAIN-SUFFIX,deepmind.google,Gemini',
    'RULE-SET,Gemini,Gemini,no-resolve',

    // ChatGPT（Codex、Magpie 和浏览器共用 OpenAI 域名规则）
    'DOMAIN,openaicomproductionae4b.blob.core.windows.net,ChatGPT',
    'DOMAIN-SUFFIX,chatgpt.com,ChatGPT',
    'DOMAIN-SUFFIX,openai.com,ChatGPT',
    'DOMAIN-SUFFIX,oaistatic.com,ChatGPT',
    'DOMAIN-SUFFIX,oaiusercontent.com,ChatGPT',
    'RULE-SET,OpenAI,ChatGPT,no-resolve',

    // 人工智能（Claude / Copilot / Grok / Meta AI / Perplexity / Cursor）
    'DOMAIN,copilot.microsoft.com,人工智能',
    'DOMAIN,copilot-proxy.githubusercontent.com,人工智能',
    'DOMAIN-SUFFIX,claude.ai,人工智能',
    'DOMAIN-SUFFIX,claude.com,人工智能',
    'DOMAIN-SUFFIX,anthropic.com,人工智能',
    'DOMAIN-SUFFIX,ai.meta.com,人工智能',
    'DOMAIN-SUFFIX,grok.com,人工智能',
    'DOMAIN-SUFFIX,x.ai,人工智能',
    'DOMAIN-SUFFIX,perplexity.ai,人工智能',
    'DOMAIN-SUFFIX,cursor.sh,人工智能',
    'DOMAIN-SUFFIX,cursor.com,人工智能',
    'RULE-SET,Claude,人工智能,no-resolve',
    'RULE-SET,Copilot,人工智能,no-resolve',

    // === 8. TikTok & Talkatone 锁区 ===
    'RULE-SET,TikTok,Tiktok,no-resolve',
    'DOMAIN,ip-api.com,Talkatone',
    'DOMAIN-SUFFIX,tktn.at,Talkatone',
    'DOMAIN-SUFFIX,talkatone.com,Talkatone',
    'IP-CIDR,50.117.27.0/24,Talkatone,no-resolve',
    'IP-CIDR,205.164.56.0/24,Talkatone,no-resolve',
    'IP-CIDR,69.46.75.0/24,Talkatone,no-resolve',

    // === 9. YouTube & Google（YouTube 排在 Google 之前） ===
    'DOMAIN-SUFFIX,yt.be,YouTube',
    'DOMAIN-SUFFIX,yt3.googleusercontent.com,YouTube',
    'DOMAIN-SUFFIX,googlevideo.com,YouTube',
    'RULE-SET,YouTube,YouTube,no-resolve',
    'DOMAIN-SUFFIX,googleusercontent.com,Google',
    'DOMAIN-SUFFIX,gstatic.com,Google',
    'DOMAIN-SUFFIX,googleapis.com,Google',
    'DOMAIN-SUFFIX,withgoogle.com,Google',
    'RULE-SET,Google,Google,no-resolve',

    // === 10. Telegram（含桌面端 tdesktop 与 MTProto IPv4/IPv6 网段） ===
    'DOMAIN-SUFFIX,tdesktop.com,电报消息',
    'DOMAIN-SUFFIX,t.me,电报消息',
    'DOMAIN-SUFFIX,telegram.org,电报消息',
    'IP-CIDR,91.108.4.0/22,电报消息,no-resolve',
    'IP-CIDR,91.108.8.0/22,电报消息,no-resolve',
    'IP-CIDR,91.108.12.0/22,电报消息,no-resolve',
    'IP-CIDR,91.108.16.0/22,电报消息,no-resolve',
    'IP-CIDR,91.108.20.0/22,电报消息,no-resolve',
    'IP-CIDR,91.108.56.0/22,电报消息,no-resolve',
    'IP-CIDR,149.154.160.0/20,电报消息,no-resolve',
    'IP-CIDR,185.76.151.0/24,电报消息,no-resolve',
    'IP-CIDR6,2001:b28:f23d::/48,电报消息,no-resolve',
    'IP-CIDR6,2001:b28:f23f::/48,电报消息,no-resolve',
    'IP-CIDR6,2001:67c:4e8::/48,电报消息,no-resolve',
    'RULE-SET,Telegram,电报消息,no-resolve',

    // === 11. GitHub / 社交媒体（Instagram、Whatsapp 排在 Facebook 之前） ===
    'DOMAIN-SUFFIX,githubusercontent.com,GitHub',
    'RULE-SET,GitHub,GitHub,no-resolve',
    'RULE-SET,Twitter,Twitter,no-resolve',
    'RULE-SET,Instagram,Instagram,no-resolve',
    'RULE-SET,Whatsapp,Whatsapp,no-resolve',
    'DOMAIN-SUFFIX,m.me,Facebook',
    'RULE-SET,Facebook,Facebook,no-resolve',

    // === 12. 测速 / 微软 / 苹果（国区 iCloud 固定 DIRECT） ===
    'DOMAIN-SUFFIX,fast.com,Speedtest',
    'RULE-SET,Speedtest,Speedtest,no-resolve',
    'DOMAIN-SUFFIX,microsoftpersonalcontent.com,微软服务',
    'RULE-SET,OneDrive,微软服务,no-resolve',
    'RULE-SET,Microsoft,微软服务,no-resolve',
    'RULE-SET,iCloud,DIRECT,no-resolve',
    'DOMAIN-SUFFIX,apple.com.edgekey.net,苹果服务',
    'IP-CIDR,17.0.0.0/8,苹果服务,no-resolve',
    'RULE-SET,Apple,苹果服务,no-resolve',

    // === 13. 全球流媒体 / 国外常见站点 / 国内直连 & 最终兜底 ===
    // 抖音直播与其他视频服务共用 CDN，仅为抖音客户端优先直连。
    'AND,((PROCESS-NAME,douyin.exe),(OR,((DOMAIN-SUFFIX,v.smtcdns.net),(DOMAIN-SUFFIX,v.smtcdns.com)))),DIRECT',
    'RULE-SET,GlobalMedia,流媒体,no-resolve',
    'RULE-SET,Proxy,国外网站,no-resolve',
    'RULE-SET,ChinaMax,国内直连,no-resolve',
    'GEOIP,CN,国内直连,no-resolve',
    'MATCH,漏网之鱼',
  ];

  config.rules = uniqueList(rules);

  return config;
}
