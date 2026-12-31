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

for (const rel of TARGETS) {
  const abs = path.join(ROOT, rel);
  const raw = JSON.parse(fs.readFileSync(abs, 'utf-8'));
  const { signedManifest, keyPair } = await signManifest(raw);
  fs.writeFileSync(abs, JSON.stringify(signedManifest, null, 2) + '\n', 'utf-8');
  console.log(`Signed ${rel} | key=${keyPair.keyId} | sha256=${signedManifest.agent_trust.manifest_sha256.slice(0, 16)}...`);
}

// Mirror signed root manifest to /.well-known/agent-manifest.json for WWAW MVP 0.3 compliance
const wellKnownDir = path.join(ROOT, 'public/.well-known');
fs.mkdirSync(wellKnownDir, { recursive: true });
fs.copyFileSync(
  path.join(ROOT, 'public/agent-manifest.json'),
  path.join(wellKnownDir, 'agent-manifest.json')
);
console.log('Mirrored signed root manifest to public/.well-known/agent-manifest.json');
