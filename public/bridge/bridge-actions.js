// Shared read-only verification actions exposed to peer Open Agentic Websites
// through AgentGate's browser action bridge (bridge/action-bridge.html).
// Runs in a hidden frame on AgentGate's origin with zero page DOM dependencies.
import {
  BrowserTofuStore,
  DEFAULT_HOST_POLICY,
  evaluateDelegation,
  fetchAgentBundle,
  inspectManifest,
  loadAuditReceipts,
  verifyAuditReceipt,
  verifyManifest,
} from "../runtime.js";

const tofuStore = new BrowserTofuStore();
const EVERY_SITE = ["*"];

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "audit_manifest",
      description:
        "Fetch a public Open Agentic Website's agent-manifest.json and network graph, returning deterministic WWAW MVP lint findings, prompt-injection scan results, risk tier analysis, canonical SHA-256 hash, ECDSA signature status, and TOFU key-pin status. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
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
            description: "HTTPS site URL or manifest path to audit.",
          },
        },
      },
      execute: async (args) => {
        const targetUrl = String(args?.url || "/agent-manifest.json").trim();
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
            wwaw_compliant: inspection.wwawCompliant,
            hygiene_score: inspection.hygieneScore,
            declared_risk: inspection.declaredRisk,
            inferred_risk: inspection.inferredRisk,
            deceptive_risk_claim: inspection.deceptiveRiskClaim,
            prompt_injections: inspection.promptInjections,
            lint_findings: inspection.lintFindings,
            manifest_sha256: verification.computedHash,
            signature_status: verification.signatureStatus,
            key_pin_status: verification.keyPinStatus,
            tofu_status: verification.tofu.status,
          };
        } catch (err) {
          return {
            ok: false,
            url: targetUrl,
            reason: err instanceof Error ? err.message : String(err),
          };
        }
      },
    });

    actions.register({
      name: "evaluate_policy",
      description:
        "Evaluate an inter-agent delegation request against AgentGate's deterministic host policy and return ALLOW, REQUIRE_HUMAN_APPROVAL, or BLOCK with structured violation reasons. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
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
      execute: async (args) => {
        const targetOrigin = String(args?.target_origin || "/agent-manifest.json").trim();
        const taskDescription = String(args?.task_description || "Delegation policy check").trim();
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
      },
    });

    actions.register({
      name: "get_audit_receipts",
      description:
        "Return locally stored, Web Crypto ECDSA-verified AgentGate audit receipts (if any exist in this browser's AgentGate storage). Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: async () => {
        const receipts = loadAuditReceipts();
        const verified = await Promise.all(
          receipts.slice(0, 20).map(async (r) => ({
            receipt_id: r.receipt_id,
            timestamp: r.timestamp,
            origin: r.origin,
            agent_name: r.agent_name,
            verdict: r.verdict,
            final_outcome: r.final_outcome,
            signature_valid: await verifyAuditReceipt(r),
          }))
        );
        return { ok: true, total_count: receipts.length, receipts: verified };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
