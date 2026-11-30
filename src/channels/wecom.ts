import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { open } from 'node:fs/promises';
import { pngDimensions } from '../utils/image.js';

const maxImageBytes = 2 * 1024 * 1024;
const endpoint = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send';

export function webhookUrl(): URL {
  const value = process.env.WECOM_WEBHOOK?.trim();
  if (!value) throw new Error('缺少 WECOM_WEBHOOK，请在本地 .env 中配置群机器人地址');
  const url = URL.parse(value);
  if (!url || url.origin + url.pathname !== endpoint ||
      url.username || url.password || url.hash || !url.searchParams.get('key')) {
    throw new Error('WECOM_WEBHOOK 需要使用企业微信的 HTTPS 群机器人发送地址');
  }
  return url;
}

export async function sendImage(imagePath: string): Promise<void> {
  webhookUrl();
  const file = await open(imagePath, 'r');
  let png: Buffer;
  try {
    if ((await file.stat()).size > maxImageBytes) throw new Error('企业微信图片原始文件不能超过 2 MB');
    png = await file.readFile();
    if (png.length > maxImageBytes) throw new Error('企业微信图片原始文件不能超过 2 MB');
  } finally {
    await file.close();
  }
  await sendImageBuffer(png);
}

export async function sendImageBuffer(png: Buffer): Promise<void> {
  const url = webhookUrl();
  if (png.length > maxImageBytes) throw new Error('企业微信图片原始文件不能超过 2 MB');
  pngDimensions(png);

  const body = JSON.stringify({
    msgtype: 'image',
    image: { base64: png.toString('base64'), md5: createHash('md5').update(png).digest('hex') },
  });
  async function post(): Promise<Response> {
    try {
      return await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body,
        redirect: 'error', signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new Error('企业微信请求未收到确认，请先检查群聊中的图片');
    }
  }

  let response = await post();
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after') ?? 1);
    if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 3) {
      await response.body?.cancel();
      await delay(seconds * 1000);
      response = await post();
    }
  }

  if (!response.ok) throw new Error(`企业微信请求失败（HTTP ${response.status}）`);
  const result: unknown = await response.json().catch(() => null);
  const errcode = result && typeof result === 'object' && 'errcode' in result ? result.errcode : undefined;
  if (errcode !== 0) {
    throw new Error(Number.isSafeInteger(errcode)
      ? `企业微信拒绝发送（errcode ${errcode}）`
      : '企业微信响应缺少有效状态，请先检查群聊中的图片');
  }
}
