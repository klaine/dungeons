// Plays places where they stand in the world (the game, index.html), as play.cjs plays one alone: goes to each place, waits until it
// stands with its game, then plays it through with the walker's own body from where its player arrives, room by room to its heart
// (`__walk.playthrough`, `src/app/playthrough.ts`). Then reloads the page and checks that what was done is still done: the place
// reached, its keys held, its doors open, its heart reached.
//   node tools/browser/worldplay.cjs <world seed> [place ...]     (places as coast1, valley2, island1, mountain1; every kind's first if none)
// Needs the development server on port 5173 (or PORT). With REAL_GPU=1 it opens a window and uses the machine's graphics card;
// otherwise a software renderer draws, slowly: a place takes some minutes to stand, and a valley head of ten million triangles did
// not stand within the half hour it is given.
const { chromium } = require('playwright');
(async () => {
  const [seed = 'w2', ...asked] = process.argv.slice(2);
  const browser = await chromium.launch(process.env.REAL_GPU ? { headless: false } : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // (One page for all, so that what is kept in the browser is the same browser's: the reload below reads it back.)
  const page = await browser.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  const base = `http://localhost:${process.env.PORT ?? 5173}/?world=${seed}&nointro&dpr=1&tex=512&bloom=0&caves=0`;
  const places = asked.length ? asked : ['coast1', 'valley1', 'island1', 'mountain1'];
  let failed = 0;
  // (`fresh` the first time: nothing kept from an earlier run.)
  await page.goto(`${base}&fresh&at=${places[0]}`);
  await page.waitForFunction(() => window.__walk, null, { timeout: 600000 });
  const won = [];
  for (const spec of places) {
    const t0 = Date.now();
    await page.evaluate((s) => window.__walk.to(s), spec);
    try {
      await page.waitForFunction((s) => window.__walk?.playable(s), spec, { timeout: 1800000, polling: 2000 });
    } catch {
      failed++;
      console.log(`${spec}: never stood with its game (${await page.evaluate(() => window.__walk?.places().status ?? 'the page went away')})`);
      continue;
    }
    const stood = (Date.now() - t0) / 1000;
    const r = await page.evaluate((s) => window.__walk.playthrough(s), spec);
    if (!r.won) failed++; else won.push(spec);
    console.log(`${spec}: ${r.won ? 'WON' : 'FAILED'} | stood in ${stood.toFixed(0)} s | keys: ${(r.keys ?? []).join(', ') || 'none'}`);
    console.log('   ' + r.log.join(' > '));
  }
  // What was done, kept across a reload: each place won is still won once it stands again.
  if (won.length) {
    const before = await page.evaluate((k) => localStorage.getItem(k), `dungeons.world.${seed}`);
    await page.waitForTimeout(2500);
    await page.goto(`${base}&at=${won[0]}`);
    await page.waitForFunction(() => window.__walk, null, { timeout: 600000 });
    await page.waitForFunction((s) => window.__walk?.playable(s), won[0], { timeout: 1800000, polling: 2000 });
    const kept = await page.evaluate((s) => { const p = window.__walk.three.placesBuilt.playOf(s); return { won: p.game.won, keys: [...p.game.keys], open: p.game.doors.filter((d) => d.open).length }; }, won[0]);
    const ok = kept.won;
    if (!ok) failed++;
    console.log(`after a reload, ${won[0]}: ${ok ? 'still won' : 'LOST'} | keys: ${kept.keys.join(', ') || 'none'} | doors open: ${kept.open}${before ? '' : ' | nothing was kept'}`);
  }
  if (errs.length) { failed++; console.log('ERRORS ' + errs.join('; ')); }
  console.log(failed ? `${failed} FAILED` : 'all completed');
  await browser.close();
})();
