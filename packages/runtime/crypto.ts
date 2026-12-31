import type { AgentManifest, ManifestSignature } from './types';

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('AgentGate requires the native Web Crypto API (crypto.subtle).');
  }
  return subtle;
}

/**
 * Deterministic recursive key-sorting JSON serializer (JCS-inspired)
 * so SHA-256 digests and ECDSA signatures are identical across engines.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const pairs = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`);
  return `{${pairs.join(',')}}`;
}

/**
 * Returns a deep clone of the manifest with `agent_trust.manifest_sha256`
 * and `agent_trust.signature` stripped so hashing/signing is idempotent.
 */
export function stripIntegrityFields(manifest: AgentManifest): Record<string, unknown> {
  const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  if (clone.agent_trust && typeof clone.agent_trust === 'object') {
    const trust = { ...(clone.agent_trust as Record<string, unknown>) };
    delete trust.manifest_sha256;
    delete trust.signature;
    clone.agent_trust = trust;
  }
  return clone;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await getSubtle().digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function computeManifestHash(manifest: AgentManifest): Promise<string> {
  const stripped = stripIntegrityFields(manifest);
  const canonical = canonicalStringify(stripped);
  return sha256Hex(canonical);
}

export interface GeneratedKeyPair {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  keyId: string;
}

export async function generateSigningKeyPair(): Promise<GeneratedKeyPair> {
  const subtle = getSubtle();
  const keyPair = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const publicKeyJwk = await subtle.exportKey('jwk', keyPair.publicKey);
  const keyId = `agk_${(await sha256Hex(canonicalStringify(publicKeyJwk))).slice(0, 12)}`;
  return {
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicKeyJwk,
    keyId,
  };
}

export async function signPayload(
  canonicalPayload: string,
  privateKey: CryptoKey,
  publicKeyJwk: JsonWebKey,
  keyId: string
): Promise<ManifestSignature> {
  const subtle = getSubtle();
  const data = new TextEncoder().encode(canonicalPayload);
  const rawSig = await subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    data
  );
  return {
    algorithm: 'ECDSA-P256-SHA256',
    key_id: keyId,
    public_key_jwk: publicKeyJwk,
    sig_base64: bytesToBase64(new Uint8Array(rawSig)),
    signed_at: new Date().toISOString(),
  };
}

export async function verifyPayloadSignature(
  canonicalPayload: string,
  signature: ManifestSignature
): Promise<boolean> {
  try {
    if (signature.algorithm !== 'ECDSA-P256-SHA256' || !signature.public_key_jwk || !signature.sig_base64) {
      return false;
    }
    const subtle = getSubtle();
    const publicKey = await subtle.importKey(
      'jwk',
      signature.public_key_jwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const data = new TextEncoder().encode(canonicalPayload);
    const sigBytes = base64ToBytes(signature.sig_base64);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    return await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      sigBuffer,
      data
    );
  } catch {
    return false;
  }
}

/**
 * Computes canonical SHA-256 and signs an AgentManifest using Web Crypto ECDSA P-256.
 * Returns a new manifest with `agent_trust.manifest_sha256` and `agent_trust.signature` populated.
 */
export async function signManifest(
  manifest: AgentManifest,
  keyPair?: GeneratedKeyPair
): Promise<{ signedManifest: AgentManifest; keyPair: GeneratedKeyPair }> {
  const kp = keyPair ?? (await generateSigningKeyPair());
  const clone = JSON.parse(JSON.stringify(manifest)) as AgentManifest;
  if (!clone.agent_trust) {
    clone.agent_trust = {
      schema_version: 'agentgate-trust/1.0',
      permissions_requested: [],
      data_retention: 'session-only',
      third_party_sharing: { enabled: false, allowed_providers: [] },
      risk_tier: 'low',
    };
  }
  const canonical = canonicalStringify(stripIntegrityFields(clone));
  const hash = await sha256Hex(canonical);
  const signature = await signPayload(canonical, kp.privateKey, kp.publicKeyJwk, kp.keyId);
  clone.agent_trust.manifest_sha256 = hash;
  clone.agent_trust.signature = signature;
  return { signedManifest: clone, keyPair: kp };
}

export async function verifyManifestSignature(manifest: AgentManifest): Promise<'VALID' | 'INVALID' | 'MISSING'> {
  const sig = manifest.agent_trust?.signature;
  if (!sig) return 'MISSING';
  const canonical = canonicalStringify(stripIntegrityFields(manifest));
  const ok = await verifyPayloadSignature(canonical, sig);
  return ok ? 'VALID' : 'INVALID';
}
