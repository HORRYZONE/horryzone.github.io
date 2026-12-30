// Opens the real site in a browser. Needs: npm install, npx playwright install chromium.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOMS, WORKS } from '../js/works.js';
const root = new URL('..', import.meta.url).pathname,
  TYPES = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    mp4: 'video/mp4',
    woff2: 'font/woff2',
    pdf: 'application/pdf',
    glb: 'model/gltf-binary',
  };
let server, browser, url, last;
before(async () => {
  server = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => {
      r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' });
      r.end(b);
    });
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
});
after(async () => {
  await browser.close();
  server.close();
});
async function page(width = 390, height = 844, opts = {}) {
  await last?.close();
  const c = (last = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 800,
      isMobile: width < 800,
      ...opts,
    })),
    p = await c.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  return p;
}
const flat = { reducedMotion: 'reduce' },
  open = (p) => p.evaluate(() => document.getElementById('project').open),
  heading = (p) => p.textContent('#ptitle'),
  lit = (p) => p.waitForSelector('body.lit', { timeout: 25000 });
const at = (p, id) =>
  p
    .evaluate((id) => {
      document.getElementById(id).scrollIntoView({ behavior: 'instant' });
    }, id)
    .then(() => p.waitForTimeout(250));

// The words and layout are the same page with or without the hall, so the plain version checks them quickly.
for (const w of [320, 390, 768, 1440])
  test(`layout at ${w}: no sideways scroll, no spilled text, tap targets are big enough`, async () => {
    const bad = [],
      p = await page(w, w < 500 ? 700 : 800);
    await p.route('**/js/world.js', (r) => r.abort());
    for (const h of [
      '',
      ...Object.keys(ROOMS),
      ...WORKS.filter((x) => x.status === 'done').map((x) => `${x.room}/${x.id}`),
    ])
      for (const plain of h.includes('/') ? [false] : [false, true]) {
        await p.goto(`${url}#/${h}`);
        await p.waitForTimeout(60);
        await p.evaluate((v) => document.body.classList.toggle('flat', v), plain);
        bad.push(
          ...(await p.evaluate(
            ([w, h]) => {
              const out = [],
                d = document.getElementById('project');
              if (document.documentElement.scrollWidth > innerWidth || d.scrollWidth > d.clientWidth)
                out.push(`${w} ${h} scrolls sideways`);
              for (const e of (d.open ? d : document).querySelectorAll('a, button')) {
                const r = e.getBoundingClientRect();
                if (r.width && (r.height < 43.5 || r.width < 43.5) && !e.matches('h2 a, .skip'))
                  out.push(`${w} ${h} small: ${e.textContent.trim()} ${r.width | 0}x${r.height | 0}`);
              }
              for (const e of (d.open ? d : document).querySelectorAll('h1, h2, h3, p, li')) {
                const r = e.getBoundingClientRect();
                if (r.width && !e.matches('.sr') && (e.scrollWidth > e.clientWidth + 1 || r.right > innerWidth + 1))
                  out.push(`${w} ${h} text spills: ${e.textContent.slice(0, 30)}`);
              }
              if (!d.open && !document.body.classList.contains('flat'))
                for (const e of document.querySelectorAll('.stop:not(:last-child) .hold'))
                  if (e.offsetHeight > innerHeight + 1)
                    out.push(
                      `${w} ${h} taller than the screen: ${e.textContent.trim().slice(0, 24)} ${e.offsetHeight}`,
                    );
              return out;
            },
            [w, h],
          )),
        );
      }
    bad.push(...p.errors);
    assert.deepEqual([...new Set(bad)], []);
  });
test('ongoing or unknown work opens the room instead', async () => {
  const p = await page(390, 844, flat);
  for (const id of ['masking', 'nope']) {
    await p.goto(`${url}#/games/${id}`);
    await p.waitForTimeout(100);
    assert.equal(await open(p), false);
    assert.ok(p.url().endsWith('#/games'));
    assert.equal(await p.textContent('h1'), 'Games');
  }
  assert.equal(await p.locator('.locked a, .locked button').count(), 0);
});
test('every room in the hall draws, with no errors', async () => {
  const p = await page(1000, 640);
  const missing = [];
  p.on('response', (r) => r.status() > 399 && missing.push(r.url()));
  for (const h of ['', ...Object.keys(ROOMS)]) {
    await p.goto(`${url}#/${h}`);
    await p.waitForTimeout(150);
    await lit(p);
    await p.waitForTimeout(500);
    const s = await p.evaluate(() => window.hall.state());
    assert.ok(s.tris > 100, `${h} drew ${s.tris}`);
  }
  assert.deepEqual([...p.errors, ...missing], []);
});
test('scrolling moves the camera and Back keeps your place', async () => {
  const p = await page(1000, 640);
  await p.goto(`${url}#/games`);
  await lit(p);
  await at(p, 's-unfinished');
  await p.waitForFunction(() => Math.abs(window.hall.state().at - 4) < 0.05, null, { timeout: 8000 });
  const y = await p.evaluate(() => scrollY);
  await p.click('#s-unfinished .btn');
  await p.waitForTimeout(400);
  assert.ok(await open(p));
  await p.goBack();
  await p.waitForTimeout(400);
  assert.equal(await open(p), false);
  assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 5);
  await p.click('#s-unfinished .btn');
  await p.waitForTimeout(300);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  assert.equal(await open(p), false);
  assert.ok(p.url().endsWith('#/games'));
  assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 5);
});
test('tapping a screen in the hall opens its project', async () => {
  const p = await page(1000, 640);
  await p.goto(`${url}#/games`);
  await lit(p);
  await at(p, 's-hyper-tag');
  await p.waitForFunction(
    () => {
      const { at, goal } = window.hall.state();
      return goal > 0 && Math.abs(at - goal) < 0.02;
    },
    null,
    { timeout: 30000 },
  );
  await p.mouse.click(280, 300);
  await p.waitForTimeout(500);
  assert.ok(await open(p));
  assert.match(await heading(p), /HYPER/);
});
test('Back from a room returns to its door', async () => {
  const p = await page(1280, 800, flat);
  await p.goto(url);
  await p.click('#door-3d .btn');
  await p.waitForTimeout(300);
  assert.equal(await p.textContent('h1'), '3D');
  await p.goBack();
  await p.waitForTimeout(400);
  const r = await p.locator('#door-3d').boundingBox();
  assert.ok(r.y > -200 && r.y < 700, `door at ${r.y}`);
});
test('without 3D the page still shows pictures and words', async () => {
  const p = await page();
  await p.route('**/js/world.js', (r) => r.abort());
  await p.goto(`${url}#/games`);
  await p.waitForSelector('body.flat');
  await at(p, 's-bloodline');
  assert.ok(await p.locator('#s-bloodline .flatpic').isVisible());
  assert.ok(await p.locator('h1').isVisible());
});
test('two quick taps on Next: the last wins, one video at most', async () => {
  const p = await page(1280, 800, flat);
  await p.goto(`${url}#/games/bloodline`);
  await p.waitForTimeout(200);
  const names = await p.evaluate(() => {
    const n = () => document.querySelector('[data-swap]');
    n().click();
    const last = n().textContent.replace('Next: ', '');
    n().click();
    return last;
  });
  await p.waitForTimeout(300);
  assert.equal(await heading(p), names);
  assert.ok((await p.locator('#project video').count()) <= 1);
});
test('the robot greets you and jumps when tapped', async () => {
  const p = await page(900, 600);
  await p.goto(url);
  const clip = (name) =>
    p.waitForFunction((n) => window.hall?.piece?.(0)?.clip?.() === n, name, { timeout: 60000, polling: 50 });
  await clip('greeting');
  await p.evaluate(() => window.hall.piece(0).tap());
  await clip('jump');
  await clip('idle');
  assert.deepEqual(p.errors, []);
});
test('a frame time from before the start does not spoil the light', async () => {
  const p = await page(300, 420);
  await p.addInitScript(
    "{ const real = requestAnimationFrame.bind(window); let first = true; window.requestAnimationFrame = f => real(t => { if (f.name === 'frame' && first) { first = false; return f(t - 5000); } f(t); }); }",
  );
  await p.goto(url);
  await lit(p);
  assert.ok((await p.evaluate(() => window.hall.state().light)).every((c) => c >= 0 && c <= 1));
});
for (const w of [390, 1280])
  test(`a 3D model fits its box on a sharp screen at ${w}`, async () => {
    const p = await page(w, 700, { deviceScaleFactor: 2 });
    await p.goto(`${url}#/3d/bmo`);
    await p.waitForFunction(() => {
      const c = document.querySelector('.art canvas');
      return c && c.width > 300;
    });
    const [canvas, box] = await p.evaluate(() =>
      ['.art canvas', '.art'].map((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map(Math.round);
      }),
    );
    assert.deepEqual(canvas, box);
  });
test('the process button brings the work-in-progress pictures into view', async () => {
  const p = await page(1000, 640, flat);
  await p.goto(`${url}#/3d/robot`);
  await p.click('[data-stages]');
  await p.waitForFunction(() => {
    const img = document.querySelector('.stages img');
    return img.naturalWidth && img.getBoundingClientRect().top < innerHeight;
  });
  assert.equal(await p.evaluate(() => document.activeElement.id), 'pstages');
});
test('scan opens and closes by keyboard', async () => {
  const p = await page(1000, 640);
  await p.goto(`${url}#/games`);
  await lit(p);
  await at(p, 's-bloodline');
  const b = p.locator('[data-scan]');
  await b.focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  assert.equal(await b.getAttribute('aria-expanded'), 'true');
  assert.ok(await p.locator('#found li').first().isVisible());
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('#found').isVisible(), false);
});
test('Tab reaches every link and shows it', async () => {
  const p = await page(1000, 640);
  await p.goto(url);
  await lit(p);
  const bad = [];
  for (let i = 0; i < 24; i++) {
    await p.keyboard.press('Tab');
    await p.waitForTimeout(120);
    const r = await p.evaluate(() => {
      const e = document.activeElement,
        q = e.getBoundingClientRect();
      if (e === document.body) return null;
      let o = 1;
      for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity;
      return [e.textContent.trim().slice(0, 24), q.top >= -2 && q.bottom <= innerHeight + 2, o];
    });
    if (r && (!r[1] || r[2] < 0.9)) bad.push(r);
  }
  assert.deepEqual(bad, []);
});
test('phone menu opens, goes to a room and folds', async () => {
  const p = await page(390, 844, flat);
  await p.goto(url);
  await p.click('#menu');
  await p.waitForTimeout(350);
  await p.click('#nav a[href="#/software"]');
  await p.waitForTimeout(400);
  assert.equal(await p.textContent('h1'), 'Software');
  assert.equal(await p.locator('#nav').isVisible(), false);
});
test('reduced motion: no hall, no clips, and the name is readable', async () => {
  const p = await page(390, 844, flat);
  await p.goto(url);
  await p.waitForTimeout(400);
  assert.ok(await p.locator('h1').isVisible());
  assert.equal(await p.locator('#hall').isVisible(), false);
  assert.equal(await p.locator('video').count(), 0);
});
test('the first screen is light', async () => {
  const p = await page();
  let bytes = 0;
  p.on('response', async (r) => {
    try {
      bytes += (await r.body()).length;
    } catch {}
  });
  await p.goto(url);
  await lit(p);
  await p.waitForTimeout(500);
  console.log(`first load: ${(bytes / 1e6).toFixed(2)} MB`);
  assert.ok(bytes < 3e6);
});
// A made-up clock decides how long each frame takes, so the result does not depend on this computer.
const clock = async (cost) => {
  const p = await page(160, 280, { deviceScaleFactor: 3 });
  await p.addInitScript(
    `{ const real = requestAnimationFrame.bind(window), cost = ${cost}; let now = 0; window.drawn = 0; window.requestAnimationFrame = f => real(t => { if (window.hall && f.name === 'frame') { now ||= t; window.drawn++; now += cost(window.hall.state().ratio); return f(now); } f(t); }); }`,
  );
  await p.goto(`${url}#/games`);
  await lit(p);
  await p.waitForFunction(() => window.drawn > 170, null, { timeout: 90000 }); // long enough to lower the sharpness and judge it
  return p.evaluate(() => window.hall.state().ratio);
};
test('a phone that caps itself at 30 frames stays sharp', async () => assert.equal(await clock('() => 33.4'), 2.5));
test('a phone that is really slow draws fewer pixels', async () => {
  const r = await clock('r => r > 2 ? 50 : 20');
  assert.ok(r < 2 && r >= 1.25, `ratio ${r}`);
});
