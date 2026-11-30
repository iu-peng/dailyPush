import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadWeatherArchive, recordWeatherArchive } from '../src/archive/weather-history.js';
import { mockReport } from '../src/mock.js';
import { buildPagesSite } from '../src/pages/build.js';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

describe('weather history archive & pages build', () => {
  it('records per-city monthly JSON idempotently and updates manifest', async () => {
    const archiveDir = await makeTempDir('dailypush-archive-');
    const yunchengDay1 = await mockReport('sunny');
    await recordWeatherArchive(yunchengDay1, archiveDir);

    // Re-running on the same date updates in place rather than duplicating.
    const yunchengDay1Updated = {
      ...yunchengDay1,
      current: { ...yunchengDay1.current, temperature: 19 },
    };
    await recordWeatherArchive(yunchengDay1Updated, archiveDir);

    // Second city on another date & month.
    const beijingReport = await mockReport('rainy');
    beijingReport.city = {
      id: 'beijing',
      name: '北京',
      province: '北京',
      latitude: 39.9,
      longitude: 116.4,
      timezone: 'Asia/Shanghai',
    };
    beijingReport.daily[0] = { ...beijingReport.daily[0], date: '2026-12-01' };
    await recordWeatherArchive(beijingReport, archiveDir);

    const loaded = await loadWeatherArchive(archiveDir);
    expect(loaded.manifest.cities.map(c => c.id)).toEqual(['beijing', 'yuncheng']);

    const ycMeta = loaded.manifest.cities.find(c => c.id === 'yuncheng');
    expect(ycMeta?.totalDays).toBe(1);
    expect(ycMeta?.months).toEqual(['2026-11']);
    expect(loaded.monthsByCity.yuncheng['2026-11'].days).toHaveLength(1);
    expect(loaded.monthsByCity.yuncheng['2026-11'].days[0].currentTemp).toBe(19);

    const bjMeta = loaded.manifest.cities.find(c => c.id === 'beijing');
    expect(bjMeta?.totalDays).toBe(1);
    expect(bjMeta?.months).toEqual(['2026-12']);
  });

  it('builds static archive pages with embedded data and copied JSON files', async () => {
    const archiveDir = await makeTempDir('dailypush-archive-');
    const outDir = await makeTempDir('dailypush-pages-');
    const report = await mockReport('sunny');
    await recordWeatherArchive(report, archiveDir);

    const result = await buildPagesSite({ archiveDir, outDir, includeConfigCities: false });
    expect(result.cityCount).toBe(1);
    expect(result.totalDays).toBe(1);

    const indexHtml = await readFile(join(outDir, 'index.html'), 'utf8');
    const dataJs = await readFile(join(outDir, 'archive-data.js'), 'utf8');
    const copiedManifest = JSON.parse(await readFile(join(outDir, 'data', 'manifest.json'), 'utf8'));

    expect(indexHtml).toContain('DailyPush · 天气日历归档');
    expect(indexHtml).toContain('./archive-data.js');
    expect(dataJs).toContain('window.__WEATHER_ARCHIVE__');
    expect(dataJs).toContain('yuncheng');
    expect(copiedManifest.cities).toHaveLength(1);
  });
});
