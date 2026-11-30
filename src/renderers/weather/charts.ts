import type { DailyWeather, HourlyWeather, Layout } from '../../types/weather.js';
import { weatherIcon } from './icons.js';
import { weatherCode } from '../../utils/weather-code.js';

const chartWidths: Record<Layout, number> = { compact: 480, standard: 480, detailed: 480, iphone14: 342 };

export function temperatureScale(values: number[], top: number, bottom: number): (value: number) => number {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return () => (top + bottom) / 2;
  return value => top + (max - value) / (max - min) * (bottom - top);
}

export function temperature(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : `${Math.round(value)}°`.replace('-', '−');
}

type Point = { x: number; y: number };

function points(values: number[], scale: (value: number) => number, width: number): Point[] {
  const column = width / values.length;
  return values.map((value, index) => ({ x: (index + .5) * column, y: scale(value) }));
}

// Horizontal tangents keep each segment within the temperatures of its two endpoints.
function curve(nodes: Point[]): string {
  return nodes.map((point, index) => {
    if (index === 0) return `M${point.x} ${point.y}`;
    const previous = nodes[index - 1];
    const step = (point.x - previous.x) * .42;
    return `C${previous.x + step} ${previous.y} ${point.x - step} ${point.y} ${point.x} ${point.y}`;
  }).join(' ');
}

function markers(values: number[], nodes: Point[], offset: number): string {
  return nodes.map(({ x, y }, index) =>
    `<circle cx="${x}" cy="${y}" r="3.4"/><text x="${x}" y="${y + offset}">${temperature(values[index])}</text>`
  ).join('');
}

function grid(width: number, height: number): string {
  return [.29, .55, .81].map(fraction =>
    `<path class="gridline" d="M0 ${height * fraction}h${width}"/>`).join('');
}

function chart(width: number, height: number, label: string, body: string): string {
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}">${grid(width, height)}${body}</svg>`;
}

export function hourlyChart(hourly: HourlyWeather[], layout: Layout): string {
  const series = layout === 'compact' ? hourly.filter((_, i) => [0, 2, 3, 4, 6].includes(i)) : hourly.slice(0, layout === 'detailed' ? 8 : 7);
  const samples = series.map(hour => hour.temperature);
  const width = chartWidths[layout];
  const height = { compact: 42, standard: 56, detailed: 73, iphone14: 68 }[layout];
  const nodes = points(samples, temperatureScale(samples, 20, height - 8), width);
  if (layout === 'compact') {
    const first = Number(series[0].time.slice(11, 13));
    const last = Number(series.at(-1)!.time.slice(11, 13));
    nodes.forEach((node, index) => {
      const hour = Number(series[index].time.slice(11, 13));
      node.x = 40 + (hour - first) / (last - first) * (width - 80);
    });
  }
  const line = curve(nodes);
  const area = `${line} L${nodes.at(-1)!.x} ${height}H${nodes[0].x}Z`;
  return `${chart(width, height, '今日逐时温度预报', `
    <defs><linearGradient id="hour-fill" x2="0" y2="1"><stop stop-color="#c3e0ff" stop-opacity=".73"/><stop offset="100%" stop-color="#e8f4ff" stop-opacity=".38"/></linearGradient></defs>
    <path d="${area}" fill="url(#hour-fill)"/>
    <g class="low-line"><path d="${line}"/>${markers(samples, nodes, -8)}</g>`)}
    <div class="${layout === 'compact' ? 'hour-labels' : 'columns'}" style="--columns:${series.length}">${series.map((hour, index) => `
      <div class="hour" style="left:${nodes[index].x / width * 100}%"><span>${hour.time.slice(11, 16)}</span>
      ${layout === 'detailed' ? `${weatherIcon(hour.weatherCode, hour.isDay)}<small class="${(hour.precipitationProbability ?? 0) >= 50 ? 'wet' : ''}">${probability(hour.precipitationProbability)}</small>` : ''}
      </div>`).join('')}</div>`;
}

function probability(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

export function dateLabels(date: string): { day: string; date: string } {
  const parsed = new Date(`${date}T00:00:00Z`);
  return {
    day: new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' }).format(parsed),
    date: `${parsed.getUTCMonth() + 1}/${parsed.getUTCDate()}`,
  };
}

export function weeklyChart(daily: DailyWeather[], layout: Layout): string {
  const high = daily.map(day => day.maxTemperature);
  const low = daily.map(day => day.minTemperature);
  const width = chartWidths[layout];
  const height = { compact: 60, standard: 65, detailed: 87, iphone14: 90 }[layout];
  const scale = temperatureScale([...high, ...low], 22, height - 21);
  const highPoints = points(high, scale, width);
  const lowPoints = points(low, scale, width);
  const highPath = curve(highPoints);
  const lowPath = curve(lowPoints);
  const area = `${highPath} ${curve([...lowPoints].reverse()).replace(/^M/, 'L')} Z`;
  const columns = `style="--columns:${daily.length}"`;
  return `<div class="columns days" ${columns}>${daily.map((day, index) => {
    const labels = dateLabels(day.date);
    const [, condition] = weatherCode(day.weatherCode);
    return `<div class="day"><strong class="${index === 0 ? 'today' : ''}">${index === 0 ? '今天' : labels.day}</strong>
      <small>${labels.date}</small>${weatherIcon(day.weatherCode)}<span>${condition}</span></div>`;
  }).join('')}</div>
  ${chart(width, height, '未来天气高低温共用坐标轴', `
    <path d="${area}" fill="#edf4fc"/>
    <g class="high-line"><path d="${highPath}"/></g>
    <g class="low-line"><path d="${lowPath}"/></g>
    <g class="high-line">${markers(high, highPoints, -8)}</g>
    <g class="low-line">${markers(low, lowPoints, 18)}</g>`)}
  <div class="columns rain-row" ${columns}>${daily.map(day => `<span class="${(day.precipitationProbability ?? 0) >= 50 ? 'wet' : ''}">${probability(day.precipitationProbability)}</span>`).join('')}</div>
  <div class="legend"><span><i></i>最高温</span><span><i></i>最低温</span><span class="rain-key">${weatherIcon(51)}降水概率</span></div>`;
}
