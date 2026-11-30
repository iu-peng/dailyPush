import { readFile } from 'node:fs/promises';
import type { Layout, WeatherReport } from '../../types/weather.js';
import { weatherHtml, weatherMarkup } from './template.js';

const fontCssPath = new URL('../../../node_modules/@fontsource-variable/noto-sans-sc/index.css', import.meta.url);
const fontCss = readFile(fontCssPath, 'utf8');
const fontLicense = readFile(new URL('LICENSE', fontCssPath), 'utf8');

async function embeddedFonts(markup: string): Promise<string> {
  const characters = [...new Set(markup.replace(/<[^>]*>/g, ''))].map(char => char.codePointAt(0)!);
  const fontFaces = (await fontCss).match(/@font-face\s*\{[^}]+\}/g) ?? [];
  const matchingFaces = fontFaces.filter(face =>
    [...face.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)].some(([, from, to]) => {
      const first = parseInt(from, 16);
      const last = parseInt(to ?? from, 16);
      return characters.some(code => code >= first && code <= last);
    })
  );
  if (!matchingFaces.length) throw new Error('无法找到要嵌入的 Noto Sans SC 字体');
  const embedded = await Promise.all(matchingFaces.map(async face => {
    const path = face.match(/url\(([^)]+)\)/)![1];
    const font = await readFile(new URL(path, fontCssPath));
    return face.replace(path, `data:font/woff2;base64,${font.toString('base64')}`);
  }));
  return embedded.join('\n');
}

export async function renderWeatherHtml(report: WeatherReport, layout: Layout): Promise<string> {
  const markup = weatherMarkup(report, layout);
  const [styles, fonts, license] = await Promise.all([
    readFile(new URL('../../../src/renderers/weather/styles.css', import.meta.url), 'utf8'),
    embeddedFonts(markup),
    fontLicense,
  ]);
  return weatherHtml(markup, `/* Noto Sans SC
${license}
*/
${fonts}
${styles}`);
}
