import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendImage } from '../src/channels/wecom.js';

const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aMJ8AAAAASUVORK5CYII=';
const webhook = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=unit-test-only';
let folder: string;
let path: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'dailypush-wecom-'));
  path = join(folder, 'image.png');
  await writeFile(path, Buffer.from(base64, 'base64'));
  vi.stubEnv('WECOM_WEBHOOK', webhook);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(folder, { recursive: true, force: true });
});

it('sends one image request with Base64 and the original PNG MD5', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ errcode: 0 }));
  vi.stubGlobal('fetch', fetch);
  await sendImage(path);
  expect(fetch).toHaveBeenCalledOnce();
  const [url, request] = fetch.mock.calls[0];
  expect(String(url)).toBe(webhook);
  expect(request?.method).toBe('POST');
  expect(request?.redirect).toBe('error');
  expect(JSON.parse(String(request?.body))).toEqual({
    msgtype: 'image',
    image: { base64, md5: 'e8e81ceaab400c6019c352bdfb2548fd' },
  });
});

it.each([[40001, 'errcode 40001'], ['0', '缺少有效状态']])('rejects an unsuccessful errcode %s', async (errcode, message) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errcode, errmsg: webhook })));
  await expect(sendImage(path)).rejects.toThrow(message);
});

it('rejects HTTP errors and avoids resending after ambiguous timeouts', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockRejectedValueOnce(new DOMException(webhook, 'TimeoutError'));
  vi.stubGlobal('fetch', fetch);
  await expect(sendImage(path)).rejects.toThrow('HTTP 503');
  await expect(sendImage(path)).rejects.toThrow('请求未收到确认');
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('rejects oversize images, invalid PNGs, and missing credentials before sending', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await writeFile(path, Buffer.alloc(2 * 1024 * 1024 + 1));
  await expect(sendImage(path)).rejects.toThrow('2 MB');
  await writeFile(path, 'not a PNG');
  await expect(sendImage(path)).rejects.toThrow('PNG');
  vi.stubEnv('WECOM_WEBHOOK', '');
  await expect(sendImage(path)).rejects.toThrow('缺少 WECOM_WEBHOOK');
  expect(fetch).not.toHaveBeenCalled();
});

it('retries at most once after a short explicit HTTP 429 response', async () => {
  const limited = () => new Response(null, { status: 429, headers: { 'Retry-After': '0' } });
  const fetch = vi.fn().mockImplementation(async () => limited());
  vi.stubGlobal('fetch', fetch);
  await expect(sendImage(path)).rejects.toThrow('HTTP 429');
  expect(fetch).toHaveBeenCalledTimes(2);
});
