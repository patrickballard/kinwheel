// Photos and documents, and the picture viewer.

const allDocs = () => App.data.documents || [];
const docById = id => allDocs().find(d => d.id === id);
const srcOf = id => (App.data.sources || []).find(s => s.id === id);

/** Turns "[[brian|Brian]]" into a person link and "[^id]" into a source mark. Everything else stays plain text. */
function rich(text, cite) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(/\[\[([^|\]]+)\|([^\]]+)\]\]|\[\^([\w-]+)\]/g)) {
    out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[3]) {
      if (cite) out.push(cite(m[3]));
    } else
      out.push(
        App.ix.get(m[1])
          ? el('button', { type: 'button', class: 'person', onclick: () => openSel('person:' + m[1]) }, m[2])
          : m[2],
      );
  }
  out.push(text.slice(at));
  return out;
}
const personChip = id => {
  const p = App.ix.get(id);
  return (
    p &&
    el(
      'button',
      { type: 'button', class: 'chip', onclick: () => openSel('person:' + id) },
      el('i', { style: lineStyle(lineOf(App.ix, App.data.rootId, id)) }),
      birthName(p),
    )
  );
};
const picture = (d, extra) =>
  el(
    'button',
    { type: 'button', class: 'pic', 'aria-label': `Open ${d.title}`, onclick: () => openSel('doc:' + d.id), ...extra },
    el('img', { src: d.src, alt: d.alt || d.caption || d.title, width: d.w, height: d.h, loading: 'lazy' }),
  );

/* ---- documents ---- */
const Docs = {
  mount(view) {
    this.view = view;
    for (const t of ['dragover', 'dragleave', 'drop'])
      view.addEventListener(t, e => {
        if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
        e.preventDefault();
        $('.drop', view)?.classList.toggle('over', t === 'dragover');
        if (t === 'drop') addPictures([...e.dataTransfer.files]);
      });
  },
  draw() {
    const own = App.data.documents || [],
      { example } = App.data;
    const drop =
      !example &&
      el(
        'button',
        { type: 'button', class: 'drop', onclick: () => pickFile('image/*', addPictures, true) },
        icon('photo'),
        el('b', {}, own.length ? 'Add more' : 'Add the first family photo'),
        el('span', {}, 'Photos, certificates, letters. Drop them here or choose files.'),
      );
    const list = App.docMode === 'list';
    const table = docs =>
      el(
        'table',
        { class: 'table' },
        el(
          'thead',
          {},
          el(
            'tr',
            {},
            ['Name', 'Date', 'About'].map(t => el('th', { scope: 'col' }, t)),
          ),
        ),
        el(
          'tbody',
          {},
          docs.map(d =>
            el(
              'tr',
              {},
              el('td', {}, el('button', { type: 'button', onclick: () => openSel('doc:' + d.id) }, d.title)),
              el('td', {}, d.date ? fmtDate(d.date) : ''),
              el(
                'td',
                {},
                (d.people || [])
                  .map(i => App.ix.get(i))
                  .filter(Boolean)
                  .map(birthName)
                  .join(', ') ||
                  d.caption ||
                  '',
              ),
            ),
          ),
        ),
      );
    const wall = docs =>
      el(
        'div',
        { class: 'wall' },
        docs.map(d =>
          el(
            'figure',
            {},
            picture(d),
            el(
              'figcaption',
              {},
              d.title,
              el('small', {}, [d.date && fmtDate(d.date), d.credit?.author].filter(Boolean).join(', ')),
            ),
          ),
        ),
      );
    this.view.replaceChildren(
      el(
        'div',
        { class: 'page' },
        el(
          'header',
          {},
          el('h1', {}, 'Photos and documents'),
          el(
            'p',
            {},
            example
              ? 'Portraits of Ada’s family. Press one to see it larger.'
              : own.length
                ? 'Everything you have added.'
                : `Nothing here yet. Anything you add stays on this ${DEVICE}.`,
          ),
        ),
        own.length ? [list ? table(own) : wall(own), drop && el('div', { style: { 'margin-top': '26px' } }, drop)] : drop,
      ),
    );
  },
};

function openViewer(id) {
  const docs = allDocs();
  let at = docs.findIndex(d => d.id === id);
  if (at < 0) return;
  let zoom, img;
  const d = dialog('viewer', (close, node) => {
    const pos = el('span'),
      pane = el('div', { class: 'pane' }),
      info = el('div', { class: 'info' });
    zoom = new Zoomer(pane, {
      min: 0.02,
      max: 12,
      onmove: t => {
        if (img) img.style.transform = `translate(${t.x}px,${t.y}px) scale(${t.k})`;
      },
      limits: () => img && { x0: 0, y0: 0, x1: img.naturalWidth || docs[at].w, y1: img.naturalHeight || docs[at].h },
    });
    const fit = () => {
      const w = docs[at].w,
        h = docs[at].h,
        k = Math.min((pane.clientWidth - 48) / w, (pane.clientHeight - 48) / h);
      zoom.min = k * 0.6;
      zoom.max = Math.max(k * 10, 3);
      return { k, x: (pane.clientWidth - w * k) / 2, y: (pane.clientHeight - h * k) / 2 };
    };
    const show = () => {
      const x = docs[at];
      pos.textContent = `${at + 1} of ${docs.length}`;
      img = el('img', {
        src: x.src,
        alt: x.alt || x.caption || x.title,
        draggable: 'false',
        style: { width: x.w + 'px', height: x.h + 'px' },
      });
      pane.replaceChildren(img);
      zoom.set(fit());
      info.replaceChildren(
        ...[
          el('h2', { id: 'viewTitle' }, x.title),
          x.date && el('p', { class: 'dim' }, fmtDate(x.date)),
          x.caption && el('p', {}, x.caption),
          x.text && [el('h3', {}, 'What it says'), x.text.split('\n').map(t => el('p', {}, t))],
          (x.people || []).some(i => App.ix.get(i)) && [
            el('h3', {}, 'People'),
            el(
              'div',
              { class: 'chips' },
              x.people
                .filter(i => App.ix.get(i))
                .map(i =>
                  el(
                    'button',
                    {
                      type: 'button',
                      class: 'chip',
                      onclick: () => {
                        close();
                        openSel('person:' + i);
                      },
                    },
                    el('i', { style: lineStyle(lineOf(App.ix, App.data.rootId, i)) }),
                    birthName(App.ix.get(i)),
                  ),
                ),
            ),
          ],
          x.credit && [
            el('h3', {}, 'Credit'),
            el(
              'p',
              { class: 'dim' },
              x.credit.author,
              x.credit.licence && [', ', outLink(x.credit.licenceUrl, x.credit.licence)],
              '. ',
              outLink(x.credit.page, 'See the original'),
            ),
          ],
          !App.data.example &&
            el(
              'div',
              { class: 'row', style: { 'margin-top': '26px' } },
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn',
                  onclick: () => {
                    close();
                    docForm(x.id);
                  },
                },
                icon('edit'),
                'Edit details',
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn',
                  onclick: () => {
                    close();
                    commit(n => {
                      n.documents = n.documents.filter(q => q.id !== x.id);
                      for (const p of n.people) if (p.photo === x.id) delete p.photo;
                    }, 'Removed.');
                  },
                },
                'Remove',
              ),
            ),
        ]
          .flat(3)
          .filter(Boolean),
      );
    };
    const turn = n => {
      at = (at + n + docs.length) % docs.length;
      show();
    };
    node.setAttribute('aria-labelledby', 'viewTitle');
    node.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') turn(-1);
      if (e.key === 'ArrowRight') turn(1);
      if (e.key === '+' || e.key === '=') zoom.step(1.5);
      if (e.key === '-') zoom.step(1 / 1.5);
      if (e.key === '0') zoom.glide(fit());
    });
    const b = (name, label, run) =>
      el('button', { type: 'button', class: 'btn square', 'aria-label': label, onclick: run }, icon(name));
    requestAnimationFrame(show);
    return [
      el(
        'div',
        { class: 'bar' },
        pos,
        b('left', 'Previous', () => turn(-1)),
        b('right', 'Next', () => turn(1)),
        b('minus', 'Zoom out', () => zoom.step(1 / 1.5)),
        b('plus', 'Zoom in', () => zoom.step(1.5)),
        b('fit', 'Fit to screen', () => zoom.glide(fit())),
        b('close', 'Close', close),
      ),
      pane,
      info,
    ];
  });
  d.addEventListener('close', () => {
    if (App.sel?.startsWith('doc:')) go(App.view);
  });
}
