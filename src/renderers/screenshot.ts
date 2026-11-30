import type { Browser } from 'playwright';
import { optimizePng, pngDimensions } from '../utils/image.js';

interface ShotOptions {
  width: number;
  height: number;
  timezone: string;
  maxBytes: number;
  scale?: number;
  outputSize?: { width: number; height: number };
}

export async function screenshotWeather(browser: Browser, html: string, options: ShotOptions): Promise<Buffer> {
  const { width, height, timezone, maxBytes } = options;
  const scales = options.scale === 3 ? [3, 2, 1] : [2, 1.6, 1.2, 1];
  for (const scale of scales) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale, timezoneId: timezone, locale: 'zh-CN',
      offline: true, reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10_000);
    try {
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        const fonts = [...document.fonts];
        if (!fonts.some(font => font.status === 'loaded') || fonts.some(font => font.status === 'error')) {
          throw new Error('Noto Sans SC 字体加载失败');
        }
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      const card = page.locator('.weather');
      const overflows = await card.evaluate(root => {
        return [...root.querySelectorAll('.hero, .panel')].flatMap(section => {
          const bounds = section.getBoundingClientRect();
          const children = [...section.children].filter(child => !child.matches('.landscape, .hero-art'));
          return children.filter(child => {
            const inner = child.getBoundingClientRect();
            return inner.bottom > bounds.bottom + .5 || inner.right > bounds.right + .5;
          }).map(child => child.getAttribute('class'));
        });
      });
      if (overflows.length) throw new Error(`天气卡片内容超出布局边界：${overflows.join('、')}`);
      const png = await card.screenshot({ type: 'png', animations: 'disabled' });
      const actual = pngDimensions(png);
      if (actual.width !== width * scale || actual.height !== height * scale) {
        throw new Error(`截图尺寸错误：${actual.width}×${actual.height}`);
      }
      const requested = options.outputSize;
      if (!requested) {
        const optimized = png.length > maxBytes ? optimizePng(png) : png;
        if (optimized.length <= maxBytes) return optimized;
        continue;
      }
      const originalScale = scales[0];
      const size = {
        width: Math.round(requested.width * scale / originalScale),
        height: Math.round(requested.height * scale / originalScale),
      };
      if (actual.width === size.width && actual.height === size.height && png.length <= maxBytes) return png;
      const values = await page.evaluate(async ({ bytes, size }) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(size.width, size.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('无法初始化 PNG 缩放画布');
        ctx.fillStyle = '#eff4f9';
        ctx.fillRect(0, 0, size.width, size.height);
        const ratio = Math.min(size.width / bitmap.width, size.height / bitmap.height);
        const width = bitmap.width * ratio;
        const height = bitmap.height * ratio;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, (size.width - width) / 2, (size.height - height) / 2, width, height);
        bitmap.close();
        const blob = await canvas.convertToBlob({ type: 'image/png' });
        return [...new Uint8Array(await blob.arrayBuffer())];
      }, { bytes: [...png], size });
      const resized = Buffer.from(values);
      const resizedDimensions = pngDimensions(resized);
      if (resizedDimensions.width !== size.width || resizedDimensions.height !== size.height) {
        throw new Error('PNG 缩放后的尺寸校验失败');
      }
      const optimized = resized.length > maxBytes ? optimizePng(resized) : resized;
      if (optimized.length <= maxBytes) return optimized;
    } finally {
      await page.close();
    }
  }
  throw new Error(`PNG 已缩小至 1 倍比例，仍超过 ${maxBytes} 字节`);
}
