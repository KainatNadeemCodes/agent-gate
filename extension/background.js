import {
  DEFAULT_HOST_POLICY,
  evaluateDelegation,
  fetchAgentBundle,
  normalizePinScope,
} from './runtime.js';

const PIN_KEY = 'agentgate_ext_tofu_pins_v1';
const TAB_CACHE_PREFIX = 'agentgate_tab_';
const AUTO_CHECK_ORIGINS = ['https://*/*'];

class ChromeStorageTofuStore {
  async _readAll() {
    const res = await chrome.storage.local.get(PIN_KEY);
    const raw = res[PIN_KEY] || {};
    let changed = false;
    const migrated = {};
    for (const [k, rec] of Object.entries(raw)) {
      const norm = normalizePinScope(rec?.origin || k);
      if (norm !== k || rec?.origin !== norm) changed = true;
      migrated[norm] = { ...rec, origin: norm };
    }
    if (changed) {
      await this._writeAll(migrated);
    }
    return migrated;
  }
  async _writeAll(all) {
    await chrome.storage.local.set({ [PIN_KEY]: all });
  }
  async get(origin) {
    const all = await this._readAll();
    const key = normalizePinScope(origin);
    return all[key] ?? all[origin] ?? null;
  }
  async set(record) {
    const all = await this._readAll();
    const key = normalizePinScope(record.origin);
    all[key] = { ...record, origin: key };
    await this._writeAll(all);
  }
  async delete(origin) {
    const all = await this._readAll();
    const key = normalizePinScope(origin);
    delete all[key];
    delete all[origin];
    await this._writeAll(all);
  }
  async list() {
    const all = await this._readAll();
    return Object.values(all);
  }
  async clear() {
    await this._writeAll({});
  }
}

const tofuStore = new ChromeStorageTofuStore();

async function writeTabCache(tabId, value) {
  const storage = chrome.storage.session || chrome.storage.local;
  await storage.set({ [`${TAB_CACHE_PREFIX}${tabId}`]: value });
}

async function removeTabCache(tabId) {
  const storage = chrome.storage.session || chrome.storage.local;
  await storage.remove(`${TAB_CACHE_PREFIX}${tabId}`);
}

async function setBadge(tabId, verdict) {
  if (!verdict) {
    await chrome.action.setBadgeText({ tabId, text: '' });
    return;
  }
  if (verdict === 'ALLOW') {
    await chrome.action.setBadgeText({ tabId, text: 'OK' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#059669' });
  } else if (verdict === 'REQUIRE_HUMAN_APPROVAL') {
    await chrome.action.setBadgeText({ tabId, text: '!' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#D97706' });
  } else {
    await chrome.action.setBadgeText({ tabId, text: 'BLK' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#E11D48' });
  }
}

export async function scanTab(tabId, url) {
  if (
    !url ||
    (!url.startsWith('https://') &&
      !url.startsWith('http://localhost') &&
      !url.startsWith('http://127.0.0.1'))
  ) {
    await setBadge(tabId, null);
    return { status: 'UNSUPPORTED_ORIGIN', origin: url || '' };
  }

  const parsedUrl = new URL(url);
  const origin = parsedUrl.origin;

  try {
    const bundle = await fetchAgentBundle(url);
    const pinScope = bundle.pinScope || origin;
    const decision = await evaluateDelegation(
      DEFAULT_HOST_POLICY,
      bundle.manifest,
      {
        origin: pinScope,
        taskDescription: `Browser visit audit for ${pinScope}`,
        wellKnownKeyJwk: bundle.wellKnownKeyJwk ?? null,
        networkGraph: bundle.networkGraph ?? null,
      },
      { tofuStore, autoPinTofu: true }
    );

    await setBadge(tabId, decision.verdict);
    const result = {
      status: 'FOUND',
      origin: pinScope,
      manifestUrl: bundle.manifestUrl,
      decision,
      manifest: bundle.manifest,
      scannedAt: new Date().toISOString(),
    };
    await writeTabCache(tabId, result);
    return result;
  } catch {
    await setBadge(tabId, null);
    const result = {
      status: 'NO_MANIFEST',
      origin,
      scannedAt: new Date().toISOString(),
    };
    await writeTabCache(tabId, result);
    return result;
  }
}

async function hasAutoCheckPermission() {
  try {
    return await chrome.permissions.contains({ origins: AUTO_CHECK_ORIGINS });
  } catch {
    return false;
  }
}

// Only auto-scan tabs in the background if the user explicitly opted in
// via the popup's "Auto-check every site I visit" toggle.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab.url) return;
  void hasAutoCheckPermission().then((granted) => {
    if (granted) {
      void scanTab(tabId, tab.url);
    }
  });
});

// Clean up per-tab scan cache when a tab closes.
chrome.tabs.onRemoved.addListener((tabId) => {
  void removeTabCache(tabId);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'AGENTGATE_RESCAN' && message.tabId && message.url) {
    scanTab(message.tabId, message.url)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ status: 'ERROR', error: String(err) }));
    return true;
  }
  if (message?.type === 'AGENTGATE_CLEAR_PINS') {
    tofuStore
      .clear()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  return false;
});
