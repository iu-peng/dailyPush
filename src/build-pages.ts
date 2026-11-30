import { buildPagesSite } from './pages/build.js';

const { outDir, cityCount, totalDays } = await buildPagesSite();
console.log(`[pages] 已生成天气日历站点 -> ${outDir} (${cityCount} 个城市 · 共 ${totalDays} 天记录)`);
