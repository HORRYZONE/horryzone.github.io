// What stands in the hall for each page, and the words beside it.
import { SITE, ROOMS, WORKS } from './works.js';
import { esc } from './files.js';
import { inRoom, isOpen, link } from './find.js';
import { icon, mark, tint } from './icons.js';

const by = (id) => WORKS.find((w) => w.id === id);
export const ROOM_LIGHT = { games: '#ff5a48', '3d': '#ffe3c4', design: '#a76bff', software: '#6ff0d2' };
const NOTE = {
  bartkira: 'Drag to spin',
  perfume: 'Drag to turn',
  beads: 'Drag to turn',
  robot: 'Drag to turn, tap for a surprise',
  bmo: 'Drag to turn',
  signease: 'Move your pointer or drag. Tap to close the hand.',
};

const exit = (side) => ({ kind: 'model', name: 'yandroid', side, accent: '#a77bff', tilt: side * 0.25, back: 1.32 });
export const socials = () =>
  SITE.links
    .map(
      (l) =>
        `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="--tint:${tint(l.label)}">${mark(l.label)}<span>${esc(l.label)}</span></a>`,
    )
    .join('');
const contact = (here) => {
  const ids = Object.keys(ROOMS),
    next = here && ids[(ids.indexOf(here) + 1) % ids.length];
  return `<h2>Need a game, a model, a logo or an app?</h2><p>Tell me what you're making. I take freelance jobs and I'm looking for a full-time role.</p>
    <div class="mail"><a href="mailto:${esc(SITE.email)}">${icon('mail')}<span class="sr">Email me at </span><span class="addr">${esc(SITE.email)}</span></a><button type="button" data-copy>${icon('copy')}${icon('check')}<span aria-live="polite">Copy</span></button></div>
    <div class="socials">${socials()}</div>
    <div class="acts"><a class="btn line" href="${esc(SITE.cv)}" target="_blank" rel="noopener">${icon('file')}CV (PDF)</a>${next ? `<a class="btn line" href="#/${next}">Next room: ${esc(ROOMS[next].name)}${icon('next')}</a>` : ''}</div>`;
};

function piece(w, side) {
  if (w.spin) return { kind: 'spin', name: w.spin, side };
  if (w.model) return { kind: 'model', name: w.model, side };
  if (w.id === 'signease') return { kind: 'hand', side };
  if (w.id === 'ringgit') return { kind: 'budget', side };
  if (w.id === 'daft') return daft(side);
  return {
    kind: 'screen',
    side,
    cover: w.cover,
    clip: w.clip,
    pong: w.id === 'pong',
    locked: !isOpen(w),
    accent: isOpen(w) ? w.look?.pop || (w.room === 'design' ? '#ffc76b' : '#cfc3df') : '#8d8699',
  };
}
const daft = (side) => ({
  kind: 'group',
  side,
  size: [5.6, 4],
  eye: 2.2,
  accent: '#a76bff',
  small: 0.72,
  items: [
    { kind: 'banner', src: 'media/daft.webp', fill: '#120c1c', art: 1.55, w: 2.3, h: 3.3, at: [0, 0, 0.5] },
    {
      kind: 'banner',
      src: 'media/mascot.webp',
      fill: '#9b9b99',
      art: 'cover',
      w: 1.7,
      h: 2.5,
      at: [-2.15, 0, -0.7],
      ry: 0.22,
    },
    {
      kind: 'banner',
      src: 'media/cards.webp',
      fill: '#6d5194',
      art: 'cover',
      w: 1.7,
      h: 2.5,
      at: [2.15, 0, -0.7],
      ry: -0.22,
    },
  ],
});

const words = (w) => {
  const face = w.look && isOpen(w) ? ` style="--face:'${w.look.font}'" class="own"` : '';
  if (!isOpen(w))
    return `<h2>${esc(w.title)}</h2><p class="type">${esc(w.type)}</p><p class="soon">Still in progress. Not open yet.</p>`;
  return `<h2${face}>${esc(w.title)}</h2><p class="type">${esc(w.type)}</p><p>${esc(w.about)}</p>
    <div class="acts"><a class="btn" href="${link(w)}">Open project<span class="sr">: ${esc(w.title)}</span></a>${w.id === 'bloodline' ? '<button type="button" class="btn line" data-scan aria-expanded="false" aria-controls="found">Scan the hall</button>' : ''}${w.id === 'bottles' ? '<button type="button" class="btn line" data-tap>Change finish</button>' : ''}</div>
    ${w.id === 'bloodline' ? `<ul id="found" hidden>${w.did.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}${NOTE[w.id] ? `<p class="note">${NOTE[w.id]}</p>` : ''}`;
};
const still = (w) =>
  w.cover ? `<img class="flatpic" src="${esc(w.cover)}" alt="${esc(w.title)}" loading="lazy">` : '';

export function homeStops() {
  const room = (id, side, p, cover) => ({
    id: `door-${id}`,
    side,
    piece: { ...p, side, accent: ROOM_LIGHT[id] },
    open: `#/${id}`,
    pic: `<img class="flatpic" src="${cover}" alt="" loading="lazy">`,
    html: `<h2><a href="#/${id}">${esc(ROOMS[id].name)}</a></h2><p>${esc(ROOMS[id].line)}</p><p class="list">${esc(
      inRoom(id)
        .filter(isOpen)
        .slice(0, 4)
        .map((w) => w.title)
        .join(', '),
    )}</p><div class="acts"><a class="btn" href="#/${id}">Enter ${esc(ROOMS[id].name)}</a></div>`,
  });
  const cut = (id, more) => {
    const w = by(id);
    return { kind: 'screen', cover: w.cover, clip: w.clip, ...more };
  };
  return [
    {
      id: 'start',
      side: 0,
      piece: { kind: 'name', lines: SITE.name.split(' ') },
      html: `<h1>${SITE.name
        .split(' ')
        .map((n) => `<span>${esc(n)}</span>`)
        .join(
          ' ',
        )}</h1><p class="role">${esc(SITE.role)}</p><p>${esc(SITE.intro)}</p><div class="acts"><a class="btn" href="#door-games" data-step>See my work</a><a class="btn line" href="${esc(SITE.cv)}" target="_blank" rel="noopener">CV (PDF)</a></div>`,
    },
    room(
      'games',
      1,
      {
        kind: 'group',
        size: [6, 3.9],
        eye: 2,
        small: 0.66,
        items: [
          cut('bloodline', { w: 4.6, at: [0, 0, 0] }),
          cut('unfinished', { w: 2.9, y: 3.15, at: [-2.7, 0, -2.3], ry: 0.3, clip: null }),
          cut('hyper-tag', { w: 2.9, y: 1.5, at: [3, 0, -2], ry: -0.3, clip: null }),
        ],
      },
      'media/bloodline.webp',
    ),
    room(
      '3d',
      -1,
      {
        kind: 'group',
        size: [5.8, 3.7],
        eye: 1.75,
        small: 0.7,
        items: [
          { kind: 'model', name: 'skate', at: [0, 0, 0] },
          { kind: 'spin', name: 'perfume', h: 1.35, plinth: 0.75, at: [-1.75, 0, -0.6] },
          { kind: 'model', name: 'bottle', h: 1.55, plinth: 0.5, at: [1.8, 0, -0.5] },
        ],
      },
      'media/skate-spin.webp',
    ),
    room('design', 1, daft(1), 'media/cards.webp'),
    room('software', -1, { kind: 'hand' }, 'media/cards.webp'),
    { id: 'contact', side: 1, piece: exit(1), html: contact() },
  ].map((s) => (s.id === 'door-software' ? { ...s, pic: '' } : s));
}
export function roomStops(id) {
  const works = inRoom(id),
    r = ROOMS[id];
  return [
    {
      id: 'start',
      side: 0,
      piece: { kind: 'title', text: r.name, accent: ROOM_LIGHT[id] },
      html: `<h1>${esc(r.name)}</h1><p>${esc(r.line)}</p><ul class="index">${works.map((w) => `<li><a href="#s-${w.id}" data-step>${esc(w.title)}</a></li>`).join('')}</ul>`,
    },
    ...works.map((w, i) => {
      const side = i % 2 ? -1 : 1;
      return {
        id: `s-${w.id}`,
        side,
        piece: piece(w, side),
        open: isOpen(w) ? link(w) : '',
        work: w,
        pic: still(w),
        html: words(w),
      };
    }),
    { id: 'contact', side: works.length % 2 ? -1 : 1, piece: exit(works.length % 2 ? -1 : 1), html: contact(id) },
  ];
}
