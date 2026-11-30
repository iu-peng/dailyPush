import { weatherCode } from '../../utils/weather-code.js';
import type { LifeIndex } from '../../types/weather.js';

const sun = '<circle cx="32" cy="32" r="15" fill="#ffca66"/><circle cx="29" cy="29" r="11" fill="#ffe498"/><path d="M32 6v5m0 42v5M6 32h5m42 0h5M14 14l4 4m28 28 4 4m0-36-4 4M18 46l-4 4" stroke="#ffca66" stroke-width="3.5" stroke-linecap="round"/>';
const moon = '<path d="M39 10a21 21 0 1 0 15 31A20 20 0 0 1 39 10Z" fill="#dceaff"/><path d="M48 11v10m-5-5h10m4 7v6m-3-3h6" fill="none" stroke="#ffcf78" stroke-width="2" stroke-linecap="round"/>';
const cloud = '<path d="M16 47a10 10 0 0 1-1-20 14 14 0 0 1 27-3 12 12 0 1 1 6 23Z" fill="#aac8e6"/><path d="M16 43a8 8 0 0 1 1-16 13 13 0 0 1 25-3 10 10 0 1 1 6 19Z" fill="#e8f4ff"/>';
const rain = '<path d="m21 46-4 8m16-8-4 8m16-8-4 8" stroke="#72bffd" stroke-width="3.2" stroke-linecap="round"/>';
const snow = '<path d="M19 47v10m-4-7 8 4m-8 0 8-4m11-3v10m-4-7 8 4m-8 0 8-4m11-3v10m-4-7 8 4m-8 0 8-4" stroke="#6aa8e1" stroke-width="1.9" stroke-linecap="round"/>';
const backgroundCloud = '<g transform="translate(12 -6) scale(.79)" opacity=".7">' + cloud + '</g>';
const precipitationCloud = '<g transform="translate(0 -5)">' + cloud + '</g>';

export function weatherIcon(code: number, isDay = true): string {
  const [kind] = weatherCode(code);
  const sky = isDay ? sun : moon;
  const art = {
    sunny: sky,
    partly: '<g transform="translate(14 -4) scale(.76)">' + sky + '</g><g transform="translate(-2 10) scale(.93)">' + cloud + '</g>',
    cloudy: backgroundCloud + '<g transform="translate(-3 6) scale(.94)">' + cloud + '</g>',
    overcast: '<g opacity=".67">' + backgroundCloud + '</g><g transform="translate(-3 6) scale(.94)" opacity=".88">' + cloud + '</g>',
    fog: precipitationCloud + '<path d="M13 44h36m-29 6h35m-40 6h32" stroke="#94b6d2" stroke-width="2.5" stroke-linecap="round"/>',
    drizzle: precipitationCloud + '<path d="m22 47-2 4m13-4-2 4m13-4-2 4" stroke="#72bffd" stroke-width="2.6" stroke-linecap="round"/>',
    rain: precipitationCloud + rain + (code === 63 ? '<path d="m50 48-4 8" stroke="#72bffd" stroke-width="2.4" stroke-linecap="round"/>' : ''),
    'heavy-rain': precipitationCloud + rain + '<path d="m14 46-4 8m41-8-4 8" stroke="#72bffd" stroke-width="3" stroke-linecap="round"/>',
    freezing: precipitationCloud + '<path d="m22 46-4 8m28-8-4 8" stroke="#72bffd" stroke-width="3" stroke-linecap="round"/><path d="M32 47v10m-4-7 8 4m-8 0 8-4" stroke="#87b9ee" stroke-width="2" stroke-linecap="round"/>',
    snow: precipitationCloud + (code === 71 || code === 77 ? '<path d="M23 47v10m-4-7 8 4m-8 0 8-4m18-3v10m-4-7 8 4m-8 0 8-4" stroke="#6aa8e1" stroke-width="1.9" stroke-linecap="round"/>' : snow) + ([75, 86].includes(code) ? '<circle cx="34" cy="61" r="1.5" fill="#6aa8e1"/>' : ''),
    showers: '<g transform="translate(24 1) scale(.5)">' + sky + '</g>' + precipitationCloud + rain,
    thunder: precipitationCloud + '<path d="m33 38-12 13h10l-4 11 16-16H33l4-8Z" fill="#ffc969"/>',
    unknown: cloud + '<path d="M28 29a4 4 0 1 1 7 3c-2 2-3 2-3 5" stroke="#466786" fill="none" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="41" r="1.3" fill="#466786"/>',
  }[kind];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${art}</svg>`;
}

const pictograms = {
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="3"/><path d="M8 4v4m8-4v4M4 10h16m-12 5h2m4 0h2"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  rain: '<path d="M4 13a8 8 0 0 1 16 0Zm8-9v1m0 8v5a2 2 0 0 0 4 0"/>',
  coat: '<path d="m8 5-5 3 2 5 3-1v7h8v-7l3 1 2-5-5-3c-1 4-7 4-8 0Z"/>',
  uv: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4"/>',
  air: '<path d="M5 19C5 10 8 6 19 5c0 8-2 13-9 13H7m-2 2 8-8"/>',
  wind: '<path d="M3 8h11a2 2 0 1 0-2-2M3 12h15a2 2 0 1 1-2 2M3 16h7a2 2 0 1 1-2 2"/>',
  sunrise: '<path d="M3 17h18m-15 0a6 6 0 0 1 12 0m-6-8V4m-2 2 2-2 2 2"/>',
  sunset: '<path d="M3 17h18m-15 0a6 6 0 0 1 12 0m-6-8V4m-2 3 2 2 2-2"/>',
  feels: '<path d="M10 14V6a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0Zm2-4v6"/>',
  alert: '<path d="M10.3 5.3 4 17a1.5 1.5 0 0 0 1.3 2.2h13.4A1.5 1.5 0 0 0 20 17L13.7 5.3a2 2 0 0 0-3.4 0ZM12 9v4m0 3h.01"/>',
} satisfies Record<LifeIndex['icon'] | 'clock' | 'calendar' | 'pin' | 'alert', string>;

export function icon(name: keyof typeof pictograms): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pictograms[name]}</svg>`;
}
