import { ShieldCheck, ExternalLink } from 'lucide-react';

export function Footer() {
  return (
    <footer className="relative z-10 mt-12 border-t border-[#E6E6E1] bg-white/75 backdrop-blur-sm">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-xs text-[#5A6270] sm:grid-cols-3 sm:items-center sm:px-6">
        {/* Column 1: Brand + one-liner */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0C0F14] text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </span>
          <div>
            <div className="font-bold text-[#0C0F14]">AgentGate</div>
            <div className="text-[11px] text-[#6B7280]">
              Open-source trust &amp; policy firewall for the Open Agentic Web.
            </div>
          </div>
        </div>

        {/* Column 2: Key Public Links */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:justify-center">
          <a
            href="/agent-manifest.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#374151] transition hover:text-[#0C0F14]"
          >
            Manifest
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <a
            href="/.well-known/agentgate-key.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#374151] transition hover:text-[#0C0F14]"
          >
            Well-known key
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <a
            href="https://github.com/KainatNadeemCodes/agent-gate"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#374151] transition hover:text-[#0C0F14]"
          >
            GitHub
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <a
            href="https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#374151] transition hover:text-[#0C0F14]"
          >
            Spec
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <a
            href="/privacy.html"
            className="inline-flex items-center gap-1 font-medium text-[#374151] transition hover:text-[#0C0F14]"
          >
            Privacy
          </a>
        </div>

        {/* Column 3: Challenge Credit */}
        <div className="text-[11px] text-[#6B7280] sm:text-right">
          Built for the <strong className="font-semibold text-[#0C0F14]">Cognizant Open Agentic Web Challenge</strong> · MIT License
        </div>
      </div>
    </footer>
  );
}
