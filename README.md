# AgentGate — The Trust Shield for the Open Agentic Web

> **Zero-dependency browser-native Web Crypto runtime (9.3 KB gzipped)** + **Chrome/Edge Manifest V3 Browser Extension** + **Porcelain Light Trust Sandbox** conforming to the **Worldwide Agentic Web (WWAW) MVP 0.3** specification.

## What AgentGate Does

Think of AgentGate as a **1Password / MetaMask-style trust shield for AI agents** on the Open Agentic Web. Before your browser agent delegates a task or shares user context with an external website, AgentGate deterministically verifies:

1. **Cryptographic Integrity (`crypto.subtle`)**: Canonical SHA-256 digest + ECDSA P-256 detached signature verification.
2. **TOFU Rug-Pull Guard**: Pins each origin's manifest hash on first visit and blocks silent permission escalations on subsequent visits.
3. **Deterministic Non-LLM Prompt-Injection & Deception Shield**: Scans `agent-manifest.json` and `*.network.json` tool graphs without calling an LLM—catching indirect prompt injections and deceptive `risk_tier: "low"` claims.
4. **Tamper-Evident Audit Receipts**: Logs every `ALLOW`, `REQUIRE_HUMAN_APPROVAL`, and `BLOCK` outcome in a Web Crypto ECDSA-signed JSON receipt stored locally in the browser.

## Deliverables

| Deliverable | Path | Description |
| :--- | :--- | :--- |
| **Chrome / Edge Extension (MV3)** | `extension/` & `public/agentgate-extension.zip` | Load directly into `chrome://extensions` or `edge://extensions`. Auto-scans every visited site's `agent-manifest.json`, updates toolbar badges (`OK` / `!` / `BLK`), and opens the Porcelain Light Trust Shield popup. |
| **Zero-Dep Browser Runtime** | `public/runtime.js` (`packages/runtime/`) | **9.3 KB gzipped** ESM library powered purely by Web Crypto APIs. |
| **Trust Schema Extension** | `schemas/agent-trust.schema.json` | Backward-compatible Draft-07 JSON Schema extending WWAW MVP 0.3 `agent-manifest.json`. |
| **Interactive Live Shield Web App** | `src/` | Porcelain Light web experience featuring an interactive Browser + Extension Shield preview, Live URL Auditor & ECDSA Signer, Audit Receipt Ledger with Tamper Test, and slide-over Policy/BYOK drawer. |
| **Self-Conforming WWAW Site** | `public/agent-manifest.json` & `public/.well-known/agent-manifest.json` | AgentGate itself publishes a cryptographically signed WWAW MVP 0.3 manifest + `agentgate_auditor.network.json`. |

## Quick Start

```bash
npm install
npm test                # Runs 9 Vitest cryptographic & policy unit tests
npm run build           # Builds runtime.js (9.3 KB) + extension .zip + web app
npm run dev             # Launches the Porcelain Light Live Shield locally
```

### Install the Browser Extension Locally (Chrome / Edge / Brave)
1. Run `npm run build` (or download `/agentgate-extension.zip` from the live site).
2. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.

## License

MIT — built for the Cognizant Open Agentic Web Challenge.
