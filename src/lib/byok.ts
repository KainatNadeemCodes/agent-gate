export type ByokProvider = 'deterministic' | 'otari' | 'openai' | 'gemini' | 'custom';

export interface ByokConfig {
  provider: ByokProvider;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const STORAGE_KEY = 'agentgate:byok_config:v1';

export const PROVIDER_PRESETS: Record<
  Exclude<ByokProvider, 'deterministic'>,
  { label: string; baseUrl: string; model: string; placeholder: string }
> = {
  otari: {
    label: 'Mozilla Otari',
    baseUrl: 'https://api.otari.ai/api/v1',
    model: 'alibaba/qwen3.8-flash',
    placeholder: 'otari-...',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    placeholder: 'sk-...',
  },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    placeholder: 'AIza...',
  },
  custom: {
    label: 'Custom OpenAI-Compatible',
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.2',
    placeholder: 'optional-api-key',
  },
};

export const DEFAULT_BYOK_CONFIG: ByokConfig = {
  provider: 'deterministic',
  baseUrl: PROVIDER_PRESETS.otari.baseUrl,
  model: PROVIDER_PRESETS.otari.model,
  apiKey: '',
};

export function loadByokConfig(): ByokConfig {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BYOK_CONFIG;
    return { ...DEFAULT_BYOK_CONFIG, ...(JSON.parse(raw) as Partial<ByokConfig>) };
  } catch {
    return DEFAULT_BYOK_CONFIG;
  }
}

export function saveByokConfig(config: ByokConfig): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export async function runAgentExecution(
  config: ByokConfig,
  agentName: string,
  taskDescription: string,
  deterministicResponse: string
): Promise<{ mode: 'deterministic' | 'live-llm'; output: string; latencyMs: number }> {
  const start = performance.now();

  if (config.provider === 'deterministic' || !config.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 180));
    return {
      mode: 'deterministic',
      output: deterministicResponse,
      latencyMs: Math.round(performance.now() - start),
    };
  }

  try {
    const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 220,
        messages: [
          {
            role: 'system',
            content: `You are ${agentName}, an Open Agentic Web agent whose delegation was just authorized by AgentGate. Respond concisely in 2-3 sentences.`,
          },
          { role: 'user', content: taskDescription },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Empty completion');

    return {
      mode: 'live-llm',
      output: content,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Request failed';
    return {
      mode: 'deterministic',
      output: `[BYOK fallback — ${reason}] ${deterministicResponse}`,
      latencyMs: Math.round(performance.now() - start),
    };
  }
}
