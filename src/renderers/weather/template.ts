import type { Layout, WeatherReport } from '../../types/weather.js';
import { weatherCode } from '../../utils/weather-code.js';
import { dateLabels, hourlyChart, temperature, weeklyChart } from './charts.js';
import { icon, weatherIcon } from './icons.js';
import { themeClass } from './theme.js';

export const dimensions: Record<Layout, { width: number; height: number; scale?: number }> = {
  compact: { width: 540, height: 540 },
  standard: { width: 540, height: 675 },
  detailed: { width: 540, height: 960 },
  iphone14: { width: 390, height: 844, scale: 3 },
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

const landscape = `<svg class="landscape" viewBox="0 0 508 190" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 169Q66 174 132 153T245 133Q282 134 322 146T404 127Q448 106 508 108V190H0Z" fill="currentColor" opacity=".09"/>
  <path d="M0 182Q65 181 118 171T240 169Q294 176 357 157T508 142V190H0Z" fill="currentColor" opacity=".14"/>
  <path d="M182 184Q228 172 268 172T344 173Q403 166 453 152T508 154" fill="none" stroke="currentColor" stroke-width="1" opacity=".22"/>
</svg>`;

function hero(report: WeatherReport): string {
  const { city, current, daily, airQuality, dataUpdatedAt } = report;
  const place = escapeHtml([city.province, city.name].filter(Boolean).join(' · '));
  const [, condition] = weatherCode(current.weatherCode);
  const label = dateLabels(daily[0].date).date.replace('/', '月') + '日';
  const weekday = dateLabels(daily[0].date).day.replace('周', '星期');
  const [degrees] = temperature(current.temperature).split('°');
  return `<header class="hero ${themeClass(current.weatherCode, current.isDay)}">
    ${landscape}
    <div class="hero-top"><div class="location">${icon('pin')}<h1 class="${place.length > 15 ? 'long-place' : ''}">${place}</h1></div><div class="update">${icon('clock')}${dataUpdatedAt.slice(11, 16)} 更新</div></div>
    <div class="hero-date">${label} · ${weekday}</div>
    <div class="hero-reading">
      <div class="current-temperature" aria-label="${degrees} 摄氏度">${degrees}<span>°</span></div>
      <div class="hero-condition"><strong>${current.weatherCode === 1 ? '晴间多云' : condition}</strong>
        <div>最高 ${temperature(daily[0].maxTemperature)}<i></i>最低 ${temperature(daily[0].minTemperature)}</div>
        <div>体感 ${temperature(current.apparentTemperature)}</div>
      </div>
    </div>
    <div class="hero-art">${weatherIcon(current.weatherCode, current.isDay)}</div>
    <div class="hero-metrics"><span>湿度 <b>${current.humidity === null ? '暂无数据' : `${current.humidity}%`}</b></span>
      <span>风力 <b>${escapeHtml(current.wind ?? '暂无数据')}</b></span>
      <span>空气 <b>${escapeHtml(airQuality?.label ?? '暂无数据')}</b>${airQuality ? ' <small>US AQI</small>' : ''}</span></div>
  </header>`;
}

function life(report: WeatherReport, layout: Layout): string {
  const full = layout === 'detailed';
  const compact = layout === 'compact';
  const indexes = full ? report.lifeIndexes : report.lifeIndexes.slice(0, 4);
  const reminders = report.reminders.slice(0, full ? 3 : compact ? 1 : 2);
  return `<section class="panel life">
    ${compact ? '' : '<h2>今日生活指数</h2>'}
    ${compact ? `<div class="compact-index">${indexes.slice(0, 2).map(item =>
      `<span>${icon(item.icon)}${escapeHtml(item.label)} <strong>${escapeHtml(item.value)}</strong></span>`).join('')}</div>` :
    `<div class="indexes">${indexes.map(item => `<div class="index">
      <div class="index-icon ${item.icon}">${icon(item.icon)}</div><div><div class="index-label">${escapeHtml(item.label)}</div>
      <div class="index-value">${escapeHtml(item.value)}</div><small>${escapeHtml(item.advice)}</small></div></div>`).join('')}</div>`}
    <div class="reminders">${icon('alert')}<div>${reminders.map(reminder => `<p>${escapeHtml(reminder)}</p>`).join('')}</div></div>
  </section>`;
}

export function weatherMarkup(report: WeatherReport, layout: Layout): string {
  const dayCount = report.daily.length === 7 ? '七' : String(report.daily.length);
  const hourlyLabel = layout === 'detailed' ? '08:00–22:00 · 气温与降水预报' : '当天预报';
  return `<main class="weather ${layout}">
    ${hero(report)}
    <section class="panel hourly"><div class="section-heading"><h2>${icon('clock')}今日逐时天气</h2><span>${hourlyLabel}</span></div>
      ${hourlyChart(report.hourly, layout)}</section>
    <section class="panel weekly"><div class="section-heading"><h2>${icon('calendar')}未来${dayCount}天气温趋势</h2></div>
      ${weeklyChart(report.daily, layout)}</section>
    ${life(report, layout)}
    <footer><span><b>DailyPush</b> <span>· 每日天气助手</span></span>
      ${report.isMock ? '<span class="mock-label">MOCK DATA · 模拟天气数据</span>' : `<span>Open-Meteo${report.airQuality ? ' · CAMS' : ''}</span>`}</footer>
  </main>`;
}

export function weatherHtml(markup: string, styles: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><title>DailyPush · 每日天气</title>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
  <style>${styles}</style></head><body>${markup}</body></html>`;
}
