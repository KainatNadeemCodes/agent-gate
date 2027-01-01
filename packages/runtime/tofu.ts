import { canonicalStringify } from './crypto';
import type {
  DataRetentionTier,
  KeyPinStatus,
  TofuCheckResult,
  TofuPinRecord,
  TofuPinStore,
} from './types';

const STORAGE_KEY = 'agentgate:tofu_pins:v1';

/**
 * Normalizes a site URL, manifest URL, or legacy bare origin into a canonical
 * folder-scoped TOFU pin key (`origin + folder/`).
 *
 * Examples:
 * - `https://example.org` -> `https://example.org/`
 * - `https://example.org/agent-manifest.json` -> `https://example.org/`
 * - `https://example.org/.well-known/agent-manifest.json` -> `https://example.org/`
 * - `https://montbaga.github.io/agent-customs/agent-manifest.json` -> `https://montbaga.github.io/agent-customs/`
 */
export function normalizePinScope(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    let pathname = parsed.pathname || '/';
    if (/\/\.well-known\/agent-manifest\.json$/i.test(pathname)) {
      pathname = pathname.replace(/\/\.well-known\/agent-manifest\.json$/i, '/');
    } else if (/\/[^/]+\.json$/i.test(pathname)) {
      pathname = pathname.replace(/\/[^/]+\.json$/i, '/');
    }
    if (!pathname.endsWith('/')) {
      pathname = `${pathname}/`;
    }
    return `${parsed.origin}${pathname}`;
  } catch {
    return trimmed;
  }
}

function legacyBareOriginKey(scope: string): string | null {
  try {
    const parsed = new URL(scope);
    if (parsed.pathname === '/') {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export class MemoryTofuStore implements TofuPinStore {
  private map = new Map<string, TofuPinRecord>();

  async get(origin: string): Promise<TofuPinRecord | null> {
    const key = normalizePinScope(origin);
    const direct = this.map.get(key);
    if (direct) return direct;
    const legacyKey = legacyBareOriginKey(key);
    if (legacyKey && this.map.has(legacyKey)) {
      const migrated = { ...this.map.get(legacyKey)!, origin: key };
      this.map.delete(legacyKey);
      this.map.set(key, migrated);
      return migrated;
    }
    return this.map.get(origin) ?? null;
  }

  async set(record: TofuPinRecord): Promise<void> {
    const key = normalizePinScope(record.origin);
    const legacyKey = legacyBareOriginKey(key);
    if (legacyKey && legacyKey !== key) {
      this.map.delete(legacyKey);
    }
    this.map.set(key, { ...record, origin: key });
  }

  async delete(origin: string): Promise<void> {
    const key = normalizePinScope(origin);
    this.map.delete(key);
    this.map.delete(origin);
    const legacyKey = legacyBareOriginKey(key);
    if (legacyKey) this.map.delete(legacyKey);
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
      const parsed = JSON.parse(raw) as Record<string, TofuPinRecord>;
      // Migrate legacy bare-origin pins (e.g. https://site.org -> https://site.org/)
      let changed = false;
      const migrated: Record<string, TofuPinRecord> = {};
      for (const [k, rec] of Object.entries(parsed)) {
        const norm = normalizePinScope(rec?.origin || k);
        if (norm !== k || rec?.origin !== norm) {
          changed = true;
        }
        migrated[norm] = { ...rec, origin: norm };
      }
      if (changed) {
        this.writeAll(migrated);
      }
      return migrated;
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
    const key = normalizePinScope(origin);
    return all[key] ?? all[origin] ?? null;
  }

  async set(record: TofuPinRecord): Promise<void> {
    const all = this.readAll();
    if (!all) return this.fallback.set(record);
    const key = normalizePinScope(record.origin);
    const legacyKey = legacyBareOriginKey(key);
    if (legacyKey && legacyKey !== key) {
      delete all[legacyKey];
    }
    all[key] = { ...record, origin: key };
    this.writeAll(all);
  }

  async delete(origin: string): Promise<void> {
    const all = this.readAll();
    if (!all) return this.fallback.delete(origin);
    const key = normalizePinScope(origin);
    delete all[key];
    delete all[origin];
    const legacyKey = legacyBareOriginKey(key);
    if (legacyKey) delete all[legacyKey];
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
  const scope = normalizePinScope(origin);
  let existing = await store.get(scope);
  if (!existing) {
    const legacyKey = legacyBareOriginKey(scope);
    if (legacyKey && legacyKey !== scope) {
      const legacyRec = await store.get(legacyKey);
      if (legacyRec) {
        existing = { ...legacyRec, origin: scope };
        if (autoPin) {
          await store.set(existing);
          await store.delete(legacyKey);
        }
      }
    }
  }
  const now = new Date().toISOString();

  if (!existing) {
    if (autoPin) {
      await store.set({
        origin: scope,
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
      origin: scope,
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
      origin: scope,
      lastSeenAt: now,
      signingKeyId: existing.signingKeyId ?? signingKey?.keyId,
      signingPublicKeyJwk: existing.signingPublicKeyJwk ?? signingKey?.publicKeyJwk,
    });
    return {
      status: 'PIN_MATCHED',
      keyPinStatus,
      origin: scope,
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
    origin: scope,
    currentHash: manifestHash,
    previousHash: existing.manifestHash,
    currentKeyId: signingKey?.keyId,
    previousKeyId: existing.signingKeyId,
    addedPermissions,
    removedPermissions,
    retentionChanged,
  };
}
