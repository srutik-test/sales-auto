import type { LLMProfile, ProviderSettings } from '../../types';

/**
 * Provider adapters — one tiny function per "brain". Each takes plain chat
 * messages and returns the assistant's text. All run straight from the
 * browser; API keys never leave the user's machine (stored in localStorage
 * and sent only to the chosen provider's API).
 */

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

export interface LlmCallArgs {
  profile: LLMProfile;
  settings: ProviderSettings;
  messages: ChatMessage[];
  maxTokens?: number;
}

export class LlmError extends Error {}

const DEFAULT_MAX_TOKENS = 4096;

/** Call the profile's provider and return the assistant's raw text. */
export async function callLlm({ profile, settings, messages, maxTokens = DEFAULT_MAX_TOKENS }: LlmCallArgs): Promise<string> {
  const conn = settings[profile.provider] ?? {};
  switch (profile.provider) {
    case 'openai':
    case 'groq':
    case 'mistral':
    case 'custom':
      return callOpenAiCompatible(profile, conn, messages, maxTokens);
    case 'anthropic':
      return callAnthropic(profile, conn, messages, maxTokens);
    case 'gemini':
      return callGemini(profile, conn, messages, maxTokens);
    case 'ollama':
      return callOllama(profile, conn, messages);
    default:
      throw new LlmError('Demo mode does not make live calls.');
  }
}

// ── OpenAI-compatible (OpenAI, Groq, Mistral, custom endpoints) ─────────────

const OPENAI_BASES: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
};

async function callOpenAiCompatible(
  profile: LLMProfile,
  conn: { apiKey?: string; baseUrl?: string },
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string> {
  const base = (profile.provider === 'custom' ? conn.baseUrl : OPENAI_BASES[profile.provider]) ?? '';
  if (!base) throw new LlmError('No endpoint URL set. Add it in ⚙ Settings.');
  const key = conn.apiKey?.trim();
  const res = await post(`${base.replace(/\/+$/, '')}/chat/completions`, {
    headers: {
      'content-type': 'application/json',
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: {
      model: profile.model,
      messages,
      temperature: profile.creativity,
      max_tokens: maxTokens,
      // JSON mode where supported (harmless if ignored by the server).
      ...(profile.provider === 'openai' || profile.provider === 'groq'
        ? { response_format: { type: 'json_object' } }
        : {}),
    },
  });
  const data = await safeJson(res, profile.provider);
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new LlmError('The model returned an empty answer. Try again or pick another model.');
  }
  return text;
}

// ── Anthropic ───────────────────────────────────────────────────────────────

async function callAnthropic(
  profile: LLMProfile,
  conn: { apiKey?: string },
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string> {
  const key = conn.apiKey?.trim();
  if (!key) throw new LlmError('Anthropic needs an API key. Add it in ⚙ Settings.');
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const res = await post('https://api.anthropic.com/v1/messages', {
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      // Required by Anthropic when calling from a browser.
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: {
      model: profile.model,
      max_tokens: maxTokens,
      temperature: profile.creativity,
      system,
      messages: messages.filter((m) => m.role !== 'system'),
    },
  });
  const data = await safeJson(res, 'anthropic');
  const text = data?.content?.find?.((b: { type?: string }) => b.type === 'text')?.text;
  if (typeof text !== 'string' || !text.trim()) throw new LlmError('Claude returned an empty answer. Try again.');
  return text;
}

// ── Google Gemini ───────────────────────────────────────────────────────────

async function callGemini(
  profile: LLMProfile,
  conn: { apiKey?: string },
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string> {
  const key = conn.apiKey?.trim();
  if (!key) throw new LlmError('Gemini needs an API key. Add it in ⚙ Settings.');
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const res = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(profile.model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      headers: { 'content-type': 'application/json' },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({ role: 'user', parts: [{ text: m.content }] })),
        generationConfig: {
          temperature: profile.creativity,
          maxOutputTokens: maxTokens,
          responseMimeType: 'application/json',
        },
      },
    },
  );
  const data = await safeJson(res, 'gemini');
  const text = data?.candidates?.[0]?.content?.parts?.map?.((p: { text?: string }) => p.text ?? '').join('');
  if (typeof text !== 'string' || !text.trim()) throw new LlmError('Gemini returned an empty answer. Try again.');
  return text;
}

// ── Ollama (local) ──────────────────────────────────────────────────────────

async function callOllama(
  profile: LLMProfile,
  conn: { baseUrl?: string },
  messages: ChatMessage[],
): Promise<string> {
  const base = (conn.baseUrl ?? 'http://localhost:11434').replace(/\/+$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: profile.model,
        messages,
        stream: false,
        format: 'json',
        options: { temperature: profile.creativity },
      }),
      signal: AbortSignal.timeout(120_000), // local models can be slow
    });
  } catch (err) {
    throw new LlmError(
      `Could not reach Ollama at ${base}. Is it running (\`ollama serve\`)? If the browser is blocked, restart it with OLLAMA_ORIGINS="*". (${describeNetError(err)})`,
    );
  }
  const data = await safeJson(res, 'ollama');
  const text = data?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new LlmError(`Ollama returned nothing — is the model pulled? Try \`ollama pull ${profile.model}\`.`);
  }
  return text;
}

// ── Shared helpers ──────────────────────────────────────────────────────────

async function post(url: string, init: { headers: Record<string, string>; body: unknown }): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: init.headers,
      body: JSON.stringify(init.body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (err) {
    throw new LlmError(
      `Network problem while contacting the model: ${describeNetError(err)}. Check your internet connection — and for custom/local endpoints, that the server is running and allows browser calls (CORS).`,
    );
  }
}

function describeNetError(err: unknown): string {
  if (err instanceof DOMException && err.name === 'TimeoutError') return 'request timed out';
  if (err instanceof DOMException && err.name === 'AbortError') return 'request aborted';
  return err instanceof Error ? err.message : String(err);
}

async function safeJson(res: Response, provider: string): Promise<any> {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* fall through to status handling */
  }
  if (!res.ok) {
    const apiMsg = data?.error?.message ?? data?.error ?? data?.message;
    if (res.status === 401 || res.status === 403) {
      throw new LlmError(`The API key was rejected (${provider}, HTTP ${res.status}). Double-check it in ⚙ Settings.`);
    }
    if (res.status === 404) {
      throw new LlmError(`Model not found (${provider}, HTTP 404). Check the exact model name in the site’s LLM Profile.`);
    }
    if (res.status === 429) {
      throw new LlmError(`Rate limit hit (${provider}). Wait a moment and retry — bulk runs will auto-continue.`);
    }
    throw new LlmError(`The model request failed (${provider}, HTTP ${res.status})${typeof apiMsg === 'string' ? `: ${apiMsg}` : ''}`);
  }
  return data;
}

// ── Connection tester (Settings panel) ─────────────────────────────────────

/** Cheap ping the Settings panel uses for its "Test connection" buttons. */
export async function testConnection(
  provider: LLMProfile['provider'],
  model: string,
  settings: ProviderSettings,
): Promise<string> {
  const profile: LLMProfile = {
    name: 'test',
    provider,
    model,
    demoTier: 'fast',
    context: '',
    prompt: '',
    creativity: 0,
  };
  const text = await callLlm({
    profile,
    settings,
    messages: [{ role: 'user', content: 'Reply with exactly one word: ready' }],
    maxTokens: 24,
  });
  return text.slice(0, 80);
}
