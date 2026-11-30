import type { AirQuality, City, CurrentWeather, DailyWeather, HourlyWeather } from '../types/weather.js';
import { addDays, forecastHours, isLocalTime, localDate } from '../utils/date.js';
import { fetchJson } from '../utils/request.js';
import { aqiLabel, windDirection, windForce } from '../utils/weather-rules.js';

const forecastEndpoint = 'https://api.open-meteo.com/v1/forecast';
const airEndpoint = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const currentFields = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,precipitation,wind_speed_10m,wind_direction_10m';
const hourlyFields = 'temperature_2m,apparent_temperature,weather_code,precipitation_probability,relative_humidity_2m,wind_speed_10m,is_day';
const dailyFields = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max,wind_speed_10m_max,wind_direction_10m_dominant';
const airFields = 'pm2_5,pm10,us_aqi,european_aqi';

type Fields = Record<string, unknown>;

function record(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {};
}

function group(value: unknown, key: string, label: string): Fields {
  const data = record(value);
  if (data.error === true) throw new Error(`${label}返回了 API 错误`);
  const result = record(data[key]);
  if (!Object.keys(result).length) throw new Error(`${label}缺少 ${key} 数据`);
  return result;
}

function number(value: unknown, min = -Infinity, max = Infinity): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function percent(value: unknown): number | null {
  const normalized = number(value, 0, 100);
  return normalized === null ? null : Math.round(normalized);
}

function at(group: Fields, key: string, index: number): unknown {
  const values = group[key];
  return Array.isArray(values) ? values[index] : undefined;
}

function indexByTime(value: unknown, label: string, skipEmpty = false): Map<string, number> {
  if (!Array.isArray(value)) throw new Error(`${label}缺少时间轴`);
  const slots = new Map<string, number>();
  for (const [index, time] of value.entries()) {
    if (skipEmpty && time === '') continue;
    if (typeof time !== 'string' || slots.has(time)) throw new Error(`${label}时间轴异常`);
    slots.set(time, index);
  }
  return slots;
}

function sunTime(value: unknown, date: string): string | null {
  return isLocalTime(value) && value.startsWith(date) ? value : null;
}

export function normalizeForecast(raw: unknown, city: City, days: number, now: Date) {
  const current = group(raw, 'current', '天气预报');
  const hourly = group(raw, 'hourly', '天气预报');
  const daily = group(raw, 'daily', '天气预报');
  const date = localDate(now, city.timezone);
  if (!isLocalTime(current.time) || current.time.slice(0, 10) !== date) throw new Error('当前天气时间与城市当地日期不匹配');
  const temperature = number(current.temperature_2m);
  if (temperature === null) throw new Error('当前温度缺失或无效');

  const dailySlots = indexByTime(daily.time, '每日天气');
  const normalizedDaily: DailyWeather[] = Array.from({ length: days }, (_, offset) => {
    const day = addDays(date, offset);
    const index = dailySlots.get(day);
    if (index === undefined) throw new Error(`每日天气缺少 ${day} 的预报`);
    const field = (key: string) => at(daily, key, index);
    const maxTemperature = number(field('temperature_2m_max'));
    const minTemperature = number(field('temperature_2m_min'));
    if (minTemperature === null || maxTemperature === null || minTemperature > maxTemperature) {
      throw new Error(`每日天气 ${day} 的高低温缺失或无效`);
    }
    return {
      date: day, maxTemperature, minTemperature,
      weatherCode: number(field('weather_code'), 0) ?? -1,
      precipitationProbability: percent(field('precipitation_probability_max')),
      precipitationSum: number(field('precipitation_sum'), 0),
      uvIndex: number(field('uv_index_max'), 0),
      sunrise: sunTime(field('sunrise'), day), sunset: sunTime(field('sunset'), day),
      maxApparentTemperature: number(field('apparent_temperature_max')),
      minApparentTemperature: number(field('apparent_temperature_min')),
      maxWindSpeed: number(field('wind_speed_10m_max'), 0),
      dominantWindDirection: number(field('wind_direction_10m_dominant'), 0, 360),
    };
  });

  function isDay(value: unknown, time: string): boolean {
    if (value === 0 || value === 1) return value === 1;
    const { sunrise, sunset } = normalizedDaily[0];
    return sunrise && sunset ? time >= sunrise && time < sunset : time.slice(11, 13) >= '06' && time.slice(11, 13) < '18';
  }

  const hours = Array.isArray(hourly.time) ? hourly.time : [];
  const hourlySlots = indexByTime(hours.map(time =>
    isLocalTime(time) && time.startsWith(date) ? time : ''), '逐时天气', true);
  const normalizedHourly: HourlyWeather[] = forecastHours.map(hour => {
    const time = `${date}T${hour}:00`;
    const index = hourlySlots.get(time);
    if (index === undefined) throw new Error(`逐时天气缺少 ${time} 的预报`);
    const field = (key: string) => at(hourly, key, index);
    const temperature = number(field('temperature_2m'));
    if (temperature === null) throw new Error(`逐时天气 ${time} 的温度缺失或无效`);
    return {
      time, temperature, weatherCode: number(field('weather_code'), 0) ?? -1,
      apparentTemperature: number(field('apparent_temperature')),
      humidity: percent(field('relative_humidity_2m')),
      windSpeed: number(field('wind_speed_10m'), 0),
      isDay: isDay(field('is_day'), time),
      precipitationProbability: percent(field('precipitation_probability')),
    };
  });

  const windSpeed = number(current.wind_speed_10m, 0);
  const degrees = number(current.wind_direction_10m, 0, 360);
  const force = windSpeed === null ? null : windForce(windSpeed);
  const normalizedCurrent: CurrentWeather = {
    temperature, apparentTemperature: number(current.apparent_temperature), humidity: percent(current.relative_humidity_2m),
    precipitation: number(current.precipitation, 0), weatherCode: number(current.weather_code, 0) ?? -1,
    isDay: isDay(current.is_day, current.time), windDirection: degrees, windSpeed,
    wind: force === null ? null : force === 0 ? '静风 0 级' : `${degrees === null ? '' : windDirection(degrees) + ' '}${force} 级`,
  };
  return { current: normalizedCurrent, hourly: normalizedHourly, daily: normalizedDaily, dataUpdatedAt: current.time };
}

export function normalizeAirQuality(raw: unknown, forecastTime: string): AirQuality {
  const current = group(raw, 'current', '空气质量');
  const aqi = number(current.us_aqi, 0);
  if (aqi === null || !isLocalTime(current.time)) throw new Error('空气质量缺少有效的 US AQI 或时间');
  const sampleTime = Date.parse(current.time + 'Z');
  const weatherTime = Date.parse(forecastTime + 'Z');
  if (!isLocalTime(forecastTime) || Math.abs(sampleTime - weatherTime) > 2 * 3600_000) throw new Error('空气质量样本时间与当前天气不匹配');
  const value = Math.round(aqi);
  return {
    standard: 'US AQI', label: aqiLabel(value), value,
    pm25: number(current.pm2_5, 0), pm10: number(current.pm10, 0), europeanAqi: number(current.european_aqi, 0),
  };
}

function apiUrl(endpoint: string, city: City, fields: Record<string, string>): URL {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    latitude: String(city.latitude), longitude: String(city.longitude), timezone: city.timezone, ...fields,
  }).toString();
  return url;
}

export async function fetchForecast(city: City, days: number) {
  const url = apiUrl(forecastEndpoint, city, {
    forecast_days: String(days), temperature_unit: 'celsius', wind_speed_unit: 'kmh',
    current: currentFields, hourly: hourlyFields, daily: dailyFields,
  });
  return normalizeForecast(await fetchJson(url, 'Open-Meteo 天气'), city, days, new Date());
}

export async function fetchAirQuality(city: City): Promise<unknown> {
  const url = apiUrl(airEndpoint, city, { current: airFields });
  return fetchJson(url, 'Open-Meteo 空气质量');
}
