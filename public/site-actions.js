// Registers AgentGate's read-only verification actions with the Open Agentic Web browser runtime.
// Referenced by agent-manifest.json -> actions.module.
// Only names listed in actions.agentTools become website_<name> model tools.
import {
  BrowserTofuStore,
  DEFAULT_HOST_POLICY,
  evaluateDelegation,
  fetchAgentBundle,
  inspectManifest,
  loadAuditReceipts,
  verifyAuditReceipt,
  verifyManifest,
} from "./runtime.js";

const tofuStore = new BrowserTofuStore();

async function runAuditManifest(args) {
  const targetUrl = String(args?.url || "/agent-manifest.json").trim();
  if (!targetUrl) {
    return { ok: false, reason: "Provide a site URL or manifest path to audit.", field: "url" };
  }
  try {
    const bundle = await fetchAgentBundle(targetUrl);
    const verification = await verifyManifest(bundle.manifest, {
      origin: bundle.pinScope || bundle.origin,
      wellKnownKeyJwk: bundle.wellKnownKeyJwk,
      tofuStore,
      autoPinTofu: true,
    });
    const inspection = inspectManifest(bundle.manifest, bundle.networkGraph);
    return {
      ok: true,
      manifest_url: bundle.manifestUrl,
      origin: bundle.origin,
      network_url: bundle.networkUrl || null,
      wwaw_compliant: inspection.wwawCompliant,
      hygiene_score: inspection.hygieneScore,
      declared_risk: inspection.declaredRisk,
      inferred_risk: inspection.inferredRisk,
      deceptive_risk_claim: inspection.deceptiveRiskClaim,
      detected_high_risk_tools: inspection.detectedHighRiskTools,
      prompt_injections: inspection.promptInjections,
      lint_findings: inspection.lintFindings,
      manifest_sha256: verification.computedHash,
      hash_matches_declared: verification.hashMatchesDeclared,
      signature_status: verification.signatureStatus,
      signature_key_id: verification.signatureKeyId || null,
      key_pin_status: verification.keyPinStatus,
      well_known_key_used: verification.wellKnownKeyUsed,
      tofu_status: verification.tofu.status,
      tofu_added_permissions: verification.tofu.addedPermissions,
    };
  } catch (err) {
    return {
      ok: false,
      url: targetUrl,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runEvaluatePolicy(args) {
  const targetOrigin = String(args?.target_origin || "/agent-manifest.json").trim();
  const taskDescription = String(args?.task_description || "General read-only delegation check").trim();
  if (!targetOrigin) {
    return { ok: false, reason: "Provide a target_origin URL to evaluate.", field: "target_origin" };
  }
  try {
    const bundle = await fetchAgentBundle(targetOrigin);
    const decision = await evaluateDelegation(
      DEFAULT_HOST_POLICY,
      bundle.manifest,
      {
        origin: bundle.pinScope || bundle.origin,
        taskDescription,
        wellKnownKeyJwk: bundle.wellKnownKeyJwk,
        networkGraph: bundle.networkGraph ?? null,
      },
      { tofuStore, autoPinTofu: true }
    );
    return {
      ok: true,
      verdict: decision.verdict,
      agent_name: decision.agentName,
      origin: decision.origin,
      summary: decision.summary,
      hygiene_score: decision.inspection.hygieneScore,
      signature_status: decision.verification.signatureStatus,
      key_pin_status: decision.verification.keyPinStatus,
      tofu_status: decision.verification.tofu.status,
      violations: decision.violations,
      warnings: decision.warnings,
    };
  } catch (err) {
    return {
      ok: false,
      target_origin: targetOrigin,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runGetAuditReceipts() {
  const receipts = loadAuditReceipts();
  const verified = await Promise.all(
    receipts.slice(0, 20).map(async (r) => ({
      receipt_id: r.receipt_id,
      timestamp: r.timestamp,
      origin: r.origin,
      agent_name: r.agent_name,
      verdict: r.verdict,
      final_outcome: r.final_outcome,
      hygiene_score: r.hygiene_score,
      manifest_sha256: r.manifest_sha256,
      violations_count: r.violations_count,
      signature_valid: await verifyAuditReceipt(r),
    }))
  );
  return {
    ok: true,
    total_count: receipts.length,
    receipts: verified,
  };
}

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "audit_manifest",
      description:
        "Fetch a remote Open Agentic Website's agent-manifest.json and network file, then run deterministic WWAW MVP linting, prompt-injection scanning, SHA-256 verification, ECDSA signature and TOFU key-pinning checks. Read-only; changes no site state. Call this whenever a visitor asks to inspect or audit a site URL.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            minLength: 1,
            maxLength: 500,
            default: "/agent-manifest.json",
            description:
              "HTTPS site URL or manifest path (for example https://montbaga.github.io/agent-customs/ or /agent-manifest.json).",
          },
        },
      },
      execute: runAuditManifest,
    });

    actions.register({
      name: "evaluate_policy",
      description:
        "Evaluate whether delegating a task to a target Open Agentic Website should be ALLOWED, REQUIRE_HUMAN_APPROVAL, or BLOCKED under AgentGate's deterministic host policy (checking retention, permissions, key pinning, TOFU rug-pulls, deceptive risk claims, and prompt injection). Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["target_origin", "task_description"],
        properties: {
          target_origin: {
            type: "string",
            minLength: 1,
            maxLength: 500,
            default: "/agent-manifest.json",
            description: "Target site URL or origin to evaluate.",
          },
          task_description: {
            type: "string",
            minLength: 1,
            maxLength: 300,
            default: "Read-only manifest verification",
            description: "Short plain-language description of the delegated task.",
          },
        },
      },
      execute: runEvaluatePolicy,
    });

    actions.register({
      name: "get_audit_receipts",
      description:
        "Read and cryptographically re-verify the locally stored signed AgentGate JSON audit receipts from this browser. Read-only; call this when the visitor asks about past delegation decisions or receipts.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: runGetAuditReceipts,
    });
  }
}

export const registerActions = SiteActions.registerActions;
