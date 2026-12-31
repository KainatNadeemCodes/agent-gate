import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { signManifest } from '../public/runtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const TARGETS = [
  'public/agent-manifest.json',
  'public/demo-agents/safe-research/agent-manifest.json',
  'public/demo-agents/high-risk-checkout/agent-manifest.json',
];

let rootKeyRecord = null;

for (const rel of TARGETS) {
  const abs = path.join(ROOT, rel);
  const raw = JSON.parse(fs.readFileSync(abs, 'utf-8'));
  const { signedManifest, keyPair } = await signManifest(raw);
  fs.writeFileSync(abs, JSON.stringify(signedManifest, null, 2) + '\n', 'utf-8');
  if (rel === 'public/agent-manifest.json') {
    rootKeyRecord = {
      schema_version: 'agentgate-key/1.0',
      algorithm: 'ECDSA-P256-SHA256',
      key_id: keyPair.keyId,
      public_key_jwk: keyPair.publicKeyJwk,
      published_at: new Date().toISOString(),
    };
  }
  console.log(
    `Signed ${rel} | key=${keyPair.keyId} | sha256=${signedManifest.agent_trust.manifest_sha256.slice(0, 16)}...`
  );
}

// Mirror signed root manifest & publish out-of-band signing key under /.well-known/
const wellKnownDir = path.join(ROOT, 'public/.well-known');
fs.mkdirSync(wellKnownDir, { recursive: true });
fs.copyFileSync(
  path.join(ROOT, 'public/agent-manifest.json'),
  path.join(wellKnownDir, 'agent-manifest.json')
);
if (rootKeyRecord) {
  fs.writeFileSync(
    path.join(wellKnownDir, 'agentgate-key.json'),
    JSON.stringify(rootKeyRecord, null, 2) + '\n',
    'utf-8'
  );
}
console.log(
  'Published public/.well-known/agent-manifest.json and public/.well-known/agentgate-key.json'
);
