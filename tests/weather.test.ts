import { describe, expect, it } from 'vitest';
import { mockReport } from '../src/mock.js';
import { dateLabels, temperature, temperatureScale, weeklyChart } from '../src/renderers/weather/charts.js';
import { weatherMarkup } from '../src/renderers/weather/template.js';
import { pngDimensions } from '../src/utils/image.js';
import { weatherCode } from '../src/utils/weather-code.js';

describe('weather preview', () => {
  it('maps WMO values and falls back for unknown weather', () => {
    expect(weatherCode(66)).toEqual(['freezing', '小冻雨']);
    expect(weatherCode(75)).toEqual(['snow', '大雪']);
    expect(weatherCode(999)).toEqual(['unknown', '天气未知']);
  });

  it('keeps forecast days aligned across months in any host timezone', async () => {
    const report = await mockReport('sunny');
    expect(report.daily[0].date).toBe('2026-11-30');
    expect(dateLabels(report.daily[1].date)).toEqual({ day: '周二', date: '12/1' });
    expect(report.daily.at(-1)?.date).toBe('2026-12-06');
  });

  it('uses a shared weekly coordinate system when highs and lows coincide', async () => {
    const report = await mockReport('extreme');
    const chart = weeklyChart(report.daily, 'standard');
    const firstColumn = [...chart.matchAll(/<circle cx="34\.285714285714285" cy="([^"]+)"/g)];
    expect(firstColumn).toHaveLength(2);
    expect(firstColumn[0][1]).toBe(firstColumn[1][1]);
  });

  it('positions negative, mixed and equal temperatures', () => {
    const scale = temperatureScale([-10, -5, 0], 20, 80);
    expect([scale(-10), scale(-5), scale(0)]).toEqual([80, 50, 20]);
    expect(temperatureScale([-5, -5], 20, 80)(-5)).toBe(50);
    expect(temperature(-12)).toBe('−12°');
  });

  it('labels missing weather data and simulated data', async () => {
    const markup = weatherMarkup(await mockReport('extreme'), 'detailed');
    expect(markup).toContain('暂无数据');
    expect(markup).toContain('MOCK DATA · 模拟天气数据');
    expect(markup).not.toMatch(/NaN|Invalid Date|undefined|null/);
  });

  it('checks the PNG header and reads actual dimensions', () => {
    expect(() => pngDimensions(Buffer.from('not an image'))).toThrow('PNG');
    const png = Buffer.alloc(33);
    Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(png);
    png.writeUInt32BE(1080, 16);
    png.writeUInt32BE(1350, 20);
    expect(pngDimensions(png)).toEqual({ width: 1080, height: 1350 });
  });
});
