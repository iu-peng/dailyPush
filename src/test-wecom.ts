import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sendImage } from './channels/wecom.js';
import { themes, type MockTheme } from './mock.js';
import { dimensions } from './renderers/weather/template.js';

async function main(): Promise<void> {
  const { values: { theme, layout } } = parseArgs({
    options: {
      theme: { type: 'string', default: 'sunny' },
      layout: { type: 'string', default: 'standard' },
    },
  });
  if (!themes.includes(theme as MockTheme)) throw new Error(`主题须为 ${themes.join('、')}`);
  if (!Object.hasOwn(dimensions, layout)) throw new Error(`布局须为 ${Object.keys(dimensions).join('、')}`);
  const name = theme === 'sunny' ? `mock-${layout}` : `mock-${theme}-${layout}`;
  const path = fileURLToPath(new URL(`../output/${name}.png`, import.meta.url));
  await sendImage(path);
  console.log(`[weather · wecom test] 企业微信已确认接收模拟天气图片 ${name}.png`);
}

main().catch((error: NodeJS.ErrnoException) => {
  const message = error.code === 'ENOENT' ? '缺少模拟 PNG，请先运行 npm run preview:mock 生成所选主题' : error.message;
  console.error('[weather · wecom test]', message);
  process.exitCode = 1;
});
