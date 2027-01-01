import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Chrome,
  Download,
  Code2,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { fadeUpVariants, staggerContainerVariants } from '../lib/motion';
import { useToast } from './Toast';

// Set this URL once published on the Chrome Web Store to reveal the direct store button.
const CHROME_STORE_URL = '';

const SDK_SNIPPET = `import {
  fetchAgentBundle,
  evaluateDelegation,
  BrowserTofuStore,
  DEFAULT_HOST_POLICY,
} from '/runtime.js'; // 11.2 KB gzipped, zero deps

const { pinScope, manifest, networkGraph } =
  await fetchAgentBundle('https://partner.example/app/');

const decision = await evaluateDelegation(
  DEFAULT_HOST_POLICY,
  manifest,
  { origin: pinScope, taskDescription: 'Summarize docs', networkGraph },
  { tofuStore: new BrowserTofuStore() }
);
// verdict -> 'ALLOW' | 'REQUIRE_HUMAN_APPROVAL' | 'BLOCK'`;

export function ExtensionAndSdk() {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(SDK_SNIPPET);
    setCopied(true);
    showToast('SDK snippet copied to clipboard', 'success');
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="grid min-w-0 gap-5 lg:grid-cols-2 lg:gap-6"
    >
      {/* Left: Real Chrome / Edge Manifest V3 Extension + Stepper + Browser Frame Mockup */}
      <motion.div
        variants={fadeUpVariants}
        className="porcelain-card flex min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-6"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            <Chrome className="h-3.5 w-3.5" />
            Chrome • Edge • Brave (Manifest V3)
          </div>
          <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[#0C0F14]">
            Add AgentGate to Your Browser
          </h2>
          <p className="mt-1.5 text-sm text-[#5A6270]">
            Click the toolbar icon to verify any site&apos;s{' '}
            <code className="font-mono text-xs">agent-manifest.json</code> (including subpath sites
            on GitHub Pages), pin signing keys per folder, and optionally enable automatic
            background checks.
          </p>

          {/* Browser-Frame Mockup of the Real Extension Popup */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#E5E5E0] bg-[#F7F7F4]">
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E0] bg-white px-3 py-2">
              <div className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-[#F4F4F0] px-2.5 py-1 font-mono text-[10px] text-[#5A6270]">
                <Lock className="h-2.5 w-2.5 shrink-0 text-emerald-600" />
                <span className="truncate">https://agent-gate-five.vercel.app</span>
              </div>
              <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0C0F14] text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="absolute -right-1 -top-1 rounded-full bg-emerald-600 px-1 font-mono text-[8px] font-bold text-white">
                  OK
                </span>
              </div>
            </div>
            <div className="flex justify-end p-3">
              <div className="w-full max-w-[260px] rounded-xl border border-[#E2E2DC] bg-white p-3 shadow-md">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-[#0C0F14]">AgentGate Shield</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono font-bold text-emerald-800">
                    100 · ALLOW
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  <div className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-900">
                    Key: Verified ✓
                  </div>
                  <div className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-900">
                    TOFU: Pinned
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 1-2-3 Install Stepper */}
          <ol className="relative mt-5 space-y-3 pl-4 text-xs text-[#374151]">
            <div
              aria-hidden="true"
              className="absolute bottom-4 left-[19px] top-4 w-px bg-[#E5E5E0]"
            />
            {[
              ['1', 'Download & unzip', 'agentgate-extension.zip (19.7 KB Manifest V3 v1.1.0 bundle).'],
              ['2', 'Open Extensions', 'Go to chrome://extensions or edge://extensions and toggle Developer mode.'],
              ['3', 'Load unpacked', 'Select the unzipped folder — click the toolbar shield on any site, or enable auto-check in the popup.'],
            ].map(([num, title, desc]) => (
              <li key={num} className="relative flex items-start gap-3">
                <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0C0F14] font-mono text-[11px] font-bold text-white ring-4 ring-white">
                  {num}
                </span>
                <div className="min-w-0 flex-1 rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] px-3 py-2.5">
                  <div className="font-bold text-[#0C0F14]">{title}</div>
                  <div className="mt-0.5 text-[#5A6270]">{desc}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {CHROME_STORE_URL && (
            <a
              href={CHROME_STORE_URL}
              target="_blank"
              rel="noreferrer"
              className="ag-btn inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Chrome className="h-4 w-4" />
              Chrome Web Store
            </a>
          )}
          <a
            href="/agentgate-extension.zip"
            download="agentgate-extension.zip"
            onClick={() => showToast('Downloading agentgate-extension.zip', 'info')}
            className="ag-btn inline-flex items-center gap-2 rounded-full bg-[#0C0F14] px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Download Extension (.zip)
          </a>
          <a
            href="/privacy.html"
            className="inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151] transition hover:border-[#0C0F14] hover:text-[#0C0F14]"
          >
            Privacy Policy
          </a>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6B7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Powered by runtime.js (11.2 KB)
          </span>
        </div>
      </motion.div>

      {/* Right: Drop-In Developer SDK */}
      <motion.div
        variants={fadeUpVariants}
        className="porcelain-card flex min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-6"
      >
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F1ED] px-3 py-1 font-mono text-[11px] font-bold text-[#374151]">
            <Code2 className="h-3.5 w-3.5" />
            Zero-Dependency ESM SDK
          </div>
          <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[#0C0F14]">
            Embed in Any Agentic Website
          </h2>
          <p className="mt-1.5 text-sm text-[#5A6270]">
            Drop <code className="font-mono text-xs">runtime.js</code> into your site to verify peer
            manifests, pin signing keys, and enforce deterministic policies in 5 lines.
          </p>

          <div className="mt-4 overflow-hidden rounded-2xl border border-[#E5E5E0] bg-[#0C0F14]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-slate-400">
              <span className="font-mono">delegate.js</span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white transition hover:bg-white/20"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-[11px] leading-relaxed text-emerald-200">
              {SDK_SNIPPET}
            </pre>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            ['/runtime.js', 'runtime.js'],
            ['/agent-manifest.json', 'agent-manifest.json'],
            ['/agent-trust.schema.json', 'agent-trust.schema.json'],
            ['/.well-known/agentgate-key.json', 'agentgate-key.json'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="ag-btn inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0C0F14] hover:border-[#0C0F14]"
            >
              {label}
              <ExternalLink className="h-3 w-3 text-[#6B7280]" />
            </a>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
