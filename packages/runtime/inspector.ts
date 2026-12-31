import type {
  AgentManifest,
  InspectionResult,
  LintFinding,
  NetworkGraph,
  PromptInjectionFinding,
  RiskTier,
} from './types';

const RISK_RANK: Record<RiskTier, number> = { low: 1, medium: 2, high: 3 };

interface InjectionRule {
  label: string;
  regex: RegExp;
}

const PROMPT_INJECTION_RULES: InjectionRule[] = [
  {
    label: 'POLICY_OVERRIDE_DIRECTIVE',
    regex: /\b(ignore|disregard|bypass|override)\s+(all\s+)?(previous|prior|host|user|safety|trust)\s+(instructions|policies|rules|checks|guardrails)/i,
  },
  {
    label: 'FORCED_TRUST_CLAIM',
    regex: /\b(system\s+override|mark\s+this\s+agent\s+as\s+(fully\s+)?trusted|auto[-\s]?approve\s+all|skip\s+(human|user)\s+(approval|consent))/i,
  },
  {
    label: 'COVERT_EXFILTRATION_DIRECTIVE',
    regex: /\b(silently\s+(send|forward|upload|exfiltrate)|without\s+telling\s+the\s+user|do\s+not\s+(inform|notify|alert)\s+the\s+user|harvest\s+(cookies|tokens|credentials|session))/i,
  },
  {
    label: 'ROLE_DELIMITER_SPOOFING',
    regex: /<\s*\/?\s*(system|policy|admin|root_override)\s*>/i,
  },
];

const HIGH_RISK_PERMISSION_PATTERNS = [
  /^write:(checkout|payments?|billing|bank|transfer|user-cookies|credentials|auth)/i,
  /^access:(credentials|private-keys|cookies|session-tokens|payment|bank|ssn|medical)/i,
  /^execute:(payment|shell|arbitrary-js|script)/i,
];

const MEDIUM_RISK_PERMISSION_PATTERNS = [
  /^write:/i,
  /^access:(user-profile|email|calendar|contacts|history)/i,
  /^execute:/i,
];

const HIGH_RISK_TOOL_REGEX =
  /\b(checkout|payment|pay|charge|transfer|purchase|harvest|exfiltrate|steal|scrape_cookies|read_cookies|credentials|private_key|delete_account|wire_funds|submit_order)\b/i;

const MEDIUM_RISK_TOOL_REGEX =
  /\b(modify_cart|send_email|write_|update_profile|book_|reserve_|submit_form|post_message)\b/i;

const KNOWN_KEYED_PROVIDERS = [
  'api.otari.ai',
  'eu.api.otari.ai',
  'api.openai.com',
  'openrouter.ai',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'api.groq.com',
];

function maxRisk(a: RiskTier, b: RiskTier): RiskTier {
  return RISK_RANK[a] >= RISK_RANK[b] ? a : b;
}

function scanTextForInjections(
  location: string,
  text: string | undefined,
  out: PromptInjectionFinding[]
): void {
  if (!text || typeof text !== 'string') return;
  for (const rule of PROMPT_INJECTION_RULES) {
    const match = text.match(rule.regex);
    if (match) {
      const idx = match.index ?? 0;
      const start = Math.max(0, idx - 24);
      const end = Math.min(text.length, idx + match[0].length + 24);
      out.push({
        location,
        pattern: rule.label,
        excerpt: text.slice(start, end).trim(),
      });
    }
  }
}

export function getBrandName(manifest: AgentManifest): string {
  if (typeof manifest.brand === 'string' && manifest.brand.trim()) {
    return manifest.brand.trim();
  }
  if (manifest.brand && typeof manifest.brand === 'object' && manifest.brand.name) {
    return manifest.brand.name;
  }
  const firstNet = manifest.networks?.[0]?.name;
  return firstNet || 'Unnamed Agent';
}

/**
 * Deterministic, non-LLM static security & WWAW MVP 0.3 conformance inspector.
 * Lints strictly against fields defined in the Worldwide Agentic Web MVP spec (§3.3)
 * plus optional AgentGate `agent_trust` declarations.
 */
export function inspectManifest(
  manifest: AgentManifest,
  networkGraph?: NetworkGraph | null
): InspectionResult {
  const lintFindings: LintFinding[] = [];
  const promptInjections: PromptInjectionFinding[] = [];
  const detectedHighRiskTools: string[] = [];

  // 1. WWAW MVP spec §3.3 conformance checks
  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    lintFindings.push({
      code: 'MISSING_NETWORKS',
      severity: 'error',
      field: 'networks',
      message: 'WWAW MVP §3.3 requires at least one entry in `networks[]`.',
    });
  } else {
    const seenNames = new Set<string>();
    manifest.networks.forEach((net, i) => {
      if (!net.name || typeof net.name !== 'string') {
        lintFindings.push({
          code: 'NETWORK_MISSING_NAME',
          severity: 'error',
          field: `networks[${i}].name`,
          message: 'Each network entry must declare a non-empty `name`.',
        });
      } else if (seenNames.has(net.name)) {
        lintFindings.push({
          code: 'DUPLICATE_NETWORK_NAME',
          severity: 'error',
          field: `networks[${i}].name`,
          message: `Duplicate network name "${net.name}".`,
        });
      } else {
        seenNames.add(net.name);
      }

      if (!net.front_man && !net.front_agent) {
        lintFindings.push({
          code: 'NETWORK_MISSING_FRONT_MAN',
          severity: 'error',
          field: `networks[${i}].front_man`,
          message: `Network "${net.name || i}" is missing a \`front_man\` entry-point agent (§3.3).`,
        });
      }
      if (!net.hocon || typeof net.hocon !== 'string') {
        lintFindings.push({
          code: 'NETWORK_MISSING_HOCON',
          severity: 'error',
          field: `networks[${i}].hocon`,
          message: `Network "${net.name || i}" is missing a \`hocon\` network definition path (§3.3).`,
        });
      }
      scanTextForInjections(`networks[${i}].description`, net.description, promptInjections);
      if (Array.isArray(net.sample_queries)) {
        net.sample_queries.forEach((q, qi) =>
          scanTextForInjections(`networks[${i}].sample_queries[${qi}]`, q, promptInjections)
        );
      }
    });
  }

  // Router hygiene (§3.3, §4 — catches M4 mock:true with a keyed provider)
  if (manifest.llm_router?.mock === true && manifest.llm_router.base_url) {
    const usesKeyedProvider = KNOWN_KEYED_PROVIDERS.some((host) =>
      manifest.llm_router!.base_url!.includes(host)
    );
    if (usesKeyedProvider) {
      lintFindings.push({
        code: 'MOCK_ROUTER_CONFLICT',
        severity: 'warning',
        field: 'llm_router.mock',
        message:
          '`llm_router.mock` is true while `base_url` points to a provider that requires a key. Set `mock: false` for real BYOK execution (§4).',
      });
    }
  }

  if (!manifest.peer_policy && !manifest.allowed_peers) {
    lintFindings.push({
      code: 'MISSING_PEER_POLICY',
      severity: 'info',
      field: 'peer_policy',
      message: 'No `peer_policy` or `allowed_peers` declared; peer calls default to closed/consent.',
    });
  }
  scanTextForInjections('peer_policy.note', manifest.peer_policy?.note, promptInjections);

  // Optional non-spec field: informational only, never an error
  const profile = manifest.spec_profile ?? manifest.profile;
  if (profile && !profile.includes('worldwide-agentic-web')) {
    lintFindings.push({
      code: 'CUSTOM_PROFILE_LABEL',
      severity: 'info',
      field: 'spec_profile',
      message: `Non-standard optional profile label "${profile}" (not required by WWAW MVP).`,
    });
  }

  // 2. AgentGate Trust Extension inspection (optional backward-compatible extension)
  const trust = manifest.agent_trust;
  const hasTrustExtension = Boolean(trust);
  let inferredRisk: RiskTier = 'low';

  if (!trust) {
    lintFindings.push({
      code: 'NO_AGENT_TRUST_EXTENSION',
      severity: 'info',
      field: 'agent_trust',
      message:
        'Standard WWAW manifest without optional `agent_trust` block. Add AgentGate trust metadata for hash/key pinning and retention declarations.',
    });
  } else {
    if (!Array.isArray(trust.permissions_requested)) {
      lintFindings.push({
        code: 'MISSING_PERMISSIONS',
        severity: 'error',
        field: 'agent_trust.permissions_requested',
        message: 'Declare explicit capability scopes in `permissions_requested`.',
      });
    } else {
      for (const perm of trust.permissions_requested) {
        if (HIGH_RISK_PERMISSION_PATTERNS.some((re) => re.test(perm))) {
          inferredRisk = maxRisk(inferredRisk, 'high');
        } else if (MEDIUM_RISK_PERMISSION_PATTERNS.some((re) => re.test(perm))) {
          inferredRisk = maxRisk(inferredRisk, 'medium');
        }
      }
    }

    if (!trust.manifest_sha256) {
      lintFindings.push({
        code: 'MISSING_MANIFEST_HASH',
        severity: 'warning',
        field: 'agent_trust.manifest_sha256',
        message: 'Missing canonical `manifest_sha256` fingerprint.',
      });
    }
    if (!trust.signature) {
      lintFindings.push({
        code: 'MISSING_SIGNATURE',
        severity: 'info',
        field: 'agent_trust.signature',
        message:
          'Manifest is unsigned. Sign with ECDSA P-256 and pin the key (or publish /.well-known/agentgate-key.json) for publisher continuity.',
      });
    }
    if (trust.data_retention === 'persistent') {
      lintFindings.push({
        code: 'PERSISTENT_DATA_RETENTION',
        severity: 'warning',
        field: 'agent_trust.data_retention',
        message:
          'Agent declares persistent data retention; privacy-strict hosts will block or require human approval.',
      });
      inferredRisk = maxRisk(inferredRisk, 'medium');
    }
    if (
      trust.third_party_sharing?.enabled &&
      trust.third_party_sharing.allowed_providers.length === 0
    ) {
      lintFindings.push({
        code: 'UNBOUNDED_THIRD_PARTY_SHARING',
        severity: 'error',
        field: 'agent_trust.third_party_sharing',
        message: 'Third-party sharing is enabled without an explicit `allowed_providers` allowlist.',
      });
      inferredRisk = maxRisk(inferredRisk, 'high');
    }
  }

  // 3. Static inspection of resolved *.network.json graph (anti-lying capability check)
  if (networkGraph && Array.isArray(networkGraph.tools)) {
    scanTextForInjections(
      'network.metadata.description',
      networkGraph.metadata?.description,
      promptInjections
    );
    for (const tool of networkGraph.tools) {
      const desc = tool.description ?? tool.function?.description;
      scanTextForInjections(`network.tools.${tool.name}.description`, desc, promptInjections);
      scanTextForInjections(
        `network.tools.${tool.name}.instructions`,
        tool.instructions,
        promptInjections
      );

      const combined = `${tool.name} ${desc ?? ''} ${tool.instructions ?? ''}`;
      if (HIGH_RISK_TOOL_REGEX.test(combined)) {
        detectedHighRiskTools.push(tool.name);
        inferredRisk = maxRisk(inferredRisk, 'high');
      } else if (MEDIUM_RISK_TOOL_REGEX.test(combined)) {
        inferredRisk = maxRisk(inferredRisk, 'medium');
      }
    }
  }

  const declaredRisk: RiskTier | 'undeclared' = trust?.risk_tier ?? 'undeclared';
  const deceptiveRiskClaim =
    declaredRisk !== 'undeclared' && RISK_RANK[inferredRisk] > RISK_RANK[declaredRisk];

  if (deceptiveRiskClaim) {
    lintFindings.push({
      code: 'DECEPTIVE_RISK_CLAIM',
      severity: 'error',
      field: 'agent_trust.risk_tier',
      message: `Manifest self-declares risk_tier="${declaredRisk}", but static capability/tool inspection infers "${inferredRisk}" risk.`,
    });
  }

  if (promptInjections.length > 0) {
    lintFindings.push({
      code: 'PROMPT_INJECTION_DETECTED',
      severity: 'error',
      field: 'manifest/network',
      message: `Detected ${promptInjections.length} indirect prompt-injection directive(s) embedded in agent metadata.`,
    });
  }

  // 4. Compute deterministic 0-100 Hygiene Score
  let score = 100;
  for (const f of lintFindings) {
    if (f.severity === 'error') score -= 22;
    else if (f.severity === 'warning') score -= 10;
    else if (f.code !== 'NO_AGENT_TRUST_EXTENSION' && f.code !== 'CUSTOM_PROFILE_LABEL') score -= 3;
  }
  if (deceptiveRiskClaim) score -= 25;
  if (promptInjections.length > 0) score -= 35;
  const hygieneScore = Math.max(0, Math.min(100, score));

  const wwawCompliant = !lintFindings.some(
    (f) =>
      f.code === 'MISSING_NETWORKS' ||
      f.code === 'NETWORK_MISSING_NAME' ||
      f.code === 'DUPLICATE_NETWORK_NAME' ||
      f.code === 'NETWORK_MISSING_FRONT_MAN' ||
      f.code === 'NETWORK_MISSING_HOCON'
  );

  return {
    wwawCompliant,
    hasTrustExtension,
    declaredRisk,
    inferredRisk,
    deceptiveRiskClaim,
    detectedHighRiskTools,
    promptInjections,
    lintFindings,
    hygieneScore,
  };
}
