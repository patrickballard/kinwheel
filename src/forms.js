// Adding and editing people, events and pictures, and bringing in family tree files.

const newId = () => 'p-' + (crypto.randomUUID?.() || Math.random().toString(16).slice(2) + Date.now().toString(16)).slice(0, 12);
const field = (label, control, hint, id) => {
  control.id = id || 'f-' + label.replace(/\W+/g, '-').toLowerCase();
  return el(
    'div',
    { class: 'field' },
    el(
      'label',
      { for: control.id },
      el('span', { style: { 'font-weight': '600', 'font-size': '.9375rem', display: 'block', 'margin-bottom': '5px' } }, label),
    ),
    control,
    hint && el('small', { id: control.id + '-hint' }, hint),
  );
};
const textBox = (value = '', extra = {}) => el('input', { type: 'text', autocomplete: 'off', value, ...extra });
const choose = (options, value) =>
  el(
    'select',
    {},
    options.map(([v, t]) => el('option', { value: v, selected: v === value }, t)),
  );
/** A date box that says how it read what you typed. */
function dateBox(label, value, id) {
  const hint = 'For example 14/06/1952, June 1952, about 1920 or before 1911.',
    input = textBox(value),
    box = field(label, input, hint, id),
    small = $('small', box);
  input.setAttribute('aria-describedby', small.id);
  const check = () => {
    const v = input.value.trim(),
      d = parseDate(v),
      bad = v && !d;
    small.textContent = !v
      ? hint
      : d
        ? `Read as ${fmtDate(v)}.`
        : 'That date can’t be read. Use day, month, year, like 14/06/1952, or just a year.';
    small.className = bad ? 'bad' : '';
    bad ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
    return !bad;
  };
  input.addEventListener('input', check);
  if (value) check();
  return {
    box,
    input,
    check,
    get: () => {
      const v = input.value.trim();
      return v ? fmtDate(v) : '';
    },
  };
}
const formShell = (title, intro, fields, actions, submit) => {
  const f = el(
    'form',
    {
      class: 'form',
      novalidate: true,
      onsubmit: e => {
        e.preventDefault();
        submit();
      },
    },
    el('h2', { id: 'formTitle' }, title),
    intro && el('p', {}, intro),
    fields,
    el('div', { class: 'actions' }, actions),
  );
  return f;
};
const byName = new Intl.Collator('en-GB').compare;

/** A box for choosing one person by typing part of a name. Stays quick with thousands of people, where a long list would not. */
let pickers = 0;
function personPicker({
  people = App.data.people,
  ix = App.ix,
  value = '',
  label,
  hint,
  placeholder = 'Type a name',
  none = '',
  onpick,
  more,
}) {
  const id = 'pick-' + ++pickers,
    words = p => `${birthName(p)}${yearsText(p) ? `, ${yearsText(p)}` : ''}`,
    bare = s =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
  const input = textBox('', {
      role: 'combobox',
      'aria-expanded': 'false',
      'aria-controls': id + '-list',
      'aria-autocomplete': 'list',
      placeholder: none || placeholder,
    }),
    list = el('ul', { id: id + '-list', class: 'picks', role: 'listbox', 'aria-label': label, hidden: true });
  let now = value,
    found = [],
    at = 0,
    hay = null;
  const rest = () => {
      input.value = now ? words(ix.get(now)) : '';
    },
    shut = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    };
  const pick = p => {
    now = p.id;
    onpick ? (input.value = '') : rest();
    shut();
    api.onchange?.();
    onpick?.(p.id);
  };
  const mark = () =>
    [...list.children].forEach((c, i) => {
      c.setAttribute('aria-selected', String(i === at));
      if (i === at && found.length) input.setAttribute('aria-activedescendant', c.id);
    });
  const draw = () => {
    const q = bare(input.value)
      .split(/[\s,]+/)
      .filter(Boolean);
    if (!q.length) return shut();
    hay ||= people.map(p => [bare([birthName(p), p.given, p.surname, p.known, yearsText(p)].join(' ')), p]);
    found = [];
    for (const [t, p] of hay) if (q.every(w => t.includes(w)) && found.push(p) > 7) break;
    at = 0;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    list.replaceChildren(
      ...(found.length
        ? found.map((p, i) =>
            el(
              'li',
              {
                role: 'option',
                id: `${id}-${i}`,
                onpointerdown: e => {
                  e.preventDefault();
                  pick(p);
                },
              },
              el('b', {}, birthName(p)),
              el('small', {}, [yearsText(p), more?.(p)].filter(Boolean).join(', ')),
            ),
          )
        : [el('li', { class: 'empty' }, 'Nobody here has that name.')]),
    );
    mark();
  };
  input.addEventListener('input', draw);
  input.addEventListener('focus', () => {
    if (!onpick) input.select();
  });
  input.addEventListener('blur', () => {
    shut();
    if (none && !input.value.trim() && now) {
      now = '';
      api.onchange?.();
    }
    if (!onpick) rest();
  });
  input.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (found.length) {
        at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
        mark();
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (found[at]) pick(found[at]);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      shut();
    }
  });
  if (value) rest();
  const box = field(label, input, hint, id);
  input.after(list);
  box.classList.add('picker');
  const api = {
    box,
    input,
    get value() {
      return now;
    },
    onchange: null,
  };
  return api;
}

const RELATIONS = [
  ['father', 'Father of'],
  ['mother', 'Mother of'],
  ['child', 'Child of'],
  ['partner', 'Partner of'],
  ['sibling', 'Brother or sister of'],
];

function personForm({ id, relation: rel, of }) {
  if (App.data.example) return Start.offer();
  const p = id ? App.ix.get(id) : null,
    target = of && App.ix.get(of),
    guess = rel === 'father' && target ? target.surname : '';
  dialog('', (close, d) => {
    d.setAttribute('aria-labelledby', 'formTitle');
    const given = textBox(p?.given),
      surname = textBox(p ? p.surname : guess),
      known = textBox(p?.known),
      sex = choose(
        [
          ['', 'Not recorded'],
          ['F', 'Female'],
          ['M', 'Male'],
        ],
        p?.sex || (rel === 'mother' ? 'F' : rel === 'father' ? 'M' : ''),
      );
    const born = dateBox('Date of birth', p?.birth?.date || '', 'f-born'),
      bornAt = textBox(p?.birth?.place),
      died = dateBox('Date of death', p?.death?.date || '', 'f-died'),
      diedAt = textBox(p?.death?.place);
    const has = el('input', { type: 'checkbox', id: 'f-has-died', checked: Boolean(p && (p.death || p.living === false)) }),
      deadBox = el('div', { hidden: !(p && (p.death || p.living === false)) }, died.box, field('Place of death', diedAt));
    has.addEventListener('change', () => {
      deadBox.hidden = !has.checked;
    });
    const relSel = choose(RELATIONS, rel || 'child'),
      ofSel = personPicker({ value: of || App.data.rootId, label: 'Of' }),
      taken = el('small', { class: 'bad' });
    const slot = () => (relSel.value === 'father' ? 0 : relSel.value === 'mother' ? 1 : null);
    const clash = () => {
      const s = slot(),
        cur = s != null && App.ix.get(App.ix.get(ofSel.value)?.parents?.[s]);
      taken.textContent = cur
        ? `${birthName(App.ix.get(ofSel.value))} already has a ${slotWord(s)} in the tree: ${birthName(cur)}. Edit that person instead.`
        : '';
      return cur;
    };
    relSel.addEventListener('change', clash);
    ofSel.onchange = clash;
    const warn = el('small', { class: 'bad', role: 'alert' });
    const save = () => {
      warn.textContent = '';
      if (!given.value.trim() && !surname.value.trim()) {
        warn.textContent = 'Add at least one name.';
        return given.focus();
      }
      if (!born.check()) return born.input.focus();
      if (has.checked && !died.check()) return died.input.focus();
      if (!p && clash()) return relSel.focus();
      const b = parseDate(born.get()),
        x = has.checked && parseDate(died.get());
      if (b?.q === 'exact' && x?.q === 'exact' && sortKey(died.get()) < sortKey(born.get()) && x.y < b.y) {
        warn.textContent = 'The date of death is before the date of birth.';
        return died.input.focus();
      }
      const facts = { given: given.value.trim(), surname: surname.value.trim(), known: known.value.trim(), sex: sex.value },
        pid = p?.id || newId();
      commit(
        n => {
          let q = n.people.find(y => y.id === pid);
          if (!q) {
            q = { id: pid, parents: [null, null], partners: [], events: [], notes: '', living: null };
            n.people.push(q);
            link(n, q, relSel.value, ofSel.value, facts.sex);
          }
          Object.assign(q, facts);
          const place = bornAt.value.trim();
          q.birth = born.get() || place ? { date: born.get(), place } : undefined;
          if (has.checked) {
            q.living = false;
            const dd = died.get(),
              dp = diedAt.value.trim();
            if (dd || dp) q.death = { date: dd, place: dp };
            else delete q.death;
            if (dd) delete q.livingNote;
          } else {
            delete q.death;
            delete q.livingNote;
            if (q.living === false) q.living = null;
          }
        },
        p ? 'Saved in this browser.' : `Added ${facts.given || facts.surname}. Saved in this browser.`,
      );
      close();
      go(App.view, 'person:' + pid);
    };
    if (p || of) setTimeout(() => given.focus());
    const title = p
      ? `Edit ${birthName(p)}`
      : target && (rel === 'father' || rel === 'mother')
        ? `Add ${possessive(birthName(target))} ${rel}`
        : 'Add a person';
    return formShell(
      title,
      p ? null : 'Put in whatever you know. Everything except a name can wait.',
      [
        !p && el('div', { class: 'pair' }, field('This person is the', relSel), ofSel.box),
        !p && taken,
        el(
          'div',
          { class: 'pair' },
          field('First names', given),
          field('Surname at birth', surname, guess && !p ? 'Suggested from the child’s surname. Change it if it’s wrong.' : null),
        ),
        field('Surname used later', known, 'If it changed, for example on marriage.'),
        born.box,
        field('Place of birth', bornAt, 'Town, or as much as you know.'),
        el('div', { class: 'check' }, has, el('label', { for: 'f-has-died' }, 'This person has died')),
        deadBox,
        field('Sex', sex, 'Only used for words like mother and uncle.'),
        warn,
      ],
      [
        p &&
          p.id !== App.data.rootId &&
          el(
            'button',
            {
              type: 'button',
              class: 'btn quiet away',
              onclick: () => {
                close();
                removePerson(p.id);
              },
            },
            'Remove from tree',
          ),
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        el('button', { type: 'submit', class: 'btn solid' }, p ? 'Save changes' : 'Add to tree'),
      ],
      save,
    );
  });
}

/** Joins a new person to someone already in the tree. */
function link(n, q, rel, otherId, sex) {
  const o = n.people.find(x => x.id === otherId);
  if (!o) return;
  o.parents ||= [null, null];
  if (rel === 'father' || rel === 'mother') o.parents[rel === 'father' ? 0 : 1] = q.id;
  if (rel === 'partner') (o.partners ||= []).push({ id: q.id });
  if (rel === 'sibling') q.parents = o.parents.slice();
  if (rel === 'child') {
    const s = o.sex === 'F' ? 1 : 0,
      mates = makeIndex(n).partners(o.id);
    q.parents[s] = o.id;
    if (mates.length === 1) q.parents[1 - s] = mates[0].id;
  }
}
function removePerson(id) {
  const who = birthName(App.ix.get(id));
  go(App.view);
  commit(n => {
    n.people = n.people.filter(p => p.id !== id);
    for (const p of n.people) {
      p.parents = (p.parents || []).map(x => (x === id ? null : x));
      p.partners = (p.partners || []).filter(x => x.id !== id);
    }
  }, `Removed ${who}.`);
}

function eventForm(personId) {
  if (App.data.example) return Start.offer();
  dialog('', (close, d) => {
    d.setAttribute('aria-labelledby', 'formTitle');
    const who = personPicker({ value: personId || App.data.rootId, label: 'Who' }),
      type = choose(
        ['Marriage', 'Job', 'Home', 'Military service', 'Census', 'School', 'Baptism', 'Emigration', 'Burial', 'Other'].map(t => [
          t,
          t,
        ]),
        'Job',
      ),
      date = dateBox('When', '', 'f-when'),
      place = textBox(),
      text = el('textarea', { rows: 3, style: { 'min-height': '90px' } });
    const spouse = personPicker({ label: 'Married to', none: 'Not in the tree yet' }),
      spouseBox = spouse.box;
    spouseBox.hidden = true;
    type.addEventListener('change', () => {
      spouseBox.hidden = type.value !== 'Marriage';
    });
    return formShell(
      'Add an event',
      null,
      [who.box, field('What happened', type), spouseBox, date.box, field('Where', place), field('Details', text)],
      [
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        el('button', { type: 'submit', class: 'btn solid' }, 'Add event'),
      ],
      () => {
        if (!date.check()) return date.input.focus();
        const other = type.value === 'Marriage' && spouse.value && spouse.value !== who.value ? spouse.value : null;
        commit(n => {
          const p = n.people.find(x => x.id === who.value),
            f = { date: date.get(), place: place.value.trim() };
          if (other) {
            const back = n.people.find(x => x.id === other).partners?.find(x => x.id === p.id),
              mine = back || (p.partners ||= []).find(x => x.id === other);
            mine ? (mine.married = f) : p.partners.push({ id: other, married: f });
          } else (p.events ||= []).push({ type: type.value, ...f, text: text.value.trim() });
        }, 'Event added. Saved in this browser.');
        close();
        go(App.view, 'person:' + who.value);
      },
    );
  });
}

/* ---- pictures ---- */
async function addPictures(files) {
  if (App.data.example) return Start.offer();
  const made = [],
    failed = [];
  for (const f of files)
    try {
      made.push({
        id: 'doc-' + newId(),
        title: f.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' '),
        ...(await readPicture(f)),
        date: '',
        people: [],
        caption: '',
        text: '',
      });
    } catch {
      failed.push(f.name);
    }
  if (made.length) {
    await commit(
      n => {
        (n.documents ||= []).push(...made);
      },
      `Added ${count(made.length, 'picture')}. Saved in this browser.`,
    );
    if (made.length === 1) docForm(made[0].id);
  }
  if (failed.length) say(`${listWords(failed)} couldn’t be opened. Use a photo or a scan saved as JPG or PNG.`);
}
function docForm(id) {
  const x = App.data.documents.find(d => d.id === id);
  if (!x || App.data.example) return;
  dialog('', (close, d) => {
    d.setAttribute('aria-labelledby', 'formTitle');
    const title = textBox(x.title),
      date = dateBox('Date', x.date, 'f-doc-date'),
      cap2 = textBox(x.caption),
      text = el('textarea', { rows: 4 });
    text.value = x.text || '';
    const inIt = new Set((x.people || []).filter(i => App.ix.get(i))),
      tags = el('div', { class: 'chips' });
    const drawTags = () =>
      tags.replaceChildren(
        ...[...inIt].map(i =>
          el(
            'button',
            {
              type: 'button',
              class: 'chip',
              'aria-label': `Take ${birthName(App.ix.get(i))} out`,
              onclick: () => {
                inIt.delete(i);
                drawTags();
              },
            },
            birthName(App.ix.get(i)),
            icon('close'),
          ),
        ),
      );
    drawTags();
    const add = personPicker({
      label: 'People in it',
      placeholder: 'Type a name to add them',
      onpick: i => {
        inIt.add(i);
        drawTags();
      },
    });
    const face = personPicker({
      label: 'Use as the portrait of',
      none: 'Nobody',
      value: App.data.people.find(p => p.photo === id)?.id || '',
    });
    return formShell(
      'About this picture',
      null,
      [
        el('img', {
          src: x.src,
          alt: '',
          style: { 'max-height': '170px', width: 'auto', 'margin-top': '14px', 'border-radius': '4px' },
        }),
        field('Name', title),
        date.box,
        field('What it shows', cap2),
        add.box,
        tags,
        face.box,
        field('What it says', text, 'Copy out any writing, or a translation.'),
      ],
      [
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        el('button', { type: 'submit', class: 'btn solid' }, 'Save changes'),
      ],
      () => {
        if (!date.check()) return date.input.focus();
        commit(n => {
          const q = n.documents.find(y => y.id === id);
          Object.assign(q, {
            title: title.value.trim() || 'Untitled',
            date: date.get(),
            caption: cap2.value.trim(),
            text: text.value.trim(),
            people: [...inIt],
          });
          for (const p of n.people) if (p.photo === id) delete p.photo;
          if (face.value) n.people.find(p => p.id === face.value).photo = id;
        }, 'Saved in this browser.');
        close();
      },
    );
  });
}

/* ---- family tree files ---- */
function importTree() {
  if (App.data.example) return Start.offer();
  const use = (got, file) => joinForm(got, file?.name || got.title);
  pickFile(TREE_ACCEPT, ([file]) => TreeFile.take(file, use));
}
function joinForm({ people, sources, places }, fileName) {
  const theirs = makeIndex({ people }),
    pairs = [],
    first = p => plain((p.given || '').split(' ')[0]),
    named = new Map();
  for (const b of people) {
    const k = first(b);
    k && (named.get(k) || named.set(k, []).get(k)).push(b);
  } // only compare people who share a first name
  for (const a of App.data.people) for (const b of named.get(first(a)) || []) if (likelySame(a, b)) pairs.push([a.id, b.id]);
  if (pairs.length < 400) {
    for (const p of pairs) p.push(deepest(theirs, p[1]));
    pairs.sort((x, y) => y[2] - x[2]);
  }
  dialog('', (close, d) => {
    d.setAttribute('aria-labelledby', 'formTitle');
    const mine = personPicker({ value: pairs[0]?.[0] || App.data.rootId, label: 'Person in this tree' }),
      their = personPicker({ people, ix: theirs, value: pairs[0]?.[1] || people[0].id, label: 'The same person in the file' });
    return formShell(
      'Join a family tree file',
      `${fileName} has ${count(people.length, 'person', 'people')}. Pick one person who is in both trees and the two will be joined there.`,
      [
        pairs.length
          ? el(
              'p',
              { class: 'note', style: { 'margin-top': '14px' } },
              `${birthName(App.ix.get(pairs[0][0]))} looks like the same person in both. Check it’s right before joining.`,
            )
          : el(
              'p',
              { class: 'note', style: { 'margin-top': '14px' } },
              'Nobody has a matching name in both, so choose carefully.',
            ),
        mine.box,
        their.box,
        el(
          'p',
          { class: 'cost', style: { 'margin-top': '12px' } },
          'Details already in this tree are kept. The file only fills gaps and adds people.',
        ),
      ],
      [
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        el('button', { type: 'submit', class: 'btn solid' }, 'Join the trees'),
      ],
      () => {
        const from = App.data.fileId,
          r = joinTrees(App.data, people, mine.value, their.value, { sources, places });
        close();
        App.gens = null;
        if (App.data.fileId !== from) return;
        commit(
          n => {
            Object.assign(n, r.data);
          },
          `Added ${count(r.added, 'person', 'people')}.${r.conflicts.length ? ` ${count(r.conflicts.length, 'clash', 'clashes')} left as they were.` : ''} Saved in this browser.`,
        );
        if (r.conflicts.length)
          dialog('', c =>
            el(
              'div',
              { class: 'form' },
              el('h2', {}, 'These didn’t agree'),
              el('p', {}, 'Nothing was overwritten. Check which is right.'),
              el(
                'ul',
                { class: 'ask' },
                r.conflicts.slice(0, 40).map(t => el('li', {}, t)),
              ),
              el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn solid', onclick: c }, 'Done')),
            ),
          );
        go('tree');
      },
    );
  });
}
