// Small building blocks: elements, icons, messages, menus, pan and zoom, saving.

const $ = (s, r = document) => r.querySelector(s);
const SVG_NS = 'http://www.w3.org/2000/svg';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const isSmall = () => innerWidth <= 760;
const TOUCH = matchMedia('(pointer: coarse)').matches,
  DEVICE = TOUCH ? 'device' : 'computer'; // what to call the thing the page is open on
const CODE = 'https://github.com/patrickballard/kinwheel'; // where all of this can be read

function put(node, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style') for (const [p, x] of Object.entries(v)) node.style.setProperty(p, x);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) node.append(c); // strings always become text, never markup
  return node;
}
const el = (tag, attrs, ...kids) => put(document.createElement(tag), attrs, kids);
const sv = (tag, attrs, ...kids) => put(document.createElementNS(SVG_NS, tag), attrs, kids);

const ICONS = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM20 20l-4.8-4.8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
  target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  copy: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20c.8-3.8 3.6-6 7.5-6s6.700 2.200 7.500 6',
  file: 'M6 3h8l4 4v14H6zM14 3v5h4',
  undo: 'M4 9h10a5.500 5.500 0 0 1 0 11h-3M8 5 4 9l4 4',
  join: 'M6 4v6a4 4 0 0 0 4 4h8M14 10l4 4-4 4M6 14v6',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  event: 'M4 6h16v14H4zM4 10h16M8 4v4M16 4v4',
  info: 'M12 11v6M12 7.500v.010M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
};
const icon = name => sv('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('path', { d: ICONS[name] }));
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : null);
const outLink = (href, text) =>
  safeUrl(href)
    ? el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text, el('span', { class: 'sr' }, ' (opens in a new tab)'))
    : el('span', {}, text);
const lineStyle = line => (line == null ? {} : { '--b': `var(--b${line})`, '--m': `var(--m${line})` });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const listWords = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const count = (n, one, many = one + 's') => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/* ---- messages ---- */
let toastTimer;
function say(message, action, run) {
  clearTimeout(toastTimer);
  $('#toast').replaceChildren(
    el(
      'div',
      {},
      el('span', {}, message),
      action &&
        el(
          'button',
          {
            type: 'button',
            onclick: () => {
              hush();
              run();
            },
          },
          action,
        ),
    ),
  );
  toastTimer = setTimeout(hush, action ? 9000 : Math.max(5000, message.length * 65)); // longer words need longer to read
}
const hush = () => $('#toast').replaceChildren();

/* ---- menus ---- */
let openMenu = null;
function closeMenu(refocus) {
  if (!openMenu) return;
  const { node, button } = openMenu;
  openMenu = null;
  node.remove();
  button.setAttribute('aria-expanded', 'false');
  if (refocus) button.focus();
}
function menu(button, items, alignRight) {
  if (openMenu?.button === button) return closeMenu(true);
  closeMenu();
  hush();
  const node = el(
    'div',
    { class: 'menu', role: 'menu' },
    items.map(i =>
      i === '-'
        ? el('hr')
        : i.text
          ? el('p', {}, i.text)
          : el(
              'button',
              {
                type: 'button',
                role: 'menuitem',
                tabindex: '-1',
                onclick: () => {
                  closeMenu(true);
                  i.run();
                },
              },
              icon(i.icon),
              el('span', {}, i.label, i.hint && el('small', {}, i.hint)),
            ),
    ),
  );
  document.body.append(node);
  const r = button.getBoundingClientRect(),
    w = node.offsetWidth;
  node.style.top = r.bottom + 8 + 'px';
  node.style.left = clamp(alignRight ? r.right - w : r.left, 12, innerWidth - w - 12) + 'px';
  button.setAttribute('aria-expanded', 'true');
  openMenu = { node, button };
  const opts = [...node.querySelectorAll('button')];
  opts[0]?.focus();
  node.addEventListener('keydown', e => {
    const at = opts.indexOf(document.activeElement);
    const to = {
      ArrowDown: (at + 1) % opts.length,
      ArrowUp: (at - 1 + opts.length) % opts.length,
      Home: 0,
      End: opts.length - 1,
    }[e.key];
    if (to != null) {
      e.preventDefault();
      opts[to].focus();
    }
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    }
  });
}
addEventListener('pointerdown', e => {
  if (openMenu && !openMenu.node.contains(e.target) && !openMenu.button.contains(e.target)) closeMenu();
});

/* ---- dialogs ---- */
function dialog(className, build) {
  const d = el('dialog', { class: className }),
    from = document.activeElement;
  const close = () => d.close();
  d.addEventListener('close', () => {
    d.remove();
    if (from?.isConnected) from.focus({ preventScroll: true });
  });
  d.addEventListener('click', e => {
    if (e.target === d && d.dataset.light) close();
  });
  d.append(...[build(close, d)].flat());
  document.body.append(d);
  d.showModal();
  if (TOUCH) {
    // otherwise the first button gets a heavy ring, as if somebody had chosen it
    d.tabIndex = -1;
    d.focus();
  }
  return d;
}

/* ---- files ---- */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function pickFile(accept, use, multiple) {
  const i = el('input', { type: 'file', accept, multiple, hidden: true });
  i.addEventListener('change', () => {
    if (i.files.length) use([...i.files]);
    i.remove();
  });
  document.body.append(i);
  i.click();
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* older browsers and locked-down frames */
  }
  const t = el('textarea', { style: { position: 'fixed', opacity: '0' } });
  t.value = text;
  document.body.append(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}
/** Shrinks a photo so it can live inside the page. Rejects when the browser can’t read it. */
function readPicture(file, longest = 1800) {
  return new Promise((done, fail) => {
    const url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      const k = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight)),
        c = el('canvas', {});
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      done({ src: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      fail(new Error('unreadable'));
    };
    img.src = url;
  });
}

/* ---- keeping changes in this browser ---- */
const Store = {
  open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('kinwheel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('trees');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => {
      const tx = db.transaction('trees', mode),
        r = fn(tx.objectStore('trees'));
      tx.oncomplete = () => {
        db.close();
        ok(r.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        no(tx.error);
      };
    });
  },
  get(key) {
    return this.run('readonly', s => s.get(key)).catch(() => null);
  },
  set(key, value) {
    return this.run('readwrite', s => s.put(value, key)).then(
      () => true,
      () => false,
    );
  },
  drop(key) {
    return this.run('readwrite', s => s.delete(key)).then(
      () => true,
      () => false,
    );
  },
};

/* ---- pan and zoom, shared by the tree, the map and the picture viewer ---- */
class Zoomer {
  constructor(node, { min = 0.6, max = 6, onmove, limits }) {
    Object.assign(this, { node, min, max, onmove, limits, t: { k: 1, x: 0, y: 0 }, touched: false, points: new Map() });
    node.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1,
          p = this.at(e);
        this.by(Math.exp(-clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 0.011 : 0.0021)), p.x, p.y);
      },
      { passive: false },
    );
    node.addEventListener('pointerdown', e => {
      if (e.button) return;
      this.stop();
      this.points.set(e.pointerId, this.at(e));
      this.origin = { ...this.at(e), t: { ...this.t } };
      this.moved = false;
    });
    node.addEventListener('pointermove', e => {
      if (!this.points.has(e.pointerId)) return;
      const before = [...this.points.values()].map(p => ({ ...p })),
        now = this.at(e);
      this.points.set(e.pointerId, now);
      const after = [...this.points.values()];
      if (after.length === 1) {
        if (!this.moved && Math.hypot(now.x - this.origin.x, now.y - this.origin.y) < 5) return;
        if (!this.moved) {
          this.moved = true;
          node.setPointerCapture(e.pointerId);
          node.classList.add('dragging');
        }
        this.touched = true;
        this.set({ k: this.t.k, x: this.t.x + now.x - before[0].x, y: this.t.y + now.y - before[0].y });
      } else if (after.length === 2) {
        const mid = a => ({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }),
          gap = a => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
        const m0 = mid(before),
          m1 = mid(after);
        this.moved = true;
        this.set({ ...this.t, x: this.t.x + m1.x - m0.x, y: this.t.y + m1.y - m0.y });
        this.by(gap(after) / gap(before), m1.x, m1.y);
      }
    });
    const up = e => {
      if (!this.points.delete(e.pointerId) || this.points.size) return;
      node.classList.remove('dragging');
      if (this.moved) {
        const swallow = c => {
          c.stopPropagation();
          c.preventDefault();
        };
        node.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 60);
      }
    };
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
  }
  at(e) {
    const r = this.node.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  by(f, x = this.node.clientWidth / 2, y = this.node.clientHeight / 2) {
    const k = clamp(this.t.k * f, this.min, this.max),
      r = k / this.t.k;
    this.touched = true;
    this.set({ k, x: x - (x - this.t.x) * r, y: y - (y - this.t.y) * r });
  }
  set(t) {
    const b = this.limits?.();
    if (b) {
      const w = this.node.clientWidth,
        h = this.node.clientHeight,
        keep = 90;
      t = {
        k: t.k,
        x: clamp(t.x, keep - b.x1 * t.k, w - keep - b.x0 * t.k),
        y: clamp(t.y, keep - b.y1 * t.k, h - keep - b.y0 * t.k),
      };
    }
    this.t = t;
    this.onmove(t);
  }
  stop() {
    cancelAnimationFrame(this.raf);
  }
  glide(to, ms = 420) {
    this.stop();
    if (REDUCED.matches || document.hidden) return this.set(to);
    const from = { ...this.t },
      start = performance.now(),
      ease = p => 1 - (1 - p) ** 3,
      cx = this.node.clientWidth / 2,
      cy = this.node.clientHeight / 2;
    const step = now => {
      // move through zoom levels evenly, keeping the view centre on a straight path
      const p = clamp((now - start) / ms, 0, 1),
        e = ease(p),
        k = from.k * (to.k / from.k) ** e,
        mix = Math.abs(to.k - from.k) < 1e-9 ? e : (1 / k - 1 / from.k) / (1 / to.k - 1 / from.k);
      const wx = (cx - from.x) / from.k + ((cx - to.x) / to.k - (cx - from.x) / from.k) * mix,
        wy = (cy - from.y) / from.k + ((cy - to.y) / to.k - (cy - from.y) / from.k) * mix;
      this.set(p === 1 ? to : { k, x: cx - wx * k, y: cy - wy * k });
      if (p < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  step(f) {
    const k = clamp(this.t.k * f, this.min, this.max),
      r = k / this.t.k,
      x = this.node.clientWidth / 2,
      y = this.node.clientHeight / 2;
    this.touched = true;
    this.glide({ k, x: x - (x - this.t.x) * r, y: y - (y - this.t.y) * r }, 220);
  }
}

/* ---- text widths, for fitting names into slices ---- */
const widthOf = (() => {
  const c = document.createElement('canvas').getContext('2d'),
    seen = new Map();
  return (text, font) => {
    const k = font + '|' + text;
    if (!seen.has(k)) {
      c.font = font;
      seen.set(k, c.measureText(text).width / 100);
    }
    return seen.get(k);
  };
})();
const NAME_FONT = '600 100px Besley, Georgia',
  UI_FONT = '500 100px "Libre Franklin", sans-serif';
