// Ad-hoc profiler: time engine.render at given times with page globals toggled.
// bun scripts/prof.ts <only> <t1,t2,..> <flag1,flag2,..>   (flags: names of globalThis booleans, '-' = none)
import { chromium } from 'playwright-core';
const [only, ts, flags] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.EXTRA_FLAGS ? process.env.EXTRA_FLAGS.split(' ') : [])] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:5190/?export=1&only=${only}`);
await page.waitForFunction(() => (window as any).__pdoom?.ready, null, { timeout: 120000 });
const times = ts!.split(',').map(Number);
for (const fl of ['-', ...(flags ?? '').split(',').filter(Boolean), '-']) {
  const r = await page.evaluate(async ({ times, fl }) => {
    const P = (window as any).__pdoom; const g = globalThis as any;
    for (const k of Object.keys(g)) if (k.startsWith('__no')) g[k] = false;
    if (fl !== '-') for (const f of fl.split('+')) g[f] = true;
    const buf = new Uint8Array(P.width * P.height * 4);
    P.engine.render(times[0], 1 / 60, false, 1, 0.5); await P.engine.readPixelsAsync(buf);
    const ms: number[] = [];
    for (const t of times) { const a = performance.now(); P.engine.render(t, 1 / 60, false, 1, 0.5); await P.engine.readPixelsAsync(buf); ms.push(performance.now() - a); }
    return ms.reduce((a, b) => a + b, 0) / ms.length;
  }, { times, fl });
  console.log(`${fl.padEnd(24)} ${r.toFixed(0)} ms`);
}
await browser.close();
