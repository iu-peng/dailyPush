export type Layout = 'compact' | 'standard' | 'detailed' | 'iphone14';

export interface City {
  id: string;
  name: string;
  province?: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface CurrentWeather {
  temperature: number;
  apparentTemperature: number | null;
  humidity: number | null;
  weatherCode: number;
  isDay: boolean;
  wind: string | null;
  windDirection?: number | null;
  precipitation?: number | null;
  windSpeed: number | null;
}

export interface HourlyWeather {
  time: string;
  apparentTemperature?: number | null;
  humidity?: number | null;
  windSpeed?: number | null;
  temperature: number;
  weatherCode: number;
  isDay: boolean;
  precipitationProbability: number | null;
}

export interface DailyWeather {
  date: string;
  weatherCode: number;
  maxTemperature: number;
  minTemperature: number;
  precipitationProbability: number | null;
  uvIndex: number | null;
  sunrise: string | null;
  sunset: string | null;
  maxApparentTemperature?: number | null;
  minApparentTemperature?: number | null;
  maxWindSpeed?: number | null;
  dominantWindDirection?: number | null;
  precipitationSum?: number | null;
}

export interface AirQuality {
  standard: 'US AQI';
  value: number;
  label: string;
  pm25: number | null;
  pm10?: number | null;
  europeanAqi?: number | null;
}

export interface LifeIndex {
  icon: 'rain' | 'coat' | 'uv' | 'air' | 'wind' | 'sunrise' | 'sunset' | 'feels';
  label: string;
  value: string;
  advice: string;
}

export interface WeatherReport {
  city: City;
  dataUpdatedAt: string;
  generatedAt?: string;
  current: CurrentWeather;
  hourly: HourlyWeather[];
  daily: DailyWeather[];
  airQuality?: AirQuality;
  lifeIndexes: LifeIndex[];
  reminders: string[];
  isMock: boolean;
}
