import type { Base } from "../kernel";
import { buildOntologySystemPrompt } from "../openui/library";
import { buildDemoProgramForPrompt } from "./scenarios";

export interface BYOKConfig {
  enabled: boolean;
  endpoint: string;
  model: string;
  apiKey: string;
}

const SESSION_CONFIG_KEY = "openontology:byok:session";

export function loadBYOKConfig(): BYOKConfig {
  const defaults: BYOKConfig = {
    enabled: false,
    endpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
    apiKey: "",
  };
  if (typeof window === "undefined" || !window.sessionStorage) return defaults;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CONFIG_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<BYOKConfig>) };
  } catch {
    return defaults;
  }
}

export function saveBYOKConfig(cfg: BYOKConfig): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export interface StreamCallbacks {
  onToken: (accumulated: string, tokenCount: number) => void;
  onComplete: (fullText: string, tokenCount: number) => void;
  onError: (err: Error) => void;
}

/** Splits an OpenUI Lang program into realistic LLM-sized token chunks for progressive streaming. */
function tokenizeForDemoStream(source: string): string[] {
  const chunks: string[] = [];
  const regex = /\S+\s*|\n/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(source)) !== null) {
    const token = match[0];
    if (token.length > 18) {
      for (let i = 0; i < token.length; i += 14) {
        chunks.push(token.slice(i, i + 14));
      }
    } else {
      chunks.push(token);
    }
  }
  return chunks;
}

/** Builds a compact JSON summary of the live kernel state for BYOK LLM context. */
function summarizeBaseForLLM(base: Base, activeSpaceId: string): string {
  const compact = {
    activeSpaceId,
    spaces: base.spaces.map((s) => ({
      id: s.id,
      name: s.name,
      types: s.types.map((t) => ({
        key: t.key,
        name: t.name,
        stages: t.flow?.map((st) => `${st.name}(${st.phase})`) ?? [],
        props: t.props.map((p) => `${p.key}:${p.kind}`),
      })),
      entities: s.entities.slice(0, 20).map((e) => ({
        id: e.id,
        type: e.type,
        title: e.title,
        status: e.status,
      })),
    })),
  };
  return JSON.stringify(compact, null, 2);
}

/**
 * Streams OpenUI Lang 1.0 token-by-token.
 * - Default Demo Mode: zero-config realistic token stream rendered live by @openuidev/react-lang.
 * - Optional BYOK Mode: calls user-configured OpenAI-compatible / OpenUI Cloud endpoint via SSE.
 */
export function startOpenUIStream(options: {
  prompt: string;
  base: Base;
  activeSpaceId: string;
  byok: BYOKConfig;
  callbacks: StreamCallbacks;
  onSuggestSpaceSwitch?: (spaceId: string) => void;
}): AbortController {
  const controller = new AbortController();
  const { prompt, base, activeSpaceId, byok, callbacks, onSuggestSpaceSwitch } = options;

  if (byok.enabled && byok.endpoint.trim() && byok.apiKey.trim()) {
    void streamFromBYOKEndpoint(prompt, base, activeSpaceId, byok, callbacks, controller.signal);
    return controller;
  }

  // Default zero-config Real Streaming Demo Mode
  const { code, switchSpaceId } = buildDemoProgramForPrompt(prompt, base, activeSpaceId);
  if (switchSpaceId && onSuggestSpaceSwitch) {
    onSuggestSpaceSwitch(switchSpaceId);
  }

  const chunks = tokenizeForDemoStream(code);
  let idx = 0;
  let acc = "";

  const tick = () => {
    if (controller.signal.aborted) return;
    if (idx >= chunks.length) {
      callbacks.onComplete(acc, idx);
      return;
    }
    acc += chunks[idx];
    idx++;
    callbacks.onToken(acc, idx);
    setTimeout(tick, 14);
  };

  setTimeout(tick, 12);
  return controller;
}

async function streamFromBYOKEndpoint(
  prompt: string,
  base: Base,
  activeSpaceId: string,
  byok: BYOKConfig,
  callbacks: StreamCallbacks,
  signal: AbortSignal
): Promise<void> {
  try {
    const systemPrompt = buildOntologySystemPrompt(summarizeBaseForLLM(base, activeSpaceId));
    const response = await fetch(byok.endpoint.trim(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${byok.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: byok.model.trim() || "gpt-4o-mini",
        stream: true,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`BYOK endpoint returned ${response.status}: ${errText.slice(0, 180)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Streaming response body is unavailable.");
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let acc = "";
    let tokens = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") {
          callbacks.onComplete(acc, tokens);
          return;
        }
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            acc += delta;
            tokens++;
            callbacks.onToken(acc, tokens);
          }
        } catch {
          // Ignore partial SSE JSON keepalive frames
        }
      }
    }

    callbacks.onComplete(acc, tokens);
  } catch (err) {
    if (signal.aborted) return;
    callbacks.onError(err instanceof Error ? err : new Error(String(err)));
  }
}
