import worker from '../src/index';
import { upstream, type QelixaEnv } from '../src/qelixa';

export type AiCall = { model: string; input: Record<string, unknown> };
export type UpstreamCall = { url: string; init: RequestInit; body: string };

export function makeEnv(overrides: Partial<QelixaEnv> = {}, ai?: (input: Record<string, unknown>) => unknown) {
  const calls: AiCall[] = [];
  const env: QelixaEnv = {
    AI: {
      async run(model, input) {
        calls.push({ model, input });
        await new Promise((r) => setTimeout(r, 1));
        if (ai) return ai(input);
        return { translated_text: `[${input.target_lang}]${input.text}` };
      },
    },
    ...overrides,
  };
  return { env, calls };
}

/** Replaces outbound fetch (Microsoft services / web pages) for one test. */
export function mockUpstream(handler: (url: string, init: RequestInit, body: string) => Response | Promise<Response>) {
  const calls: UpstreamCall[] = [];
  const original = upstream.fetch;
  upstream.fetch = async (url, init = {}) => {
    const body = typeof init.body === 'string' ? init.body : '';
    calls.push({ url, init, body });
    return handler(url, init, body);
  };
  return { calls, restore: () => (upstream.fetch = original) };
}

export function postTo(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://api.example.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export async function callJson(env: QelixaEnv, req: Request) {
  const res = await worker.fetch(req, env);
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { res, body };
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function header(init: RequestInit, name: string): string | null {
  const h = init.headers;
  if (!h) return null;
  if (h instanceof Headers) return h.get(name);
  if (Array.isArray(h)) return h.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1] ?? null;
  const rec = h as Record<string, string>;
  const key = Object.keys(rec).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? (rec[key] ?? null) : null;
}
