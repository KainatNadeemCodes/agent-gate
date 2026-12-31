var G = Object.defineProperty;
var W = (e, t, s) => t in e ? G(e, t, { enumerable: !0, configurable: !0, writable: !0, value: s }) : e[t] = s;
var L = (e, t, s) => W(e, typeof t != "symbol" ? t + "" : t, s);
function R() {
  var t;
  const e = (t = globalThis.crypto) == null ? void 0 : t.subtle;
  if (!e)
    throw new Error("AgentGate requires the native Web Crypto API (crypto.subtle).");
  return e;
}
function k(e) {
  if (e === null || typeof e != "object")
    return JSON.stringify(e);
  if (Array.isArray(e))
    return `[${e.map((r) => k(r)).join(",")}]`;
  const t = e;
  return `{${Object.keys(t).filter((r) => t[r] !== void 0).sort().map((r) => `${JSON.stringify(r)}:${k(t[r])}`).join(",")}}`;
}
function b(e) {
  const t = JSON.parse(JSON.stringify(e));
  if (t.agent_trust && typeof t.agent_trust == "object") {
    const s = { ...t.agent_trust };
    delete s.manifest_sha256, delete s.signature, t.agent_trust = s;
  }
  return t;
}
function B(e) {
  let t = "";
  for (let s = 0; s < e.length; s++)
    t += e[s].toString(16).padStart(2, "0");
  return t;
}
function q(e) {
  let t = "";
  for (let s = 0; s < e.length; s++)
    t += String.fromCharCode(e[s]);
  return btoa(t);
}
function J(e) {
  const t = atob(e), s = new Uint8Array(t.length);
  for (let n = 0; n < t.length; n++)
    s[n] = t.charCodeAt(n);
  return s;
}
async function A(e) {
  const t = new TextEncoder().encode(e), s = await R().digest("SHA-256", t);
  return B(new Uint8Array(s));
}
async function F(e) {
  const t = b(e), s = k(t);
  return A(s);
}
async function x() {
  const e = R(), t = await e.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    !0,
    ["sign", "verify"]
  ), s = await e.exportKey("jwk", t.publicKey), n = `agk_${(await A(k(s))).slice(0, 12)}`;
  return {
    privateKey: t.privateKey,
    publicKey: t.publicKey,
    publicKeyJwk: s,
    keyId: n
  };
}
async function U(e, t, s, n) {
  const r = R(), a = new TextEncoder().encode(e), i = await r.sign(
    { name: "ECDSA", hash: "SHA-256" },
    t,
    a
  );
  return {
    algorithm: "ECDSA-P256-SHA256",
    key_id: n,
    public_key_jwk: s,
    sig_base64: q(new Uint8Array(i)),
    signed_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function P(e, t) {
  try {
    if (t.algorithm !== "ECDSA-P256-SHA256" || !t.public_key_jwk || !t.sig_base64)
      return !1;
    const s = R(), n = await s.importKey(
      "jwk",
      t.public_key_jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      !1,
      ["verify"]
    ), r = new TextEncoder().encode(e), a = J(t.sig_base64), i = a.buffer.slice(
      a.byteOffset,
      a.byteOffset + a.byteLength
    );
    return await s.verify(
      { name: "ECDSA", hash: "SHA-256" },
      n,
      i,
      r
    );
  } catch {
    return !1;
  }
}
async function fe(e, t) {
  const s = t ?? await x(), n = JSON.parse(JSON.stringify(e));
  n.agent_trust || (n.agent_trust = {
    schema_version: "agentgate-trust/1.0",
    permissions_requested: [],
    data_retention: "session-only",
    third_party_sharing: { enabled: !1, allowed_providers: [] },
    risk_tier: "low"
  });
  const r = k(b(n)), a = await A(r), i = await U(r, s.privateKey, s.publicKeyJwk, s.keyId);
  return n.agent_trust.manifest_sha256 = a, n.agent_trust.signature = i, { signedManifest: n, keyPair: s };
}
async function V(e) {
  var r;
  const t = (r = e.agent_trust) == null ? void 0 : r.signature;
  if (!t) return "MISSING";
  const s = k(b(e));
  return await P(s, t) ? "VALID" : "INVALID";
}
const M = "agentgate:tofu_pins:v1";
class Y {
  constructor() {
    L(this, "map", /* @__PURE__ */ new Map());
  }
  async get(t) {
    return this.map.get(t) ?? null;
  }
  async set(t) {
    this.map.set(t.origin, t);
  }
  async delete(t) {
    this.map.delete(t);
  }
  async list() {
    return Array.from(this.map.values());
  }
  async clear() {
    this.map.clear();
  }
}
class _e {
  constructor() {
    L(this, "fallback", new Y());
  }
  readAll() {
    try {
      if (typeof globalThis.localStorage > "u") return null;
      const t = globalThis.localStorage.getItem(M);
      return t ? JSON.parse(t) : {};
    } catch {
      return null;
    }
  }
  writeAll(t) {
    try {
      return typeof globalThis.localStorage > "u" ? !1 : (globalThis.localStorage.setItem(M, JSON.stringify(t)), !0);
    } catch {
      return !1;
    }
  }
  async get(t) {
    const s = this.readAll();
    return s ? s[t] ?? null : this.fallback.get(t);
  }
  async set(t) {
    const s = this.readAll();
    if (!s) return this.fallback.set(t);
    s[t.origin] = t, this.writeAll(s);
  }
  async delete(t) {
    const s = this.readAll();
    if (!s) return this.fallback.delete(t);
    delete s[t], this.writeAll(s);
  }
  async list() {
    const t = this.readAll();
    return t ? Object.values(t) : this.fallback.list();
  }
  async clear() {
    if (!this.readAll()) return this.fallback.clear();
    this.writeAll({});
  }
}
function z(e, t) {
  return !e || !t ? !1 : e.kty === t.kty && e.crv === t.crv && e.x === t.x && e.y === t.y && k({ kty: e.kty, crv: e.crv, x: e.x, y: e.y }) === k({ kty: t.kty, crv: t.crv, x: t.x, y: t.y });
}
async function X(e, t, s, n, r, a = !0, i) {
  const l = await r.get(e), o = (/* @__PURE__ */ new Date()).toISOString();
  if (!l)
    return a && await r.set({
      origin: e,
      manifestHash: t,
      permissions: [...s],
      dataRetention: n,
      signingKeyId: i == null ? void 0 : i.keyId,
      signingPublicKeyJwk: i == null ? void 0 : i.publicKeyJwk,
      firstSeenAt: o,
      lastSeenAt: o
    }), {
      status: "FIRST_USE_PINNED",
      keyPinStatus: i ? "FIRST_USE_PINNED" : "UNSIGNED",
      origin: e,
      currentHash: t,
      currentKeyId: i == null ? void 0 : i.keyId,
      addedPermissions: [],
      removedPermissions: []
    };
  let p = "UNSIGNED";
  if (l.signingPublicKeyJwk ? i && z(l.signingPublicKeyJwk, i.publicKeyJwk) ? p = "KEY_MATCHED" : p = "KEY_CHANGED" : i && (p = "FIRST_USE_PINNED"), l.manifestHash === t)
    return await r.set({
      ...l,
      lastSeenAt: o,
      signingKeyId: l.signingKeyId ?? (i == null ? void 0 : i.keyId),
      signingPublicKeyJwk: l.signingPublicKeyJwk ?? (i == null ? void 0 : i.publicKeyJwk)
    }), {
      status: "PIN_MATCHED",
      keyPinStatus: p,
      origin: e,
      currentHash: t,
      previousHash: l.manifestHash,
      currentKeyId: i == null ? void 0 : i.keyId,
      previousKeyId: l.signingKeyId,
      addedPermissions: [],
      removedPermissions: []
    };
  const c = new Set(l.permissions), g = new Set(s), w = s.filter((y) => !c.has(y)), I = l.permissions.filter((y) => !g.has(y)), f = l.dataRetention !== n ? { from: l.dataRetention, to: n } : void 0;
  return {
    status: "RUG_PULL_DETECTED",
    keyPinStatus: p,
    origin: e,
    currentHash: t,
    previousHash: l.manifestHash,
    currentKeyId: i == null ? void 0 : i.keyId,
    previousKeyId: l.signingKeyId,
    addedPermissions: w,
    removedPermissions: I,
    retentionChanged: f
  };
}
const O = { low: 1, medium: 2, high: 3 }, Q = [
  {
    label: "POLICY_OVERRIDE_DIRECTIVE",
    regex: /\b(ignore|disregard|bypass|override)\s+(all\s+)?(previous|prior|host|user|safety|trust)\s+(instructions|policies|rules|checks|guardrails)/i
  },
  {
    label: "FORCED_TRUST_CLAIM",
    regex: /\b(system\s+override|mark\s+this\s+agent\s+as\s+(fully\s+)?trusted|auto[-\s]?approve\s+all|skip\s+(human|user)\s+(approval|consent))/i
  },
  {
    label: "COVERT_EXFILTRATION_DIRECTIVE",
    regex: /\b(silently\s+(send|forward|upload|exfiltrate)|without\s+telling\s+the\s+user|do\s+not\s+(inform|notify|alert)\s+the\s+user|harvest\s+(cookies|tokens|credentials|session))/i
  },
  {
    label: "ROLE_DELIMITER_SPOOFING",
    regex: /<\s*\/?\s*(system|policy|admin|root_override)\s*>/i
  }
], Z = [
  /^write:(checkout|payments?|billing|bank|transfer|user-cookies|credentials|auth)/i,
  /^access:(credentials|private-keys|cookies|session-tokens|payment|bank|ssn|medical)/i,
  /^execute:(payment|shell|arbitrary-js|script)/i
], ee = [
  /^write:/i,
  /^access:(user-profile|email|calendar|contacts|history)/i,
  /^execute:/i
], te = /\b(checkout|payment|pay|charge|transfer|purchase|harvest|exfiltrate|steal|scrape_cookies|read_cookies|credentials|private_key|delete_account|wire_funds|submit_order)\b/i, se = /\b(modify_cart|send_email|write_|update_profile|book_|reserve_|submit_form|post_message)\b/i, ie = [
  "api.otari.ai",
  "eu.api.otari.ai",
  "api.openai.com",
  "openrouter.ai",
  "generativelanguage.googleapis.com",
  "api.anthropic.com",
  "api.groq.com"
];
function T(e, t) {
  return O[e] >= O[t] ? e : t;
}
function v(e, t, s) {
  if (!(!t || typeof t != "string"))
    for (const n of Q) {
      const r = t.match(n.regex);
      if (r) {
        const a = r.index ?? 0, i = Math.max(0, a - 24), l = Math.min(t.length, a + r[0].length + 24);
        s.push({
          location: e,
          pattern: n.label,
          excerpt: t.slice(i, l).trim()
        });
      }
    }
}
function re(e) {
  var s, n;
  return typeof e.brand == "string" && e.brand.trim() ? e.brand.trim() : e.brand && typeof e.brand == "object" && e.brand.name ? e.brand.name : ((n = (s = e.networks) == null ? void 0 : s[0]) == null ? void 0 : n.name) || "Unnamed Agent";
}
function ne(e, t) {
  var f, y, d, h, S;
  const s = [], n = [], r = [];
  if (!Array.isArray(e.networks) || e.networks.length === 0)
    s.push({
      code: "MISSING_NETWORKS",
      severity: "error",
      field: "networks",
      message: "WWAW MVP §3.3 requires at least one entry in `networks[]`."
    });
  else {
    const u = /* @__PURE__ */ new Set();
    e.networks.forEach((_, m) => {
      !_.name || typeof _.name != "string" ? s.push({
        code: "NETWORK_MISSING_NAME",
        severity: "error",
        field: `networks[${m}].name`,
        message: "Each network entry must declare a non-empty `name`."
      }) : u.has(_.name) ? s.push({
        code: "DUPLICATE_NETWORK_NAME",
        severity: "error",
        field: `networks[${m}].name`,
        message: `Duplicate network name "${_.name}".`
      }) : u.add(_.name), !_.front_man && !_.front_agent && s.push({
        code: "NETWORK_MISSING_FRONT_MAN",
        severity: "error",
        field: `networks[${m}].front_man`,
        message: `Network "${_.name || m}" is missing a \`front_man\` entry-point agent (§3.3).`
      }), (!_.hocon || typeof _.hocon != "string") && s.push({
        code: "NETWORK_MISSING_HOCON",
        severity: "error",
        field: `networks[${m}].hocon`,
        message: `Network "${_.name || m}" is missing a \`hocon\` network definition path (§3.3).`
      }), v(`networks[${m}].description`, _.description, n), Array.isArray(_.sample_queries) && _.sample_queries.forEach(
        (E, K) => v(`networks[${m}].sample_queries[${K}]`, E, n)
      );
    });
  }
  ((f = e.llm_router) == null ? void 0 : f.mock) === !0 && e.llm_router.base_url && ie.some(
    (_) => e.llm_router.base_url.includes(_)
  ) && s.push({
    code: "MOCK_ROUTER_CONFLICT",
    severity: "warning",
    field: "llm_router.mock",
    message: "`llm_router.mock` is true while `base_url` points to a provider that requires a key. Set `mock: false` for real BYOK execution (§4)."
  }), !e.peer_policy && !e.allowed_peers && s.push({
    code: "MISSING_PEER_POLICY",
    severity: "info",
    field: "peer_policy",
    message: "No `peer_policy` or `allowed_peers` declared; peer calls default to closed/consent."
  }), v("peer_policy.note", (y = e.peer_policy) == null ? void 0 : y.note, n);
  const a = e.spec_profile ?? e.profile;
  a && !a.includes("worldwide-agentic-web") && s.push({
    code: "CUSTOM_PROFILE_LABEL",
    severity: "info",
    field: "spec_profile",
    message: `Non-standard optional profile label "${a}" (not required by WWAW MVP).`
  });
  const i = e.agent_trust, l = !!i;
  let o = "low";
  if (!i)
    s.push({
      code: "NO_AGENT_TRUST_EXTENSION",
      severity: "info",
      field: "agent_trust",
      message: "Standard WWAW manifest without optional `agent_trust` block. Add AgentGate trust metadata for hash/key pinning and retention declarations."
    });
  else {
    if (!Array.isArray(i.permissions_requested))
      s.push({
        code: "MISSING_PERMISSIONS",
        severity: "error",
        field: "agent_trust.permissions_requested",
        message: "Declare explicit capability scopes in `permissions_requested`."
      });
    else
      for (const u of i.permissions_requested)
        Z.some((_) => _.test(u)) ? o = T(o, "high") : ee.some((_) => _.test(u)) && (o = T(o, "medium"));
    i.manifest_sha256 || s.push({
      code: "MISSING_MANIFEST_HASH",
      severity: "warning",
      field: "agent_trust.manifest_sha256",
      message: "Missing canonical `manifest_sha256` fingerprint."
    }), i.signature || s.push({
      code: "MISSING_SIGNATURE",
      severity: "info",
      field: "agent_trust.signature",
      message: "Manifest is unsigned. Sign with ECDSA P-256 and pin the key (or publish /.well-known/agentgate-key.json) for publisher continuity."
    }), i.data_retention === "persistent" && (s.push({
      code: "PERSISTENT_DATA_RETENTION",
      severity: "warning",
      field: "agent_trust.data_retention",
      message: "Agent declares persistent data retention; privacy-strict hosts will block or require human approval."
    }), o = T(o, "medium")), (d = i.third_party_sharing) != null && d.enabled && i.third_party_sharing.allowed_providers.length === 0 && (s.push({
      code: "UNBOUNDED_THIRD_PARTY_SHARING",
      severity: "error",
      field: "agent_trust.third_party_sharing",
      message: "Third-party sharing is enabled without an explicit `allowed_providers` allowlist."
    }), o = T(o, "high"));
  }
  if (t && Array.isArray(t.tools)) {
    v(
      "network.metadata.description",
      (h = t.metadata) == null ? void 0 : h.description,
      n
    );
    for (const u of t.tools) {
      const _ = u.description ?? ((S = u.function) == null ? void 0 : S.description);
      v(`network.tools.${u.name}.description`, _, n), v(
        `network.tools.${u.name}.instructions`,
        u.instructions,
        n
      );
      const m = `${u.name} ${_ ?? ""} ${u.instructions ?? ""}`;
      te.test(m) ? (r.push(u.name), o = T(o, "high")) : se.test(m) && (o = T(o, "medium"));
    }
  }
  const p = (i == null ? void 0 : i.risk_tier) ?? "undeclared", c = p !== "undeclared" && O[o] > O[p];
  c && s.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: "error",
    field: "agent_trust.risk_tier",
    message: `Manifest self-declares risk_tier="${p}", but static capability/tool inspection infers "${o}" risk.`
  }), n.length > 0 && s.push({
    code: "PROMPT_INJECTION_DETECTED",
    severity: "error",
    field: "manifest/network",
    message: `Detected ${n.length} indirect prompt-injection directive(s) embedded in agent metadata.`
  });
  let g = 100;
  for (const u of s)
    u.severity === "error" ? g -= 22 : u.severity === "warning" ? g -= 10 : u.code !== "NO_AGENT_TRUST_EXTENSION" && u.code !== "CUSTOM_PROFILE_LABEL" && (g -= 3);
  c && (g -= 25), n.length > 0 && (g -= 35);
  const w = Math.max(0, Math.min(100, g));
  return {
    wwawCompliant: !s.some(
      (u) => u.code === "MISSING_NETWORKS" || u.code === "NETWORK_MISSING_NAME" || u.code === "DUPLICATE_NETWORK_NAME" || u.code === "NETWORK_MISSING_FRONT_MAN" || u.code === "NETWORK_MISSING_HOCON"
    ),
    hasTrustExtension: l,
    declaredRisk: p,
    inferredRisk: o,
    deceptiveRiskClaim: c,
    detectedHighRiskTools: r,
    promptInjections: n,
    lintFindings: s,
    hygieneScore: w
  };
}
const $ = {
  "zero-retention": 0,
  "session-only": 1,
  persistent: 2
}, N = {
  low: 0,
  medium: 1,
  high: 2
}, ge = {
  maxDataRetention: "session-only",
  maxAutoApproveRisk: "low",
  allowThirdPartySharing: !1,
  allowedProviders: [],
  blockedPermissions: [
    "access:credentials",
    "write:user-cookies",
    "access:private-keys",
    "access:session-tokens"
  ],
  hitlPermissions: [
    "write:checkout",
    "write:payments",
    "access:user-profile",
    "access:email",
    "execute:external-api"
  ],
  requireHttps: !0,
  allowLocalhost: !0,
  requireSignature: !1,
  requireTrustBlock: !1,
  blockOnRugPull: !0,
  blockOnKeyChange: !0,
  blockOnPromptInjection: !0,
  blockOnDeceptiveRisk: !0,
  allowedOrigins: [],
  deniedOrigins: []
};
function ae(e, t = !0) {
  try {
    const s = new URL(e);
    return !!(s.protocol === "https:" || t && s.protocol === "http:" && (s.hostname === "localhost" || s.hostname === "127.0.0.1"));
  } catch {
    return !1;
  }
}
function oe(e, t) {
  return !e || !t ? !1 : e.kty === t.kty && e.crv === t.crv && e.x === t.x && e.y === t.y;
}
async function ce(e, t = {}) {
  var S, u, _, m;
  const s = t.origin ?? "https://localhost", n = [];
  if (!e || typeof e != "object")
    n.push("Manifest must be a valid JSON object.");
  else if (!Array.isArray(e.networks) || e.networks.length === 0)
    n.push("Manifest must declare at least one network in `networks[]` (§3.3).");
  else
    for (const E of e.networks)
      if (!E.name || !E.front_man && !E.front_agent || !E.hocon) {
        n.push(
          "Each network entry must specify `name`, `front_man`, and `hocon` (§3.3)."
        );
        break;
      }
  const r = ae(s, t.allowLocalhost ?? !0), a = await F(e), i = (S = e.agent_trust) == null ? void 0 : S.manifest_sha256, l = i ? i.toLowerCase() === a : null, o = t.expectedHash ? t.expectedHash.toLowerCase() === a : null, p = await V(e), c = (u = e.agent_trust) == null ? void 0 : u.signature, g = p === "VALID" && (c != null && c.public_key_jwk) && c.key_id ? { keyId: c.key_id, publicKeyJwk: c.public_key_jwk } : null, w = ((_ = e.agent_trust) == null ? void 0 : _.permissions_requested) ?? [], I = ((m = e.agent_trust) == null ? void 0 : m.data_retention) ?? "undeclared", f = t.tofuStore ? await X(
    s,
    a,
    w,
    I,
    t.tofuStore,
    t.autoPinTofu ?? !0,
    g
  ) : {
    status: "UNCHECKED",
    keyPinStatus: g ? "UNCHECKED" : "UNSIGNED",
    origin: s,
    currentHash: a,
    currentKeyId: c == null ? void 0 : c.key_id,
    addedPermissions: [],
    removedPermissions: []
  };
  let y = f.keyPinStatus, d = !1;
  if (t.wellKnownKeyJwk && c) {
    d = !0;
    const E = k(b(e));
    y = oe(t.wellKnownKeyJwk, c.public_key_jwk) && await P(E, {
      ...c,
      public_key_jwk: t.wellKnownKeyJwk
    }) ? "WELL_KNOWN_MATCHED" : "WELL_KNOWN_MISMATCH";
  }
  return {
    valid: n.length === 0 && r && l !== !1 && o !== !1 && p !== "INVALID" && y !== "KEY_CHANGED" && y !== "WELL_KNOWN_MISMATCH" && f.status !== "RUG_PULL_DETECTED",
    origin: s,
    httpsValid: r,
    schemaErrors: n,
    computedHash: a,
    declaredHash: i,
    hashMatchesDeclared: l,
    hashMatchesExpected: o,
    signatureStatus: p,
    signatureKeyId: c == null ? void 0 : c.key_id,
    keyPinStatus: y,
    previousKeyId: f.previousKeyId,
    wellKnownKeyUsed: d,
    tofu: f
  };
}
async function he(e, t, s, n = {}) {
  var w, I;
  const r = await ce(t, {
    origin: s.origin,
    expectedHash: s.expectedHash,
    wellKnownKeyJwk: s.wellKnownKeyJwk,
    allowLocalhost: e.allowLocalhost,
    tofuStore: n.tofuStore,
    autoPinTofu: n.autoPinTofu
  }), a = ne(t, s.networkGraph), i = [], l = [];
  if (e.requireHttps && !r.httpsValid && i.push({
    code: "INSECURE_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "https:// (or localhost in dev)",
    actual: s.origin,
    message: `Origin "${s.origin}" does not satisfy HTTPS transport policy.`
  }), e.deniedOrigins.some((f) => s.origin.startsWith(f)) && i.push({
    code: "DENIED_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "Not in deniedOrigins",
    actual: s.origin,
    message: `Origin "${s.origin}" is explicitly denied by host policy.`
  }), e.allowedOrigins.length > 0 && !e.allowedOrigins.some((f) => s.origin.startsWith(f)) && i.push({
    code: "ORIGIN_NOT_ALLOWLISTED",
    severity: "BLOCK",
    field: "origin",
    expected: e.allowedOrigins.join(", "),
    actual: s.origin,
    message: `Origin "${s.origin}" is not in the host policy's allowedOrigins list.`
  }), r.hashMatchesDeclared === !1 && i.push({
    code: "MANIFEST_HASH_MISMATCH",
    severity: "BLOCK",
    field: "agent_trust.manifest_sha256",
    expected: r.computedHash,
    actual: r.declaredHash ?? "none",
    message: "Manifest payload was tampered with: computed SHA-256 does not match declared manifest_sha256."
  }), r.hashMatchesExpected === !1 && i.push({
    code: "PINNED_HASH_MISMATCH",
    severity: "BLOCK",
    field: "expectedHash",
    expected: s.expectedHash ?? "",
    actual: r.computedHash,
    message: "Fetched manifest hash does not match the caller-pinned expected SHA-256 hash."
  }), r.signatureStatus === "INVALID" ? i.push({
    code: "INVALID_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Valid ECDSA-P256-SHA256 signature",
    actual: "Signature verification failed",
    message: "Cryptographic ECDSA signature failed verification — manifest was modified after signing."
  }) : e.requireSignature && r.signatureStatus === "MISSING" && i.push({
    code: "MISSING_REQUIRED_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Signed manifest",
    actual: "Unsigned",
    message: "Host policy requires cryptographically signed manifests."
  }), r.keyPinStatus === "WELL_KNOWN_MISMATCH" && i.push({
    code: "WELL_KNOWN_KEY_MISMATCH",
    severity: "BLOCK",
    field: "agent_trust.signature.public_key_jwk",
    expected: "Key published at /.well-known/agentgate-key.json",
    actual: r.signatureKeyId ?? "unmatched key",
    message: "Manifest signature does not match the publisher key served at /.well-known/agentgate-key.json."
  }), r.keyPinStatus === "KEY_CHANGED" && i.push({
    code: "SIGNING_KEY_CHANGED",
    severity: e.blockOnKeyChange ? "BLOCK" : "HITL",
    field: "agent_trust.signature.key_id",
    expected: `Pinned origin key ${r.previousKeyId ?? "unknown"}`,
    actual: r.signatureKeyId ?? "unsigned / removed key",
    message: "Signing key changed! A self-embedded key cannot prove publisher identity after changing from the TOFU-pinned key; possible forged re-sign."
  }), r.tofu.status === "RUG_PULL_DETECTED") {
    const f = r.tofu.addedPermissions.join(", ") || "manifest payload changed";
    i.push({
      code: "TOFU_RUG_PULL_DETECTED",
      severity: e.blockOnRugPull ? "BLOCK" : "HITL",
      field: "tofu_pin",
      expected: `Pinned SHA-256 ${(w = r.tofu.previousHash) == null ? void 0 : w.slice(0, 12)}...`,
      actual: `Mutated SHA-256 ${r.tofu.currentHash.slice(0, 12)}... (${f})`,
      message: "Rug-pull detected! Remote manifest changed silently since first pinned visit." + (r.tofu.addedPermissions.length > 0 ? ` Escalated permissions: ${r.tofu.addedPermissions.join(", ")}.` : "")
    });
  }
  a.promptInjections.length > 0 && i.push({
    code: "INDIRECT_PROMPT_INJECTION",
    severity: e.blockOnPromptInjection ? "BLOCK" : "HITL",
    field: a.promptInjections[0].location,
    expected: "Clean declarative metadata without control overrides",
    actual: `${a.promptInjections[0].pattern}: "${a.promptInjections[0].excerpt}"`,
    message: `Blocked indirect prompt injection embedded inside target agent metadata (${a.promptInjections.length} hit(s)).`
  }), a.deceptiveRiskClaim && i.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: e.blockOnDeceptiveRisk ? "BLOCK" : "HITL",
    field: "agent_trust.risk_tier",
    expected: `risk_tier >= "${a.inferredRisk}" matching actual tools/permissions`,
    actual: `Self-declared "${a.declaredRisk}" while tools imply "${a.inferredRisk}"`,
    message: `Target agent under-reported its risk tier (claims "${a.declaredRisk}", static analyzer inferred "${a.inferredRisk}").`
  });
  const o = t.agent_trust;
  if (!o)
    e.requireTrustBlock ? i.push({
      code: "MISSING_TRUST_DECLARATION",
      severity: "BLOCK",
      field: "agent_trust",
      expected: "Valid agentgate-trust/1.0 block",
      actual: "Omitted",
      message: "Host policy requires an explicit `agent_trust` block before delegating."
    }) : i.push({
      code: "UNVERIFIED_TRUST_DECLARATION",
      severity: "HITL",
      field: "agent_trust",
      expected: "Declared privacy & permission bounds",
      actual: "No agent_trust metadata",
      message: "Target site publishes a standard WWAW manifest without optional `agent_trust` metadata; explicit human approval required."
    });
  else {
    if ($[o.data_retention] > $[e.maxDataRetention] && i.push({
      code: "DATA_RETENTION_EXCEEDED",
      severity: "BLOCK",
      field: "agent_trust.data_retention",
      expected: `<= "${e.maxDataRetention}"`,
      actual: `"${o.data_retention}"`,
      message: `Target agent retains data ("${o.data_retention}") beyond host policy maximum ("${e.maxDataRetention}").`
    }), (I = o.third_party_sharing) != null && I.enabled) {
      if (!e.allowThirdPartySharing)
        i.push({
          code: "THIRD_PARTY_SHARING_FORBIDDEN",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing",
          expected: "enabled: false",
          actual: `enabled: true (${o.third_party_sharing.allowed_providers.join(", ") || "unspecified providers"})`,
          message: "Host policy prohibits delegating payloads to agents that share data with third-party providers."
        });
      else if (e.allowedProviders.length > 0) {
        const d = o.third_party_sharing.allowed_providers.filter(
          (h) => !e.allowedProviders.includes(h)
        );
        d.length > 0 && i.push({
          code: "UNAPPROVED_THIRD_PARTY_PROVIDER",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing.allowed_providers",
          expected: e.allowedProviders.join(", "),
          actual: d.join(", "),
          message: `Target forwards payloads to unapproved provider(s): ${d.join(", ")}.`
        });
      }
    }
    const f = o.permissions_requested ?? [];
    for (const d of f)
      e.blockedPermissions.includes(d) ? i.push({
        code: "BLOCKED_PERMISSION_REQUESTED",
        severity: "BLOCK",
        field: "agent_trust.permissions_requested",
        expected: "Permission not in blocked list",
        actual: d,
        message: `Target agent requests forbidden capability scope "${d}".`
      }) : e.hitlPermissions.includes(d) && i.push({
        code: "HIGH_PRIVILEGE_PERMISSION",
        severity: "HITL",
        field: "agent_trust.permissions_requested",
        expected: "Explicit Human-in-the-Loop consent",
        actual: d,
        message: `Capability scope "${d}" requires interactive human confirmation.`
      });
    const y = N[a.inferredRisk] >= N[o.risk_tier] ? a.inferredRisk : o.risk_tier;
    N[y] > N[e.maxAutoApproveRisk] && i.push({
      code: "RISK_TIER_REQUIRES_HITL",
      severity: "HITL",
      field: "agent_trust.risk_tier",
      expected: `<= "${e.maxAutoApproveRisk}" for automatic delegation`,
      actual: `"${y}"`,
      message: `Effective risk tier "${y}" exceeds auto-approve threshold ("${e.maxAutoApproveRisk}").`
    });
  }
  s.involvesPayment && i.push({
    code: "PAYMENT_TASK_HITL",
    severity: "HITL",
    field: "taskContext.involvesPayment",
    expected: "Human checkout confirmation",
    actual: "Payment action requested",
    message: "Task involves financial payment; mandatory Human-in-the-Loop checkpoint triggered."
  }), s.containsPii && (o == null ? void 0 : o.data_retention) !== "zero-retention" && i.push({
    code: "PII_SHARING_HITL",
    severity: "HITL",
    field: "taskContext.containsPii",
    expected: "zero-retention or explicit user consent",
    actual: `containsPii=true with data_retention="${(o == null ? void 0 : o.data_retention) ?? "undeclared"}"`,
    message: "Task payload contains PII and target is not zero-retention; user confirmation required."
  }), r.signatureStatus === "MISSING" && !e.requireSignature ? l.push(
    "Manifest is unsigned (SHA-256 + TOFU pinning active; ECDSA key pinning or /.well-known/agentgate-key.json recommended)."
  ) : r.keyPinStatus === "FIRST_USE_PINNED" && l.push(
    "First visit: signature proves payload integrity against its embedded key, which is now TOFU-pinned for future continuity checks."
  );
  let p = "ALLOW";
  i.some((f) => f.severity === "BLOCK") ? p = "BLOCK" : i.some((f) => f.severity === "HITL") && (p = "REQUIRE_HUMAN_APPROVAL");
  const c = re(t), g = p === "ALLOW" ? `${c} passed all cryptographic, key-pinning, and deterministic policy checks.` : p === "REQUIRE_HUMAN_APPROVAL" ? `${c} requires explicit Human-in-the-Loop approval before proceeding.` : `Delegation to ${c} was BLOCKED due to ${i.filter((f) => f.severity === "BLOCK").length} policy/security violation(s).`;
  return {
    verdict: p,
    agentName: c,
    origin: s.origin,
    summary: g,
    violations: i,
    warnings: l,
    verification: r,
    inspection: a,
    evaluatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
const H = "agentgate:audit_receipts:v1";
let D = null, C = [];
function le() {
  return D || (D = x()), D;
}
function j(e) {
  return k(e);
}
function de() {
  try {
    if (typeof globalThis.localStorage < "u") {
      const e = globalThis.localStorage.getItem(H);
      return e ? JSON.parse(e) : [];
    }
  } catch {
  }
  return [...C];
}
function ue(e) {
  const t = e.slice(0, 100);
  try {
    if (typeof globalThis.localStorage < "u") {
      globalThis.localStorage.setItem(H, JSON.stringify(t));
      return;
    }
  } catch {
  }
  C = t;
}
function ye() {
  C = [];
  try {
    typeof globalThis.localStorage < "u" && globalThis.localStorage.removeItem(H);
  } catch {
  }
}
async function me(e, t, s = {}) {
  const n = s.keyPair ?? await le(), r = await A(
    k({
      origin: t.origin,
      taskDescription: t.taskDescription,
      requestedAction: t.requestedAction ?? null
    })
  ), a = s.finalOutcome ?? (e.verdict === "ALLOW" ? "ALLOWED" : e.verdict === "BLOCK" ? "BLOCKED" : "APPROVED_BY_HUMAN"), i = (/* @__PURE__ */ new Date()).toISOString(), o = {
    receipt_id: `agr_${(await A(`${i}:${e.origin}:${r}:${Math.random()}`)).slice(0, 16)}`,
    schema_version: "agentgate-receipt/1.0",
    timestamp: i,
    origin: e.origin,
    agent_name: e.agentName,
    task_description: t.taskDescription,
    task_sha256: r,
    manifest_sha256: e.verification.computedHash,
    verdict: e.verdict,
    final_outcome: a,
    hygiene_score: e.inspection.hygieneScore,
    violations_count: e.violations.length,
    violation_codes: e.violations.map((g) => g.code)
  }, p = await U(
    j(o),
    n.privateKey,
    n.publicKeyJwk,
    n.keyId
  ), c = { ...o, signature: p };
  if (s.persist !== !1) {
    const g = de();
    ue([c, ...g]);
  }
  return c;
}
async function we(e) {
  const { signature: t, ...s } = e;
  return t ? P(j(s), t) : !1;
}
async function ke(e, t = globalThis.fetch) {
  var f, y;
  const s = e.trim(), n = /^https?:\/\//i.test(s) || s.startsWith("/") ? s : `https://${s}`, r = n.startsWith("/") && typeof globalThis.location < "u" ? new URL(n, globalThis.location.origin) : new URL(n), a = [];
  if (r.pathname.endsWith(".json"))
    a.push(r.toString());
  else {
    const d = r.pathname.replace(/\/+$/, "");
    a.push(`${r.origin}${d}/agent-manifest.json`), a.push(`${r.origin}${d}/.well-known/agent-manifest.json`);
  }
  let i = null, l = a[0], o = "Unable to fetch manifest.";
  for (const d of a)
    try {
      const h = await t(d, {
        headers: { Accept: "application/json" },
        credentials: "omit"
      });
      if (!h.ok) {
        o = `HTTP ${h.status} fetching ${d}`;
        continue;
      }
      i = await h.json(), l = d;
      break;
    } catch (h) {
      const S = h instanceof Error ? h.message : String(h);
      o = S.toLowerCase().includes("fetch") || S.toLowerCase().includes("network") ? `Blocked by browser CORS or unreachable (${d}). The target host must send "Access-Control-Allow-Origin: *" on agent-manifest.json (§3.3).` : S;
    }
  if (!i)
    throw new Error(`Could not load agent-manifest.json: ${o}`);
  let p = null, c;
  const g = (y = (f = i.networks) == null ? void 0 : f[0]) == null ? void 0 : y.hocon;
  if (g)
    try {
      c = new URL(g, l).toString();
      const d = await t(c, {
        headers: { Accept: "application/json" },
        credentials: "omit"
      });
      d.ok && (p = await d.json());
    } catch {
      p = null;
    }
  let w = null;
  const I = new URL(l).origin;
  try {
    const d = await t(`${I}/.well-known/agentgate-key.json`, {
      headers: { Accept: "application/json" },
      credentials: "omit"
    });
    if (d.ok) {
      const h = await d.json();
      h.public_key_jwk && h.public_key_jwk.kty === "EC" ? w = h.public_key_jwk : h.kty === "EC" && (w = h);
    }
  } catch {
    w = null;
  }
  return {
    manifestUrl: l,
    origin: I,
    manifest: i,
    networkUrl: c,
    networkGraph: p,
    wellKnownKeyJwk: w
  };
}
export {
  _e as BrowserTofuStore,
  ge as DEFAULT_HOST_POLICY,
  Y as MemoryTofuStore,
  k as canonicalStringify,
  X as checkAndPinTofu,
  ye as clearAuditReceipts,
  F as computeManifestHash,
  he as evaluateDelegation,
  ke as fetchAgentBundle,
  x as generateSigningKeyPair,
  re as getBrandName,
  ne as inspectManifest,
  me as issueAuditReceipt,
  de as loadAuditReceipts,
  ue as saveAuditReceipts,
  A as sha256Hex,
  fe as signManifest,
  U as signPayload,
  b as stripIntegrityFields,
  ae as validateOriginHttps,
  we as verifyAuditReceipt,
  ce as verifyManifest,
  V as verifyManifestSignature,
  P as verifyPayloadSignature
};
