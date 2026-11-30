import { readFile } from 'node:fs/promises';
import type { City, Layout } from '../types/weather.js';
import { dimensions } from '../renderers/weather/template.js';

interface WeatherConfig {
  enabled: boolean;
  forecastDays: number;
  layout: Layout;
  cities: City[];
  render: { maxSizeKB: number; preferredSizeKB: number; outputSize?: { width: number; height: number } };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('config.json 包含无效配置对象');
  return value as Record<string, unknown>;
}

function integer(value: unknown, min: number, max: number, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`config.json 的 ${field} 须为 ${min}–${max} 的整数`);
  }
  return value;
}

function timezone(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error('config.json 缺少时区');
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
  } catch {
    throw new Error('config.json 的时区无效，请使用 Asia/Shanghai 等 IANA 时区');
  }
  return value;
}

export async function loadWeatherConfig(): Promise<WeatherConfig> {
  const root = record(JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8')));
  const weather = record(root.weather);
  const fallbackTimezone = timezone(root.timezone);
  const { enabled, layout } = weather;
  if (typeof enabled !== 'boolean') throw new Error('config.json 的 weather.enabled 需要为布尔值');
  if (typeof layout !== 'string' || !Object.hasOwn(dimensions, layout)) throw new Error('config.json 的 weather.layout 无效');
  const forecastDays = integer(weather.forecastDays, 1, 7, 'weather.forecastDays');
  if (!Array.isArray(weather.cities) || !weather.cities.length) throw new Error('config.json 至少需要一个城市');
  const cities = weather.cities.map((entry: unknown): City => {
    const { id, name, province, latitude, longitude, timezone: cityTimezone } = record(entry);
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(id) ||
        typeof name !== 'string' || !name.trim() || (province !== undefined && typeof province !== 'string') ||
        typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
      throw new Error('config.json 包含无效的城市 ID、名称、省份或经纬度');
    }
    return { id, name, province, latitude, longitude, timezone: timezone(cityTimezone ?? fallbackTimezone) };
  });
  if (new Set(cities.map(city => city.id)).size !== cities.length) throw new Error('config.json 的城市 ID 必须唯一');
  const render = record(weather.render);
  if (render.format !== 'png') throw new Error('config.json 的 weather.render.format 须为 png');
  const maxSizeKB = integer(render.maxSizeKB, 1, 2048, 'render.maxSizeKB');
  const preferredSizeKB = integer(render.preferredSizeKB, 1, 2048, 'render.preferredSizeKB');
  const outputSize = render.width === undefined && render.height === undefined ? undefined : {
    width: integer(render.width, 200, 4096, 'render.width'),
    height: integer(render.height, 200, 4096, 'render.height'),
  };
  return { enabled, forecastDays, layout: layout as Layout, cities, render: { maxSizeKB, preferredSizeKB, outputSize } };
}
