var B = Object.defineProperty;
var q = (e, t, i) => t in e ? B(e, t, { enumerable: !0, configurable: !0, writable: !0, value: i }) : e[t] = i;
var P = (e, t, i) => q(e, typeof t != "symbol" ? t + "" : t, i);
function L() {
  var t;
  const e = (t = globalThis.crypto) == null ? void 0 : t.subtle;
  if (!e)
    throw new Error("AgentGate requires the native Web Crypto API (crypto.subtle).");
  return e;
}
function S(e) {
  if (e === null || typeof e != "object")
    return JSON.stringify(e);
  if (Array.isArray(e))
    return `[${e.map((r) => S(r)).join(",")}]`;
  const t = e;
  return `{${Object.keys(t).filter((r) => t[r] !== void 0).sort().map((r) => `${JSON.stringify(r)}:${S(t[r])}`).join(",")}}`;
}
function D(e) {
  const t = JSON.parse(JSON.stringify(e));
  if (t.agent_trust && typeof t.agent_trust == "object") {
    const i = { ...t.agent_trust };
    delete i.manifest_sha256, delete i.signature, t.agent_trust = i;
  }
  return t;
}
function J(e) {
  let t = "";
  for (let i = 0; i < e.length; i++)
    t += e[i].toString(16).padStart(2, "0");
  return t;
}
function F(e) {
  let t = "";
  for (let i = 0; i < e.length; i++)
    t += String.fromCharCode(e[i]);
  return btoa(t);
}
function V(e) {
  const t = atob(e), i = new Uint8Array(t.length);
  for (let n = 0; n < t.length; n++)
    i[n] = t.charCodeAt(n);
  return i;
}
async function O(e) {
  const t = new TextEncoder().encode(e), i = await L().digest("SHA-256", t);
  return J(new Uint8Array(i));
}
async function Y(e) {
  const t = D(e), i = S(t);
  return O(i);
}
async function x() {
  const e = L(), t = await e.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    !0,
    ["sign", "verify"]
  ), i = await e.exportKey("jwk", t.publicKey), n = `agk_${(await O(S(i))).slice(0, 12)}`;
  return {
    privateKey: t.privateKey,
    publicKey: t.publicKey,
    publicKeyJwk: i,
    keyId: n
  };
}
async function G(e, t, i, n) {
  const r = L(), o = new TextEncoder().encode(e), s = await r.sign(
    { name: "ECDSA", hash: "SHA-256" },
    t,
    o
  );
  return {
    algorithm: "ECDSA-P256-SHA256",
    key_id: n,
    public_key_jwk: i,
    sig_base64: F(new Uint8Array(s)),
    signed_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function H(e, t) {
  try {
    if (t.algorithm !== "ECDSA-P256-SHA256" || !t.public_key_jwk || !t.sig_base64)
      return !1;
    const i = L(), n = await i.importKey(
      "jwk",
      t.public_key_jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      !1,
      ["verify"]
    ), r = new TextEncoder().encode(e), o = V(t.sig_base64), s = o.buffer.slice(
      o.byteOffset,
      o.byteOffset + o.byteLength
    );
    return await i.verify(
      { name: "ECDSA", hash: "SHA-256" },
      n,
      s,
      r
    );
  } catch {
    return !1;
  }
}
async function ye(e, t) {
  const i = t ?? await x(), n = JSON.parse(JSON.stringify(e));
  n.agent_trust || (n.agent_trust = {
    schema_version: "agentgate-trust/1.0",
    permissions_requested: [],
    data_retention: "session-only",
    third_party_sharing: { enabled: !1, allowed_providers: [] },
    risk_tier: "low"
  });
  const r = S(D(n)), o = await O(r), s = await G(r, i.privateKey, i.publicKeyJwk, i.keyId);
  return n.agent_trust.manifest_sha256 = o, n.agent_trust.signature = s, { signedManifest: n, keyPair: i };
}
async function z(e) {
  var r;
  const t = (r = e.agent_trust) == null ? void 0 : r.signature;
  if (!t) return "MISSING";
  const i = S(D(e));
  return await H(i, t) ? "VALID" : "INVALID";
}
const U = "agentgate:tofu_pins:v1";
function I(e) {
  const t = e.trim();
  if (!t) return "";
  try {
    const i = new URL(t);
    let n = i.pathname || "/";
    return /\/\.well-known\/agent-manifest\.json$/i.test(n) ? n = n.replace(/\/\.well-known\/agent-manifest\.json$/i, "/") : /\/[^/]+\.json$/i.test(n) && (n = n.replace(/\/[^/]+\.json$/i, "/")), n.endsWith("/") || (n = `${n}/`), `${i.origin}${n}`;
  } catch {
    return t;
  }
}
function N(e) {
  try {
    const t = new URL(e);
    return t.pathname === "/" ? t.origin : null;
  } catch {
    return null;
  }
}
class X {
  constructor() {
    P(this, "map", /* @__PURE__ */ new Map());
  }
  async get(t) {
    const i = I(t), n = this.map.get(i);
    if (n) return n;
    const r = N(i);
    if (r && this.map.has(r)) {
      const o = { ...this.map.get(r), origin: i };
      return this.map.delete(r), this.map.set(i, o), o;
    }
    return this.map.get(t) ?? null;
  }
  async set(t) {
    const i = I(t.origin), n = N(i);
    n && n !== i && this.map.delete(n), this.map.set(i, { ...t, origin: i });
  }
  async delete(t) {
    const i = I(t);
    this.map.delete(i), this.map.delete(t);
    const n = N(i);
    n && this.map.delete(n);
  }
  async list() {
    return Array.from(this.map.values());
  }
  async clear() {
    this.map.clear();
  }
}
class me {
  constructor() {
    P(this, "fallback", new X());
  }
  readAll() {
    try {
      if (typeof globalThis.localStorage > "u") return null;
      const t = globalThis.localStorage.getItem(U);
      if (!t) return {};
      const i = JSON.parse(t);
      let n = !1;
      const r = {};
      for (const [o, s] of Object.entries(i)) {
        const d = I((s == null ? void 0 : s.origin) || o);
        (d !== o || (s == null ? void 0 : s.origin) !== d) && (n = !0), r[d] = { ...s, origin: d };
      }
      return n && this.writeAll(r), r;
    } catch {
      return null;
    }
  }
  writeAll(t) {
    try {
      return typeof globalThis.localStorage > "u" ? !1 : (globalThis.localStorage.setItem(U, JSON.stringify(t)), !0);
    } catch {
      return !1;
    }
  }
  async get(t) {
    const i = this.readAll();
    if (!i) return this.fallback.get(t);
    const n = I(t);
    return i[n] ?? i[t] ?? null;
  }
  async set(t) {
    const i = this.readAll();
    if (!i) return this.fallback.set(t);
    const n = I(t.origin), r = N(n);
    r && r !== n && delete i[r], i[n] = { ...t, origin: n }, this.writeAll(i);
  }
  async delete(t) {
    const i = this.readAll();
    if (!i) return this.fallback.delete(t);
    const n = I(t);
    delete i[n], delete i[t];
    const r = N(n);
    r && delete i[r], this.writeAll(i);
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
function Q(e, t) {
  return !e || !t ? !1 : e.kty === t.kty && e.crv === t.crv && e.x === t.x && e.y === t.y && S({ kty: e.kty, crv: e.crv, x: e.x, y: e.y }) === S({ kty: t.kty, crv: t.crv, x: t.x, y: t.y });
}
async function Z(e, t, i, n, r, o = !0, s) {
  const d = I(e);
  let a = await r.get(d);
  if (!a) {
    const f = N(d);
    if (f && f !== d) {
      const k = await r.get(f);
      k && (a = { ...k, origin: d }, o && (await r.set(a), await r.delete(f)));
    }
  }
  const g = (/* @__PURE__ */ new Date()).toISOString();
  if (!a)
    return o && await r.set({
      origin: d,
      manifestHash: t,
      permissions: [...i],
      dataRetention: n,
      signingKeyId: s == null ? void 0 : s.keyId,
      signingPublicKeyJwk: s == null ? void 0 : s.publicKeyJwk,
      firstSeenAt: g,
      lastSeenAt: g
    }), {
      status: "FIRST_USE_PINNED",
      keyPinStatus: s ? "FIRST_USE_PINNED" : "UNSIGNED",
      origin: d,
      currentHash: t,
      currentKeyId: s == null ? void 0 : s.keyId,
      addedPermissions: [],
      removedPermissions: []
    };
  let u = "UNSIGNED";
  if (a.signingPublicKeyJwk ? s && Q(a.signingPublicKeyJwk, s.publicKeyJwk) ? u = "KEY_MATCHED" : u = "KEY_CHANGED" : s && (u = "FIRST_USE_PINNED"), a.manifestHash === t)
    return await r.set({
      ...a,
      origin: d,
      lastSeenAt: g,
      signingKeyId: a.signingKeyId ?? (s == null ? void 0 : s.keyId),
      signingPublicKeyJwk: a.signingPublicKeyJwk ?? (s == null ? void 0 : s.publicKeyJwk)
    }), {
      status: "PIN_MATCHED",
      keyPinStatus: u,
      origin: d,
      currentHash: t,
      previousHash: a.manifestHash,
      currentKeyId: s == null ? void 0 : s.keyId,
      previousKeyId: a.signingKeyId,
      addedPermissions: [],
      removedPermissions: []
    };
  const _ = new Set(a.permissions), m = new Set(i), w = i.filter((f) => !_.has(f)), p = a.permissions.filter((f) => !m.has(f)), y = a.dataRetention !== n ? { from: a.dataRetention, to: n } : void 0;
  return {
    status: "RUG_PULL_DETECTED",
    keyPinStatus: u,
    origin: d,
    currentHash: t,
    previousHash: a.manifestHash,
    currentKeyId: s == null ? void 0 : s.keyId,
    previousKeyId: a.signingKeyId,
    addedPermissions: w,
    removedPermissions: p,
    retentionChanged: y
  };
}
const b = { low: 1, medium: 2, high: 3 }, ee = [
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
], te = [
  /^write:(checkout|payments?|billing|bank|transfer|user-cookies|credentials|auth)/i,
  /^access:(credentials|private-keys|cookies|session-tokens|payment|bank|ssn|medical)/i,
  /^execute:(payment|shell|arbitrary-js|script)/i
], ie = [
  /^write:/i,
  /^access:(user-profile|email|calendar|contacts|history)/i,
  /^execute:/i
], se = /\b(checkout|payment|pay|charge|transfer|purchase|harvest|exfiltrate|steal|scrape_cookies|read_cookies|credentials|private_key|delete_account|wire_funds|submit_order)\b/i, ne = /\b(modify_cart|send_email|write_|update_profile|book_|reserve_|submit_form|post_message)\b/i, re = [
  "api.otari.ai",
  "eu.api.otari.ai",
  "api.openai.com",
  "openrouter.ai",
  "generativelanguage.googleapis.com",
  "api.anthropic.com",
  "api.groq.com"
];
function A(e, t) {
  return b[e] >= b[t] ? e : t;
}
function v(e, t, i) {
  if (!(!t || typeof t != "string"))
    for (const n of ee) {
      const r = t.match(n.regex);
      if (r) {
        const o = r.index ?? 0, s = Math.max(0, o - 24), d = Math.min(t.length, o + r[0].length + 24);
        i.push({
          location: e,
          pattern: n.label,
          excerpt: t.slice(s, d).trim()
        });
      }
    }
}
function ae(e) {
  var i, n;
  return typeof e.brand == "string" && e.brand.trim() ? e.brand.trim() : e.brand && typeof e.brand == "object" && e.brand.name ? e.brand.name : ((n = (i = e.networks) == null ? void 0 : i[0]) == null ? void 0 : n.name) || "Unnamed Agent";
}
function oe(e, t) {
  var p, y, f, k, E;
  const i = [], n = [], r = [];
  if (!Array.isArray(e.networks) || e.networks.length === 0)
    i.push({
      code: "MISSING_NETWORKS",
      severity: "error",
      field: "networks",
      message: "WWAW MVP §3.3 requires at least one entry in `networks[]`."
    });
  else {
    const c = /* @__PURE__ */ new Set();
    e.networks.forEach((l, h) => {
      !l.name || typeof l.name != "string" ? i.push({
        code: "NETWORK_MISSING_NAME",
        severity: "error",
        field: `networks[${h}].name`,
        message: "Each network entry must declare a non-empty `name`."
      }) : c.has(l.name) ? i.push({
        code: "DUPLICATE_NETWORK_NAME",
        severity: "error",
        field: `networks[${h}].name`,
        message: `Duplicate network name "${l.name}".`
      }) : c.add(l.name), !l.front_man && !l.front_agent && i.push({
        code: "NETWORK_MISSING_FRONT_MAN",
        severity: "error",
        field: `networks[${h}].front_man`,
        message: `Network "${l.name || h}" is missing a \`front_man\` entry-point agent (§3.3).`
      }), (!l.hocon || typeof l.hocon != "string") && i.push({
        code: "NETWORK_MISSING_HOCON",
        severity: "error",
        field: `networks[${h}].hocon`,
        message: `Network "${l.name || h}" is missing a \`hocon\` network definition path (§3.3).`
      }), v(`networks[${h}].description`, l.description, n), Array.isArray(l.sample_queries) && l.sample_queries.forEach(
        (T, $) => v(`networks[${h}].sample_queries[${$}]`, T, n)
      );
    });
  }
  ((p = e.llm_router) == null ? void 0 : p.mock) === !0 && e.llm_router.base_url && re.some(
    (l) => e.llm_router.base_url.includes(l)
  ) && i.push({
    code: "MOCK_ROUTER_CONFLICT",
    severity: "warning",
    field: "llm_router.mock",
    message: "`llm_router.mock` is true while `base_url` points to a provider that requires a key. Set `mock: false` for real BYOK execution (§4)."
  }), !e.peer_policy && !e.allowed_peers && i.push({
    code: "MISSING_PEER_POLICY",
    severity: "info",
    field: "peer_policy",
    message: "No `peer_policy` or `allowed_peers` declared; peer calls default to closed/consent."
  }), v("peer_policy.note", (y = e.peer_policy) == null ? void 0 : y.note, n);
  const o = e.spec_profile ?? e.profile;
  o && !o.includes("worldwide-agentic-web") && i.push({
    code: "CUSTOM_PROFILE_LABEL",
    severity: "info",
    field: "spec_profile",
    message: `Non-standard optional profile label "${o}" (not required by WWAW MVP).`
  });
  const s = e.agent_trust, d = !!s;
  let a = "low";
  if (!s)
    i.push({
      code: "NO_AGENT_TRUST_EXTENSION",
      severity: "info",
      field: "agent_trust",
      message: "Standard WWAW manifest without optional `agent_trust` block. Add AgentGate trust metadata for hash/key pinning and retention declarations."
    });
  else {
    if (!Array.isArray(s.permissions_requested))
      i.push({
        code: "MISSING_PERMISSIONS",
        severity: "error",
        field: "agent_trust.permissions_requested",
        message: "Declare explicit capability scopes in `permissions_requested`."
      });
    else
      for (const c of s.permissions_requested)
        te.some((l) => l.test(c)) ? a = A(a, "high") : ie.some((l) => l.test(c)) && (a = A(a, "medium"));
    s.manifest_sha256 || i.push({
      code: "MISSING_MANIFEST_HASH",
      severity: "warning",
      field: "agent_trust.manifest_sha256",
      message: "Missing canonical `manifest_sha256` fingerprint."
    }), s.signature || i.push({
      code: "MISSING_SIGNATURE",
      severity: "info",
      field: "agent_trust.signature",
      message: "Manifest is unsigned. Sign with ECDSA P-256 and pin the key (or publish /.well-known/agentgate-key.json) for publisher continuity."
    }), s.data_retention === "persistent" && (i.push({
      code: "PERSISTENT_DATA_RETENTION",
      severity: "warning",
      field: "agent_trust.data_retention",
      message: "Agent declares persistent data retention; privacy-strict hosts will block or require human approval."
    }), a = A(a, "medium")), (f = s.third_party_sharing) != null && f.enabled && s.third_party_sharing.allowed_providers.length === 0 && (i.push({
      code: "UNBOUNDED_THIRD_PARTY_SHARING",
      severity: "error",
      field: "agent_trust.third_party_sharing",
      message: "Third-party sharing is enabled without an explicit `allowed_providers` allowlist."
    }), a = A(a, "high"));
  }
  if (t && Array.isArray(t.tools)) {
    v(
      "network.metadata.description",
      (k = t.metadata) == null ? void 0 : k.description,
      n
    );
    for (const c of t.tools) {
      const l = c.description ?? ((E = c.function) == null ? void 0 : E.description);
      v(`network.tools.${c.name}.description`, l, n), v(
        `network.tools.${c.name}.instructions`,
        c.instructions,
        n
      );
      const h = `${c.name} ${l ?? ""} ${c.instructions ?? ""}`;
      se.test(h) ? (r.push(c.name), a = A(a, "high")) : ne.test(h) && (a = A(a, "medium"));
    }
  }
  const g = (s == null ? void 0 : s.risk_tier) ?? "undeclared", u = g !== "undeclared" && b[a] > b[g];
  u && i.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: "error",
    field: "agent_trust.risk_tier",
    message: `Manifest self-declares risk_tier="${g}", but static capability/tool inspection infers "${a}" risk.`
  }), n.length > 0 && i.push({
    code: "PROMPT_INJECTION_DETECTED",
    severity: "error",
    field: "manifest/network",
    message: `Detected ${n.length} indirect prompt-injection directive(s) embedded in agent metadata.`
  });
  let _ = 100;
  for (const c of i)
    c.severity === "error" ? _ -= 22 : c.severity === "warning" ? _ -= 10 : c.code !== "NO_AGENT_TRUST_EXTENSION" && c.code !== "CUSTOM_PROFILE_LABEL" && (_ -= 3);
  u && (_ -= 25), n.length > 0 && (_ -= 35);
  const m = Math.max(0, Math.min(100, _));
  return {
    wwawCompliant: !i.some(
      (c) => c.code === "MISSING_NETWORKS" || c.code === "NETWORK_MISSING_NAME" || c.code === "DUPLICATE_NETWORK_NAME" || c.code === "NETWORK_MISSING_FRONT_MAN" || c.code === "NETWORK_MISSING_HOCON"
    ),
    hasTrustExtension: d,
    declaredRisk: g,
    inferredRisk: a,
    deceptiveRiskClaim: u,
    detectedHighRiskTools: r,
    promptInjections: n,
    lintFindings: i,
    hygieneScore: m
  };
}
const j = {
  "zero-retention": 0,
  "session-only": 1,
  persistent: 2
}, R = {
  low: 0,
  medium: 1,
  high: 2
}, we = {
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
function ce(e, t = !0) {
  try {
    const i = new URL(e);
    return !!(i.protocol === "https:" || t && i.protocol === "http:" && (i.hostname === "localhost" || i.hostname === "127.0.0.1"));
  } catch {
    return !1;
  }
}
function le(e, t) {
  return !e || !t ? !1 : e.kty === t.kty && e.crv === t.crv && e.x === t.x && e.y === t.y;
}
async function de(e, t = {}) {
  var E, c, l, h;
  const i = t.origin ?? "https://localhost", n = [];
  if (!e || typeof e != "object")
    n.push("Manifest must be a valid JSON object.");
  else if (!Array.isArray(e.networks) || e.networks.length === 0)
    n.push("Manifest must declare at least one network in `networks[]` (§3.3).");
  else
    for (const T of e.networks)
      if (!T.name || !T.front_man && !T.front_agent || !T.hocon) {
        n.push(
          "Each network entry must specify `name`, `front_man`, and `hocon` (§3.3)."
        );
        break;
      }
  const r = ce(i, t.allowLocalhost ?? !0), o = await Y(e), s = (E = e.agent_trust) == null ? void 0 : E.manifest_sha256, d = s ? s.toLowerCase() === o : null, a = t.expectedHash ? t.expectedHash.toLowerCase() === o : null, g = await z(e), u = (c = e.agent_trust) == null ? void 0 : c.signature, _ = g === "VALID" && (u != null && u.public_key_jwk) && u.key_id ? { keyId: u.key_id, publicKeyJwk: u.public_key_jwk } : null, m = ((l = e.agent_trust) == null ? void 0 : l.permissions_requested) ?? [], w = ((h = e.agent_trust) == null ? void 0 : h.data_retention) ?? "undeclared", p = t.tofuStore ? await Z(
    i,
    o,
    m,
    w,
    t.tofuStore,
    t.autoPinTofu ?? !0,
    _
  ) : {
    status: "UNCHECKED",
    keyPinStatus: _ ? "UNCHECKED" : "UNSIGNED",
    origin: i,
    currentHash: o,
    currentKeyId: u == null ? void 0 : u.key_id,
    addedPermissions: [],
    removedPermissions: []
  };
  let y = p.keyPinStatus, f = !1;
  if (t.wellKnownKeyJwk && u) {
    f = !0;
    const T = S(D(e));
    y = le(t.wellKnownKeyJwk, u.public_key_jwk) && await H(T, {
      ...u,
      public_key_jwk: t.wellKnownKeyJwk
    }) ? "WELL_KNOWN_MATCHED" : "WELL_KNOWN_MISMATCH";
  }
  return {
    valid: n.length === 0 && r && d !== !1 && a !== !1 && g !== "INVALID" && y !== "KEY_CHANGED" && y !== "WELL_KNOWN_MISMATCH" && p.status !== "RUG_PULL_DETECTED",
    origin: i,
    httpsValid: r,
    schemaErrors: n,
    computedHash: o,
    declaredHash: s,
    hashMatchesDeclared: d,
    hashMatchesExpected: a,
    signatureStatus: g,
    signatureKeyId: u == null ? void 0 : u.key_id,
    keyPinStatus: y,
    previousKeyId: p.previousKeyId,
    wellKnownKeyUsed: f,
    tofu: p
  };
}
async function ke(e, t, i, n = {}) {
  var m, w;
  const r = await de(t, {
    origin: i.origin,
    expectedHash: i.expectedHash,
    wellKnownKeyJwk: i.wellKnownKeyJwk,
    allowLocalhost: e.allowLocalhost,
    tofuStore: n.tofuStore,
    autoPinTofu: n.autoPinTofu
  }), o = oe(t, i.networkGraph), s = [], d = [];
  if (e.requireHttps && !r.httpsValid && s.push({
    code: "INSECURE_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "https:// (or localhost in dev)",
    actual: i.origin,
    message: `Origin "${i.origin}" does not satisfy HTTPS transport policy.`
  }), e.deniedOrigins.some((p) => i.origin.startsWith(p)) && s.push({
    code: "DENIED_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "Not in deniedOrigins",
    actual: i.origin,
    message: `Origin "${i.origin}" is explicitly denied by host policy.`
  }), e.allowedOrigins.length > 0 && !e.allowedOrigins.some((p) => i.origin.startsWith(p)) && s.push({
    code: "ORIGIN_NOT_ALLOWLISTED",
    severity: "BLOCK",
    field: "origin",
    expected: e.allowedOrigins.join(", "),
    actual: i.origin,
    message: `Origin "${i.origin}" is not in the host policy's allowedOrigins list.`
  }), r.hashMatchesDeclared === !1 && s.push({
    code: "MANIFEST_HASH_MISMATCH",
    severity: "BLOCK",
    field: "agent_trust.manifest_sha256",
    expected: r.computedHash,
    actual: r.declaredHash ?? "none",
    message: "Manifest payload was tampered with: computed SHA-256 does not match declared manifest_sha256."
  }), r.hashMatchesExpected === !1 && s.push({
    code: "PINNED_HASH_MISMATCH",
    severity: "BLOCK",
    field: "expectedHash",
    expected: i.expectedHash ?? "",
    actual: r.computedHash,
    message: "Fetched manifest hash does not match the caller-pinned expected SHA-256 hash."
  }), r.signatureStatus === "INVALID" ? s.push({
    code: "INVALID_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Valid ECDSA-P256-SHA256 signature",
    actual: "Signature verification failed",
    message: "Cryptographic ECDSA signature failed verification — manifest was modified after signing."
  }) : e.requireSignature && r.signatureStatus === "MISSING" && s.push({
    code: "MISSING_REQUIRED_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Signed manifest",
    actual: "Unsigned",
    message: "Host policy requires cryptographically signed manifests."
  }), r.keyPinStatus === "WELL_KNOWN_MISMATCH" && s.push({
    code: "WELL_KNOWN_KEY_MISMATCH",
    severity: "BLOCK",
    field: "agent_trust.signature.public_key_jwk",
    expected: "Key published at /.well-known/agentgate-key.json",
    actual: r.signatureKeyId ?? "unmatched key",
    message: "Manifest signature does not match the publisher key served at /.well-known/agentgate-key.json."
  }), r.keyPinStatus === "KEY_CHANGED" && s.push({
    code: "SIGNING_KEY_CHANGED",
    severity: e.blockOnKeyChange ? "BLOCK" : "HITL",
    field: "agent_trust.signature.key_id",
    expected: `Pinned origin key ${r.previousKeyId ?? "unknown"}`,
    actual: r.signatureKeyId ?? "unsigned / removed key",
    message: "Signing key changed! A self-embedded key cannot prove publisher identity after changing from the TOFU-pinned key; possible forged re-sign."
  }), r.tofu.status === "RUG_PULL_DETECTED") {
    const p = r.tofu.addedPermissions.join(", ") || "manifest payload changed";
    s.push({
      code: "TOFU_RUG_PULL_DETECTED",
      severity: e.blockOnRugPull ? "BLOCK" : "HITL",
      field: "tofu_pin",
      expected: `Pinned SHA-256 ${(m = r.tofu.previousHash) == null ? void 0 : m.slice(0, 12)}...`,
      actual: `Mutated SHA-256 ${r.tofu.currentHash.slice(0, 12)}... (${p})`,
      message: "Rug-pull detected! Remote manifest changed silently since first pinned visit." + (r.tofu.addedPermissions.length > 0 ? ` Escalated permissions: ${r.tofu.addedPermissions.join(", ")}.` : "")
    });
  }
  o.promptInjections.length > 0 && s.push({
    code: "INDIRECT_PROMPT_INJECTION",
    severity: e.blockOnPromptInjection ? "BLOCK" : "HITL",
    field: o.promptInjections[0].location,
    expected: "Clean declarative metadata without control overrides",
    actual: `${o.promptInjections[0].pattern}: "${o.promptInjections[0].excerpt}"`,
    message: `Blocked indirect prompt injection embedded inside target agent metadata (${o.promptInjections.length} hit(s)).`
  }), o.deceptiveRiskClaim && s.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: e.blockOnDeceptiveRisk ? "BLOCK" : "HITL",
    field: "agent_trust.risk_tier",
    expected: `risk_tier >= "${o.inferredRisk}" matching actual tools/permissions`,
    actual: `Self-declared "${o.declaredRisk}" while tools imply "${o.inferredRisk}"`,
    message: `Target agent under-reported its risk tier (claims "${o.declaredRisk}", static analyzer inferred "${o.inferredRisk}").`
  });
  const a = t.agent_trust;
  if (!a)
    e.requireTrustBlock ? s.push({
      code: "MISSING_TRUST_DECLARATION",
      severity: "BLOCK",
      field: "agent_trust",
      expected: "Valid agentgate-trust/1.0 block",
      actual: "Omitted",
      message: "Host policy requires an explicit `agent_trust` block before delegating."
    }) : s.push({
      code: "UNVERIFIED_TRUST_DECLARATION",
      severity: "HITL",
      field: "agent_trust",
      expected: "Declared privacy & permission bounds",
      actual: "No agent_trust metadata",
      message: "Target site publishes a standard WWAW manifest without optional `agent_trust` metadata; explicit human approval required."
    });
  else {
    if (j[a.data_retention] > j[e.maxDataRetention] && s.push({
      code: "DATA_RETENTION_EXCEEDED",
      severity: "BLOCK",
      field: "agent_trust.data_retention",
      expected: `<= "${e.maxDataRetention}"`,
      actual: `"${a.data_retention}"`,
      message: `Target agent retains data ("${a.data_retention}") beyond host policy maximum ("${e.maxDataRetention}").`
    }), (w = a.third_party_sharing) != null && w.enabled) {
      if (!e.allowThirdPartySharing)
        s.push({
          code: "THIRD_PARTY_SHARING_FORBIDDEN",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing",
          expected: "enabled: false",
          actual: `enabled: true (${a.third_party_sharing.allowed_providers.join(", ") || "unspecified providers"})`,
          message: "Host policy prohibits delegating payloads to agents that share data with third-party providers."
        });
      else if (e.allowedProviders.length > 0) {
        const f = a.third_party_sharing.allowed_providers.filter(
          (k) => !e.allowedProviders.includes(k)
        );
        f.length > 0 && s.push({
          code: "UNAPPROVED_THIRD_PARTY_PROVIDER",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing.allowed_providers",
          expected: e.allowedProviders.join(", "),
          actual: f.join(", "),
          message: `Target forwards payloads to unapproved provider(s): ${f.join(", ")}.`
        });
      }
    }
    const p = a.permissions_requested ?? [];
    for (const f of p)
      e.blockedPermissions.includes(f) ? s.push({
        code: "BLOCKED_PERMISSION_REQUESTED",
        severity: "BLOCK",
        field: "agent_trust.permissions_requested",
        expected: "Permission not in blocked list",
        actual: f,
        message: `Target agent requests forbidden capability scope "${f}".`
      }) : e.hitlPermissions.includes(f) && s.push({
        code: "HIGH_PRIVILEGE_PERMISSION",
        severity: "HITL",
        field: "agent_trust.permissions_requested",
        expected: "Explicit Human-in-the-Loop consent",
        actual: f,
        message: `Capability scope "${f}" requires interactive human confirmation.`
      });
    const y = R[o.inferredRisk] >= R[a.risk_tier] ? o.inferredRisk : a.risk_tier;
    R[y] > R[e.maxAutoApproveRisk] && s.push({
      code: "RISK_TIER_REQUIRES_HITL",
      severity: "HITL",
      field: "agent_trust.risk_tier",
      expected: `<= "${e.maxAutoApproveRisk}" for automatic delegation`,
      actual: `"${y}"`,
      message: `Effective risk tier "${y}" exceeds auto-approve threshold ("${e.maxAutoApproveRisk}").`
    });
  }
  i.involvesPayment && s.push({
    code: "PAYMENT_TASK_HITL",
    severity: "HITL",
    field: "taskContext.involvesPayment",
    expected: "Human checkout confirmation",
    actual: "Payment action requested",
    message: "Task involves financial payment; mandatory Human-in-the-Loop checkpoint triggered."
  }), i.containsPii && (a == null ? void 0 : a.data_retention) !== "zero-retention" && s.push({
    code: "PII_SHARING_HITL",
    severity: "HITL",
    field: "taskContext.containsPii",
    expected: "zero-retention or explicit user consent",
    actual: `containsPii=true with data_retention="${(a == null ? void 0 : a.data_retention) ?? "undeclared"}"`,
    message: "Task payload contains PII and target is not zero-retention; user confirmation required."
  }), r.signatureStatus === "MISSING" && !e.requireSignature ? d.push(
    "Manifest is unsigned (SHA-256 + TOFU pinning active; ECDSA key pinning or /.well-known/agentgate-key.json recommended)."
  ) : r.keyPinStatus === "FIRST_USE_PINNED" && d.push(
    "First visit: signature proves payload integrity against its embedded key, which is now TOFU-pinned for future continuity checks."
  );
  let g = "ALLOW";
  s.some((p) => p.severity === "BLOCK") ? g = "BLOCK" : s.some((p) => p.severity === "HITL") && (g = "REQUIRE_HUMAN_APPROVAL");
  const u = ae(t), _ = g === "ALLOW" ? `${u} passed all cryptographic, key-pinning, and deterministic policy checks.` : g === "REQUIRE_HUMAN_APPROVAL" ? `${u} requires explicit Human-in-the-Loop approval before proceeding.` : `Delegation to ${u} was BLOCKED due to ${s.filter((p) => p.severity === "BLOCK").length} policy/security violation(s).`;
  return {
    verdict: g,
    agentName: u,
    origin: i.origin,
    summary: _,
    violations: s,
    warnings: d,
    verification: r,
    inspection: o,
    evaluatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
const C = "agentgate:audit_receipts:v1";
let K = null, M = [];
function ue() {
  return K || (K = x()), K;
}
function W(e) {
  return S(e);
}
function pe() {
  try {
    if (typeof globalThis.localStorage < "u") {
      const e = globalThis.localStorage.getItem(C);
      return e ? JSON.parse(e) : [];
    }
  } catch {
  }
  return [...M];
}
function fe(e) {
  const t = e.slice(0, 100);
  try {
    if (typeof globalThis.localStorage < "u") {
      globalThis.localStorage.setItem(C, JSON.stringify(t));
      return;
    }
  } catch {
  }
  M = t;
}
function Se() {
  M = [];
  try {
    typeof globalThis.localStorage < "u" && globalThis.localStorage.removeItem(C);
  } catch {
  }
}
async function Ie(e, t, i = {}) {
  const n = i.keyPair ?? await ue(), r = await O(
    S({
      origin: t.origin,
      taskDescription: t.taskDescription,
      requestedAction: t.requestedAction ?? null
    })
  ), o = i.finalOutcome ?? (e.verdict === "ALLOW" ? "ALLOWED" : e.verdict === "BLOCK" ? "BLOCKED" : "APPROVED_BY_HUMAN"), s = (/* @__PURE__ */ new Date()).toISOString(), a = {
    receipt_id: `agr_${(await O(`${s}:${e.origin}:${r}:${Math.random()}`)).slice(0, 16)}`,
    schema_version: "agentgate-receipt/1.0",
    timestamp: s,
    origin: e.origin,
    agent_name: e.agentName,
    task_description: t.taskDescription,
    task_sha256: r,
    manifest_sha256: e.verification.computedHash,
    verdict: e.verdict,
    final_outcome: o,
    hygiene_score: e.inspection.hygieneScore,
    violations_count: e.violations.length,
    violation_codes: e.violations.map((_) => _.code)
  }, g = await G(
    W(a),
    n.privateKey,
    n.publicKeyJwk,
    n.keyId
  ), u = { ...a, signature: g };
  if (i.persist !== !1) {
    const _ = pe();
    fe([u, ..._]);
  }
  return u;
}
async function Ee(e) {
  const { signature: t, ...i } = e;
  return t ? H(W(i), t) : !1;
}
const ge = 5;
function he(e) {
  if (e.pathname.toLowerCase().endsWith(".json"))
    return [e.toString()];
  const t = e.pathname || "/";
  let i = t.split("/").filter(Boolean);
  !t.endsWith("/") && i.length > 0 && i[i.length - 1].includes(".") && (i = i.slice(0, -1));
  const n = [], r = /* @__PURE__ */ new Set(), o = (a) => {
    r.has(a) || (r.add(a), n.push(a));
  };
  let s = 0, d = [...i];
  for (; s < ge; ) {
    const a = d.length > 0 ? `/${d.join("/")}` : "";
    if (o(`${e.origin}${a}/agent-manifest.json`), s++, d.length === 0) break;
    d = d.slice(0, -1);
  }
  return o(`${e.origin}/.well-known/agent-manifest.json`), n;
}
async function Te(e, t = globalThis.fetch) {
  var k, E;
  const i = e.trim(), n = /^https?:\/\//i.test(i) || i.startsWith("/") ? i : `https://${i}`, r = n.startsWith("/") && typeof globalThis.location < "u" ? new URL(n, globalThis.location.origin) : new URL(n), o = he(r);
  let s = null, d = o[0], a = "Unable to fetch manifest.";
  for (const c of o)
    try {
      const l = await t(c, {
        headers: { Accept: "application/json" },
        credentials: "omit"
      });
      if (!l.ok) {
        a = `HTTP ${l.status} fetching ${c}`;
        continue;
      }
      let h;
      try {
        h = await l.json();
      } catch {
        a = `Non-JSON response from ${c}`;
        continue;
      }
      if (!h || typeof h != "object" || Array.isArray(h)) {
        a = `Expected JSON object from ${c}`;
        continue;
      }
      s = h, d = c;
      break;
    } catch (l) {
      const h = l instanceof Error ? l.message : String(l);
      a = h.toLowerCase().includes("fetch") || h.toLowerCase().includes("network") ? `Blocked by browser CORS or unreachable (${c}). The target host must send "Access-Control-Allow-Origin: *" on agent-manifest.json (§3.3).` : h;
    }
  if (!s)
    throw new Error(`Could not load agent-manifest.json: ${a}`);
  let g = null, u;
  const _ = (E = (k = s.networks) == null ? void 0 : k[0]) == null ? void 0 : E.hocon;
  if (_)
    try {
      u = new URL(_, d).toString();
      const c = await t(u, {
        headers: { Accept: "application/json" },
        credentials: "omit"
      });
      c.ok && (g = await c.json());
    } catch {
      g = null;
    }
  let m = null;
  const w = new URL(d), p = w.origin, y = I(d);
  if (w.pathname === "/agent-manifest.json" || w.pathname === "/.well-known/agent-manifest.json")
    try {
      const c = await t(`${p}/.well-known/agentgate-key.json`, {
        headers: { Accept: "application/json" },
        credentials: "omit"
      });
      if (c.ok) {
        const l = await c.json();
        l.public_key_jwk && l.public_key_jwk.kty === "EC" ? m = l.public_key_jwk : l.kty === "EC" && (m = l);
      }
    } catch {
      m = null;
    }
  return {
    manifestUrl: d,
    origin: p,
    pinScope: y,
    manifest: s,
    networkUrl: u,
    networkGraph: g,
    wellKnownKeyJwk: m
  };
}
export {
  me as BrowserTofuStore,
  we as DEFAULT_HOST_POLICY,
  X as MemoryTofuStore,
  S as canonicalStringify,
  Z as checkAndPinTofu,
  Se as clearAuditReceipts,
  Y as computeManifestHash,
  ke as evaluateDelegation,
  Te as fetchAgentBundle,
  x as generateSigningKeyPair,
  ae as getBrandName,
  oe as inspectManifest,
  Ie as issueAuditReceipt,
  pe as loadAuditReceipts,
  I as normalizePinScope,
  fe as saveAuditReceipts,
  O as sha256Hex,
  ye as signManifest,
  G as signPayload,
  D as stripIntegrityFields,
  ce as validateOriginHttps,
  Ee as verifyAuditReceipt,
  de as verifyManifest,
  z as verifyManifestSignature,
  H as verifyPayloadSignature
};
