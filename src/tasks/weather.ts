import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { recordWeatherArchive } from '../archive/weather-history.js';
import { sendImageBuffer, webhookUrl } from '../channels/wecom.js';
import { loadWeatherConfig } from '../config/index.js';
import { screenshotWeather } from '../renderers/screenshot.js';
import { renderWeatherHtml } from '../renderers/weather/index.js';
import { dimensions } from '../renderers/weather/template.js';
import { fetchAirQuality, fetchForecast, normalizeAirQuality } from '../sources/open-meteo.js';
import type { City, WeatherReport } from '../types/weather.js';
import { pngDimensions } from '../utils/image.js';
import { lifeIndexes, weatherReminders } from '../utils/weather-rules.js';

function log(city: string, message: string): void {
  console.log(`[${new Date().toISOString()} · weather · ${city}] ${message}`);
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : '未知错误';
}

async function weatherReport(city: City, forecastDays: number): Promise<WeatherReport> {
  const [forecast, air] = await Promise.allSettled([fetchForecast(city, forecastDays), fetchAirQuality(city)]);
  if (forecast.status === 'rejected') throw forecast.reason;
  let airQuality: WeatherReport['airQuality'];
  try {
    if (air.status === 'rejected') throw air.reason;
    airQuality = normalizeAirQuality(air.value, forecast.value.dataUpdatedAt);
  } catch (error) {
    log(city.name, `空气质量暂缺 · ${reason(error)}`);
  }
  const report = { ...forecast.value, city, airQuality, generatedAt: new Date().toISOString(), isMock: false };
  return { ...report, lifeIndexes: lifeIndexes(report), reminders: weatherReminders(report) };
}

export async function runWeather({ cityId, push, archive = push }: { cityId?: string; push: boolean; archive?: boolean }): Promise<void> {
  const config = await loadWeatherConfig();
  if (!config.enabled) {
    log('task', '天气任务已禁用');
    return;
  }
  const cities = cityId ? config.cities.filter(city => city.id === cityId) : config.cities;
  if (!cities.length) throw new Error('配置中没有指定的城市 ID');
  if (push) webhookUrl();
  const { layout, render } = config;
  const output = new URL('../../output/', import.meta.url);
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  let failures = 0;
  try {
    for (const city of cities) {
      try {
        log(city.name, '获取天气预报');
        const report = await weatherReport(city, config.forecastDays);
        const html = await renderWeatherHtml(report, layout);
        const png = await screenshotWeather(browser, html, {
          ...dimensions[layout], timezone: city.timezone, maxBytes: render.maxSizeKB * 1024,
          outputSize: render.outputSize,
        });
        const stem = config.cities.length === 1 ? `weather-${layout}` : `weather-${city.id}-${layout}`;
        const image = new URL(stem + '.png', output);
        await Promise.all([writeFile(new URL(stem + '.html', output), html), writeFile(image, png)]);
        const { width, height } = pngDimensions(png);
        const size = `${(png.length / 1024).toFixed(1)} KB`;
        log(city.name, `output/${stem}.{html,png} · ${width}×${height} · ${size}${png.length > render.preferredSizeKB * 1024 ? ' · 超出推荐大小' : ''}`);
        if (archive) {
          const archived = await recordWeatherArchive(report);
          log(city.name, `已归档至 data/weather/cities/${city.id}/${archived.date.slice(0, 7)}.json (${archived.date})`);
        }
        if (push) {
          await sendImageBuffer(png);
          log(city.name, '企业微信已确认接收图片');
        }
      } catch (error) {
        failures++;
        log(city.name, `失败 · ${reason(error)}`);
      }
    }
  } finally {
    await browser.close();
  }
  if (failures) throw new Error(`${failures}/${cities.length} 个城市执行失败`);
}

export async function runWeatherCommand(push: boolean): Promise<void> {
  try {
    const { values } = parseArgs({
      options: {
        city: { type: 'string' },
        archive: { type: 'boolean', default: false },
      },
    });
    await runWeather({ cityId: values.city, push, archive: push || values.archive });
  } catch (error) {
    console.error(`[${new Date().toISOString()} · weather] ${reason(error)}`);
    process.exitCode = 1;
  }
}
