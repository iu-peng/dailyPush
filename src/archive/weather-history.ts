import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { City, LifeIndex, WeatherReport } from '../types/weather.js';
import { localDate } from '../utils/date.js';

export interface WeatherArchiveEntry {
  date: string;
  recordedAt: string;
  weatherCode: number;
  currentWeatherCode: number;
  currentTemp: number;
  apparentTemp: number | null;
  humidity: number | null;
  wind: string | null;
  windSpeed: number | null;
  maxTemp: number;
  minTemp: number;
  precipitationProbability: number | null;
  precipitationSum: number | null;
  uvIndex: number | null;
  sunrise: string | null;
  sunset: string | null;
  airQuality?: {
    value: number;
    label: string;
    pm25: number | null;
  };
  lifeIndexes: Array<{
    icon: LifeIndex['icon'];
    label: string;
    value: string;
    advice: string;
  }>;
  reminders: string[];
}

export interface CityMonthArchive {
  city: Pick<City, 'id' | 'name' | 'province' | 'timezone'>;
  month: string;
  updatedAt: string;
  days: WeatherArchiveEntry[];
}

export interface ArchiveCityMeta {
  id: string;
  name: string;
  province?: string;
  timezone: string;
  months: string[];
  latestDate: string;
  totalDays: number;
}

export interface ArchiveManifest {
  updatedAt: string;
  cities: ArchiveCityMeta[];
}

export interface LoadedWeatherArchive {
  manifest: ArchiveManifest;
  monthsByCity: Record<string, Record<string, CityMonthArchive>>;
}

export const defaultArchiveDir = fileURLToPath(new URL('../../data/weather', import.meta.url));

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function writeJson(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function toArchiveEntry(report: WeatherReport): WeatherArchiveEntry {
  const today = report.daily[0];
  const recordedAt = report.generatedAt ?? report.dataUpdatedAt;
  const date = today?.date ?? localDate(new Date(recordedAt), report.city.timezone);
  const entry: WeatherArchiveEntry = {
    date,
    recordedAt,
    weatherCode: today?.weatherCode ?? report.current.weatherCode,
    currentWeatherCode: report.current.weatherCode,
    currentTemp: report.current.temperature,
    apparentTemp: report.current.apparentTemperature,
    humidity: report.current.humidity,
    wind: report.current.wind,
    windSpeed: report.current.windSpeed,
    maxTemp: today?.maxTemperature ?? report.current.temperature,
    minTemp: today?.minTemperature ?? report.current.temperature,
    precipitationProbability: today?.precipitationProbability ?? null,
    precipitationSum: today?.precipitationSum ?? null,
    uvIndex: today?.uvIndex ?? null,
    sunrise: today?.sunrise ?? null,
    sunset: today?.sunset ?? null,
    lifeIndexes: report.lifeIndexes.map(({ icon, label, value, advice }) => ({ icon, label, value, advice })),
    reminders: [...report.reminders],
  };
  if (report.airQuality) {
    entry.airQuality = {
      value: report.airQuality.value,
      label: report.airQuality.label,
      pm25: report.airQuality.pm25,
    };
  }
  return entry;
}

export async function recordWeatherArchive(
  report: WeatherReport,
  baseDir = defaultArchiveDir,
): Promise<WeatherArchiveEntry> {
  const entry = toArchiveEntry(report);
  const month = entry.date.slice(0, 7);
  const cityMeta: CityMonthArchive['city'] = {
    id: report.city.id,
    name: report.city.name,
    ...(report.city.province ? { province: report.city.province } : {}),
    timezone: report.city.timezone,
  };

  const monthPath = join(baseDir, 'cities', report.city.id, `${month}.json`);
  const existingMonth = await readJson<CityMonthArchive>(monthPath);
  const days = (existingMonth?.days ?? []).filter(item => item.date !== entry.date);
  days.push(entry);
  days.sort((a, b) => a.date.localeCompare(b.date));

  const now = new Date().toISOString();
  const nextMonth: CityMonthArchive = {
    city: cityMeta,
    month,
    updatedAt: now,
    days,
  };
  await writeJson(monthPath, nextMonth);

  const manifestPath = join(baseDir, 'manifest.json');
  const existingManifest = await readJson<ArchiveManifest>(manifestPath);
  const cities = existingManifest?.cities ? [...existingManifest.cities] : [];
  const existingCity = cities.find(item => item.id === report.city.id);
  const monthSet = new Set([...(existingCity?.months ?? []), month]);
  const sortedMonths = [...monthSet].sort((a, b) => b.localeCompare(a));

  let totalDays = 0;
  let latestDate = entry.date;
  for (const m of sortedMonths) {
    const data = m === month
      ? nextMonth
      : await readJson<CityMonthArchive>(join(baseDir, 'cities', report.city.id, `${m}.json`));
    if (!data) continue;
    totalDays += data.days.length;
    const lastDay = data.days.at(-1)?.date;
    if (lastDay && lastDay > latestDate) latestDate = lastDay;
  }

  const updatedCityMeta: ArchiveCityMeta = {
    ...cityMeta,
    months: sortedMonths,
    latestDate,
    totalDays,
  };

  const nextCities = cities.filter(item => item.id !== report.city.id);
  nextCities.push(updatedCityMeta);
  nextCities.sort((a, b) => a.id.localeCompare(b.id));

  await writeJson(manifestPath, {
    updatedAt: now,
    cities: nextCities,
  } satisfies ArchiveManifest);

  return entry;
}

export async function loadWeatherArchive(baseDir = defaultArchiveDir): Promise<LoadedWeatherArchive> {
  const manifest = await readJson<ArchiveManifest>(join(baseDir, 'manifest.json'));
  if (!manifest) {
    return { manifest: { updatedAt: '', cities: [] }, monthsByCity: {} };
  }

  const monthsByCity: Record<string, Record<string, CityMonthArchive>> = {};
  for (const city of manifest.cities) {
    const cityMonths: Record<string, CityMonthArchive> = {};
    for (const month of city.months) {
      const data = await readJson<CityMonthArchive>(join(baseDir, 'cities', city.id, `${month}.json`));
      if (data) cityMonths[month] = data;
    }
    monthsByCity[city.id] = cityMonths;
  }

  return { manifest, monthsByCity };
}
