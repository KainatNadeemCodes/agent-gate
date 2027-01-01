const contentEl = document.getElementById('content');
const rescanBtn = document.getElementById('rescanBtn');
const clearPinsBtn = document.getElementById('clearPinsBtn');
const autoCheckToggle = document.getElementById('autoCheckToggle');
const autoCheckHint = document.getElementById('autoCheckHint');

const AUTO_CHECK_PERMS = { origins: ['https://*/*'] };

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatKeyStatus(sigStatus, keyPinStatus) {
  if (sigStatus === 'INVALID') return { text: 'Broken Sig', tone: 'bad' };
  if (keyPinStatus === 'KEY_CHANGED') return { text: 'KEY CHANGED!', tone: 'bad' };
  if (keyPinStatus === 'WELL_KNOWN_MISMATCH') return { text: 'Key Mismatch', tone: 'bad' };
  if (sigStatus === 'MISSING') return { text: 'Unsigned', tone: 'warn' };
  if (keyPinStatus === 'WELL_KNOWN_MATCHED') return { text: 'Well-Known ✓', tone: 'ok' };
  if (keyPinStatus === 'KEY_MATCHED') return { text: 'Key Pinned ✓', tone: 'ok' };
  return { text: 'Self-Signed', tone: 'ok' };
}

function renderResult(res) {
  if (!res || res.status === 'NO_MANIFEST') {
    contentEl.innerHTML = `
      <div class="empty">
        <strong>No Open Agentic Manifest Detected</strong>
        <div>${escapeHtml(res?.origin || 'This page')} does not publish <code>agent-manifest.json</code> or <code>/.well-known/agent-manifest.json</code>.</div>
      </div>
    `;
    return;
  }

  if (res.status === 'UNSUPPORTED_ORIGIN') {
    contentEl.innerHTML = `
      <div class="empty">
        <strong>Waiting for HTTPS Site</strong>
        <div>Open any HTTPS Open Agentic Website (or localhost) to inspect its agent manifest.</div>
      </div>
    `;
    return;
  }

  const d = res.decision;
  const tone =
    d.verdict === 'ALLOW' ? 'ok' : d.verdict === 'REQUIRE_HUMAN_APPROVAL' ? 'warn' : 'bad';
  const verdictLabel =
    d.verdict === 'ALLOW'
      ? 'Verified & Allowed'
      : d.verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? 'Approval Needed'
        : 'Blocked';

  const keyChip = formatKeyStatus(d.verification.signatureStatus, d.verification.keyPinStatus);
  const tofuTone = d.verification.tofu.status === 'RUG_PULL_DETECTED' ? 'bad' : 'ok';
  const retention = res.manifest?.agent_trust?.data_retention || 'undeclared';
  const retTone =
    retention === 'zero-retention' ? 'ok' : retention === 'session-only' ? 'warn' : 'bad';
  const injCount = d.inspection.promptInjections.length;
  const shieldTone = injCount > 0 || d.inspection.deceptiveRiskClaim ? 'bad' : 'ok';
  const shieldText =
    injCount > 0
      ? `${injCount} Injection(s)`
      : d.inspection.deceptiveRiskClaim
        ? 'Risk Lie!'
        : 'Clean';

  const violationHtml =
    d.violations.length > 0
      ? `<div class="violations">${d.violations
          .slice(0, 4)
          .map((v) => `<span class="v-tag">${escapeHtml(v.code.replace(/_/g, ' '))}</span>`)
          .join('')}</div>`
      : '';

  contentEl.innerHTML = `
    <div class="hero-card">
      <div class="score-circle ${tone}">
        <span>${d.inspection.hygieneScore}</span>
        <span class="score-sub">trust</span>
      </div>
      <div class="hero-meta">
        <span class="verdict-pill ${tone}">${verdictLabel}</span>
        <div class="agent-title">${escapeHtml(d.agentName)}</div>
        <div class="origin-text">${escapeHtml(d.origin)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="chip ${keyChip.tone}">
        <div class="chip-label">Key &amp; Sig</div>
        <div class="chip-val">${escapeHtml(keyChip.text)}</div>
      </div>
      <div class="chip ${tofuTone}">
        <div class="chip-label">TOFU Guard</div>
        <div class="chip-val">${tofuTone === 'bad' ? 'Rug-Pull!' : 'Hash Pinned'}</div>
      </div>
      <div class="chip ${retTone}">
        <div class="chip-label">Data Policy</div>
        <div class="chip-val">${escapeHtml(retention)}</div>
      </div>
      <div class="chip ${shieldTone}">
        <div class="chip-label">Prompt Shield</div>
        <div class="chip-val">${escapeHtml(shieldText)}</div>
      </div>
    </div>

    <div class="hash-box">
      <strong>SHA-256:</strong> ${escapeHtml(d.verification.computedHash.slice(0, 32))}...
    </div>
    ${violationHtml}
  `;
}

function updateToggleUi(enabled) {
  autoCheckToggle.checked = enabled;
  autoCheckHint.textContent = enabled
    ? 'Auto-scanning HTTPS sites on load'
    : 'Manual check on click only';
}

async function syncAutoCheckPermission() {
  try {
    const granted = await chrome.permissions.contains(AUTO_CHECK_PERMS);
    updateToggleUi(granted);
  } catch {
    updateToggleUi(false);
  }
}

autoCheckToggle.addEventListener('change', async () => {
  if (autoCheckToggle.checked) {
    try {
      const granted = await chrome.permissions.request(AUTO_CHECK_PERMS);
      updateToggleUi(granted);
    } catch {
      updateToggleUi(false);
    }
  } else {
    try {
      await chrome.permissions.remove(AUTO_CHECK_PERMS);
    } catch {
      // Ignore if already removed
    }
    await syncAutoCheckPermission();
  }
});

async function runScan() {
  contentEl.innerHTML = '<div class="loading">Verifying via Web Crypto...</div>';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) {
    renderResult({ status: 'UNSUPPORTED_ORIGIN' });
    return;
  }
  const res = await chrome.runtime.sendMessage({
    type: 'AGENTGATE_RESCAN',
    tabId: tab.id,
    url: tab.url,
  });
  renderResult(res);
}

rescanBtn.addEventListener('click', () => void runScan());
clearPinsBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'AGENTGATE_CLEAR_PINS' });
  await runScan();
});

void syncAutoCheckPermission();
void runScan();
