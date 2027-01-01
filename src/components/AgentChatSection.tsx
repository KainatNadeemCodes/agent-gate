import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, ExternalLink, Sparkles, Lock } from 'lucide-react';
import { TRANSITION_ENTER } from '../lib/motion';
import { Gatekeeper } from './Gatekeeper';

const GREETING =
  'I am the AgentGate Trust Auditor. Paste any Open Agentic Website URL to audit its manifest, check delegation policy verdicts, or verify your locally signed audit receipts — every answer comes from read-only browser tools.';

const SUGGESTIONS = [
  {
    label: 'Audit agent-customs manifest',
    prompt: 'Audit https://montbaga.github.io/agent-customs/ and summarize the findings.',
  },
  {
    label: 'Is checkout delegation safe?',
    prompt:
      'Evaluate whether delegating a checkout payment to /demo-agents/high-risk-checkout/agent-manifest.json is safe.',
  },
  {
    label: 'Show my audit receipts',
    prompt: 'Show my locally signed AgentGate audit receipts and verify their signatures.',
  },
];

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
  const [ready, setReady] = useState(false);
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
            // Collapse settings by default on narrow mobile screens so chat stays front-and-center
            if (window.innerWidth <= 640) {
              const details = host.querySelector<HTMLDetailsElement>('details.ns-settings');
              if (details) details.open = false;
            }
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
        setReady(true);
        setStatusText(
          res.needsKey
            ? 'Ready — add your Otari, OpenAI, Gemini, or OpenRouter key in AI model settings below.'
            : 'Connected to agentgate_auditor with grounded website_* verification tools.'
        );
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const fillSuggestion = (prompt: string) => {
    const input = document.querySelector<HTMLInputElement | HTMLTextAreaElement>('#ns-input');
    if (!input) return;
    input.value = prompt;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  };

  return (
    <motion.section
      id="assistant"
      aria-labelledby="assistant-heading"
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={TRANSITION_ENTER}
      className="porcelain-card min-w-0 scroll-mt-24 overflow-hidden rounded-[22px] p-4 sm:rounded-[26px] sm:p-6"
    >
      {/* Porcelain Header Strip matching the Workbench */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEB] pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E5E5E0] bg-white shadow-xs">
            <Gatekeeper mood="calm" size={28} decorative />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                bootError ? 'bg-rose-500' : ready ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="assistant-heading"
                className="text-base font-extrabold tracking-tight text-[#0C0F14] sm:text-lg"
              >
                AgentGate Trust Auditor
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E0] bg-[#FAFAF8] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#5A6270]">
                <Lock className="h-2.5 w-2.5 text-emerald-600" />
                BYOK · keys stay in your browser
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5A6270]">
              Live <code className="font-mono text-[11px]">agentgate_auditor</code> network calling
              grounded read-only <code className="font-mono text-[11px]">website_*</code> tools.
            </p>
          </div>
        </div>

        <a
          href="/agent-manifest.json"
          target="_blank"
          rel="noreferrer"
          className="ag-btn inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-[#FAFAF8] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0C0F14] hover:border-[#0C0F14]"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          agent-manifest.json
          <ExternalLink className="h-3 w-3 text-[#6B7280]" />
        </a>
      </div>

      {/* Status + Suggestion Chips (outside #agent-app; fill #ns-input without auto-sending) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p
          id="assistant-status"
          role="status"
          className={`text-xs font-medium ${bootError ? 'text-rose-700' : 'text-[#5A6270]'}`}
        >
          {statusText}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => fillSuggestion(s.prompt)}
              className="ag-btn inline-flex items-center gap-1 rounded-full border border-[#E5E5E0] bg-[#FAFAF8] px-3 py-1 text-[11px] font-semibold text-[#374151] hover:border-emerald-500 hover:bg-emerald-50/70 hover:text-emerald-900"
            >
              <Sparkles className="h-3 w-3 text-emerald-600" />
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Untouched Reference Runtime Mount (styled purely via CSS scoped under #agent-app) */}
      <div id="agent-app" ref={mountRef} className="min-w-0">
        <div data-ns-slot="header" />
        <div className="assistant-panels">
          <div data-ns-slot="chat" />
          <div data-ns-slot="agents" />
        </div>
        <div data-ns-slot="settings" />
      </div>
    </motion.section>
  );
}
