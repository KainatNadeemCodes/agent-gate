import { useEffect, useRef, useState } from 'react';
import { Bot, ShieldCheck, ExternalLink } from 'lucide-react';

const GREETING =
  'I am the AgentGate Trust Auditor. Paste any Open Agentic Website URL to audit its manifest, check delegation policy verdicts, or verify your locally signed audit receipts — every answer comes from read-only browser tools.';

let bootPromise: Promise<{
  needsKey: boolean;
  error?: boolean;
}> | null = null;

function stampCheckMarks(root: HTMLElement) {
  const keyInput = root.querySelector<HTMLInputElement>('#ns-key');
  const keySave = root.querySelector<HTMLButtonElement>('#ns-apply');
  const msgInput = root.querySelector<HTMLElement>('#ns-input');
  const sendBtn = root.querySelector<HTMLButtonElement>('#ns-send');

  if (keyInput) keyInput.setAttribute('data-agent-check', 'key');
  if (keySave) keySave.setAttribute('data-agent-check', 'key-save');
  if (msgInput) msgInput.setAttribute('data-agent-check', 'input');
  if (sendBtn) sendBtn.setAttribute('data-agent-check', 'send');
}

export function AgentChatSection() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [statusText, setStatusText] = useState('Connecting the AgentGate Auditor runtime…');
  const [bootError, setBootError] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let active = true;

    if (!bootPromise) {
      bootPromise = (async () => {
        try {
          const siteBase = new URL('./', window.location.href).href;
          const runtimeEntry = new URL('runtime/index.js', siteBase).href;
          const workerUrl = new URL('runtime/sandbox-worker.js', siteBase).href;

          const mod = (await import(/* @vite-ignore */ runtimeEntry)) as {
            boot: (
              selector: string | HTMLElement,
              opts: { originUrl: string; sandboxWorkerUrl: string }
            ) => Promise<{
              engine: {
                mockLLM?: boolean;
                publisherFundedLLM?: boolean;
                byokKey?: string;
              };
            }>;
          };

          const booted = await mod.boot('#agent-app', {
            originUrl: siteBase,
            sandboxWorkerUrl: workerUrl,
          });

          const host = document.getElementById('agent-app');
          if (host) {
            stampCheckMarks(host);
          }

          const needsKey =
            !booted.engine.mockLLM &&
            !booted.engine.publisherFundedLLM &&
            (!booted.engine.byokKey || booted.engine.byokKey === 'demo');

          if (!needsKey && host) {
            const firstMsg = host.querySelector('#ns-msgs .ns-msg.bot');
            if (firstMsg) {
              firstMsg.textContent = GREETING;
            }
          }

          return { needsKey };
        } catch (err) {
          console.error('AgentGate runtime boot failed:', err);
          return { needsKey: false, error: true };
        }
      })();
    }

    void bootPromise.then((res) => {
      if (!active) return;
      if (res.error) {
        setBootError(true);
        setStatusText(
          'The live agent chat could not load. You can still use the zero-key workbench above.'
        );
      } else {
        setStatusText(
          res.needsKey
            ? 'Ready — add your Otari, OpenAI, Gemini, or OpenRouter API key in AI model settings below to run live model turns.'
            : 'Connected to agentgate_auditor with grounded website_* verification tools.'
        );
      }
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      id="assistant"
      aria-labelledby="assistant-heading"
      className="porcelain-card min-w-0 overflow-hidden rounded-[26px] p-4 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEFEB] pb-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            <Bot className="h-3 w-3" />
            Live Model Agent • BYOK (Otari / OpenAI / Gemini)
          </div>
          <h2
            id="assistant-heading"
            className="mt-2 text-lg font-extrabold tracking-tight text-[#0C0F14] sm:text-xl"
          >
            Ask the AgentGate Trust Auditor
          </h2>
          <p className="mt-1 text-xs text-[#5A6270] sm:text-sm">
            Runs the published <code className="font-mono text-[11px]">agentgate_auditor</code>{' '}
            network in your browser on your chosen LLM provider using grounded read-only{' '}
            <code className="font-mono text-[11px]">website_*</code> tools. Messages and audited
            manifest data go directly from your browser to your selected provider.
          </p>
        </div>

        <a
          href="/agent-manifest.json"
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-[#FAFAF8] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0C0F14] transition hover:border-[#0C0F14]"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          agent-manifest.json
          <ExternalLink className="h-3 w-3 text-[#6B7280]" />
        </a>
      </div>

      <p
        id="assistant-status"
        role="status"
        className={`mb-3 rounded-xl border px-3 py-2 text-xs font-medium ${
          bootError
            ? 'border-rose-200 bg-rose-50 text-rose-800'
            : 'border-[#ECECE7] bg-[#FAFAF8] text-[#374151]'
        }`}
      >
        {statusText}
      </p>

      <div id="agent-app" ref={mountRef} className="min-w-0">
        <div data-ns-slot="header" />
        <div className="assistant-panels">
          <div data-ns-slot="chat" />
          <div data-ns-slot="agents" />
        </div>
        <div data-ns-slot="settings" />
      </div>
    </section>
  );
}
