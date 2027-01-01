# Chrome Web Store Listing — AgentGate

## Listing Metadata
- **Extension Name:** `AgentGate — Open Agentic Web Trust Shield`
- **Short Summary (121 / 132 chars):**
  `Checks AI agent websites before your agent trusts them: verifies signed manifests, pins keys, and flags prompt injection.`
- **Category:** `Developer Tools`
- **Language:** `English`
- **Official Website:** `https://agent-gate-five.vercel.app/`
- **Source Repository (MIT):** `https://github.com/KainatNadeemCodes/agent-gate`
- **Privacy Policy URL:** `https://agent-gate-five.vercel.app/privacy.html`

---

## Detailed Description (~200 words)

AgentGate is an open-source, browser-native trust and policy firewall for the Open Agentic Web. Before your personal AI agent delegates a task or shares context with another website's agent, AgentGate inspects that site's published `agent-manifest.json` and network definition directly inside your browser—using native Web Crypto APIs with zero backend servers.

Click the AgentGate toolbar icon on any HTTPS site (including subpath sites hosted on GitHub Pages) to run four deterministic, non-LLM checks:
1. **Canonical SHA-256 & ECDSA P-256 Verification** — Detects silent manifest tampering and verifies optional out-of-band `/.well-known/agentgate-key.json` publisher keys.
2. **TOFU Folder-Scoped Key Pinning (Rug-Pull Defense)** — Pins both the manifest hash and signing key per site folder. If an attacker modifies a manifest and re-signs it with a newly generated key, AgentGate immediately flags `KEY CHANGED!` instead of blindly trusting the self-signed key.
3. **Indirect Prompt-Injection & Risk-Lie Detection** — Scans manifest descriptions and agent instructions deterministically for prompt-injection payloads and deceptive low-risk claims.
4. **Three Clear Verdicts** — Returns **ALLOW**, **APPROVAL REQUIRED** (for high-privilege payment or PII scopes), or **BLOCK** (stopping rogue agents before data leaves your browser).

AgentGate never collects analytics, runs zero remote code, keeps all pins strictly local in your browser, and supports BYOK (Bring Your Own Key) auditing on the companion web app. Open source under the MIT License: https://github.com/KainatNadeemCodes/agent-gate

---

## Chrome Web Store Privacy & Review Form Answers

### Single Purpose Statement
> Checks whether an agentic website's published agent manifest is authentic and safe before an AI agent relies on it.

### Permission Justifications
- **`activeTab`**: Reads the active tab's URL and fetches its published `agent-manifest.json` (plus declared network file and optional `/.well-known/agentgate-key.json`) only when the user clicks the AgentGate toolbar icon.
- **`storage`**: Persists Trust-On-First-Use (TOFU) pinned signing-key fingerprints and canonical manifest hashes locally in `chrome.storage.local`, and stores temporary per-tab scan results in `chrome.storage.session` (cleared automatically when a tab closes).
- **Optional host permission (`https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`)**: Requested only if the user explicitly turns on the *"Auto-check every site I visit"* toggle inside the extension popup to automatically scan tabs and update the toolbar badge. Can be revoked at any time from the same toggle.

### Remote Code Usage
- **Are you using remote code?** **No.** All JavaScript (`background.js`, `popup.js`, `runtime.js`) is bundled directly inside the extension archive, readable, and uses only browser-native Web Crypto APIs.

### Data Usage Disclosures
- **Web history**: **Yes** — The visited site's URL is read locally in the browser to locate and fetch its public `agent-manifest.json`. It is never transmitted to any AgentGate server or third party.
- **Personally identifiable information**: **No**
- **Health information**: **No**
- **Financial and payment information**: **No**
- **Authentication information**: **No**
- **Personal communications**: **No**
- **Location**: **No**
- **User activity**: **No**
- **Website content**: **No** (only public `agent-manifest.json` / `.network.json` / `/.well-known/agentgate-key.json` files are fetched via CORS)

### Data Usage Certifications
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

---

## Bundled Visual Assets (`store/`)
- `icon-128.png` — 128×128 Store icon (Gatekeeper mark with 16px transparent padding)
- `promo-small-440x280.png` — 440×280 Small Promo Tile
- `screenshot-1.png` — 1280×800 Real extension popup over an **ALLOWED** site (`agent-gate-five.vercel.app`)
- `screenshot-2.png` — 1280×800 Real extension popup over a **BLOCKED / KEY CHANGED** site
- `screenshot-3.png` — 1280×800 Live Shield workbench blocking FlashDeals with the Gatekeeper
- `screenshot-4.png` — 1280×800 Live Audit URL report for `montbaga.github.io/agent-customs`
