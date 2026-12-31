import { canonicalStringify } from './crypto';
import type {
  DataRetentionTier,
  KeyPinStatus,
  TofuCheckResult,
  TofuPinRecord,
  TofuPinStore,
} from './types';

const STORAGE_KEY = 'agentgate:tofu_pins:v1';

export class MemoryTofuStore implements TofuPinStore {
  private map = new Map<string, TofuPinRecord>();

  async get(origin: string): Promise<TofuPinRecord | null> {
    return this.map.get(origin) ?? null;
  }

  async set(record: TofuPinRecord): Promise<void> {
    this.map.set(record.origin, record);
  }

  async delete(origin: string): Promise<void> {
    this.map.delete(origin);
  }

  async list(): Promise<TofuPinRecord[]> {
    return Array.from(this.map.values());
  }

  async clear(): Promise<void> {
    this.map.clear();
  }
}

export class BrowserTofuStore implements TofuPinStore {
  private fallback = new MemoryTofuStore();

  private readAll(): Record<string, TofuPinRecord> | null {
    try {
      if (typeof globalThis.localStorage === 'undefined') return null;
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, TofuPinRecord>;
    } catch {
      return null;
    }
  }

  private writeAll(data: Record<string, TofuPinRecord>): boolean {
    try {
      if (typeof globalThis.localStorage === 'undefined') return false;
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  async get(origin: string): Promise<TofuPinRecord | null> {
    const all = this.readAll();
    if (!all) return this.fallback.get(origin);
    return all[origin] ?? null;
  }

  async set(record: TofuPinRecord): Promise<void> {
    const all = this.readAll();
    if (!all) return this.fallback.set(record);
    all[record.origin] = record;
    this.writeAll(all);
  }

  async delete(origin: string): Promise<void> {
    const all = this.readAll();
    if (!all) return this.fallback.delete(origin);
    delete all[origin];
    this.writeAll(all);
  }

  async list(): Promise<TofuPinRecord[]> {
    const all = this.readAll();
    if (!all) return this.fallback.list();
    return Object.values(all);
  }

  async clear(): Promise<void> {
    const all = this.readAll();
    if (!all) return this.fallback.clear();
    this.writeAll({});
  }
}

export interface SigningKeyInfo {
  keyId: string;
  publicKeyJwk: JsonWebKey;
}

function jwksMatch(a?: JsonWebKey, b?: JsonWebKey): boolean {
  if (!a || !b) return false;
  return (
    a.kty === b.kty &&
    a.crv === b.crv &&
    a.x === b.x &&
    a.y === b.y &&
    canonicalStringify({ kty: a.kty, crv: a.crv, x: a.x, y: a.y }) ===
      canonicalStringify({ kty: b.kty, crv: b.crv, x: b.x, y: b.y })
  );
}

/**
 * Trust-On-First-Use (TOFU) manifest hash + signing-key pin detector.
 * Pins both the canonical manifest SHA-256 and the origin's ECDSA public key JWK
 * on first contact so re-signing a modified manifest with a newly generated key
 * is caught as KEY_CHANGED rather than trusted.
 */
export async function checkAndPinTofu(
  origin: string,
  manifestHash: string,
  permissions: string[],
  dataRetention: DataRetentionTier | 'undeclared',
  store: TofuPinStore,
  autoPin = true,
  signingKey?: SigningKeyInfo | null
): Promise<TofuCheckResult> {
  const existing = await store.get(origin);
  const now = new Date().toISOString();

  if (!existing) {
    if (autoPin) {
      await store.set({
        origin,
        manifestHash,
        permissions: [...permissions],
        dataRetention,
        signingKeyId: signingKey?.keyId,
        signingPublicKeyJwk: signingKey?.publicKeyJwk,
        firstSeenAt: now,
        lastSeenAt: now,
      });
    }
    return {
      status: 'FIRST_USE_PINNED',
      keyPinStatus: signingKey ? 'FIRST_USE_PINNED' : 'UNSIGNED',
      origin,
      currentHash: manifestHash,
      currentKeyId: signingKey?.keyId,
      addedPermissions: [],
      removedPermissions: [],
    };
  }

  // Evaluate signing key continuity independently of manifest hash
  let keyPinStatus: KeyPinStatus = 'UNSIGNED';
  if (existing.signingPublicKeyJwk) {
    if (signingKey && jwksMatch(existing.signingPublicKeyJwk, signingKey.publicKeyJwk)) {
      keyPinStatus = 'KEY_MATCHED';
    } else {
      // Previously signed origin is now unsigned or signed by a DIFFERENT key
      keyPinStatus = 'KEY_CHANGED';
    }
  } else if (signingKey) {
    keyPinStatus = 'FIRST_USE_PINNED';
  }

  if (existing.manifestHash === manifestHash) {
    await store.set({
      ...existing,
      lastSeenAt: now,
      signingKeyId: existing.signingKeyId ?? signingKey?.keyId,
      signingPublicKeyJwk: existing.signingPublicKeyJwk ?? signingKey?.publicKeyJwk,
    });
    return {
      status: 'PIN_MATCHED',
      keyPinStatus,
      origin,
      currentHash: manifestHash,
      previousHash: existing.manifestHash,
      currentKeyId: signingKey?.keyId,
      previousKeyId: existing.signingKeyId,
      addedPermissions: [],
      removedPermissions: [],
    };
  }

  const prevSet = new Set(existing.permissions);
  const currSet = new Set(permissions);
  const addedPermissions = permissions.filter((p) => !prevSet.has(p));
  const removedPermissions = existing.permissions.filter((p) => !currSet.has(p));
  const retentionChanged =
    existing.dataRetention !== dataRetention
      ? { from: existing.dataRetention, to: dataRetention }
      : undefined;

  return {
    status: 'RUG_PULL_DETECTED',
    keyPinStatus,
    origin,
    currentHash: manifestHash,
    previousHash: existing.manifestHash,
    currentKeyId: signingKey?.keyId,
    previousKeyId: existing.signingKeyId,
    addedPermissions,
    removedPermissions,
    retentionChanged,
  };
}
