import { useState } from 'react';
import { Chrome, Download, Code2, Copy, Check, ExternalLink, ShieldCheck } from 'lucide-react';

const SDK_SNIPPET = `import {
  fetchAgentBundle,
  evaluateDelegation,
  BrowserTofuStore,
  DEFAULT_HOST_POLICY,
} from '/runtime.js'; // 9.3 KB gzipped, zero deps

const { origin, manifest, networkGraph } =
  await fetchAgentBundle('https://partner.example');

const decision = await evaluateDelegation(
  DEFAULT_HOST_POLICY,
  manifest,
  { origin, taskDescription: 'Summarize docs', networkGraph },
  { tofuStore: new BrowserTofuStore() }
);
// verdict -> 'ALLOW' | 'REQUIRE_HUMAN_APPROVAL' | 'BLOCK'`;

export function ExtensionAndSdk() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(SDK_SNIPPET);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:gap-6">
      {/* Left: Real Chrome / Edge Manifest V3 Extension */}
      <div className="porcelain-card flex min-w-0 flex-col justify-between rounded-3xl p-4 sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            <Chrome className="h-3.5 w-3.5" />
            Chrome • Edge • Brave (Manifest V3)
          </div>
          <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[#0C0F14]">
            Add AgentGate to Your Browser
          </h2>
          <p className="mt-1.5 text-sm text-[#5A6270]">
            Automatically scans every site&apos;s <code className="font-mono text-xs">agent-manifest.json</code>,
            colors your toolbar badge, and blocks rug-pulls or prompt injections in real time.
          </p>

          <ol className="mt-5 space-y-3 text-xs text-[#374151]">
            {[
              ['1', 'Download & unzip', 'agentgate-extension.zip (or open the extension/ folder in the repo).'],
              ['2', 'Open Extensions', 'Visit chrome://extensions or edge://extensions and enable Developer mode.'],
              ['3', 'Click Load Unpacked', 'Select the unzipped folder — AgentGate lights up automatically on every WWAW site.'],
            ].map(([num, title, desc]) => (
              <li
                key={num}
                className="flex items-start gap-3 rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0C0F14] font-mono text-[11px] font-bold text-white">
                  {num}
                </span>
                <div>
                  <div className="font-bold text-[#0C0F14]">{title}</div>
                  <div className="mt-0.5 text-[#5A6270]">{desc}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <a
            href="/agentgate-extension.zip"
            download="agentgate-extension.zip"
            className="inline-flex items-center gap-2 rounded-full bg-[#0C0F14] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Download Extension (.zip)
          </a>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6B7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Powered by runtime.js (10.5 KB)
          </span>
        </div>
      </div>

      {/* Right: Drop-In Developer SDK */}
      <div className="porcelain-card flex min-w-0 flex-col justify-between rounded-3xl p-4 sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F1ED] px-3 py-1 font-mono text-[11px] font-bold text-[#374151]">
            <Code2 className="h-3.5 w-3.5" />
            Zero-Dependency ESM SDK
          </div>
          <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[#0C0F14]">
            Embed in Any Agentic Website
          </h2>
          <p className="mt-1.5 text-sm text-[#5A6270]">
            Drop <code className="font-mono text-xs">runtime.js</code> into your site to verify
            peer manifests in 5 lines of browser-native JavaScript.
          </p>

          <div className="mt-4 overflow-hidden rounded-2xl border border-[#E5E5E0] bg-[#0C0F14]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-slate-400">
              <span className="font-mono">delegate.js</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-white hover:bg-white/20"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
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
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0C0F14] transition hover:border-[#0C0F14]"
            >
              {label}
              <ExternalLink className="h-3 w-3 text-[#6B7280]" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
