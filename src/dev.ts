import { createServer } from 'node:http';
import { mockReport, themes, type MockTheme } from './mock.js';
import { dimensions } from './renderers/weather/template.js';
import { renderWeatherHtml } from './renderers/weather/index.js';
import type { Layout } from './types/weather.js';

const host = '127.0.0.1';
const port = 4173;

createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', `http://${host}:${port}`);
    if (url.pathname !== '/') {
      response.writeHead(404).end();
      return;
    }
    const theme = (url.searchParams.get('theme') ?? 'sunny') as MockTheme;
    const layout = (url.searchParams.get('layout') ?? 'iphone14') as Layout;
    if (!themes.includes(theme) || !Object.hasOwn(dimensions, layout)) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('未知的主题或布局');
      return;
    }
    const html = await renderWeatherHtml(await mockReport(theme), layout);
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(html);
  } catch (error) {
    console.error('[weather · dev]', error);
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('无法生成天气卡片');
  }
}).listen(port, host, () => console.log(`DailyPush 本地预览 http://${host}:${port}/?layout=iphone14&theme=sunny`));
