import { readFile } from 'node:fs/promises';
import { loadWeatherConfig } from './config/index.js';
import { forecastHours } from './utils/date.js';
import type { AirQuality, CurrentWeather, WeatherReport } from './types/weather.js';

export const themes = ['sunny', 'rainy', 'snowy', 'extreme'] as const;
export type MockTheme = typeof themes[number];

interface Fixture {
  name?: string;
  current: CurrentWeather;
  hours: number[];
  hourCodes: number[];
  hourRain?: (number | null)[];
  days: [number, number, number, number | null][];
  uv: number | null;
  aqi?: Omit<AirQuality, 'standard'>;
  coat: [string, string];
  reminders: string[];
}

export async function mockReport(theme: MockTheme): Promise<WeatherReport> {
  const fixture: Fixture = JSON.parse(await readFile(new URL(`../fixtures/${theme}.json`, import.meta.url), 'utf8'));
  const { cities: [city] } = await loadWeatherConfig();
  const airQuality = fixture.aqi && { standard: 'US AQI' as const, ...fixture.aqi };
  const rain = fixture.days[0][3];
  const { current, uv, coat } = fixture;
  return {
    city: { ...city, name: fixture.name ?? city.name },
    dataUpdatedAt: '2026-11-30T07:30',
    isMock: true,
    current,
    airQuality,
    hourly: fixture.hours.map((temperature, index) => ({
      time: `2026-11-30T${forecastHours[index]}:00`,
      temperature,
      weatherCode: fixture.hourCodes[index],
      isDay: forecastHours[index] < '18',
      precipitationProbability: fixture.hourRain?.[index] ?? (fixture.hourRain ? null : 0),
    })),
    daily: fixture.days.map(([maxTemperature, minTemperature, weatherCode, precipitationProbability], index) => ({
      date: new Date(Date.UTC(2026, 10, 30 + index)).toISOString().slice(0, 10),
      maxTemperature, minTemperature, weatherCode, precipitationProbability,
      uvIndex: index === 0 ? uv : null,
      sunrise: index === 0 ? '07:25' : null,
      sunset: index === 0 ? '17:25' : null,
    })),
    lifeIndexes: [
      { icon: 'rain', label: '降水概率', value: rain === null ? '暂无数据' : `${rain}%`, advice: rain === null ? '留意后续预报' : rain >= 50 ? '出门携带雨伞' : '适合户外出行' },
      { icon: 'coat', label: '穿衣建议', value: coat[0], advice: coat[1] },
      { icon: 'uv', label: '紫外线', value: uv === null ? '暂无数据' : `${uv} · 较弱`, advice: uv === null ? '留意后续预报' : '日常防护即可' },
      { icon: 'air', label: '空气质量', value: airQuality ? `${airQuality.label} · ${airQuality.value}` : '暂无数据', advice: airQuality ? 'US AQI · 模型估算' : '空气指数暂缺' },
      { icon: 'wind', label: '当前风力', value: current.wind ?? '暂无数据', advice: current.windSpeed === null ? '风速暂缺' : `风速 ${current.windSpeed} km/h` },
      { icon: 'feels', label: '当前体感', value: current.apparentTemperature === null ? '暂无数据' : `${current.apparentTemperature}°`, advice: '按体感增减衣物' },
      { icon: 'sunrise', label: '日出', value: '07:25', advice: '当地时间' },
      { icon: 'sunset', label: '日落', value: '17:25', advice: '当地时间' },
    ],
    reminders: fixture.reminders,
  };
}
