import {
  canonicalStringify,
  computeManifestHash,
  stripIntegrityFields,
  verifyManifestSignature,
  verifyPayloadSignature,
} from './crypto';
import { getBrandName, inspectManifest } from './inspector';
import { checkAndPinTofu } from './tofu';
import type {
  AgentManifest,
  DataRetentionTier,
  DelegationDecision,
  HostPolicy,
  KeyPinStatus,
  PolicyVerdict,
  PolicyViolation,
  RiskTier,
  TaskContext,
  TofuPinStore,
  VerificationResult,
} from './types';

const RETENTION_RANK: Record<DataRetentionTier, number> = {
  'zero-retention': 0,
  'session-only': 1,
  persistent: 2,
};

const RISK_RANK: Record<RiskTier, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

export const DEFAULT_HOST_POLICY: HostPolicy = {
  maxDataRetention: 'session-only',
  maxAutoApproveRisk: 'low',
  allowThirdPartySharing: false,
  allowedProviders: [],
  blockedPermissions: [
    'access:credentials',
    'write:user-cookies',
    'access:private-keys',
    'access:session-tokens',
  ],
  hitlPermissions: [
    'write:checkout',
    'write:payments',
    'access:user-profile',
    'access:email',
    'execute:external-api',
  ],
  requireHttps: true,
  allowLocalhost: true,
  requireSignature: false,
  requireTrustBlock: false,
  blockOnRugPull: true,
  blockOnKeyChange: true,
  blockOnPromptInjection: true,
  blockOnDeceptiveRisk: true,
  allowedOrigins: [],
  deniedOrigins: [],
};

export function validateOriginHttps(origin: string, allowLocalhost = true): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:') return true;
    if (
      allowLocalhost &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function jwksEqual(a?: JsonWebKey | null, b?: JsonWebKey | null): boolean {
  if (!a || !b) return false;
  return a.kty === b.kty && a.crv === b.crv && a.x === b.x && a.y === b.y;
}

export interface VerifyManifestOptions {
  origin?: string;
  expectedHash?: string;
  wellKnownKeyJwk?: JsonWebKey | null;
  allowLocalhost?: boolean;
  tofuStore?: TofuPinStore;
  autoPinTofu?: boolean;
}

/**
 * Validates WWAW manifest structure (§3.3), HTTPS/origin rules, canonical SHA-256 digest,
 * ECDSA P-256 signature, optional `/.well-known/agentgate-key.json` key match, and TOFU
 * hash + signing-key pin continuity.
 */
export async function verifyManifest(
  manifest: AgentManifest,
  options: VerifyManifestOptions = {}
): Promise<VerificationResult> {
  const origin = options.origin ?? 'https://localhost';
  const schemaErrors: string[] = [];

  if (!manifest || typeof manifest !== 'object') {
    schemaErrors.push('Manifest must be a valid JSON object.');
  } else {
    if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
      schemaErrors.push('Manifest must declare at least one network in `networks[]` (§3.3).');
    } else {
      for (const net of manifest.networks) {
        if (!net.name || (!net.front_man && !net.front_agent) || !net.hocon) {
          schemaErrors.push(
            'Each network entry must specify `name`, `front_man`, and `hocon` (§3.3).'
          );
          break;
        }
      }
    }
  }

  const httpsValid = validateOriginHttps(origin, options.allowLocalhost ?? true);
  const computedHash = await computeManifestHash(manifest);
  const declaredHash = manifest.agent_trust?.manifest_sha256;
  const hashMatchesDeclared = declaredHash ? declaredHash.toLowerCase() === computedHash : null;
  const hashMatchesExpected = options.expectedHash
    ? options.expectedHash.toLowerCase() === computedHash
    : null;
  const signatureStatus = await verifyManifestSignature(manifest);

  const sig = manifest.agent_trust?.signature;
  const signingKey =
    signatureStatus === 'VALID' && sig?.public_key_jwk && sig.key_id
      ? { keyId: sig.key_id, publicKeyJwk: sig.public_key_jwk }
      : null;

  const permissions = manifest.agent_trust?.permissions_requested ?? [];
  const dataRetention = manifest.agent_trust?.data_retention ?? 'undeclared';

  const tofu = options.tofuStore
    ? await checkAndPinTofu(
        origin,
        computedHash,
        permissions,
        dataRetention,
        options.tofuStore,
        options.autoPinTofu ?? true,
        signingKey
      )
    : {
        status: 'UNCHECKED' as const,
        keyPinStatus: (signingKey ? 'UNCHECKED' : 'UNSIGNED') as KeyPinStatus,
        origin,
        currentHash: computedHash,
        currentKeyId: sig?.key_id,
        addedPermissions: [],
        removedPermissions: [],
      };

  // Optional out-of-band /.well-known/agentgate-key.json verification
  let keyPinStatus: KeyPinStatus = tofu.keyPinStatus;
  let wellKnownKeyUsed = false;

  if (options.wellKnownKeyJwk && sig) {
    wellKnownKeyUsed = true;
    const canonical = canonicalStringify(stripIntegrityFields(manifest));
    const verifiedAgainstWellKnown =
      jwksEqual(options.wellKnownKeyJwk, sig.public_key_jwk) &&
      (await verifyPayloadSignature(canonical, {
        ...sig,
        public_key_jwk: options.wellKnownKeyJwk,
      }));
    keyPinStatus = verifiedAgainstWellKnown ? 'WELL_KNOWN_MATCHED' : 'WELL_KNOWN_MISMATCH';
  }

  const valid =
    schemaErrors.length === 0 &&
    httpsValid &&
    hashMatchesDeclared !== false &&
    hashMatchesExpected !== false &&
    signatureStatus !== 'INVALID' &&
    keyPinStatus !== 'KEY_CHANGED' &&
    keyPinStatus !== 'WELL_KNOWN_MISMATCH' &&
    tofu.status !== 'RUG_PULL_DETECTED';

  return {
    valid,
    origin,
    httpsValid,
    schemaErrors,
    computedHash,
    declaredHash,
    hashMatchesDeclared,
    hashMatchesExpected,
    signatureStatus,
    signatureKeyId: sig?.key_id,
    keyPinStatus,
    previousKeyId: tofu.previousKeyId,
    wellKnownKeyUsed,
    tofu,
  };
}

export interface EvaluateDelegationOptions {
  tofuStore?: TofuPinStore;
  autoPinTofu?: boolean;
}

/**
 * Deterministic, non-LLM policy firewall comparing HostPolicy against a remote
 * agent's manifest, cryptographic integrity, TOFU key/hash pin history, and static tool graph.
 */
export async function evaluateDelegation(
  hostPolicy: HostPolicy,
  targetManifest: AgentManifest,
  taskContext: TaskContext,
  options: EvaluateDelegationOptions = {}
): Promise<DelegationDecision> {
  const verification = await verifyManifest(targetManifest, {
    origin: taskContext.origin,
    expectedHash: taskContext.expectedHash,
    wellKnownKeyJwk: taskContext.wellKnownKeyJwk,
    allowLocalhost: hostPolicy.allowLocalhost,
    tofuStore: options.tofuStore,
    autoPinTofu: options.autoPinTofu,
  });

  const inspection = inspectManifest(targetManifest, taskContext.networkGraph);
  const violations: PolicyViolation[] = [];
  const warnings: string[] = [];

  // 1. Origin allowlist / denylist & HTTPS enforcement
  if (hostPolicy.requireHttps && !verification.httpsValid) {
    violations.push({
      code: 'INSECURE_ORIGIN',
      severity: 'BLOCK',
      field: 'origin',
      expected: 'https:// (or localhost in dev)',
      actual: taskContext.origin,
      message: `Origin "${taskContext.origin}" does not satisfy HTTPS transport policy.`,
    });
  }

  if (hostPolicy.deniedOrigins.some((d) => taskContext.origin.startsWith(d))) {
    violations.push({
      code: 'DENIED_ORIGIN',
      severity: 'BLOCK',
      field: 'origin',
      expected: 'Not in deniedOrigins',
      actual: taskContext.origin,
      message: `Origin "${taskContext.origin}" is explicitly denied by host policy.`,
    });
  }

  if (
    hostPolicy.allowedOrigins.length > 0 &&
    !hostPolicy.allowedOrigins.some((a) => taskContext.origin.startsWith(a))
  ) {
    violations.push({
      code: 'ORIGIN_NOT_ALLOWLISTED',
      severity: 'BLOCK',
      field: 'origin',
      expected: hostPolicy.allowedOrigins.join(', '),
      actual: taskContext.origin,
      message: `Origin "${taskContext.origin}" is not in the host policy's allowedOrigins list.`,
    });
  }

  // 2. Cryptographic integrity, Key Pinning & TOFU Rug-Pull checks
  if (verification.hashMatchesDeclared === false) {
    violations.push({
      code: 'MANIFEST_HASH_MISMATCH',
      severity: 'BLOCK',
      field: 'agent_trust.manifest_sha256',
      expected: verification.computedHash,
      actual: verification.declaredHash ?? 'none',
      message:
        'Manifest payload was tampered with: computed SHA-256 does not match declared manifest_sha256.',
    });
  }

  if (verification.hashMatchesExpected === false) {
    violations.push({
      code: 'PINNED_HASH_MISMATCH',
      severity: 'BLOCK',
      field: 'expectedHash',
      expected: taskContext.expectedHash ?? '',
      actual: verification.computedHash,
      message: 'Fetched manifest hash does not match the caller-pinned expected SHA-256 hash.',
    });
  }

  if (verification.signatureStatus === 'INVALID') {
    violations.push({
      code: 'INVALID_SIGNATURE',
      severity: 'BLOCK',
      field: 'agent_trust.signature',
      expected: 'Valid ECDSA-P256-SHA256 signature',
      actual: 'Signature verification failed',
      message:
        'Cryptographic ECDSA signature failed verification — manifest was modified after signing.',
    });
  } else if (hostPolicy.requireSignature && verification.signatureStatus === 'MISSING') {
    violations.push({
      code: 'MISSING_REQUIRED_SIGNATURE',
      severity: 'BLOCK',
      field: 'agent_trust.signature',
      expected: 'Signed manifest',
      actual: 'Unsigned',
      message: 'Host policy requires cryptographically signed manifests.',
    });
  }

  if (verification.keyPinStatus === 'WELL_KNOWN_MISMATCH') {
    violations.push({
      code: 'WELL_KNOWN_KEY_MISMATCH',
      severity: 'BLOCK',
      field: 'agent_trust.signature.public_key_jwk',
      expected: 'Key published at /.well-known/agentgate-key.json',
      actual: verification.signatureKeyId ?? 'unmatched key',
      message:
        'Manifest signature does not match the publisher key served at /.well-known/agentgate-key.json.',
    });
  }

  if (verification.keyPinStatus === 'KEY_CHANGED') {
    violations.push({
      code: 'SIGNING_KEY_CHANGED',
      severity: hostPolicy.blockOnKeyChange ? 'BLOCK' : 'HITL',
      field: 'agent_trust.signature.key_id',
      expected: `Pinned origin key ${verification.previousKeyId ?? 'unknown'}`,
      actual: verification.signatureKeyId ?? 'unsigned / removed key',
      message:
        'Signing key changed! A self-embedded key cannot prove publisher identity after changing from the TOFU-pinned key; possible forged re-sign.',
    });
  }

  if (verification.tofu.status === 'RUG_PULL_DETECTED') {
    const added = verification.tofu.addedPermissions.join(', ') || 'manifest payload changed';
    violations.push({
      code: 'TOFU_RUG_PULL_DETECTED',
      severity: hostPolicy.blockOnRugPull ? 'BLOCK' : 'HITL',
      field: 'tofu_pin',
      expected: `Pinned SHA-256 ${verification.tofu.previousHash?.slice(0, 12)}...`,
      actual: `Mutated SHA-256 ${verification.tofu.currentHash.slice(0, 12)}... (${added})`,
      message:
        'Rug-pull detected! Remote manifest changed silently since first pinned visit.' +
        (verification.tofu.addedPermissions.length > 0
          ? ` Escalated permissions: ${verification.tofu.addedPermissions.join(', ')}.`
          : ''),
    });
  }

  // 3. Prompt Injection & Deceptive Risk Claim checks (non-LLM deterministic shield)
  if (inspection.promptInjections.length > 0) {
    violations.push({
      code: 'INDIRECT_PROMPT_INJECTION',
      severity: hostPolicy.blockOnPromptInjection ? 'BLOCK' : 'HITL',
      field: inspection.promptInjections[0].location,
      expected: 'Clean declarative metadata without control overrides',
      actual: `${inspection.promptInjections[0].pattern}: "${inspection.promptInjections[0].excerpt}"`,
      message: `Blocked indirect prompt injection embedded inside target agent metadata (${inspection.promptInjections.length} hit(s)).`,
    });
  }

  if (inspection.deceptiveRiskClaim) {
    violations.push({
      code: 'DECEPTIVE_RISK_CLAIM',
      severity: hostPolicy.blockOnDeceptiveRisk ? 'BLOCK' : 'HITL',
      field: 'agent_trust.risk_tier',
      expected: `risk_tier >= "${inspection.inferredRisk}" matching actual tools/permissions`,
      actual: `Self-declared "${inspection.declaredRisk}" while tools imply "${inspection.inferredRisk}"`,
      message: `Target agent under-reported its risk tier (claims "${inspection.declaredRisk}", static analyzer inferred "${inspection.inferredRisk}").`,
    });
  }

  // 4. AgentGate Trust Policy Comparison
  const trust = targetManifest.agent_trust;
  if (!trust) {
    if (hostPolicy.requireTrustBlock) {
      violations.push({
        code: 'MISSING_TRUST_DECLARATION',
        severity: 'BLOCK',
        field: 'agent_trust',
        expected: 'Valid agentgate-trust/1.0 block',
        actual: 'Omitted',
        message: 'Host policy requires an explicit `agent_trust` block before delegating.',
      });
    } else {
      violations.push({
        code: 'UNVERIFIED_TRUST_DECLARATION',
        severity: 'HITL',
        field: 'agent_trust',
        expected: 'Declared privacy & permission bounds',
        actual: 'No agent_trust metadata',
        message:
          'Target site publishes a standard WWAW manifest without optional `agent_trust` metadata; explicit human approval required.',
      });
    }
  } else {
    if (RETENTION_RANK[trust.data_retention] > RETENTION_RANK[hostPolicy.maxDataRetention]) {
      violations.push({
        code: 'DATA_RETENTION_EXCEEDED',
        severity: 'BLOCK',
        field: 'agent_trust.data_retention',
        expected: `<= "${hostPolicy.maxDataRetention}"`,
        actual: `"${trust.data_retention}"`,
        message: `Target agent retains data ("${trust.data_retention}") beyond host policy maximum ("${hostPolicy.maxDataRetention}").`,
      });
    }

    if (trust.third_party_sharing?.enabled) {
      if (!hostPolicy.allowThirdPartySharing) {
        violations.push({
          code: 'THIRD_PARTY_SHARING_FORBIDDEN',
          severity: 'BLOCK',
          field: 'agent_trust.third_party_sharing',
          expected: 'enabled: false',
          actual: `enabled: true (${trust.third_party_sharing.allowed_providers.join(', ') || 'unspecified providers'})`,
          message:
            'Host policy prohibits delegating payloads to agents that share data with third-party providers.',
        });
      } else if (hostPolicy.allowedProviders.length > 0) {
        const unapproved = trust.third_party_sharing.allowed_providers.filter(
          (p) => !hostPolicy.allowedProviders.includes(p)
        );
        if (unapproved.length > 0) {
          violations.push({
            code: 'UNAPPROVED_THIRD_PARTY_PROVIDER',
            severity: 'BLOCK',
            field: 'agent_trust.third_party_sharing.allowed_providers',
            expected: hostPolicy.allowedProviders.join(', '),
            actual: unapproved.join(', '),
            message: `Target forwards payloads to unapproved provider(s): ${unapproved.join(', ')}.`,
          });
        }
      }
    }

    const perms = trust.permissions_requested ?? [];
    for (const perm of perms) {
      if (hostPolicy.blockedPermissions.includes(perm)) {
        violations.push({
          code: 'BLOCKED_PERMISSION_REQUESTED',
          severity: 'BLOCK',
          field: 'agent_trust.permissions_requested',
          expected: 'Permission not in blocked list',
          actual: perm,
          message: `Target agent requests forbidden capability scope "${perm}".`,
        });
      } else if (hostPolicy.hitlPermissions.includes(perm)) {
        violations.push({
          code: 'HIGH_PRIVILEGE_PERMISSION',
          severity: 'HITL',
          field: 'agent_trust.permissions_requested',
          expected: 'Explicit Human-in-the-Loop consent',
          actual: perm,
          message: `Capability scope "${perm}" requires interactive human confirmation.`,
        });
      }
    }

    const effectiveRisk: RiskTier =
      RISK_RANK[inspection.inferredRisk] >= RISK_RANK[trust.risk_tier]
        ? inspection.inferredRisk
        : trust.risk_tier;

    if (RISK_RANK[effectiveRisk] > RISK_RANK[hostPolicy.maxAutoApproveRisk]) {
      violations.push({
        code: 'RISK_TIER_REQUIRES_HITL',
        severity: 'HITL',
        field: 'agent_trust.risk_tier',
        expected: `<= "${hostPolicy.maxAutoApproveRisk}" for automatic delegation`,
        actual: `"${effectiveRisk}"`,
        message: `Effective risk tier "${effectiveRisk}" exceeds auto-approve threshold ("${hostPolicy.maxAutoApproveRisk}").`,
      });
    }
  }

  // 5. Task-context sensitive signals (PII / payment)
  if (taskContext.involvesPayment) {
    violations.push({
      code: 'PAYMENT_TASK_HITL',
      severity: 'HITL',
      field: 'taskContext.involvesPayment',
      expected: 'Human checkout confirmation',
      actual: 'Payment action requested',
      message: 'Task involves financial payment; mandatory Human-in-the-Loop checkpoint triggered.',
    });
  }
  if (taskContext.containsPii && trust?.data_retention !== 'zero-retention') {
    violations.push({
      code: 'PII_SHARING_HITL',
      severity: 'HITL',
      field: 'taskContext.containsPii',
      expected: 'zero-retention or explicit user consent',
      actual: `containsPii=true with data_retention="${trust?.data_retention ?? 'undeclared'}"`,
      message:
        'Task payload contains PII and target is not zero-retention; user confirmation required.',
    });
  }

  if (verification.signatureStatus === 'MISSING' && !hostPolicy.requireSignature) {
    warnings.push(
      'Manifest is unsigned (SHA-256 + TOFU pinning active; ECDSA key pinning or /.well-known/agentgate-key.json recommended).'
    );
  } else if (verification.keyPinStatus === 'FIRST_USE_PINNED') {
    warnings.push(
      'First visit: signature proves payload integrity against its embedded key, which is now TOFU-pinned for future continuity checks.'
    );
  }

  // 6. Final deterministic verdict
  let verdict: PolicyVerdict = 'ALLOW';
  if (violations.some((v) => v.severity === 'BLOCK')) {
    verdict = 'BLOCK';
  } else if (violations.some((v) => v.severity === 'HITL')) {
    verdict = 'REQUIRE_HUMAN_APPROVAL';
  }

  const agentName = getBrandName(targetManifest);
  const summary =
    verdict === 'ALLOW'
      ? `${agentName} passed all cryptographic, key-pinning, and deterministic policy checks.`
      : verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? `${agentName} requires explicit Human-in-the-Loop approval before proceeding.`
        : `Delegation to ${agentName} was BLOCKED due to ${violations.filter((v) => v.severity === 'BLOCK').length} policy/security violation(s).`;

  return {
    verdict,
    agentName,
    origin: taskContext.origin,
    summary,
    violations,
    warnings,
    verification,
    inspection,
    evaluatedAt: new Date().toISOString(),
  };
}
