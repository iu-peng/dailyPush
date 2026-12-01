import { setDefaultResultOrder } from 'node:dns';
import { setTimeout as delay } from 'node:timers/promises';

setDefaultResultOrder('ipv4first');

const requestTimeoutMs = 20_000;
const maxRetries = 2;

export async function fetchJson(url: URL, label: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    const signal = AbortSignal.timeout(requestTimeoutMs);
    try {
      response = await fetch(url, { signal });
    } catch {
      if (attempt < maxRetries) { await delay(1_000 * (attempt + 1)); continue; }
      throw new Error(`${label}${signal.aborted ? '请求超时' : '网络请求失败'}`);
    }

    if (!response.ok) {
      await response.body?.cancel();
      if (attempt < maxRetries && (response.status === 429 || response.status >= 500)) {
        const retryAfter = response.headers.get('retry-after');
        const seconds = retryAfter === null ? attempt + 1 : Number(retryAfter);
        if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 5) { await delay(seconds * 1000); continue; }
      }
      throw new Error(`${label}返回 HTTP ${response.status}`);
    }

    try {
      return await response.json();
    } catch {
      throw new Error(`${label}${signal.aborted ? '响应读取超时' : '响应不是有效 JSON'}`);
    }
  }
}
