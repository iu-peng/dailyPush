import { mkdir, writeFile } from 'node:fs/promises';
import { loadWeatherConfig } from './config/index.js';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { mockReport, themes, type MockTheme } from './mock.js';
import { renderWeatherHtml } from './renderers/weather/index.js';
import { dimensions } from './renderers/weather/template.js';
import { screenshotWeather } from './renderers/screenshot.js';
import { pngDimensions } from './utils/image.js';
import type { Layout } from './types/weather.js';

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { theme: { type: 'string', default: 'sunny' } } });
  const theme = values.theme as MockTheme;
  if (!themes.includes(theme)) throw new Error(`主题须为 ${themes.join('、')}`);
  const report = await mockReport(theme);
  const { render } = await loadWeatherConfig();
  const maxBytes = render.maxSizeKB * 1024;
  const output = new URL('../output/', import.meta.url);
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const layout of Object.keys(dimensions) as Layout[]) {
      const html = await renderWeatherHtml(report, layout);
      const png = await screenshotWeather(browser, html, { ...dimensions[layout], timezone: report.city.timezone, maxBytes });
      const name = theme === 'sunny' ? `mock-${layout}` : `mock-${theme}-${layout}`;
      await Promise.all([
        writeFile(new URL(name + '.html', output), html),
        writeFile(new URL(name + '.png', output), png),
      ]);
      const { width, height } = pngDimensions(png);
      const kb = (png.length / 1024).toFixed(1);
      const sizeNote = png.length > render.preferredSizeKB * 1024 ? ' · 超出推荐大小' : '';
      console.log(`[weather · mock] ${report.city.name} · output/${name}.{html,png} · ${width}×${height} · ${kb} KB${sizeNote}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error('[weather · mock]', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
