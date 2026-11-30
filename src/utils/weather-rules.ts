import type { DailyWeather, LifeIndex, WeatherReport } from '../types/weather.js';

const directions = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
const beaufortStartsKmh = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];

export function windDirection(degrees: number): string {
  return directions[Math.round((((degrees % 360) + 360) % 360) / 45) % 8] + '风';
}

export function windForce(kmh: number): number {
  // Beaufort thresholds in whole km/h, using the nearest integer.
  return beaufortStartsKmh.filter(min => Math.round(kmh) >= min).length;
}

export function clothingAdvice(feelsLike: number, day: DailyWeather, wind: number | null): [string, string] {
  const clothing = [
    [0, '羽绒服'], [8, '厚外套'], [15, '外套或针织'], [22, '长袖或薄外套'], [28, '短袖'], [Infinity, '透气衣物'],
  ] as const;
  const [ , item] = clothing.find(([limit]) => feelsLike < limit)!;
  const advice = day.minTemperature <= 0 ? '早晚加一层保暖' :
    day.maxTemperature - day.minTemperature >= 12 ? '分层穿搭便于增减' :
    wind !== null && windForce(wind) >= 5 ? '外层可加防风衣' : '按体感增减衣物';
  return [item, advice];
}

export function aqiLabel(aqi: number): string {
  if (aqi <= 50) return '良好';
  if (aqi <= 100) return '中等';
  if (aqi <= 150) return '敏感偏高';
  if (aqi <= 200) return '不健康';
  if (aqi <= 300) return '很不健康';
  return '危险';
}

function dateTag(date: string): string {
  const [ , month, day] = date.split('-');
  return `${Number(month)}/${Number(day)}`;
}

type ReportData = Pick<WeatherReport, 'current' | 'daily' | 'airQuality'>;

export function lifeIndexes({ current, daily, airQuality }: ReportData): LifeIndex[] {
  const today = daily[0];
  const rain = today.precipitationProbability;
  const uv = today.uvIndex;
  const [coat, coatAdvice] = clothingAdvice(current.apparentTemperature ?? current.temperature, today, current.windSpeed);
  const time = (value: string | null) => value?.slice(-5) ?? '暂无数据';
  return [
    { icon: 'rain', label: '降水概率', value: rain === null ? '暂无数据' : `${rain}%`, advice: rain === null ? '留意后续预报' : rain >= 50 ? '出门携带雨伞' : '降水概率较低' },
    { icon: 'coat', label: '穿衣建议', value: coat, advice: coatAdvice },
    { icon: 'uv', label: '紫外线', value: uv === null ? '暂无数据' : `${Number(uv.toFixed(1))} · ${uv >= 6 ? '较强' : uv >= 3 ? '中等' : '较弱'}`, advice: uv === null ? '留意后续预报' : uv >= 6 ? '户外注意防晒' : '日常防护即可' },
    { icon: 'air', label: '空气质量', value: airQuality ? `${airQuality.label} · ${airQuality.value}` : '暂无数据', advice: airQuality ? 'US AQI · 模型估算' : '空气指数暂缺' },
    { icon: 'wind', label: '当前风力', value: current.wind ?? '暂无数据', advice: current.windSpeed === null ? '风速暂缺' : `风速 ${current.windSpeed} km/h` },
    { icon: 'feels', label: '当前体感', value: current.apparentTemperature === null ? '暂无数据' : `${Math.round(current.apparentTemperature)}°`, advice: '按体感增减衣物' },
    { icon: 'sunrise', label: '日出', value: time(today.sunrise), advice: '当地时间' },
    { icon: 'sunset', label: '日落', value: time(today.sunset), advice: '当地时间' },
  ];
}

export function weatherReminders({ current, daily }: ReportData): string[] {
  const [today] = daily;
  const reminders: { priority: number; text: string }[] = [];
  const add = (priority: number, text: string) => reminders.push({ priority, text });
  const rain = today.precipitationProbability ?? -1;
  if (rain >= 80) add(95, '今天降水概率很高，出门带伞。');
  else if (rain >= 50) add(70, '今天可能下雨，出门带伞。');
  if (today.maxTemperature >= 35) add(100, '今天有高温，外出注意防暑。');
  if (today.maxTemperature - today.minTemperature >= 12) add(65, '今天早晚温差大，适时增减衣物。');
  if ((today.uvIndex ?? 0) >= 6) add(60, '今天紫外线较强，户外注意防晒。');
  const wind = today.maxWindSpeed ?? current.windSpeed;
  if (wind !== null && windForce(wind) >= 6) add(90, '今天风力较大，注意户外安全。');

  const cold = daily.slice(0, 2).find(day => day.minTemperature <= 0);
  if (cold) add(85, `${cold === today ? '今天' : dateTag(cold.date)}最低 ${Math.round(cold.minTemperature)}°，注意防寒。`);
  const nextRain = daily.slice(1).find(day => (day.precipitationProbability ?? 0) >= 50);
  if (nextRain && rain < 50) add((nextRain.precipitationProbability ?? 0) >= 80 ? 79 : 66,
    `${dateTag(nextRain.date)}降水概率较高，出门带伞。`);

  const cooling = daily.slice(1).map((day, i) => ({ day, drop: daily[i].maxTemperature - day.maxTemperature }))
    .filter(({ drop }) => drop >= 5).sort((a, b) => b.drop - a.drop)[0];
  if (cooling) add(86, `${dateTag(cooling.day.date)}最高温下降约 ${Math.round(cooling.drop)}°，注意保暖。`);

  return reminders.length ? reminders.sort((a, b) => b.priority - a.priority).slice(0, 3).map(item => item.text) :
    ['出门前可再看一眼当天的逐时预报。'];
}
