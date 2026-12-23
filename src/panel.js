// The side panel: people, empty places in the wheel and map places.

const badge = (p, line, small, root) => {
  const d = p.photo && docById(p.photo);
  return el(
    'span',
    { class: 'badge' + (small ? ' small' : '') + (root ? ' root' : ''), style: lineStyle(line), 'aria-hidden': 'true' },
    d ? el('img', { src: d.src, alt: '' }) : initials(p),
  );
};
function relRow(id, note) {
  const { ix, data } = App,
    p = ix.get(id);
  return el(
    'button',
    { type: 'button', class: 'rel', onclick: () => openSel('person:' + id) },
    badge(p, lineOf(ix, data.rootId, id), true, id === data.rootId),
    el(
      'span',
      {},
      el('b', {}, birthName(p)),
      el(
        'small',
        {},
        note ??
          [
            cap(kinWord(ix, data.rootId, id) || (id === data.rootId ? 'In the middle' : '')),
            p.unsure ? 'not confirmed' : yearsText(p),
          ]
            .filter(Boolean)
            .join(', '),
      ),
    ),
  );
}
const gapRow = (childId, slot) =>
  el(
    'button',
    { type: 'button', class: 'rel', onclick: () => openSel(gapId(childId, slot)) },
    el('span', { class: 'badge small none', 'aria-hidden': 'true' }, '?'),
    el('span', {}, el('b', {}, cap(slotWord(slot))), el('small', {}, App.data.example ? 'No name given' : 'Name needed')),
  );

const Panels = {
  person(id) {
    const { ix, data } = App,
      p = ix.get(id);
    if (!p) return null;
    const root = id === data.rootId,
      line = lineOf(ix, data.rootId, id),
      first = firstName(p);
    const tabs = [['life', 'Life'], ['family', 'Family'], ['records', 'Sources'], ...(data.example ? [] : [['notes', 'Notes']])], // the example shows its notes under Life
      tab = tabs.some(t => t[0] === App.ptab) ? App.ptab : 'life';
    const unconfirmed = () =>
      el(
        'div',
        { class: 'note' },
        el('p', {}, 'Not confirmed yet. Look at the source, then say if it’s right.'),
        el(
          'div',
          { class: 'row' },
          el('button', { type: 'button', class: 'btn solid', onclick: () => Find.confirm(id) }, 'This is right'),
          el(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => {
                App.ptab = 'records';
                drawPanel();
              },
            },
            'See the source',
          ),
        ),
      );
    const parts = {
      life: () => {
        const ev = [];
        if (p.birth && (p.birth.date || p.birth.place))
          ev.push({
            date: p.birth.date,
            title: 'Born',
            text:
              [p.birth.date && cap(fmtDate(p.birth.date)), p.birth.place].filter(Boolean).join(', ') +
              (p.birth.date ? '' : '. Birth year needed'),
          });
        for (const e of p.events || [])
          ev.push({
            date: e.date,
            title: e.type,
            text: [e.date && cap(fmtDate(e.date)), e.place].filter(Boolean).join(', '),
            more: e.text,
          });
        for (const q of ix.partners(id))
          if (q.married)
            ev.push({
              date: q.married.date,
              title: `Married ${birthName(ix.get(q.id))}`,
              text: [q.married.date && cap(fmtDate(q.married.date)), q.married.place].filter(Boolean).join(', '),
            });
        for (const c of ix.children(id)) {
          const k = ix.get(c);
          ev.push({
            date: k.birth?.date,
            title: `${firstName(k)} is born`,
            text: [k.birth?.date && cap(fmtDate(k.birth.date)), k.birth?.place].filter(Boolean).join(', ') || 'Date needed',
            person: c,
          });
        }
        if (p.death)
          ev.push({
            date: p.death.date,
            title: 'Died',
            text: [p.death.date && cap(fmtDate(p.death.date)), p.death.place].filter(Boolean).join(', ') || 'Date needed',
          });
        const rank = e => (e.title === 'Born' && !parseDate(e.date) ? 0 : sortKey(e.date)),
          docs = (data.documents || []).filter(d => d.people?.includes(id));
        return [
          p.hidden ? el('p', { class: 'note' }, 'Details are hidden in this copy because this person may be living.') : null,
          p.unsure ? (data.example ? el('p', { class: 'note' }, 'Not confirmed.') : unconfirmed()) : null,
          data.example && p.notes
            ? el(
                'div',
                { class: 'about-them' },
                p.notes
                  .split('\n')
                  .filter(Boolean)
                  .map(t => el('p', {}, t)),
              )
            : null,
          docs.length
            ? el(
                'div',
                { class: 'wall', style: { gap: '12px', 'margin-bottom': '20px' } },
                docs.map(d => picture(d)),
              )
            : null,
          ev.length
            ? el(
                'ol',
                { class: 'events', style: lineStyle(line) },
                ev
                  .sort((a, b) => rank(a) - rank(b))
                  .map(e =>
                    el(
                      'li',
                      {},
                      el('b', {}, e.title),
                      el('small', {}, e.text),
                      e.more && el('p', { style: { 'font-size': '.9375rem', 'margin-top': '2px' } }, e.more),
                    ),
                  ),
              )
            : null,
          p.livingNote ? el('p', { class: 'note' }, p.livingNote) : null,
        ];
      },
      family: () => {
        const group = (t, rows) => (rows.length ? el('div', { class: 'group' }, el('p', {}, t), rows) : null),
          path = lineage(ix, data.rootId, id);
        return [
          group(
            'Parents',
            [0, 1].map(s => (p.parents?.[s] && ix.get(p.parents[s]) ? relRow(p.parents[s]) : gapRow(id, s))),
          ),
          group(
            'Partner',
            ix.partners(id).map(q => relRow(q.id)),
          ),
          group(
            'Children',
            ix.children(id).map(c => relRow(c)),
          ),
          group(
            'Brothers and sisters',
            ix.siblings(id).map(c => relRow(c)),
          ),
          path?.length > 2
            ? group(`From ${firstName(ix.get(data.rootId))} to ${first}`, [el('div', { class: 'chips' }, path.map(personChip))])
            : null,
          !data.example &&
            el(
              'div',
              { class: 'row', style: { 'margin-top': '22px' } },
              el(
                'button',
                { type: 'button', class: 'btn', onclick: () => personForm({ relation: 'child', of: id }) },
                icon('plus'),
                'Add a relative',
              ),
            ),
        ];
      },
      records: () => {
        const from = (p.sources || []).map(s => (data.sources || []).find(x => x.id === s)).filter(Boolean),
          facts = [
            ['Name', birthName(p)],
            ['Birth', [p.birth?.date && fmtDate(p.birth.date), p.birth?.place].filter(Boolean).join(', ')],
            [
              'Death',
              p.death ? [p.death.date && fmtDate(p.death.date), p.death.place].filter(Boolean).join(', ') || 'Has died' : '',
            ],
          ].filter(f => f[1]);
        return p.hidden
          ? el('p', { class: 'note' }, 'Hidden in this copy.')
          : [
              el('h3', {}, 'Where these details came from'),
              el(
                'dl',
                { class: 'facts' },
                facts.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))),
              ),
              from.length
                ? el(
                    'ul',
                    { class: 'cited' },
                    from.map(s => el('li', {}, outLink(s.url, s.title || s.url), s.note && el('small', {}, s.note))),
                  )
                : null,
              p.status === 'import'
                ? el('p', { class: 'cost' }, 'Read from a family tree file.')
                : !from.length
                  ? el('p', { class: 'cost' }, data.example ? 'No source is listed.' : 'Typed in by hand. No source yet.')
                  : null,
            ];
      },
      notes: () => {
        const t = el('textarea', {
          id: 'noteBox',
          placeholder: 'Stories, nicknames, where they lived, things to ask about',
          onchange: e =>
            commit(
              n => {
                n.people.find(x => x.id === id).notes = e.target.value;
              },
              'Note saved.',
              true,
            ),
        });
        t.value = p.notes || '';
        return [
          el('label', { for: 'noteBox', class: 'sr' }, `Notes about ${birthName(p)}`),
          t,
          el('p', { class: 'cost', style: { 'margin-top': '8px' } }, 'Notes save when you leave the box.'),
        ];
      },
    };
    const known = p.known && p.known !== p.surname ? `Known as ${p.given} ${p.known}` : '',
      rank = p.title ? cap(p.title) : '';
    const body = el(
      'div',
      { role: 'tabpanel', id: 'ptab', 'aria-label': tabs.find(t => t[0] === tab)[1] },
      [parts[tab]()].flat(4).filter(Boolean),
    );
    return {
      title: birthName(p),
      head: el(
        'div',
        { class: 'who' },
        badge(p, line, false, root),
        el(
          'div',
          {},
          heading(birthName(p)),
          el(
            'p',
            { class: 'lede', style: { 'margin-top': '4px' } },
            [root ? 'In the middle of this wheel' : relation(ix, data.rootId, id), rank, known].filter(Boolean).join('. '),
          ),
        ),
      ),
      body: [
        el(
          'div',
          { class: 'row' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn solid',
              onclick: () => {
                if (App.view !== 'tree') go('tree', 'person:' + id);
                requestAnimationFrame(() => {
                  if (isSmall()) closeSel();
                  Tree.show('person:' + id);
                });
              },
            },
            icon('target'),
            'Show in the wheel',
          ),
          !data.example &&
            el('button', { type: 'button', class: 'btn', onclick: () => personForm({ id }) }, icon('edit'), 'Edit'),
        ),
        el(
          'div',
          {
            class: 'subtabs',
            role: 'tablist',
            'aria-label': `About ${birthName(p)}`,
            onkeydown: e => {
              const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
              if (d) {
                App.ptab = tabs[(tabs.findIndex(t => t[0] === tab) + d + tabs.length) % tabs.length][0];
                drawPanel();
                $(`#panel [data-tab="${App.ptab}"]`).focus();
              }
            },
          },
          tabs.map(([k, t]) =>
            el(
              'button',
              {
                type: 'button',
                role: 'tab',
                'data-tab': k,
                'aria-selected': String(k === tab),
                'aria-controls': 'ptab',
                tabindex: k === tab ? '0' : '-1',
                onclick: () => {
                  App.ptab = k;
                  drawPanel();
                  $(`#panel [data-tab="${k}"]`).focus();
                },
              },
              t,
            ),
          ),
        ),
        body,
      ],
    };
  },

  gap(rest) {
    const cut = rest.lastIndexOf(':'),
      childId = rest.slice(0, cut),
      slot = +rest.slice(cut + 1),
      { ix, data } = App,
      c = ix.get(childId);
    if (!c || (c.parents?.[slot] && ix.get(c.parents[slot]))) return null;
    const who = `${possessive(birthName(c))} ${slotWord(slot)}`;
    return {
      title: who,
      head: el(
        'div',
        { class: 'who' },
        el('span', { class: 'badge none', 'aria-hidden': 'true' }, '?'),
        el(
          'div',
          {},
          heading(who),
          el(
            'p',
            { class: 'lede', style: { 'margin-top': '4px' } },
            relation(ix, data.rootId, childId)
              ? `${cap(slotWord(slot))} of ${possessive(firstName(ix.get(data.rootId)))} ${kinWord(ix, data.rootId, childId)}`
              : '',
          ),
        ),
      ),
      body: data.example
        ? [el('p', {}, 'No name is given for this person in the example.')]
        : [
            el('p', {}, 'Nobody has been added here yet.'),
            el(
              'div',
              { class: 'row', style: { 'margin-top': '16px' } },
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn solid',
                  onclick: () => personForm({ relation: slot ? 'mother' : 'father', of: childId }),
                },
                icon('plus'),
                'Add a name',
              ),
              el('button', { type: 'button', class: 'btn', onclick: () => Find.ask(childId, slot) }, 'Ask your AI to look'),
            ),
          ],
    };
  },

  place(key) {
    const p = placeIndex().found.find(x => x.key === key);
    if (!p) return null;
    const by = new Map();
    for (const i of p.items) (by.get(i.person) || by.set(i.person, []).get(i.person)).push(i);
    const list = el('div'),
      draw = q => {
        const rows = [...by].filter(
          ([id, items]) =>
            !q ||
            plain(birthName(App.ix.get(id)) + items.map(i => i.what + i.date).join('')).includes(plain(q)) ||
            items.some(i => String(i.date).includes(q)),
        );
        list.replaceChildren(
          ...(rows.length
            ? rows.map(([id, items]) => relRow(id, items.map(i => i.what + (i.date ? ' ' + whenPhrase(i.date) : '')).join(', ')))
            : [el('p', { class: 'lede' }, 'Nobody here matches that.')]),
        );
      };
    draw('');
    return {
      title: p.name,
      head: heading(p.name),
      body: [
        el('p', { class: 'lede' }, `${count(by.size, 'person', 'people')}, ${count(p.items.length, 'event')}`),
        el('h3', {}, 'People here'),
        by.size > 6
          ? el('input', {
              type: 'search',
              'aria-label': 'Filter by name, year or event',
              placeholder: 'Filter by name, year or event',
              oninput: e => draw(e.target.value.trim()),
            })
          : null,
        list,
      ],
    };
  },
};
const heading = t => el('h2', { id: 'panelTitle', tabindex: '-1' }, t);

let panelFrom = null;
function drawPanel(takeFocus) {
  const box = $('#panel'),
    sel = App.sel,
    cut = sel ? sel.indexOf(':') : -1,
    kind = sel ? (cut < 0 ? sel : sel.slice(0, cut)) : null;
  const made = kind && Panels[kind]?.(cut < 0 ? '' : sel.slice(cut + 1));
  if (!made) {
    const was = !box.hidden;
    box.hidden = true;
    box.replaceChildren();
    if (was && panelFrom?.isConnected) panelFrom.focus({ preventScroll: true });
    panelFrom = null;
    return false;
  }
  const top = takeFocus ? 0 : $('.panel-body', box)?.scrollTop || 0;
  if (box.hidden) panelFrom = document.activeElement;
  box.replaceChildren(
    el(
      'div',
      { class: 'panel-bar' },
      el(
        'span',
        {},
        el('button', { type: 'button', class: 'btn square quiet', 'aria-label': 'Close', onclick: closeSel }, icon('close')),
      ),
    ),
    el('div', { class: 'panel-body' }, made.head, [made.body].flat(5).filter(Boolean)),
  );
  box.hidden = false;
  $('.panel-body', box).scrollTop = top;
  if (takeFocus) $('#panelTitle')?.focus({ preventScroll: true });
  return true;
}
