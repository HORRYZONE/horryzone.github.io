import { SITE, ROOMS, WORKS } from './works.js';
import { esc } from './files.js';
import { still } from './motion.js';
import { isOpen } from './find.js';
import { homeStops, roomStops, socials, ROOM_LIGHT } from './stops.js';
import { icon } from './icons.js';
import { openWork, closeWork, onClose, isShowing } from './project.js';

const $ = (s) => document.querySelector(s),
  main = $('#main'),
  nav = $('#nav'),
  menu = $('#menu'),
  hall = $('#hall'),
  body = document.body;
let here = null,
  stops = [],
  sections = [],
  world = null,
  inside = false; // inside: the project was opened from its room, so Back returns there

const roomLinks = Object.entries(ROOMS).map(
  ([id, room]) => `<a href="#/${id}" style="--light:${ROOM_LIGHT[id]}"><span>${esc(room.name)}</span></a>`,
);
nav.innerHTML = `<div class="rooms">${roomLinks.join('')}</div>
  <div class="reach">
    <div class="socials">${socials()}</div>
    <a class="btn" href="#contact" data-step>${icon('mail')}Contact</a>
  </div>`;
const fold = (open) => {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  menu.querySelector('span').textContent = open ? 'Close' : 'Menu';
};
menu.onclick = () => fold(!nav.classList.contains('open'));
nav.addEventListener('click', (e) => e.target.closest('a') && fold(false));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    fold(false);
    menu.focus();
  }
});

// With less motion, or no 3D support, the same page shows plain pictures instead of the hall.
const ready = still.matches
  ? Promise.resolve(null)
  : import('./world.js')
      .then(async (m) => {
        await Promise.race([
          Promise.all(['800 200px Archivo', '16px Silkscreen'].map((f) => document.fonts.load(f))),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
        return m.createWorld(hall, { onTap, onHover });
      })
      .catch(() => null);
if (still.matches) body.classList.add('flat');
ready.then((w) => {
  world = w;
  if (!w) return body.classList.add('flat');
  window.hall = w;
  enter();
});
hall.addEventListener('webglcontextlost', () => {
  world?.pause(true);
  world = null;
  body.classList.add('flat');
  body.classList.remove('lit');
});

let entry = 0;
async function enter() {
  if (!world) return;
  const mine = ++entry;
  body.classList.remove('lit');
  measure();
  world.go(position(), true);
  await world
    .show(
      here,
      stops.map((s) => s.piece),
    )
    .catch(() => {});
  if (mine !== entry) return;
  world.go(position(), true);
  body.classList.add('lit');
  world.pause(isShowing());
}

// Where the page is: 0 is the first stop, 1 the second. Each stop holds still for a while, then the camera travels.
let tops = [],
  shown = -1;
function measure() {
  const y = scrollY;
  tops = sections.map((s) => s.getBoundingClientRect().top + y);
}
function position() {
  const y = scrollY + 1,
    h = innerHeight;
  let i = 0;
  while (i < tops.length - 1 && y >= tops[i + 1]) i++;
  if (i === tops.length - 1) return i;
  const hold = Math.max(0, tops[i + 1] - tops[i] - h);
  return i + Math.max(0, Math.min(1, (y - tops[i] - hold) / h));
}
let queued = false;
function follow() {
  queued = false;
  const p = position();
  world?.go(p);
  const now = Math.round(p);
  sections.forEach((s, i) =>
    s.style.setProperty('--see', Math.max(0, Math.min(1, 1.5 - Math.abs(p - i) * 3.2)).toFixed(3)),
  );
  if (now !== shown) {
    shown = now;
    sections.forEach((s, i) => s.classList.toggle('now', i === now));
  }
}
const queue = () => {
  if (!queued) {
    queued = true;
    requestAnimationFrame(follow);
  }
};
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', () => {
  measure();
  queue();
});
const step = (id, how) => {
  const s = document.getElementById(id);
  s?.scrollIntoView({ behavior: how || (still.matches ? 'instant' : 'smooth'), block: 'start' });
  return s;
};

function onTap(p) {
  const s = stops[sections.findIndex((x) => x.classList.contains('now'))];
  if (s?.open && !p.drags && !s.piece.name && s.piece.kind !== 'hand') location.hash = s.open;
}
function onHover(p) {
  hall.style.cursor = body.style.cursor = !p ? '' : p.drags ? 'grab' : 'pointer';
}

function build(id) {
  here = id;
  body.dataset.room = id || 'home';
  stops = id ? roomStops(id) : homeStops();
  main.innerHTML = stops
    .map(
      (s) =>
        `<section id="${s.id}" class="stop ${s.side > 0 ? 'left' : s.side < 0 ? 'right' : 'mid'}${s.work && !isOpen(s.work) ? ' locked' : ''}"><div class="hold">${s.pic || ''}<div class="card">${s.html}</div></div></section>`,
    )
    .join('');
  sections = [...main.querySelectorAll('.stop')];
  shown = -1;
  nav
    .querySelectorAll('a')
    .forEach((a) =>
      a.getAttribute('href') === `#/${id}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'),
    );
}
function go(id) {
  if (id === here) return;
  const from = here,
    first = from === null;
  build(id);
  if (!first) {
    const back = !id && document.getElementById(`door-${from}`);
    back ? back.scrollIntoView({ behavior: 'instant' }) : scrollTo({ top: 0, behavior: 'instant' });
    main.focus({ preventScroll: true });
  }
  measure();
  follow();
  enter();
}
function title(w) {
  document.title = w
    ? `${w.title}, ${SITE.name}`
    : here
      ? `${ROOMS[here].name}, ${SITE.name}`
      : `${SITE.name}, game developer and 3D artist`;
}

function route() {
  const h = location.hash;
  if (h && !h.startsWith('#/')) {
    if (here === null) build('');
    measure();
    title();
    step(h.slice(1), 'instant');
    follow();
    return;
  }
  const [, r = '', id] = h.split('/'),
    room = ROOMS[r] ? r : '',
    w = id && WORKS.find((x) => x.id === id && x.room === room);
  if (id && !isOpen(w)) {
    history.replaceState(null, '', room ? `#/${room}` : '#/');
    return route();
  }
  if (w) {
    const fresh = here !== room;
    inside ||= !fresh;
    go(room);
    if (fresh) {
      step(`s-${w.id}`, 'instant');
      follow();
    }
    title(w);
    world?.pause(true);
    openWork(w);
    return;
  }
  closeWork();
  go(room);
  title();
}
onClose(() => {
  // Esc or Close: go back if we came from the room, otherwise just show the room
  world?.pause(false);
  const [, r, id] = location.hash.split('/');
  if (!id) {
    inside = false;
    return;
  }
  if (inside) {
    inside = false;
    history.back();
  } else {
    history.replaceState(null, '', `#/${r}`);
    title();
  }
});

// Some browsers and embedded pages block the clipboard: then select the address and copy that, or leave it selected.
async function copyMail(addr) {
  try {
    await navigator.clipboard.writeText(SITE.email);
    return true;
  } catch {
    getSelection().selectAllChildren(addr);
    return document.execCommand('copy');
  }
}
document.addEventListener('click', async (e) => {
  const swap = e.target.closest('[data-swap]');
  if (swap) {
    e.preventDefault();
    const to = swap.getAttribute('href');
    history.replaceState(null, '', to);
    route();
    step(`s-${to.split('/').pop()}`, 'instant');
    return;
  }
  const jump = e.target.closest('[data-step]');
  if (jump) {
    e.preventDefault();
    const s = step(jump.getAttribute('href').slice(1));
    if (s) {
      s.tabIndex = -1;
      s.focus({ preventScroll: true });
    }
    return;
  }
  if (e.target.closest('a[href="#/"]') && here === '' && !isShowing())
    scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
  const scan = e.target.closest('[data-scan]');
  if (scan) {
    const open = scan.getAttribute('aria-expanded') !== 'true';
    scan.setAttribute('aria-expanded', open);
    $('#found').hidden = !open;
    scan.textContent = open ? 'Close scan' : 'Scan the hall';
    if (open) world?.scan('#ff4a3d');
  }
  if (e.target.closest('[data-tap]')) world?.piece(shown)?.tap?.();
  const copy = e.target.closest('[data-copy]');
  if (copy) {
    const say = copy.querySelector('span'),
      done = await copyMail(copy.parentElement.querySelector('.addr'));
    say.textContent = done ? 'Copied' : 'Selected';
    copy.classList.toggle('done', done);
    clearTimeout(copy.timer);
    copy.timer = setTimeout(() => {
      say.textContent = 'Copy';
      copy.classList.remove('done');
    }, 2000);
  }
});
// Tabbing to something in another stop brings that stop to you.
main.addEventListener('focusin', (e) => {
  const s = e.target.closest('.stop');
  if (s && !s.classList.contains('now') && e.target.matches(':focus-visible'))
    s.scrollIntoView({ behavior: 'instant', block: 'start' });
});
addEventListener('hashchange', route);
route();
