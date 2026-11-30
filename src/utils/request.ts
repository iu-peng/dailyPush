import { setTimeout as delay } from 'node:timers/promises';

export async function fetchJson(url: URL, label: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    const signal = AbortSignal.timeout(8_000);
    try {
      response = await fetch(url, { signal });
    } catch {
      if (attempt === 0) { await delay(400); continue; }
      throw new Error(`${label}${signal.aborted ? '请求超时' : '网络请求失败'}`);
    }

    if (!response.ok) {
      await response.body?.cancel();
      if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
        const retryAfter = response.headers.get('retry-after');
        const seconds = retryAfter === null ? .4 : Number(retryAfter);
        if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 3) { await delay(seconds * 1000); continue; }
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
