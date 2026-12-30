import { SITE } from './works.js';
import { esc, ext, show } from './files.js';
import { still } from './motion.js';
import { inRoom, isOpen, link } from './find.js';

const box = document.getElementById('project');
let live;
export const isShowing = () => box.open;

const stages = (w) =>
  `<section class="stages" aria-labelledby="pstages"><h3 id="pstages" tabindex="-1">Work in progress</h3><div>${w.stages
    .map(
      (s) =>
        `<figure${s.wide ? ' class="wide"' : ''}><a href="${esc(s.src)}" target="_blank" rel="noopener"><img src="${esc(s.src)}" alt="${esc(s.title)}, full size" width="1400" height="788" loading="lazy"></a><figcaption><b>${esc(s.title)}</b> ${esc(s.text)}</figcaption></figure>`,
    )
    .join('')}</div></section>`;

export function openWork(w) {
  live?.destroy();
  live = null;
  const set = inRoom(w.room).filter(isOpen),
    after = set[(set.indexOf(w) + 1) % set.length],
    files = w.files || [];
  const mail = `mailto:${SITE.email}?subject=${encodeURIComponent(`Work like ${w.title}`)}&body=${encodeURIComponent(`Hi, I saw ${w.title} in your portfolio and I'd like to talk about something similar.\n\n`)}`;
  box.className = `p-${w.room}`;
  box.style.cssText = w.look ? `--bg:${w.look.bg};--ink:${w.look.ink};--pop:${w.look.pop};--face:'${w.look.font}'` : '';
  box.innerHTML = `<div class="bar"><button type="button" class="btn line close">Close</button>${set.length > 1 ? `<a class="btn line" href="${link(after)}" data-swap>Next: ${esc(after.title)}</a>` : ''}</div>
    <div class="body${files.length ? '' : ' bare'}">${files.length ? `<div class="show"><div class="art"></div>${files.length > 1 ? `<div class="tabs" role="group" aria-label="Files">${files.map((f, i) => `<button type="button" data-n="${i}">${esc(f.label || ext(f.src))}</button>`).join('')}</div>` : ''}</div>` : ''}
    <div class="text"><h2 id="ptitle" tabindex="-1">${esc(w.title)}</h2><p class="type">${esc(w.type)}</p><p class="about">${esc(w.about)}</p>
      <h3>What I did</h3><ul>${w.did.map((d) => `<li>${esc(d)}</li>`).join('')}</ul><h3>Made with</h3><p>${esc(w.tools.join(', '))}</p>${w.credit ? `<p class="credit">${esc(w.credit)}</p>` : ''}
      <div class="acts">${w.stages ? '<button type="button" class="btn line" data-stages>See the process</button>' : ''}<a class="btn" href="${esc(mail)}">Ask about work like this</a>${(w.links || []).map((l) => `<a class="btn line" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</div></div></div>${w.stages ? stages(w) : ''}`;
  const file = (n) => {
    live?.destroy();
    box.querySelectorAll('[data-n]').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
    live = show(box.querySelector('.art'), files[n], w.title, { poster: w.cover, still: still.matches });
  };
  box.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => file(+b.dataset.n)));
  box.querySelector('.close').onclick = () => box.close();
  box.querySelector('[data-stages]')?.addEventListener('click', () => {
    const top = box.querySelector('#pstages');
    top.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
    top.focus({ preventScroll: true });
  });
  if (files.length) file(0);
  if (!box.open) box.showModal();
  box.scrollTop = 0;
  box.querySelector('#ptitle').focus({ preventScroll: true });
}
export function closeWork() {
  if (box.open) box.close();
}
export function onClose(fn) {
  box.addEventListener('close', () => {
    live?.destroy();
    live = null;
    box.replaceChildren();
    fn();
  });
}
