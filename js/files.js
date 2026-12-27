// Shows any file inside `host`, choosing how by its type.
const KINDS = {
  image: 'jpg jpeg png webp gif svg avif',
  video: 'mp4 webm mov',
  audio: 'mp3 wav ogg',
  model: 'glb gltf',
  page: 'html',
  pdf: 'pdf',
  text: 'md txt py js ts cs cpp h json',
};
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ext = (src) => (/\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src)?.[1] || '').toLowerCase();
export const kind = (src) => Object.keys(KINDS).find((k) => KINDS[k].split(' ').includes(ext(src))) || 'other';

export function show(host, file, title, { poster, still } = {}) {
  let dead = false,
    view;
  const k = kind(file.src);
  const failed = () => {
    if (!dead)
      host.innerHTML = `${poster ? `<img src="${esc(poster)}" alt="${esc(title)}">` : ''}<p class="wait">This file didn't load. <a href="${esc(file.src)}">Open it directly</a></p>`;
  };
  const make = (tag, props) => {
    const el = Object.assign(document.createElement(tag), props);
    host.replaceChildren(el);
    return el;
  };
  host.dataset.kind = k;
  if (k === 'image') make('img', { onerror: failed, src: file.src, alt: `${title}: ${file.label || 'image'}` });
  else if (k === 'video') {
    const v = make('video', {
      onerror: failed,
      controls: true,
      muted: true,
      loop: true,
      playsInline: true,
      poster: poster || '',
      src: file.src,
    });
    v.setAttribute('aria-label', `${title}: ${file.label || 'video'}`);
    if (!still) v.play().catch(() => {});
  } else if (k === 'audio') make('audio', { onerror: failed, controls: true, src: file.src });
  else if (k === 'page') {
    host.innerHTML = `${poster ? `<img src="${esc(poster)}" alt="">` : ''}<button type="button" class="btn play">Play ${esc(title)}</button>`;
    host.querySelector('.play').onclick = () => {
      const f = make('iframe', { src: file.src, title, allow: 'fullscreen; autoplay' });
      f.onload = () => f.focus();
    };
  } else if (k === 'pdf') {
    make('iframe', { src: file.src, title });
  } else if (k === 'text')
    fetch(file.src)
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((t) => {
        if (!dead) make('pre', { textContent: t, tabIndex: 0 });
      })
      .catch(failed);
  else if (k === 'model') {
    host.innerHTML = `<p class="wait">Loading the 3D model</p>`;
    import('./viewer3d.js')
      .then((m) => m.mount(host, file.src, {}))
      .then((v) => {
        if (dead) return v.destroy();
        view = v;
        host.querySelector('.wait')?.remove();
      })
      .catch(failed);
  } else
    host.innerHTML = `<a class="btn" href="${esc(file.src)}" target="_blank" rel="noopener">Open ${esc(file.label || title)}</a>`;
  return {
    destroy() {
      dead = true;
      view?.destroy();
      host.replaceChildren();
    },
  };
}
