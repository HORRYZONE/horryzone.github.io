import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SITE, ROOMS, WORKS } from '../js/works.js';
import { kind } from '../js/files.js';
import { hasMark } from '../js/icons.js';
const root = new URL('..', import.meta.url).pathname,
  at = (f) => path.join(root, f);
const local = (w) => [w.cover, w.clip, ...[...(w.files || []), ...(w.stages || [])].map((f) => f.src)].filter(Boolean);
test('ids are unique and rooms exist', () => {
  assert.equal(new Set(WORKS.map((w) => w.id)).size, WORKS.length);
  WORKS.forEach((w) => assert.ok(ROOMS[w.room], w.id));
});
test('every file is there and not empty', () => {
  for (const f of [SITE.cv, ...WORKS.flatMap(local)]) assert.ok(fs.statSync(at(f)).size > 2000, f);
});
test('every site link has its own logo', () => {
  for (const l of SITE.links) assert.ok(hasMark(l.label), l.label);
});
test('clips are under 4 MB', () => {
  for (const w of WORKS) for (const f of local(w)) if (kind(f) === 'video') assert.ok(fs.statSync(at(f)).size < 4e6, f);
});
test('finished work explains itself', () => {
  for (const w of WORKS.filter((w) => w.status === 'done'))
    assert.ok(w.about && w.did?.length && w.tools?.length, w.id);
});
test('ongoing work gives nothing away', () => {
  const on = WORKS.filter((w) => w.status === 'ongoing');
  assert.ok(on.length);
  for (const w of on) assert.ok(!w.files && !w.links && !w.stages && !w.clip && !w.about, w.id);
});
test('no phone or ID numbers in the text', () => {
  const walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) =>
        /^(\.git|vendor|node_modules|tests)$/.test(e.name)
          ? []
          : e.isDirectory()
            ? walk(path.join(d, e.name))
            : [path.join(d, e.name)],
      );
  for (const f of walk(root).filter((f) => /\.(js|html|css|md|json)$/.test(f)))
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\b01\d-?\d{7,8}\b|\b\d{6}-?\d{2}-?\d{4}\b/, f);
});
test('file kinds', () => {
  assert.deepEqual(['a.webp', 'b.MP4', 'c.glb?x', 'd/index.html', 'e.zip'].map(kind), [
    'image',
    'video',
    'model',
    'page',
    'other',
  ]);
});
test('turntables are whole and small', () => {
  for (const w of WORKS.filter((w) => w.spin)) {
    const b = fs.readFileSync(at(`models/${w.spin}.bin`)),
      n = b.readUInt32LE(0);
    let o = 4 + n * 4;
    assert.ok(n > 40 && b.length < 2.5e6, w.id);
    for (let i = 0; i < n; i++) {
      assert.equal(b.toString('latin1', o + 8, o + 12), 'WEBP', `${w.id} ${i}`);
      o += b.readUInt32LE(4 + i * 4);
    }
    assert.equal(o, b.length);
  }
});
