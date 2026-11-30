import { describe, expect, it } from 'vitest';
import { normalizeAirQuality, normalizeForecast } from '../src/sources/open-meteo.js';
import type { City } from '../src/types/weather.js';
import { addDays, forecastHours, isDate, localDate } from '../src/utils/date.js';
import { clothingAdvice, lifeIndexes, weatherReminders, windDirection, windForce } from '../src/utils/weather-rules.js';

const city: City = { id: 'sample', name: '运城', latitude: 35.02, longitude: 111, timezone: 'Asia/Shanghai' };
const now = new Date('2026-12-31T23:31:00Z');
const today = '2027-01-01';
const tomorrow = '2027-01-02';

function fixture() {
  return {
    timezone: city.timezone,
    current: {
      time: today + 'T07:30', temperature_2m: 5, relative_humidity_2m: 56, is_day: 1,
      apparent_temperature: 4, weather_code: 1, wind_speed_10m: 9, wind_direction_10m: 45,
    },
    hourly: {
      time: [...forecastHours].reverse().map(hour => `${today}T${hour}:00`),
      temperature_2m: [-3, -2, 0, 3, 6, 4, 2, 1],
      precipitation_probability: [100, 80, null, 0, 10, 20, 40, 50],
    },
    daily: {
      time: [tomorrow, today],
      temperature_2m_max: [9, 15], temperature_2m_min: [-1, 2],
      precipitation_probability_max: [20, 85], sunrise: [null, `${today}T07:24`],
      sunset: [null, `${today}T17:30`], uv_index_max: [null, 6], wind_speed_10m_max: [null, 54],
    },
  };
}

describe('Open-Meteo', () => {
  it('uses the configured local calendar and handles rollovers', () => {
    expect(localDate(now, city.timezone)).toBe(today);
    expect(localDate(now, 'UTC')).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(isDate('2026-02-30')).toBe(false);
  });

  it('aligns each value to its date and hour even if input is out of order', () => {
    const report = normalizeForecast(fixture(), city, 2, now);
    expect(report.current).toMatchObject({ temperature: 5, wind: '东北风 2 级', apparentTemperature: 4 });
    expect(report.dataUpdatedAt).toBe(today + 'T07:30');
    expect(report.hourly[0]).toMatchObject({ time: today + 'T08:00', temperature: 1, precipitationProbability: 50, isDay: true });
    expect(report.hourly[7]).toMatchObject({ time: today + 'T22:00', temperature: -3, isDay: false });
    expect(report.daily.map(day => [day.date, day.maxTemperature, day.minTemperature])).toEqual([[today, 15, 2], [tomorrow, 9, -1]]);
  });

  it('degrades optional fields and rejects missing, stale, and invalid core data', () => {
    const raw = fixture();
    Object.assign(raw.current, { wind_speed_10m: NaN, relative_humidity_2m: 111, weather_code: null });
    const report = normalizeForecast(raw, city, 2, now);
    expect(report.current).toMatchObject({ humidity: null, weatherCode: -1, wind: null });
    expect(report.daily[1].uvIndex).toBeNull();
    expect(report.hourly[5].precipitationProbability).toBeNull();
    expect(() => normalizeForecast(raw, city, 7, now)).toThrow('每日天气缺少');
    expect(() => normalizeForecast(raw, city, 2, new Date('2026-12-29'))).toThrow('当地日期');
    expect(() => normalizeForecast({ ...raw, current: null }, city, 2, now)).toThrow('缺少 current');
    Object.assign(raw.hourly, { temperature_2m: [] });
    expect(() => normalizeForecast(raw, city, 2, now)).toThrow('温度缺失');
  });

  it('labels the US AQI model and rejects unavailable or stale air quality', () => {
    const current = { time: today + 'T07:00', pm2_5: 17, pm10: 26, us_aqi: 73, european_aqi: 37 };
    expect(normalizeAirQuality({ current }, today + 'T07:30')).toEqual({
      label: '中等', standard: 'US AQI', value: 73, pm25: 17, pm10: 26, europeanAqi: 37,
    });
    expect(() => normalizeAirQuality({ current: { ...current, us_aqi: null } }, today + 'T07:30')).toThrow('US AQI');
    expect(() => normalizeAirQuality({ current }, tomorrow + 'T07:30')).toThrow('时间');
  });
});

describe('life advice', () => {
  it('maps compass directions and Beaufort boundaries', () => {
    expect([0, 45, 89, 247, 359].map(windDirection)).toEqual(['北风', '东北风', '东风', '西南风', '北风']);
    expect([0, 1, 5.4, 6, 9, 12, 39, 118].map(windForce)).toEqual([0, 1, 1, 2, 2, 3, 6, 12]);
  });

  it('uses feels-like temperatures and adapts for low temperatures, wind, and large swings', () => {
    const { daily } = normalizeForecast(fixture(), city, 2, now);
    expect(clothingAdvice(4, daily[0], 9)).toEqual(['厚外套', '分层穿搭便于增减']);
    expect(clothingAdvice(-2, daily[1], 5)).toEqual(['羽绒服', '早晚加一层保暖']);
    expect(clothingAdvice(20, { ...daily[0], maxTemperature: 23, minTemperature: 16 }, 32)).toEqual(['长袖或薄外套', '外层可加防风衣']);
  });

  it('prioritizes severe rain, wind, and dated cooling and caps reminders', () => {
    const report = normalizeForecast(fixture(), city, 2, now);
    expect(weatherReminders(report)).toEqual([
      '今天降水概率很高，出门带伞。', '今天风力较大，注意户外安全。', '1/2最高温下降约 6°，注意保暖。',
    ]);
    expect(lifeIndexes(report)[3]).toMatchObject({ value: '暂无数据' });
  });

  it('includes a day–night temperature swing when it is the principal change', () => {
    const { current, daily } = normalizeForecast(fixture(), city, 2, now);
    const day = { ...daily[0], maxWindSpeed: 9, precipitationProbability: 0, uvIndex: 0 };
    expect(weatherReminders({ current, daily: [day] })).toEqual(['今天早晚温差大，适时增减衣物。']);
    expect(weatherReminders({ current, daily: [{ ...day, precipitationProbability: 50 }] })[0]).toContain('可能下雨');
  });
});
