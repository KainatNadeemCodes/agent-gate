import {
  canonicalStringify,
  generateSigningKeyPair,
  sha256Hex,
  signPayload,
  verifyPayloadSignature,
  type GeneratedKeyPair,
} from './crypto';
import type { AuditReceipt, DelegationDecision, TaskContext } from './types';

const RECEIPTS_STORAGE_KEY = 'agentgate:audit_receipts:v1';

let sessionKeyPairPromise: Promise<GeneratedKeyPair> | null = null;
let memoryReceipts: AuditReceipt[] = [];

function getSessionKeyPair(): Promise<GeneratedKeyPair> {
  if (!sessionKeyPairPromise) {
    sessionKeyPairPromise = generateSigningKeyPair();
  }
  return sessionKeyPairPromise;
}

function receiptBodyForSigning(receipt: Omit<AuditReceipt, 'signature'>): string {
  return canonicalStringify(receipt);
}

export function loadAuditReceipts(): AuditReceipt[] {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      const raw = globalThis.localStorage.getItem(RECEIPTS_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as AuditReceipt[];
      }
      return [];
    }
  } catch {
    // fall through to memory store
  }
  return [...memoryReceipts];
}

export function saveAuditReceipts(receipts: AuditReceipt[]): void {
  const trimmed = receipts.slice(0, 100);
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
  } catch {
    // fall through to memory store
  }
  memoryReceipts = trimmed;
}

export function clearAuditReceipts(): void {
  memoryReceipts = [];
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.removeItem(RECEIPTS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export interface IssueReceiptOptions {
  finalOutcome?: AuditReceipt['final_outcome'];
  keyPair?: GeneratedKeyPair;
  persist?: boolean;
}

/**
 * Issues a cryptographically signed, tamper-evident JSON Audit Receipt
 * recording every inter-agent delegation verdict and human approval outcome.
 */
export async function issueAuditReceipt(
  decision: DelegationDecision,
  taskContext: TaskContext,
  options: IssueReceiptOptions = {}
): Promise<AuditReceipt> {
  const kp = options.keyPair ?? (await getSessionKeyPair());
  const taskHash = await sha256Hex(
    canonicalStringify({
      origin: taskContext.origin,
      taskDescription: taskContext.taskDescription,
      requestedAction: taskContext.requestedAction ?? null,
    })
  );

  const finalOutcome: AuditReceipt['final_outcome'] =
    options.finalOutcome ??
    (decision.verdict === 'ALLOW'
      ? 'ALLOWED'
      : decision.verdict === 'BLOCK'
        ? 'BLOCKED'
        : 'APPROVED_BY_HUMAN');

  const timestamp = new Date().toISOString();
  const idSeed = await sha256Hex(`${timestamp}:${decision.origin}:${taskHash}:${Math.random()}`);
  const unsignedBody: Omit<AuditReceipt, 'signature'> = {
    receipt_id: `agr_${idSeed.slice(0, 16)}`,
    schema_version: 'agentgate-receipt/1.0',
    timestamp,
    origin: decision.origin,
    agent_name: decision.agentName,
    task_description: taskContext.taskDescription,
    task_sha256: taskHash,
    manifest_sha256: decision.verification.computedHash,
    verdict: decision.verdict,
    final_outcome: finalOutcome,
    hygiene_score: decision.inspection.hygieneScore,
    violations_count: decision.violations.length,
    violation_codes: decision.violations.map((v) => v.code),
  };

  const signature = await signPayload(
    receiptBodyForSigning(unsignedBody),
    kp.privateKey,
    kp.publicKeyJwk,
    kp.keyId
  );

  const receipt: AuditReceipt = { ...unsignedBody, signature };

  if (options.persist !== false) {
    const existing = loadAuditReceipts();
    saveAuditReceipts([receipt, ...existing]);
  }

  return receipt;
}

/**
 * Cryptographically verifies that an Audit Receipt has not been modified since issuance.
 */
export async function verifyAuditReceipt(receipt: AuditReceipt): Promise<boolean> {
  const { signature, ...unsignedBody } = receipt;
  if (!signature) return false;
  return verifyPayloadSignature(receiptBodyForSigning(unsignedBody), signature);
}
