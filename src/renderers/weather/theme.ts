import { weatherCode } from '../../utils/weather-code.js';

export function themeClass(code: number, isDay: boolean): string {
  if (!isDay) return 'night';
  const [kind] = weatherCode(code);
  if (['drizzle', 'rain', 'heavy-rain', 'freezing', 'showers'].includes(kind)) return 'rain';
  return kind;
}
