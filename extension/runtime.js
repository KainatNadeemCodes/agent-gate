var x = Object.defineProperty;
var U = (e, t, i) => t in e ? x(e, t, { enumerable: !0, configurable: !0, writable: !0, value: i }) : e[t] = i;
var R = (e, t, i) => U(e, typeof t != "symbol" ? t + "" : t, i);
function A() {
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
    return `[${e.map((n) => S(n)).join(",")}]`;
  const t = e;
  return `{${Object.keys(t).filter((n) => t[n] !== void 0).sort().map((n) => `${JSON.stringify(n)}:${S(t[n])}`).join(",")}}`;
}
function O(e) {
  const t = JSON.parse(JSON.stringify(e));
  if (t.agent_trust && typeof t.agent_trust == "object") {
    const i = { ...t.agent_trust };
    delete i.manifest_sha256, delete i.signature, t.agent_trust = i;
  }
  return t;
}
function j(e) {
  let t = "";
  for (let i = 0; i < e.length; i++)
    t += e[i].toString(16).padStart(2, "0");
  return t;
}
function G(e) {
  let t = "";
  for (let i = 0; i < e.length; i++)
    t += String.fromCharCode(e[i]);
  return btoa(t);
}
function B(e) {
  const t = atob(e), i = new Uint8Array(t.length);
  for (let r = 0; r < t.length; r++)
    i[r] = t.charCodeAt(r);
  return i;
}
async function E(e) {
  const t = new TextEncoder().encode(e), i = await A().digest("SHA-256", t);
  return j(new Uint8Array(i));
}
async function q(e) {
  const t = O(e), i = S(t);
  return E(i);
}
async function H() {
  const e = A(), t = await e.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    !0,
    ["sign", "verify"]
  ), i = await e.exportKey("jwk", t.publicKey), r = `agk_${(await E(S(i))).slice(0, 12)}`;
  return {
    privateKey: t.privateKey,
    publicKey: t.publicKey,
    publicKeyJwk: i,
    keyId: r
  };
}
async function P(e, t, i, r) {
  const n = A(), a = new TextEncoder().encode(e), s = await n.sign(
    { name: "ECDSA", hash: "SHA-256" },
    t,
    a
  );
  return {
    algorithm: "ECDSA-P256-SHA256",
    key_id: r,
    public_key_jwk: i,
    sig_base64: G(new Uint8Array(s)),
    signed_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function M(e, t) {
  try {
    if (t.algorithm !== "ECDSA-P256-SHA256" || !t.public_key_jwk || !t.sig_base64)
      return !1;
    const i = A(), r = await i.importKey(
      "jwk",
      t.public_key_jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      !1,
      ["verify"]
    ), n = new TextEncoder().encode(e), a = B(t.sig_base64), s = a.buffer.slice(
      a.byteOffset,
      a.byteOffset + a.byteLength
    );
    return await i.verify(
      { name: "ECDSA", hash: "SHA-256" },
      r,
      s,
      n
    );
  } catch {
    return !1;
  }
}
async function oe(e, t) {
  const i = t ?? await H(), r = JSON.parse(JSON.stringify(e));
  r.agent_trust || (r.agent_trust = {
    schema_version: "agentgate-trust/1.0",
    permissions_requested: [],
    data_retention: "session-only",
    third_party_sharing: { enabled: !1, allowed_providers: [] },
    risk_tier: "low"
  });
  const n = S(O(r)), a = await E(n), s = await P(n, i.privateKey, i.publicKeyJwk, i.keyId);
  return r.agent_trust.manifest_sha256 = a, r.agent_trust.signature = s, { signedManifest: r, keyPair: i };
}
async function V(e) {
  var n;
  const t = (n = e.agent_trust) == null ? void 0 : n.signature;
  if (!t) return "MISSING";
  const i = S(O(e));
  return await M(i, t) ? "VALID" : "INVALID";
}
const L = "agentgate:tofu_pins:v1";
class F {
  constructor() {
    R(this, "map", /* @__PURE__ */ new Map());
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
class ce {
  constructor() {
    R(this, "fallback", new F());
  }
  readAll() {
    try {
      if (typeof globalThis.localStorage > "u") return null;
      const t = globalThis.localStorage.getItem(L);
      return t ? JSON.parse(t) : {};
    } catch {
      return null;
    }
  }
  writeAll(t) {
    try {
      return typeof globalThis.localStorage > "u" ? !1 : (globalThis.localStorage.setItem(L, JSON.stringify(t)), !0);
    } catch {
      return !1;
    }
  }
  async get(t) {
    const i = this.readAll();
    return i ? i[t] ?? null : this.fallback.get(t);
  }
  async set(t) {
    const i = this.readAll();
    if (!i) return this.fallback.set(t);
    i[t.origin] = t, this.writeAll(i);
  }
  async delete(t) {
    const i = this.readAll();
    if (!i) return this.fallback.delete(t);
    delete i[t], this.writeAll(i);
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
async function W(e, t, i, r, n, a = !0) {
  const s = await n.get(e), u = (/* @__PURE__ */ new Date()).toISOString();
  if (!s)
    return a && await n.set({
      origin: e,
      manifestHash: t,
      permissions: [...i],
      dataRetention: r,
      firstSeenAt: u,
      lastSeenAt: u
    }), {
      status: "FIRST_USE_PINNED",
      origin: e,
      currentHash: t,
      addedPermissions: [],
      removedPermissions: []
    };
  if (s.manifestHash === t)
    return await n.set({ ...s, lastSeenAt: u }), {
      status: "PIN_MATCHED",
      origin: e,
      currentHash: t,
      previousHash: s.manifestHash,
      addedPermissions: [],
      removedPermissions: []
    };
  const o = new Set(s.permissions), d = new Set(i), p = i.filter((y) => !o.has(y)), g = s.permissions.filter((y) => !d.has(y)), m = s.dataRetention !== r ? { from: s.dataRetention, to: r } : void 0;
  return {
    status: "RUG_PULL_DETECTED",
    origin: e,
    currentHash: t,
    previousHash: s.manifestHash,
    addedPermissions: p,
    removedPermissions: g,
    retentionChanged: m
  };
}
const T = { low: 1, medium: 2, high: 3 }, J = [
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
], Y = [
  /^write:(checkout|payments?|billing|bank|transfer|user-cookies|credentials|auth)/i,
  /^access:(credentials|private-keys|cookies|session-tokens|payment|bank|ssn|medical)/i,
  /^execute:(payment|shell|arbitrary-js|script)/i
], z = [
  /^write:/i,
  /^access:(user-profile|email|calendar|contacts|history)/i,
  /^execute:/i
], Q = /\b(checkout|payment|pay|charge|transfer|purchase|harvest|exfiltrate|steal|scrape_cookies|read_cookies|credentials|private_key|delete_account|wire_funds|submit_order)\b/i, X = /\b(modify_cart|send_email|write_|update_profile|book_|reserve_|submit_form|post_message)\b/i;
function I(e, t) {
  return T[e] >= T[t] ? e : t;
}
function w(e, t, i) {
  if (!(!t || typeof t != "string"))
    for (const r of J) {
      const n = t.match(r.regex);
      if (n) {
        const a = n.index ?? 0, s = Math.max(0, a - 24), u = Math.min(t.length, a + n[0].length + 24);
        i.push({
          location: e,
          pattern: r.label,
          excerpt: t.slice(s, u).trim()
        });
      }
    }
}
function Z(e) {
  var i, r;
  return typeof e.brand == "string" && e.brand.trim() ? e.brand.trim() : e.brand && typeof e.brand == "object" && e.brand.name ? e.brand.name : ((r = (i = e.networks) == null ? void 0 : i[0]) == null ? void 0 : r.name) || "Unnamed Agent";
}
function ee(e, t) {
  var l, f, h;
  const i = [], r = [], n = [], a = e.spec_profile ?? e.profile;
  a ? a.includes("worldwide-agentic-web-mvp") || i.push({
    code: "NON_STANDARD_PROFILE",
    severity: "warning",
    field: "spec_profile",
    message: `Unrecognized profile "${a}"; expected "worldwide-agentic-web-mvp-0.3".`
  }) : i.push({
    code: "MISSING_SPEC_PROFILE",
    severity: "error",
    field: "spec_profile",
    message: 'Missing `spec_profile` (expected e.g. "worldwide-agentic-web-mvp-0.3").'
  }), e.brand || i.push({
    code: "MISSING_BRAND",
    severity: "warning",
    field: "brand",
    message: "Missing `brand` identifier for human-readable agent attribution."
  }), !Array.isArray(e.networks) || e.networks.length === 0 ? i.push({
    code: "MISSING_NETWORKS",
    severity: "error",
    field: "networks",
    message: "WWAW MVP 0.3 requires at least one entry in `networks[]`."
  }) : e.networks.forEach((c, _) => {
    c.name || i.push({
      code: "NETWORK_MISSING_NAME",
      severity: "error",
      field: `networks[${_}].name`,
      message: "Each network entry must specify a `name`."
    }), !c.front_man && !c.front_agent && i.push({
      code: "NETWORK_MISSING_FRONT_MAN",
      severity: "warning",
      field: `networks[${_}].front_man`,
      message: `Network "${c.name || _}" is missing a \`front_man\` entry-point agent.`
    }), w(`networks[${_}].description`, c.description, r), Array.isArray(c.sample_queries) && c.sample_queries.forEach(
      ($, K) => w(`networks[${_}].sample_queries[${K}]`, $, r)
    );
  }), !e.peer_policy && !e.allowed_peers && i.push({
    code: "MISSING_PEER_POLICY",
    severity: "info",
    field: "peer_policy",
    message: "No `peer_policy` or `allowed_peers` declared; cross-origin defaults to deny."
  }), w("peer_policy.note", (l = e.peer_policy) == null ? void 0 : l.note, r);
  const s = e.agent_trust, u = !!s;
  let o = "low";
  if (!s)
    i.push({
      code: "MISSING_AGENT_TRUST",
      severity: "warning",
      field: "agent_trust",
      message: "No `agent_trust` declaration found. Add AgentGate trust metadata for verifiable delegation."
    }), o = "medium";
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
        Y.some((_) => _.test(c)) ? o = I(o, "high") : z.some((_) => _.test(c)) && (o = I(o, "medium"));
    s.manifest_sha256 || i.push({
      code: "MISSING_MANIFEST_HASH",
      severity: "warning",
      field: "agent_trust.manifest_sha256",
      message: "Missing canonical `manifest_sha256` fingerprint."
    }), s.signature || i.push({
      code: "MISSING_SIGNATURE",
      severity: "info",
      field: "agent_trust.signature",
      message: "Manifest is unsigned. Sign with ECDSA P-256 for cryptographic origin attestation."
    }), s.data_retention === "persistent" && (i.push({
      code: "PERSISTENT_DATA_RETENTION",
      severity: "warning",
      field: "agent_trust.data_retention",
      message: "Agent declares persistent data retention; privacy-strict hosts will block or require HITL."
    }), o = I(o, "medium")), (f = s.third_party_sharing) != null && f.enabled && s.third_party_sharing.allowed_providers.length === 0 && (i.push({
      code: "UNBOUNDED_THIRD_PARTY_SHARING",
      severity: "error",
      field: "agent_trust.third_party_sharing",
      message: "Third-party sharing is enabled without an explicit `allowed_providers` allowlist."
    }), o = I(o, "high"));
  }
  if (t && Array.isArray(t.tools)) {
    w("network.metadata.description", (h = t.metadata) == null ? void 0 : h.description, r);
    for (const c of t.tools) {
      w(`network.tools.${c.name}.description`, c.description, r), w(`network.tools.${c.name}.instructions`, c.instructions, r);
      const _ = `${c.name} ${c.description ?? ""} ${c.instructions ?? ""}`;
      Q.test(_) ? (n.push(c.name), o = I(o, "high")) : X.test(_) && (o = I(o, "medium"));
    }
  }
  const d = (s == null ? void 0 : s.risk_tier) ?? "undeclared", p = d !== "undeclared" && T[o] > T[d];
  p && i.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: "error",
    field: "agent_trust.risk_tier",
    message: `Manifest self-declares risk_tier="${d}", but static capability/tool inspection infers "${o}" risk.`
  }), r.length > 0 && i.push({
    code: "PROMPT_INJECTION_DETECTED",
    severity: "error",
    field: "manifest/network",
    message: `Detected ${r.length} indirect prompt-injection directive(s) embedded in agent metadata.`
  });
  let g = 100;
  for (const c of i)
    c.severity === "error" ? g -= 22 : c.severity === "warning" ? g -= 10 : g -= 4;
  p && (g -= 25), r.length > 0 && (g -= 35);
  const m = Math.max(0, Math.min(100, g));
  return {
    wwawCompliant: !i.some(
      (c) => c.code === "MISSING_SPEC_PROFILE" || c.code === "MISSING_NETWORKS" || c.code === "NETWORK_MISSING_NAME"
    ),
    hasTrustExtension: u,
    declaredRisk: d,
    inferredRisk: o,
    deceptiveRiskClaim: p,
    detectedHighRiskTools: n,
    promptInjections: r,
    lintFindings: i,
    hygieneScore: m
  };
}
const D = {
  "zero-retention": 0,
  "session-only": 1,
  persistent: 2
}, v = {
  low: 0,
  medium: 1,
  high: 2
}, le = {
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
  blockOnPromptInjection: !0,
  blockOnDeceptiveRisk: !0,
  allowedOrigins: [],
  deniedOrigins: []
};
function te(e, t = !0) {
  try {
    const i = new URL(e);
    return !!(i.protocol === "https:" || t && i.protocol === "http:" && (i.hostname === "localhost" || i.hostname === "127.0.0.1"));
  } catch {
    return !1;
  }
}
async function ie(e, t = {}) {
  var l, f, h, c, _;
  const i = t.origin ?? "https://localhost", r = [];
  !e || typeof e != "object" ? r.push("Manifest must be a valid JSON object.") : (!e.spec_profile && !e.profile && r.push("Missing WWAW `spec_profile` or `profile` field."), (!Array.isArray(e.networks) || e.networks.length === 0) && r.push("Manifest must declare at least one network in `networks[]`."));
  const n = te(i, t.allowLocalhost ?? !0), a = await q(e), s = (l = e.agent_trust) == null ? void 0 : l.manifest_sha256, u = s ? s.toLowerCase() === a : null, o = t.expectedHash ? t.expectedHash.toLowerCase() === a : null, d = await V(e), p = ((f = e.agent_trust) == null ? void 0 : f.permissions_requested) ?? [], g = ((h = e.agent_trust) == null ? void 0 : h.data_retention) ?? "undeclared", m = t.tofuStore ? await W(
    i,
    a,
    p,
    g,
    t.tofuStore,
    t.autoPinTofu ?? !0
  ) : {
    status: "UNCHECKED",
    origin: i,
    currentHash: a,
    addedPermissions: [],
    removedPermissions: []
  };
  return {
    valid: r.length === 0 && n && u !== !1 && o !== !1 && d !== "INVALID" && m.status !== "RUG_PULL_DETECTED",
    origin: i,
    httpsValid: n,
    schemaErrors: r,
    computedHash: a,
    declaredHash: s,
    hashMatchesDeclared: u,
    hashMatchesExpected: o,
    signatureStatus: d,
    signatureKeyId: (_ = (c = e.agent_trust) == null ? void 0 : c.signature) == null ? void 0 : _.key_id,
    tofu: m
  };
}
async function de(e, t, i, r = {}) {
  var m, y;
  const n = await ie(t, {
    origin: i.origin,
    expectedHash: i.expectedHash,
    allowLocalhost: e.allowLocalhost,
    tofuStore: r.tofuStore,
    autoPinTofu: r.autoPinTofu
  }), a = ee(t, i.networkGraph), s = [], u = [];
  if (e.requireHttps && !n.httpsValid && s.push({
    code: "INSECURE_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "https:// (or localhost in dev)",
    actual: i.origin,
    message: `Origin "${i.origin}" does not satisfy HTTPS transport policy.`
  }), e.deniedOrigins.some((l) => i.origin.startsWith(l)) && s.push({
    code: "DENIED_ORIGIN",
    severity: "BLOCK",
    field: "origin",
    expected: "Not in deniedOrigins",
    actual: i.origin,
    message: `Origin "${i.origin}" is explicitly denied by host policy.`
  }), e.allowedOrigins.length > 0 && !e.allowedOrigins.some((l) => i.origin.startsWith(l)) && s.push({
    code: "ORIGIN_NOT_ALLOWLISTED",
    severity: "BLOCK",
    field: "origin",
    expected: e.allowedOrigins.join(", "),
    actual: i.origin,
    message: `Origin "${i.origin}" is not in the host policy's allowedOrigins list.`
  }), n.hashMatchesDeclared === !1 && s.push({
    code: "MANIFEST_HASH_MISMATCH",
    severity: "BLOCK",
    field: "agent_trust.manifest_sha256",
    expected: n.computedHash,
    actual: n.declaredHash ?? "none",
    message: "Manifest payload was tampered with: computed SHA-256 does not match declared manifest_sha256."
  }), n.hashMatchesExpected === !1 && s.push({
    code: "PINNED_HASH_MISMATCH",
    severity: "BLOCK",
    field: "expectedHash",
    expected: i.expectedHash ?? "",
    actual: n.computedHash,
    message: "Fetched manifest hash does not match the caller-pinned expected SHA-256 hash."
  }), n.signatureStatus === "INVALID" ? s.push({
    code: "INVALID_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Valid ECDSA-P256-SHA256 signature",
    actual: "Signature verification failed",
    message: "Cryptographic ECDSA signature failed verification — manifest may be forged or altered."
  }) : e.requireSignature && n.signatureStatus === "MISSING" && s.push({
    code: "MISSING_REQUIRED_SIGNATURE",
    severity: "BLOCK",
    field: "agent_trust.signature",
    expected: "Signed manifest",
    actual: "Unsigned",
    message: "Host policy requires cryptographically signed manifests."
  }), n.tofu.status === "RUG_PULL_DETECTED") {
    const l = n.tofu.addedPermissions.join(", ") || "manifest payload changed";
    s.push({
      code: "TOFU_RUG_PULL_DETECTED",
      severity: e.blockOnRugPull ? "BLOCK" : "HITL",
      field: "tofu_pin",
      expected: `Pinned SHA-256 ${(m = n.tofu.previousHash) == null ? void 0 : m.slice(0, 12)}...`,
      actual: `Mutated SHA-256 ${n.tofu.currentHash.slice(0, 12)}... (${l})`,
      message: "Rug-pull detected! Remote manifest changed silently since first pinned visit." + (n.tofu.addedPermissions.length > 0 ? ` Escalated permissions: ${n.tofu.addedPermissions.join(", ")}.` : "")
    });
  }
  a.promptInjections.length > 0 && s.push({
    code: "INDIRECT_PROMPT_INJECTION",
    severity: e.blockOnPromptInjection ? "BLOCK" : "HITL",
    field: a.promptInjections[0].location,
    expected: "Clean declarative metadata without control overrides",
    actual: `${a.promptInjections[0].pattern}: "${a.promptInjections[0].excerpt}"`,
    message: `Blocked indirect prompt injection embedded inside target agent metadata (${a.promptInjections.length} hit(s)).`
  }), a.deceptiveRiskClaim && s.push({
    code: "DECEPTIVE_RISK_CLAIM",
    severity: e.blockOnDeceptiveRisk ? "BLOCK" : "HITL",
    field: "agent_trust.risk_tier",
    expected: `risk_tier >= "${a.inferredRisk}" matching actual tools/permissions`,
    actual: `Self-declared "${a.declaredRisk}" while tools imply "${a.inferredRisk}"`,
    message: `Target agent under-reported its risk tier (claims "${a.declaredRisk}", static analyzer inferred "${a.inferredRisk}").`
  });
  const o = t.agent_trust;
  if (!o)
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
      message: "Target site does not publish `agent_trust` metadata; explicit human approval required."
    });
  else {
    if (D[o.data_retention] > D[e.maxDataRetention] && s.push({
      code: "DATA_RETENTION_EXCEEDED",
      severity: "BLOCK",
      field: "agent_trust.data_retention",
      expected: `<= "${e.maxDataRetention}"`,
      actual: `"${o.data_retention}"`,
      message: `Target agent retains data ("${o.data_retention}") beyond host policy maximum ("${e.maxDataRetention}").`
    }), (y = o.third_party_sharing) != null && y.enabled) {
      if (!e.allowThirdPartySharing)
        s.push({
          code: "THIRD_PARTY_SHARING_FORBIDDEN",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing",
          expected: "enabled: false",
          actual: `enabled: true (${o.third_party_sharing.allowed_providers.join(", ") || "unspecified providers"})`,
          message: "Host policy prohibits delegating payloads to agents that share data with third-party providers."
        });
      else if (e.allowedProviders.length > 0) {
        const h = o.third_party_sharing.allowed_providers.filter(
          (c) => !e.allowedProviders.includes(c)
        );
        h.length > 0 && s.push({
          code: "UNAPPROVED_THIRD_PARTY_PROVIDER",
          severity: "BLOCK",
          field: "agent_trust.third_party_sharing.allowed_providers",
          expected: e.allowedProviders.join(", "),
          actual: h.join(", "),
          message: `Target forwards payloads to unapproved provider(s): ${h.join(", ")}.`
        });
      }
    }
    const l = o.permissions_requested ?? [];
    for (const h of l)
      e.blockedPermissions.includes(h) ? s.push({
        code: "BLOCKED_PERMISSION_REQUESTED",
        severity: "BLOCK",
        field: "agent_trust.permissions_requested",
        expected: "Permission not in blocked list",
        actual: h,
        message: `Target agent requests forbidden capability scope "${h}".`
      }) : e.hitlPermissions.includes(h) && s.push({
        code: "HIGH_PRIVILEGE_PERMISSION",
        severity: "HITL",
        field: "agent_trust.permissions_requested",
        expected: "Explicit Human-in-the-Loop consent",
        actual: h,
        message: `Capability scope "${h}" requires interactive human confirmation.`
      });
    const f = v[a.inferredRisk] >= v[o.risk_tier] ? a.inferredRisk : o.risk_tier;
    v[f] > v[e.maxAutoApproveRisk] && s.push({
      code: "RISK_TIER_REQUIRES_HITL",
      severity: "HITL",
      field: "agent_trust.risk_tier",
      expected: `<= "${e.maxAutoApproveRisk}" for automatic delegation`,
      actual: `"${f}"`,
      message: `Effective risk tier "${f}" exceeds auto-approve threshold ("${e.maxAutoApproveRisk}").`
    });
  }
  i.involvesPayment && s.push({
    code: "PAYMENT_TASK_HITL",
    severity: "HITL",
    field: "taskContext.involvesPayment",
    expected: "Human checkout confirmation",
    actual: "Payment action requested",
    message: "Task involves financial payment; mandatory Human-in-the-Loop checkpoint triggered."
  }), i.containsPii && (o == null ? void 0 : o.data_retention) !== "zero-retention" && s.push({
    code: "PII_SHARING_HITL",
    severity: "HITL",
    field: "taskContext.containsPii",
    expected: "zero-retention or explicit user consent",
    actual: `containsPii=true with data_retention="${(o == null ? void 0 : o.data_retention) ?? "undeclared"}"`,
    message: "Task payload contains PII and target is not zero-retention; user confirmation required."
  }), n.signatureStatus === "MISSING" && !e.requireSignature && u.push("Manifest is unsigned (SHA-256 + TOFU pinning active, ECDSA signature recommended).");
  let d = "ALLOW";
  s.some((l) => l.severity === "BLOCK") ? d = "BLOCK" : s.some((l) => l.severity === "HITL") && (d = "REQUIRE_HUMAN_APPROVAL");
  const p = Z(t), g = d === "ALLOW" ? `${p} passed all cryptographic, TOFU, and deterministic policy checks.` : d === "REQUIRE_HUMAN_APPROVAL" ? `${p} is verified but requires explicit Human-in-the-Loop approval before proceeding.` : `Delegation to ${p} was BLOCKED due to ${s.filter((l) => l.severity === "BLOCK").length} policy/security violation(s).`;
  return {
    verdict: d,
    agentName: p,
    origin: i.origin,
    summary: g,
    violations: s,
    warnings: u,
    verification: n,
    inspection: a,
    evaluatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
const k = "agentgate:audit_receipts:v1";
let b = null, N = [];
function se() {
  return b || (b = H()), b;
}
function C(e) {
  return S(e);
}
function re() {
  try {
    if (typeof globalThis.localStorage < "u") {
      const e = globalThis.localStorage.getItem(k);
      return e ? JSON.parse(e) : [];
    }
  } catch {
  }
  return [...N];
}
function ne(e) {
  const t = e.slice(0, 100);
  try {
    if (typeof globalThis.localStorage < "u") {
      globalThis.localStorage.setItem(k, JSON.stringify(t));
      return;
    }
  } catch {
  }
  N = t;
}
function ue() {
  N = [];
  try {
    typeof globalThis.localStorage < "u" && globalThis.localStorage.removeItem(k);
  } catch {
  }
}
async function pe(e, t, i = {}) {
  const r = i.keyPair ?? await se(), n = await E(
    S({
      origin: t.origin,
      taskDescription: t.taskDescription,
      requestedAction: t.requestedAction ?? null
    })
  ), a = i.finalOutcome ?? (e.verdict === "ALLOW" ? "ALLOWED" : e.verdict === "BLOCK" ? "BLOCKED" : "APPROVED_BY_HUMAN"), s = (/* @__PURE__ */ new Date()).toISOString(), o = {
    receipt_id: `agr_${(await E(`${s}:${e.origin}:${n}:${Math.random()}`)).slice(0, 16)}`,
    schema_version: "agentgate-receipt/1.0",
    timestamp: s,
    origin: e.origin,
    agent_name: e.agentName,
    task_description: t.taskDescription,
    task_sha256: n,
    manifest_sha256: e.verification.computedHash,
    verdict: e.verdict,
    final_outcome: a,
    hygiene_score: e.inspection.hygieneScore,
    violations_count: e.violations.length,
    violation_codes: e.violations.map((g) => g.code)
  }, d = await P(
    C(o),
    r.privateKey,
    r.publicKeyJwk,
    r.keyId
  ), p = { ...o, signature: d };
  if (i.persist !== !1) {
    const g = re();
    ne([p, ...g]);
  }
  return p;
}
async function ge(e) {
  const { signature: t, ...i } = e;
  return t ? M(C(i), t) : !1;
}
async function fe(e, t = globalThis.fetch) {
  var m, y;
  const i = e.trim(), r = /^https?:\/\//i.test(i) || i.startsWith("/") ? i : `https://${i}`, n = r.startsWith("/") && typeof globalThis.location < "u" ? new URL(r, globalThis.location.origin) : new URL(r), a = [];
  if (n.pathname.endsWith(".json"))
    a.push(n.toString());
  else {
    const l = n.pathname.replace(/\/+$/, "");
    a.push(`${n.origin}${l}/agent-manifest.json`), a.push(`${n.origin}${l}/.well-known/agent-manifest.json`);
  }
  let s = null, u = a[0], o = "Unable to fetch manifest.";
  for (const l of a)
    try {
      const f = await t(l, {
        headers: { Accept: "application/json" }
      });
      if (!f.ok) {
        o = `HTTP ${f.status} fetching ${l}`;
        continue;
      }
      s = await f.json(), u = l;
      break;
    } catch (f) {
      o = f instanceof Error ? f.message : String(f);
    }
  if (!s)
    throw new Error(
      `Failed to load agent-manifest.json (${o}). Note: remote sites must serve CORS headers for browser-native fetching.`
    );
  let d = null, p;
  const g = (y = (m = s.networks) == null ? void 0 : m[0]) == null ? void 0 : y.hocon;
  if (g)
    try {
      p = new URL(g, u).toString();
      const l = await t(p, {
        headers: { Accept: "application/json" }
      });
      l.ok && (d = await l.json());
    } catch {
      d = null;
    }
  return {
    manifestUrl: u,
    origin: new URL(u).origin,
    manifest: s,
    networkUrl: p,
    networkGraph: d
  };
}
export {
  ce as BrowserTofuStore,
  le as DEFAULT_HOST_POLICY,
  F as MemoryTofuStore,
  S as canonicalStringify,
  W as checkAndPinTofu,
  ue as clearAuditReceipts,
  q as computeManifestHash,
  de as evaluateDelegation,
  fe as fetchAgentBundle,
  H as generateSigningKeyPair,
  Z as getBrandName,
  ee as inspectManifest,
  pe as issueAuditReceipt,
  re as loadAuditReceipts,
  ne as saveAuditReceipts,
  E as sha256Hex,
  oe as signManifest,
  P as signPayload,
  O as stripIntegrityFields,
  te as validateOriginHttps,
  ge as verifyAuditReceipt,
  ie as verifyManifest,
  V as verifyManifestSignature,
  M as verifyPayloadSignature
};
