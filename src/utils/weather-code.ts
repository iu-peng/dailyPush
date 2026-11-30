export type WeatherKind = 'sunny' | 'partly' | 'cloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'heavy-rain' | 'freezing' | 'snow' | 'showers' | 'thunder' | 'unknown';
const codes: Record<number, [WeatherKind, string]> = {
  0: ['sunny', '晴'], 1: ['partly', '少云'], 2: ['cloudy', '多云'], 3: ['overcast', '阴'],
  45: ['fog', '雾'], 48: ['fog', '雾凇'],
  51: ['drizzle', '毛毛雨'], 53: ['drizzle', '毛毛雨'], 55: ['drizzle', '浓毛毛雨'],
  56: ['freezing', '冻毛毛雨'], 57: ['freezing', '冻毛毛雨'],
  61: ['rain', '小雨'], 63: ['rain', '中雨'], 65: ['heavy-rain', '大雨'],
  66: ['freezing', '小冻雨'], 67: ['freezing', '强冻雨'],
  71: ['snow', '小雪'], 73: ['snow', '中雪'], 75: ['snow', '大雪'], 77: ['snow', '雪粒'],
  80: ['showers', '阵雨'], 81: ['showers', '强阵雨'], 82: ['showers', '暴雨'],
  85: ['snow', '阵雪'], 86: ['snow', '强阵雪'],
  95: ['thunder', '雷阵雨'], 96: ['thunder', '雷雨冰雹'], 99: ['thunder', '强冰雹'],
};
export function weatherCode(code: number): [WeatherKind, string] {
  return codes[code] ?? ['unknown', '天气未知'];
}
