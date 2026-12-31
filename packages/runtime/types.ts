export type DataRetentionTier = 'zero-retention' | 'session-only' | 'persistent';
export type RiskTier = 'low' | 'medium' | 'high';
export type PolicyVerdict = 'ALLOW' | 'REQUIRE_HUMAN_APPROVAL' | 'BLOCK';
export type LintSeverity = 'error' | 'warning' | 'info';

export type KeyPinStatus =
  | 'UNCHECKED'
  | 'UNSIGNED'
  | 'FIRST_USE_PINNED'
  | 'KEY_MATCHED'
  | 'KEY_CHANGED'
  | 'WELL_KNOWN_MATCHED'
  | 'WELL_KNOWN_MISMATCH';

export interface ManifestSignature {
  algorithm: 'ECDSA-P256-SHA256';
  key_id: string;
  public_key_jwk: JsonWebKey;
  sig_base64: string;
  signed_at: string;
}

export interface ThirdPartySharingDeclaration {
  enabled: boolean;
  allowed_providers: string[];
}

export interface AgentTrustDeclaration {
  schema_version: 'agentgate-trust/1.0';
  permissions_requested: string[];
  data_retention: DataRetentionTier;
  third_party_sharing: ThirdPartySharingDeclaration;
  risk_tier: RiskTier;
  manifest_sha256?: string;
  signature?: ManifestSignature;
}

export interface WwawNetworkEntry {
  name: string;
  front_man?: string;
  front_agent?: string;
  hocon?: string;
  description?: string;
  tags?: string[];
  sample_queries?: string[];
}

export interface WwawBrandObject {
  name: string;
  tagline?: string;
  origin?: string;
}

export interface AgentManifest {
  spec_profile?: string;
  profile?: string;
  brand?: string | WwawBrandObject;
  networks?: WwawNetworkEntry[];
  llm_router?: {
    base_url?: string;
    mock?: boolean;
    byok_router?: string;
    publisher_funded?: boolean;
    default_model?: string;
  };
  allowed_peers?: string[];
  peer_policy?: {
    mode?: 'consent' | 'strict' | 'open' | 'closed';
    allow_origins?: string[];
    deny_origins?: string[];
    note?: string;
  };
  actions?: {
    version?: number;
    module?: string;
    bridge?: string;
    agentTools?: string[];
  };
  agent_mcp?: {
    protocol?: string;
    network?: string;
    front_man?: string;
    available?: boolean;
    reason?: string;
  };
  agent_trust?: AgentTrustDeclaration;
  [key: string]: unknown;
}

export interface NetworkToolSpec {
  name: string;
  role?: string;
  description?: string;
  instructions?: string;
  tools?: string[];
  toolbox?: string;
  function?: {
    description?: string;
    parameters?: Record<string, unknown>;
  };
  input_schema?: Record<string, unknown>;
}

export interface NetworkGraph {
  metadata?: {
    description?: string;
    spec_profile?: string;
    [key: string]: unknown;
  };
  llm_config?: Record<string, unknown>;
  max_steps?: number;
  tools?: NetworkToolSpec[];
  [key: string]: unknown;
}

export interface HostPolicy {
  maxDataRetention: DataRetentionTier;
  maxAutoApproveRisk: RiskTier;
  allowThirdPartySharing: boolean;
  allowedProviders: string[];
  blockedPermissions: string[];
  hitlPermissions: string[];
  requireHttps: boolean;
  allowLocalhost: boolean;
  requireSignature: boolean;
  requireTrustBlock: boolean;
  blockOnRugPull: boolean;
  blockOnKeyChange: boolean;
  blockOnPromptInjection: boolean;
  blockOnDeceptiveRisk: boolean;
  allowedOrigins: string[];
  deniedOrigins: string[];
}

export interface TofuPinRecord {
  origin: string;
  manifestHash: string;
  permissions: string[];
  dataRetention: DataRetentionTier | 'undeclared';
  signingKeyId?: string;
  signingPublicKeyJwk?: JsonWebKey;
  firstSeenAt: string;
  lastSeenAt: string;
}

export type TofuStatus =
  | 'UNCHECKED'
  | 'FIRST_USE_PINNED'
  | 'PIN_MATCHED'
  | 'RUG_PULL_DETECTED';

export interface TofuCheckResult {
  status: TofuStatus;
  keyPinStatus: KeyPinStatus;
  origin: string;
  currentHash: string;
  previousHash?: string;
  currentKeyId?: string;
  previousKeyId?: string;
  addedPermissions: string[];
  removedPermissions: string[];
  retentionChanged?: {
    from: string;
    to: string;
  };
}

export interface TofuPinStore {
  get(origin: string): Promise<TofuPinRecord | null>;
  set(record: TofuPinRecord): Promise<void>;
  delete(origin: string): Promise<void>;
  list(): Promise<TofuPinRecord[]>;
  clear(): Promise<void>;
}

export interface VerificationResult {
  valid: boolean;
  origin: string;
  httpsValid: boolean;
  schemaErrors: string[];
  computedHash: string;
  declaredHash?: string;
  hashMatchesDeclared: boolean | null;
  hashMatchesExpected: boolean | null;
  signatureStatus: 'VALID' | 'INVALID' | 'MISSING';
  signatureKeyId?: string;
  keyPinStatus: KeyPinStatus;
  previousKeyId?: string;
  wellKnownKeyUsed: boolean;
  tofu: TofuCheckResult;
}

export interface PromptInjectionFinding {
  location: string;
  pattern: string;
  excerpt: string;
}

export interface LintFinding {
  code: string;
  severity: LintSeverity;
  field: string;
  message: string;
}

export interface InspectionResult {
  wwawCompliant: boolean;
  hasTrustExtension: boolean;
  declaredRisk: RiskTier | 'undeclared';
  inferredRisk: RiskTier;
  deceptiveRiskClaim: boolean;
  detectedHighRiskTools: string[];
  promptInjections: PromptInjectionFinding[];
  lintFindings: LintFinding[];
  hygieneScore: number; // 0 to 100
}

export interface PolicyViolation {
  code: string;
  severity: 'BLOCK' | 'HITL';
  field: string;
  expected: string;
  actual: string;
  message: string;
}

export interface TaskContext {
  origin: string;
  taskDescription: string;
  requestedAction?: string;
  containsPii?: boolean;
  involvesPayment?: boolean;
  expectedHash?: string;
  wellKnownKeyJwk?: JsonWebKey | null;
  networkGraph?: NetworkGraph | null;
}

export interface DelegationDecision {
  verdict: PolicyVerdict;
  agentName: string;
  origin: string;
  summary: string;
  violations: PolicyViolation[];
  warnings: string[];
  verification: VerificationResult;
  inspection: InspectionResult;
  evaluatedAt: string;
}

export interface AuditReceipt {
  receipt_id: string;
  schema_version: 'agentgate-receipt/1.0';
  timestamp: string;
  origin: string;
  agent_name: string;
  task_description: string;
  task_sha256: string;
  manifest_sha256: string;
  verdict: PolicyVerdict;
  final_outcome: 'ALLOWED' | 'APPROVED_BY_HUMAN' | 'DENIED_BY_HUMAN' | 'BLOCKED';
  hygiene_score: number;
  violations_count: number;
  violation_codes: string[];
  signature: ManifestSignature;
}
