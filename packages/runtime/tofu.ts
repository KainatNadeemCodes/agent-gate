import type {
  DataRetentionTier,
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

/**
 * Trust-On-First-Use (TOFU) rug-pull detector.
 * Pins the canonical manifest hash on first contact and alerts with a structured
 * capability diff if the remote origin mutates its manifest between delegations.
 */
export async function checkAndPinTofu(
  origin: string,
  manifestHash: string,
  permissions: string[],
  dataRetention: DataRetentionTier | 'undeclared',
  store: TofuPinStore,
  autoPin = true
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
        firstSeenAt: now,
        lastSeenAt: now,
      });
    }
    return {
      status: 'FIRST_USE_PINNED',
      origin,
      currentHash: manifestHash,
      addedPermissions: [],
      removedPermissions: [],
    };
  }

  if (existing.manifestHash === manifestHash) {
    await store.set({ ...existing, lastSeenAt: now });
    return {
      status: 'PIN_MATCHED',
      origin,
      currentHash: manifestHash,
      previousHash: existing.manifestHash,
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
    origin,
    currentHash: manifestHash,
    previousHash: existing.manifestHash,
    addedPermissions,
    removedPermissions,
    retentionChanged,
  };
}
