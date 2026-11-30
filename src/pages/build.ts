import { cp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  defaultArchiveDir,
  loadWeatherArchive,
  type ArchiveCityMeta,
  type CityMonthArchive,
} from '../archive/weather-history.js';
import { loadWeatherConfig } from '../config/index.js';
import { icon, weatherIcon } from '../renderers/weather/icons.js';
import { themeClass } from '../renderers/weather/theme.js';
import type { LifeIndex } from '../types/weather.js';
import { weatherCode } from '../utils/weather-code.js';

export const defaultPagesOutDir = fileURLToPath(new URL('../../output/pages', import.meta.url));

const knownWeatherCodes = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];
const lifeIconNames: Array<LifeIndex['icon'] | 'alert' | 'calendar' | 'pin'> = [
  'rain', 'coat', 'uv', 'air', 'wind', 'sunrise', 'sunset', 'feels', 'alert', 'calendar', 'pin',
];

function buildWeatherMeta(monthsByCity: Record<string, Record<string, CityMonthArchive>>) {
  const codes = new Set<number>(knownWeatherCodes);
  for (const months of Object.values(monthsByCity)) {
    for (const month of Object.values(months)) {
      for (const day of month.days) {
        codes.add(day.weatherCode);
        codes.add(day.currentWeatherCode);
      }
    }
  }
  const meta: Record<number, { kind: string; label: string; theme: string; svg: string }> = {};
  for (const code of codes) {
    const [kind, label] = weatherCode(code);
    meta[code] = {
      kind,
      label,
      theme: themeClass(code, true),
      svg: weatherIcon(code, true),
    };
  }
  return meta;
}

function buildLifeIcons(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const name of lifeIconNames) {
    map[name] = icon(name);
  }
  return map;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function buildPagesSite(options?: {
  archiveDir?: string;
  outDir?: string;
  includeConfigCities?: boolean;
}): Promise<{ outDir: string; cityCount: number; totalDays: number }> {
  const archiveDir = options?.archiveDir ?? defaultArchiveDir;
  const outDir = options?.outDir ?? defaultPagesOutDir;
  const includeConfigCities = options?.includeConfigCities ?? true;

  const { manifest, monthsByCity } = await loadWeatherArchive(archiveDir);
  const cityMap = new Map<string, ArchiveCityMeta>();

  if (includeConfigCities) {
    const config = await loadWeatherConfig();
    for (const city of config.cities) {
      cityMap.set(city.id, {
        id: city.id,
        name: city.name,
        ...(city.province ? { province: city.province } : {}),
        timezone: city.timezone,
        months: [],
        latestDate: '',
        totalDays: 0,
      });
    }
  }

  for (const city of manifest.cities) {
    cityMap.set(city.id, city);
  }

  const cities = [...cityMap.values()];
  const payload = {
    updatedAt: manifest.updatedAt || new Date().toISOString(),
    cities,
    monthsByCity,
    weatherMeta: buildWeatherMeta(monthsByCity),
    icons: buildLifeIcons(),
  };

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const serializedPayload = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');
  await writeFile(
    join(outDir, 'archive-data.js'),
    `window.__WEATHER_ARCHIVE__ = ${serializedPayload};\n`,
    'utf8',
  );
  await writeFile(join(outDir, 'index.html'), renderIndexHtml(), 'utf8');

  if (await exists(archiveDir)) {
    await cp(archiveDir, join(outDir, 'data'), { recursive: true });
  }

  const totalDays = cities.reduce((sum, city) => sum + city.totalDays, 0);
  return { outDir, cityCount: cities.length, totalDays };
}

function renderIndexHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>DailyPush · 城市天气日历归档</title>
  <style>
    :root {
      --bg: #f4f6fa;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --border: #e5eaf2;
      --text: #0f172a;
      --text-secondary: #475569;
      --text-muted: #94a3b8;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
      --warm: #f97316;
      --cool: #0ea5e9;
      --shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
      --radius: 18px;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .container {
      max-width: 1180px;
      margin: 0 auto;
      padding: 28px 20px 56px;
    }

    header.topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 22px;
    }

    .brand h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand p {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--text-secondary);
    }

    .updated-badge {
      font-size: 12px;
      color: var(--text-secondary);
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 6px 12px;
      border-radius: 999px;
    }

    .city-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 20px;
    }

    .city-tab {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-secondary);
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.16s ease;
    }

    .city-tab:hover {
      border-color: #cbd5e1;
      color: var(--text);
    }

    .city-tab.active {
      background: var(--text);
      border-color: var(--text);
      color: #ffffff;
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.16);
    }

    .city-tab .meta {
      font-size: 12px;
      font-weight: 500;
      opacity: 0.75;
    }

    .month-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 18px;
    }

    .month-nav {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 4px;
    }

    .month-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--text);
      width: 32px;
      height: 32px;
      border-radius: 8px;
      font-size: 16px;
      cursor: pointer;
      display: grid;
      place-items: center;
    }

    .month-btn:hover:not(:disabled) { background: var(--surface-muted); }
    .month-btn:disabled { opacity: 0.32; cursor: not-allowed; }

    .month-title {
      font-size: 15px;
      font-weight: 700;
      padding: 0 10px;
      min-width: 112px;
      text-align: center;
    }

    .month-count {
      font-size: 13px;
      color: var(--text-secondary);
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 18px;
    }

    .stat-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
    }

    .stat-label {
      font-size: 12px;
      color: var(--text-secondary);
      margin-bottom: 6px;
    }

    .stat-value {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .stat-sub {
      font-size: 12px;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 18px 20px;
    }

    .trend-panel {
      margin-bottom: 18px;
    }

    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }

    .panel-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
    }

    .legend {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      display: inline-block;
    }

    .chart-wrap {
      width: 100%;
      overflow-x: auto;
    }

    .chart-wrap svg {
      width: 100%;
      min-width: 560px;
      height: auto;
      display: block;
    }

    .main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.95fr);
      gap: 18px;
      align-items: start;
    }

    .weekdays {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 8px;
      text-align: center;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
    }

    .calendar-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px;
    }

    .day-cell {
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface-muted);
      min-height: 92px;
      padding: 8px 6px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      position: relative;
      transition: all 0.14s ease;
    }

    .day-cell.empty {
      border-color: transparent;
      background: transparent;
      min-height: 0;
    }

    .day-cell.muted {
      opacity: 0.42;
      background: transparent;
    }

    .day-cell.recorded {
      background: var(--surface);
      cursor: pointer;
    }

    .day-cell.recorded:hover {
      border-color: #93c5fd;
      transform: translateY(-1px);
    }

    .day-cell.selected {
      border-color: var(--accent);
      background: var(--accent-soft);
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
    }

    .day-top {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 2px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
    }

    .day-icon {
      width: 32px;
      height: 32px;
      margin: 2px 0;
    }

    .day-icon svg { width: 100%; height: 100%; display: block; }

    .day-temps {
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .day-temps .hi { color: var(--text); }
    .day-temps .lo { color: var(--text-muted); margin-left: 3px; font-weight: 500; }

    .aqi-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      display: inline-block;
    }

    .detail-card {
      padding: 0;
      overflow: hidden;
    }

    .detail-hero {
      padding: 22px 22px 20px;
      color: #ffffff;
      background: linear-gradient(135deg, #2563eb 0%, #38bdf8 100%);
    }

    .detail-hero.theme-sunny { background: linear-gradient(135deg, #2563eb 0%, #38bdf8 100%); }
    .detail-hero.theme-partly { background: linear-gradient(135deg, #3b82f6 0%, #60a5fa 100%); }
    .detail-hero.theme-cloudy { background: linear-gradient(135deg, #475569 0%, #64748b 100%); }
    .detail-hero.theme-overcast { background: linear-gradient(135deg, #334155 0%, #64748b 100%); }
    .detail-hero.theme-rain { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); }
    .detail-hero.theme-snow { background: linear-gradient(135deg, #3b82f6 0%, #93c5fd 100%); }
    .detail-hero.theme-fog { background: linear-gradient(135deg, #475569 0%, #94a3b8 100%); }
    .detail-hero.theme-thunder { background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%); }

    .detail-date-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13px;
      opacity: 0.9;
      margin-bottom: 14px;
    }

    .detail-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .detail-temp-range {
      font-size: 36px;
      font-weight: 700;
      letter-spacing: -0.03em;
      line-height: 1.1;
    }

    .detail-cond {
      margin-top: 6px;
      font-size: 14px;
      opacity: 0.92;
    }

    .detail-icon {
      width: 68px;
      height: 68px;
      flex-shrink: 0;
    }

    .detail-icon svg { width: 100%; height: 100%; display: block; }

    .detail-body {
      padding: 18px 20px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .metric-box {
      background: var(--surface-muted);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
    }

    .metric-box .k {
      font-size: 12px;
      color: var(--text-muted);
    }

    .metric-box .v {
      font-size: 14px;
      font-weight: 600;
      margin-top: 2px;
      color: var(--text);
    }

    .reminders {
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      border-radius: 12px;
      padding: 10px 12px;
      font-size: 13px;
    }

    .reminders ul {
      margin: 4px 0 0;
      padding-left: 18px;
    }

    .life-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .life-item {
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
      background: var(--surface);
    }

    .life-head {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .life-head svg { width: 15px; height: 15px; flex-shrink: 0; color: var(--accent); }

    .life-val {
      font-size: 14px;
      font-weight: 700;
      margin-top: 4px;
    }

    .life-adv {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 2px;
    }

    .empty-state {
      text-align: center;
      padding: 52px 24px;
      color: var(--text-secondary);
    }

    .empty-state h2 {
      margin: 0 0 8px;
      font-size: 18px;
      color: var(--text);
    }

    .empty-state code {
      background: var(--surface-muted);
      border: 1px solid var(--border);
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 13px;
    }

    @media (max-width: 960px) {
      .main-grid { grid-template-columns: 1fr; }
      .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 560px) {
      .container { padding: 18px 12px 40px; }
      .day-cell { min-height: 74px; padding: 6px 3px; }
      .day-icon { width: 24px; height: 24px; }
      .day-temps { font-size: 11px; }
      .life-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="topbar">
      <div class="brand">
        <h1>DailyPush · 天气日历归档</h1>
        <p>按城市沉淀每日晨间推送的气象数据、温度走势与生活指数</p>
      </div>
      <div class="updated-badge" id="updated-badge">加载中...</div>
    </header>

    <nav class="city-tabs" id="city-tabs" aria-label="城市切换"></nav>
    <main id="app"></main>
  </div>

  <script src="./archive-data.js"></script>
  <script>
    (function () {
      const archive = window.__WEATHER_ARCHIVE__ || { updatedAt: '', cities: [], monthsByCity: {}, weatherMeta: {}, icons: {} };
      const cityTabsEl = document.getElementById('city-tabs');
      const appEl = document.getElementById('app');
      const updatedEl = document.getElementById('updated-badge');

      const state = {
        cityId: '',
        month: '',
        selectedDate: '',
      };

      function esc(text) {
        return String(text ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function fmtTemp(v) {
        if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
        const r = Math.round(v);
        return r < 0 ? '−' + Math.abs(r) + '°' : r + '°';
      }

      function aqiColor(value) {
        if (typeof value !== 'number') return '#cbd5e1';
        if (value <= 50) return '#10b981';
        if (value <= 100) return '#f59e0b';
        if (value <= 150) return '#f97316';
        return '#ef4444';
      }

      function fmtMonth(ym) {
        const [y, m] = ym.split('-');
        return y + '年' + Number(m) + '月';
      }

      function weekdayLabel(dateStr) {
        const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        const d = new Date(dateStr + 'T00:00:00Z');
        return names[d.getUTCDay()];
      }

      function weatherInfo(code) {
        return archive.weatherMeta[code] || { kind: 'unknown', label: '未知', theme: 'cloudy', svg: '' };
      }

      function fmtUpdatedAt(iso) {
        if (!iso) return '尚未归档';
        const d = new Date(iso);
        if (!Number.isFinite(d.getTime())) return iso;
        return '最近更新：' + d.toLocaleString('zh-CN', { hour12: false });
      }

      function getCity(cityId) {
        return archive.cities.find(c => c.id === cityId) || archive.cities[0] || null;
      }

      function syncCitySelection(cityId) {
        const city = getCity(cityId);
        if (!city) return;
        state.cityId = city.id;
        state.month = city.months[0] || '';
        const monthData = state.month ? (archive.monthsByCity[city.id] || {})[state.month] : null;
        state.selectedDate = monthData && monthData.days.length ? monthData.days[monthData.days.length - 1].date : '';
        if (location.hash !== '#' + city.id) {
          history.replaceState(null, '', '#' + city.id);
        }
      }

      function renderTabs() {
        updatedEl.textContent = fmtUpdatedAt(archive.updatedAt);
        if (!archive.cities.length) {
          cityTabsEl.innerHTML = '';
          return;
        }
        cityTabsEl.innerHTML = archive.cities.map(city => {
          const active = city.id === state.cityId ? ' active' : '';
          const loc = city.province ? city.province + ' · ' + city.name : city.name;
          const count = city.totalDays ? city.totalDays + ' 天' : '待归档';
          return '<button type="button" class="city-tab' + active + '" data-city="' + esc(city.id) + '">'
            + '<span>' + esc(loc) + '</span>'
            + '<span class="meta">' + esc(count) + '</span>'
            + '</button>';
        }).join('');
      }

      function renderStats(days) {
        let maxEntry = days[0];
        let minEntry = days[0];
        let clearCount = 0;
        let precipCount = 0;
        let aqiSum = 0;
        let aqiCount = 0;

        for (const day of days) {
          if (day.maxTemp > maxEntry.maxTemp) maxEntry = day;
          if (day.minTemp < minEntry.minTemp) minEntry = day;
          const kind = weatherInfo(day.weatherCode).kind;
          if (['sunny', 'partly', 'cloudy'].includes(kind)) clearCount++;
          if (['drizzle', 'rain', 'heavy-rain', 'freezing', 'snow', 'showers', 'thunder'].includes(kind)) precipCount++;
          if (day.airQuality && typeof day.airQuality.value === 'number') {
            aqiSum += day.airQuality.value;
            aqiCount++;
          }
        }

        const avgAqi = aqiCount ? Math.round(aqiSum / aqiCount) : null;
        return '<section class="stats-grid">'
          + '<div class="stat-card"><div class="stat-label">本月最高温</div><div class="stat-value" style="color:var(--warm)">' + fmtTemp(maxEntry.maxTemp) + '</div><div class="stat-sub">' + esc(maxEntry.date.slice(5)) + '</div></div>'
          + '<div class="stat-card"><div class="stat-label">本月最低温</div><div class="stat-value" style="color:var(--cool)">' + fmtTemp(minEntry.minTemp) + '</div><div class="stat-sub">' + esc(minEntry.date.slice(5)) + '</div></div>'
          + '<div class="stat-card"><div class="stat-label">晴好 / 降水天数</div><div class="stat-value">' + clearCount + ' / ' + precipCount + '</div><div class="stat-sub">共记录 ' + days.length + ' 天</div></div>'
          + '<div class="stat-card"><div class="stat-label">月均 US AQI</div><div class="stat-value">' + (avgAqi === null ? '—' : avgAqi) + '</div><div class="stat-sub">' + (avgAqi === null ? '暂无空气质量记录' : '已统计 ' + aqiCount + ' 天') + '</div></div>'
          + '</section>';
      }

      function renderTrendChart(days) {
        const w = 860;
        const h = 190;
        const padL = 42;
        const padR = 24;
        const padT = 22;
        const padB = 30;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;

        const allTemps = days.flatMap(d => [d.maxTemp, d.minTemp]);
        let tMax = Math.max(...allTemps);
        let tMin = Math.min(...allTemps);
        if (tMax === tMin) { tMax += 3; tMin -= 3; }
        const span = tMax - tMin;
        const yOf = (t) => padT + ((tMax - t) / span) * plotH;
        const xOf = (i) => days.length === 1 ? padL + plotW / 2 : padL + (i / (days.length - 1)) * plotW;

        const gridLines = [tMax, (tMax + tMin) / 2, tMin].map(val => {
          const y = yOf(val);
          return '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="#e2e8f0" stroke-dasharray="3 4"/>'
            + '<text x="' + (padL - 8) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + fmtTemp(val) + '</text>';
        }).join('');

        const hiPoints = days.map((d, i) => [xOf(i), yOf(d.maxTemp)]);
        const loPoints = days.map((d, i) => [xOf(i), yOf(d.minTemp)]);
        const toPath = (pts) => pts.map((p, i) => (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
        const bandPath = hiPoints.length > 1
          ? toPath(hiPoints) + ' ' + loPoints.slice().reverse().map(p => 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + ' Z'
          : '';

        const step = days.length > 14 ? Math.ceil(days.length / 10) : 1;
        const nodes = days.map((d, i) => {
          const x = hiPoints[i][0];
          const yHi = hiPoints[i][1];
          const yLo = loPoints[i][1];
          const isSel = d.date === state.selectedDate;
          const label = (i % step === 0 || i === days.length - 1 || isSel)
            ? '<text x="' + x.toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="11" fill="' + (isSel ? '#2563eb' : '#94a3b8') + '" font-weight="' + (isSel ? '700' : '400') + '">' + Number(d.date.slice(8)) + '日</text>'
            : '';
          const guide = isSel
            ? '<line x1="' + x.toFixed(1) + '" y1="' + padT + '" x2="' + x.toFixed(1) + '" y2="' + (h - padB) + '" stroke="#2563eb" stroke-opacity="0.35" stroke-width="1.5"/>'
            : '';
          return '<g class="chart-day" data-date="' + esc(d.date) + '" style="cursor:pointer">'
            + guide
            + '<circle cx="' + x.toFixed(1) + '" cy="' + yHi.toFixed(1) + '" r="' + (isSel ? 5.5 : 3.5) + '" fill="#f97316" stroke="#fff" stroke-width="1.5"><title>' + esc(d.date) + ' 最高 ' + fmtTemp(d.maxTemp) + '</title></circle>'
            + '<circle cx="' + x.toFixed(1) + '" cy="' + yLo.toFixed(1) + '" r="' + (isSel ? 5.5 : 3.5) + '" fill="#0ea5e9" stroke="#fff" stroke-width="1.5"><title>' + esc(d.date) + ' 最低 ' + fmtTemp(d.minTemp) + '</title></circle>'
            + label
            + '</g>';
        }).join('');

        return '<section class="panel trend-panel">'
          + '<div class="panel-head"><h2 class="panel-title">月度气温走势</h2><div class="legend"><span><i class="dot" style="background:var(--warm)"></i>最高温</span><span><i class="dot" style="background:var(--cool)"></i>最低温</span></div></div>'
          + '<div class="chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="月度气温走势图">'
          + gridLines
          + (bandPath ? '<path d="' + bandPath + '" fill="url(#tempBand)" opacity="0.22"/>' : '')
          + '<defs><linearGradient id="tempBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f97316"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient></defs>'
          + (hiPoints.length > 1 ? '<path d="' + toPath(hiPoints) + '" fill="none" stroke="#f97316" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' : '')
          + (loPoints.length > 1 ? '<path d="' + toPath(loPoints) + '" fill="none" stroke="#0ea5e9" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' : '')
          + nodes
          + '</svg></div>'
          + '</section>';
      }

      function renderCalendar(ym, days) {
        const [yearStr, monthStr] = ym.split('-');
        const year = Number(yearStr);
        const month = Number(monthStr);
        const firstDay = new Date(Date.UTC(year, month - 1, 1));
        const totalDaysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const startOffset = (firstDay.getUTCDay() + 6) % 7; // Mon = 0
        const byDate = new Map(days.map(d => [d.date, d]));

        let cells = '';
        for (let i = 0; i < startOffset; i++) {
          cells += '<div class="day-cell empty" aria-hidden="true"></div>';
        }
        for (let d = 1; d <= totalDaysInMonth; d++) {
          const dateStr = ym + '-' + String(d).padStart(2, '0');
          const entry = byDate.get(dateStr);
          if (!entry) {
            cells += '<div class="day-cell muted"><div class="day-top"><span>' + d + '</span></div><div style="font-size:11px;color:var(--text-muted)">—</div></div>';
            continue;
          }
          const info = weatherInfo(entry.weatherCode);
          const sel = dateStr === state.selectedDate ? ' selected' : '';
          const dot = entry.airQuality
            ? '<span class="aqi-dot" style="background:' + aqiColor(entry.airQuality.value) + '" title="US AQI ' + entry.airQuality.value + '"></span>'
            : '';
          cells += '<button type="button" class="day-cell recorded' + sel + '" data-date="' + esc(dateStr) + '">'
            + '<div class="day-top"><span>' + d + '</span>' + dot + '</div>'
            + '<div class="day-icon">' + info.svg + '</div>'
            + '<div class="day-temps"><span class="hi">' + fmtTemp(entry.maxTemp) + '</span><span class="lo">' + fmtTemp(entry.minTemp) + '</span></div>'
            + '</button>';
        }

        return '<section class="panel">'
          + '<div class="panel-head"><h2 class="panel-title">月度天气日历</h2><span class="month-count">点击日期查看当日推送详情</span></div>'
          + '<div class="weekdays"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>'
          + '<div class="calendar-grid">' + cells + '</div>'
          + '</section>';
      }

      function renderDetail(city, entry) {
        if (!entry) {
          return '<aside class="panel empty-state"><h2>未选择日期</h2><p>点击左侧日历中有记录的日期查看详情。</p></aside>';
        }
        const info = weatherInfo(entry.weatherCode);
        const curInfo = weatherInfo(entry.currentWeatherCode);
        const aqiText = entry.airQuality
          ? entry.airQuality.value + ' · ' + entry.airQuality.label + (entry.airQuality.pm25 != null ? ' (PM2.5 ' + Math.round(entry.airQuality.pm25) + ')' : '')
          : '暂无数据';
        const rainText = entry.precipitationProbability != null
          ? entry.precipitationProbability + '%' + (entry.precipitationSum != null && entry.precipitationSum > 0 ? ' · ' + entry.precipitationSum.toFixed(1) + 'mm' : '')
          : '暂无数据';
        const sunText = entry.sunrise && entry.sunset ? entry.sunrise + ' / ' + entry.sunset : '暂无数据';

        const remindersHtml = entry.reminders && entry.reminders.length
          ? '<div class="reminders"><strong>当日提醒</strong><ul>' + entry.reminders.map(r => '<li>' + esc(r) + '</li>').join('') + '</ul></div>'
          : '';

        const lifeHtml = entry.lifeIndexes && entry.lifeIndexes.length
          ? '<div class="life-grid">' + entry.lifeIndexes.map(item =>
              '<div class="life-item">'
                + '<div class="life-head">' + (archive.icons[item.icon] || '') + '<span>' + esc(item.label) + '</span></div>'
                + '<div class="life-val">' + esc(item.value) + '</div>'
                + '<div class="life-adv">' + esc(item.advice) + '</div>'
              + '</div>'
            ).join('') + '</div>'
          : '';

        return '<aside class="panel detail-card">'
          + '<div class="detail-hero theme-' + esc(info.theme) + '">'
            + '<div class="detail-date-row"><span>' + esc(city.name) + ' · ' + esc(entry.date) + ' ' + weekdayLabel(entry.date) + '</span><span>晨间记录 ' + fmtTemp(entry.currentTemp) + '</span></div>'
            + '<div class="detail-main">'
              + '<div><div class="detail-temp-range">' + fmtTemp(entry.maxTemp) + ' / ' + fmtTemp(entry.minTemp) + '</div>'
              + '<div class="detail-cond">' + esc(info.label) + (curInfo.label !== info.label ? ' · 推送时' + esc(curInfo.label) : '') + (entry.apparentTemp != null ? ' · 体感 ' + fmtTemp(entry.apparentTemp) : '') + '</div></div>'
              + '<div class="detail-icon">' + info.svg + '</div>'
            + '</div>'
          + '</div>'
          + '<div class="detail-body">'
            + '<div class="metrics-grid">'
              + '<div class="metric-box"><div class="k">空气质量</div><div class="v">' + esc(aqiText) + '</div></div>'
              + '<div class="metric-box"><div class="k">降水概率</div><div class="v">' + esc(rainText) + '</div></div>'
              + '<div class="metric-box"><div class="k">相对湿度 / 风力</div><div class="v">' + (entry.humidity != null ? Math.round(entry.humidity) + '%' : '—') + ' · ' + esc(entry.wind || '—') + '</div></div>'
              + '<div class="metric-box"><div class="k">日出 / 日落</div><div class="v">' + esc(sunText) + '</div></div>'
            + '</div>'
            + remindersHtml
            + lifeHtml
          + '</div>'
          + '</aside>';
      }

      function renderApp() {
        renderTabs();
        const city = getCity(state.cityId);
        if (!city) {
          appEl.innerHTML = '<section class="panel empty-state"><h2>暂无城市配置</h2><p>请在 <code>config.json</code> 中配置城市后重新构建。</p></section>';
          return;
        }
        if (!city.months.length) {
          appEl.innerHTML = '<section class="panel empty-state">'
            + '<h2>' + esc(city.name) + ' 尚无历史归档记录</h2>'
            + '<p>等待下一次每日定时推送自动归档，或在本地运行 <code>npm run preview -- --archive</code> 生成首条记录。</p>'
            + '</section>';
          return;
        }

        const monthIdx = city.months.indexOf(state.month);
        const monthData = (archive.monthsByCity[city.id] || {})[state.month];
        const days = monthData ? monthData.days : [];
        const selected = days.find(d => d.date === state.selectedDate) || days[days.length - 1] || null;
        if (selected) state.selectedDate = selected.date;

        const hasPrev = monthIdx < city.months.length - 1;
        const hasNext = monthIdx > 0;

        appEl.innerHTML = '<div class="month-bar">'
          + '<div class="month-nav">'
            + '<button type="button" class="month-btn" data-nav="prev"' + (hasPrev ? '' : ' disabled') + ' aria-label="上个月">‹</button>'
            + '<span class="month-title">' + esc(fmtMonth(state.month)) + '</span>'
            + '<button type="button" class="month-btn" data-nav="next"' + (hasNext ? '' : ' disabled') + ' aria-label="下个月">›</button>'
          + '</div>'
          + '<div class="month-count">' + esc(city.name) + ' · 本月已归档 ' + days.length + ' 天</div>'
          + '</div>'
          + (days.length ? renderStats(days) : '')
          + (days.length ? renderTrendChart(days) : '')
          + '<div class="main-grid">'
            + renderCalendar(state.month, days)
            + renderDetail(city, selected)
          + '</div>';
      }

      cityTabsEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-city]');
        if (!btn) return;
        syncCitySelection(btn.getAttribute('data-city'));
        renderApp();
      });

      appEl.addEventListener('click', (e) => {
        const navBtn = e.target.closest('[data-nav]');
        if (navBtn) {
          const city = getCity(state.cityId);
          if (!city) return;
          const idx = city.months.indexOf(state.month);
          const nextIdx = navBtn.getAttribute('data-nav') === 'prev' ? idx + 1 : idx - 1;
          if (nextIdx >= 0 && nextIdx < city.months.length) {
            state.month = city.months[nextIdx];
            const monthData = (archive.monthsByCity[city.id] || {})[state.month];
            state.selectedDate = monthData && monthData.days.length ? monthData.days[monthData.days.length - 1].date : '';
            renderApp();
          }
          return;
        }

        const dateEl = e.target.closest('[data-date]');
        if (dateEl) {
          state.selectedDate = dateEl.getAttribute('data-date');
          renderApp();
        }
      });

      const hashCity = location.hash ? location.hash.slice(1) : '';
      syncCitySelection(hashCity);
      renderApp();
    })();
  </script>
</body>
</html>
`;
}
