const API_URL = "http://localhost:5000";

// Ad and tracker domains to block (these stay hardcoded, but could be moved to API too)
const adDomains = [
  "doubleclick.net", "googlesyndication.com", "googleadservices.com",
  "adservice.google.com", "adnxs.com", "adsrvr.org", "criteo.com",
  "scorecardresearch.com", "2mdn.net", "admob.com", "ads.twitter.com",
  "ads.linkedin.com", "amazon-adsystem.com", "taboola.com", "outbrain.com",
  "revcontent.com", "mgid.com", "adroll.com", "adsymptotic.com",
  "advertising.com", "casalemedia.com", "exelator.com", "rubiconproject.com",
  "pubmatic.com", "openx.net", "contextweb.com", "adform.net",
  "adsrvr.org", "demdex.net", "bluekai.com", "krxd.net", "moatads.com"
];

let ruleIdCounter = 1;
let blockedKeywords = [];
let blockedAdultDomains = [];

// Fetch blocked sites from API
async function fetchBlockedSites() {
  try {
    const res = await fetch(`${API_URL}/api/blocked-sites`);
    if (!res.ok) {
      console.warn("Safe Browser: Failed to fetch blocked sites from API");
      return;
    }
    const sites = await res.json();
    blockedKeywords = sites.filter((s) => s.type === "keyword").map((s) => s.value);
    blockedAdultDomains = sites.filter((s) => s.type === "domain").map((s) => s.value);
    console.log("Safe Browser: Loaded", blockedKeywords.length, "keywords and", blockedAdultDomains.length, "domains from API");
  } catch (err) {
    console.warn("Safe Browser: Error fetching blocked sites:", err);
  }
}

function getAdultKeywordRules() {
  return blockedKeywords.map((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return {
      id: ruleIdCounter++,
      priority: 1,
      action: { type: "block" },
      condition: {
        regexFilter: ".*" + escaped + ".*",
        resourceTypes: ["main_frame", "sub_frame"]
      }
    };
  });
}

function getAdultDomainRules() {
  return blockedAdultDomains.flatMap((domain) => [
    {
      id: ruleIdCounter++,
      priority: 1,
      action: { type: "block" },
      condition: {
        urlFilter: `*://*.${domain}/*`,
        resourceTypes: ["main_frame", "sub_frame"]
      }
    },
    {
      id: ruleIdCounter++,
      priority: 1,
      action: { type: "block" },
      condition: {
        urlFilter: `*://${domain}/*`,
        resourceTypes: ["main_frame", "sub_frame"]
      }
    }
  ]);
}

function getAdBlockRules() {
  return adDomains.map((domain) => ({
    id: ruleIdCounter++,
    priority: 2,
    action: { type: "block" },
    condition: {
      urlFilter: `*://*.${domain}/*`,
      resourceTypes: ["script", "image", "xmlhttprequest", "sub_frame", "main_frame"]
    }
  }));
}

async function registerBlockRules() {
  // Fetch latest blocked sites from API
  await fetchBlockedSites();
  
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existing.map((r) => r.id);
  ruleIdCounter = 1;
  const rules = [
    ...getAdultKeywordRules(),
    ...getAdultDomainRules(),
    ...getAdBlockRules()
  ];
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: removeIds,
    addRules: rules
  });
  console.log("Safe Browser: registered", rules.length, "block rules");
}

// Register rules on install and startup
chrome.runtime.onInstalled.addListener(() => {
  registerBlockRules();
});

chrome.runtime.onStartup.addListener(() => {
  registerBlockRules();
});

// Also refresh rules periodically (every 5 minutes) to pick up changes
setInterval(() => {
  registerBlockRules();
}, 5 * 60 * 1000);

// Log blocked attempts to API (for stats)
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const url = details.url.toLowerCase();
    const isAdult = blockedKeywords.some((k) => url.includes(k)) ||
      blockedAdultDomains.some((d) => url.includes(d));
    if (isAdult) {
      fetch(`${API_URL}/blocked`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      }).catch(() => {});
    }
  },
  { urls: ["<all_urls>"] }
);
