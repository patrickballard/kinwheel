// Finding more family with your own AI: writes the request, then shows what came back for somebody to check. Nothing here goes online.

const Find = {
  FIRST: 5,
  state: null,
  /** What has been ticked and pasted so far, kept while the panel is closed and dropped when another family is opened. */
  now() {
    if (this.state?.file !== App.data.fileId)
      this.state = {
        file: App.data.fileId,
        step: 'ask',
        asked: null,
        shown: this.FIRST,
        withLiving: false,
        text: '',
        findings: null,
        ticks: new Map(),
        added: [],
      };
    return this.state;
  },
  /** Opens the panel with one empty place ticked. */
  ask(childId, slot) {
    const s = this.now();
    s.step = 'ask';
    s.asked = new Set([gapId(childId, slot)]);
    App.sel === 'find' ? drawPanel(true) : openSel('find');
  },
  move(step) {
    this.now().step = step;
    drawPanel(true);
  },
  confirm(personId) {
    const p = App.ix.get(personId);
    if (!p) return;
    commit(
      n => {
        const x = n.people.find(q => q.id === personId);
        delete x.unsure;
        if (x.status === 'found') x.status = 'checked';
        x.notes = (x.notes || '').replace(/^To check: /gm, 'Checked: ');
      },
      `${birthName(p)} is confirmed.`,
    );
  },

  /* ---- step one: who to look for, the request, the answer ---- */
  chosen(places) {
    const s = this.now(),
      real = new Set(places.map(g => g.id));
    if (s.asked) s.asked = new Set([...s.asked].filter(id => real.has(id)));
    if (!s.asked || (!s.asked.size && !s.cleared)) {
      const past = places.filter(g => !g.living);
      s.asked = new Set((past.length ? past.slice(0, this.FIRST) : places.slice(0, 3)).map(g => g.id));
    }
    return places.filter(g => s.asked.has(g.id));
  },
  placeRow(g, change) {
    const s = this.now(),
      c = App.ix.get(g.childId),
      root = App.ix.get(App.data.rootId),
      kin = g.depth < 2 ? '' : `${possessive(firstName(root))} ${greats(g.depth - 2, g.slot ? 'grandmother' : 'grandfather')}`,
      note = g.living ? `${firstName(c)} may be living, so ask the family first` : kin;
    const box = el('input', {
      type: 'checkbox',
      checked: s.asked.has(g.id),
      onchange: e => {
        e.target.checked ? s.asked.add(g.id) : s.asked.delete(g.id);
        s.cleared = !s.asked.size;
        change();
      },
    });
    return el(
      'li',
      {},
      el(
        'label',
        { class: 'find-place', style: lineStyle(g.line) },
        box,
        el('span', {}, el('b', {}, `${possessive(birthName(c))} ${slotWord(g.slot)}`), el('small', {}, note)),
      ),
    );
  },
  askPanel() {
    const s = this.now(),
      places = missingPlaces(App.data),
      first = this.chosen(places),
      last = Math.max(s.shown, ...first.map(g => places.indexOf(g) + 1));
    const rows = el('ul', { class: 'find-places' }),
      more = el('button', {
        type: 'button',
        class: 'btn quiet find-more',
        onclick: () => {
          const from = rows.children.length;
          s.shown = from + 12;
          fill();
          rows.children[from]?.querySelector('input').focus();
        },
      });
    const fill = () => {
      const n = Math.max(s.shown, rows.children.length || last);
      rows.replaceChildren(...places.slice(0, n).map(g => this.placeRow(g, refresh)));
      more.hidden = places.length <= n;
      more.textContent = `Show ${Math.min(12, places.length - n)} more`;
    };
    const copy = el('button', { type: 'button', class: 'btn solid find-wide', onclick: () => this.copy(made, preview) }),
      held = el('p', { class: 'find-small' }),
      preview = el('textarea', { class: 'find-preview', readonly: true, rows: '12', 'aria-label': 'The request' });
    const living = el('input', {
        type: 'checkbox',
        checked: s.withLiving,
        onchange: e => {
          s.withLiving = e.target.checked;
          refresh();
        },
      }),
      livingRow = el('label', { class: 'check' }, living, 'Put living people’s dates and places in too');
    let made = '';
    const refresh = () => {
      const picked = places.filter(g => s.asked.has(g.id)),
        r = writeRequest(App.data, picked, { withLiving: s.withLiving });
      made = r.text;
      preview.value = made;
      copy.disabled = !picked.length;
      copy.replaceChildren(
        icon('copy'),
        picked.length ? `Copy the request for ${count(picked.length, 'person', 'people')}` : 'Tick somebody first',
      );
      livingRow.hidden = !r.living;
      held.textContent = !r.living
        ? `It names ${count(r.people, 'person', 'people')} from your tree. None of them looks to be living.`
        : s.withLiving
          ? `It names ${count(r.people, 'person', 'people')}, with the dates and places of ${r.living} who may be living.`
          : `It names ${count(r.people, 'person', 'people')}. ${r.living} may be living, so their dates and places are left out.`;
    };
    fill();
    refresh();
    return {
      title: 'Find more family',
      head: heading('Find more family'),
      body: [
        el(
          'p',
          { class: 'lede' },
          'Use an AI you already have to look for missing people. Nothing it finds goes in until you have seen it.',
        ),
        el(
          'ol',
          { class: 'find-steps' },
          el(
            'li',
            {},
            el('h3', {}, 'Choose who is missing'),
            el(
              'p',
              { class: 'find-small' },
              'Nearest first. If you know one of these names yourself, press the empty place in the wheel.',
            ),
            rows,
            more,
          ),
          el(
            'li',
            {},
            el('h3', {}, 'Copy the request'),
            el('p', {}, 'Paste it into Claude, ChatGPT, Codex, Gemini or any AI that can open web pages.'),
            copy,
            held,
            livingRow,
            el('p', { class: 'find-small' }, 'If Claude stops with a safety message, switch it to another model and carry on.'),
            el('details', { class: 'find-read' }, el('summary', {}, 'Read it first'), preview),
            el('p', { class: 'find-small' }, 'Kinwheel sends nothing. The AI you paste it into will see these names.'),
          ),
          this.answerStep(),
        ),
      ],
    };
  },
  async copy(text, preview) {
    if (await copyText(text)) return say('Copied. Paste it into your AI.');
    preview.closest('details').open = true;
    preview.focus();
    preview.select();
    say('This browser won’t copy for you. The request is selected, so copy it yourself.');
  },
  answerStep() {
    const s = this.now(),
      wrong = el('p', { class: 'find-wrong', role: 'alert' }),
      box = el('textarea', {
        id: 'findAnswer',
        rows: '5',
        placeholder: 'Paste the whole answer here',
        spellcheck: 'false',
        'aria-describedby': 'findHelp',
      });
    box.value = s.text;
    const check = () => {
      s.text = box.value;
      const f = readFindings(s.text);
      if (!f.people.length && !f.facts.length && !f.questions.length) {
        wrong.textContent = f.problems[0];
        return;
      }
      s.findings = f;
      s.ticks = new Map();
      this.move('check');
    };
    const read = async file => {
      if (!file) return;
      if (file.size > 2e6) {
        wrong.textContent = 'That file is too big to be an answer.';
        return;
      }
      box.value = await file.text();
      check();
    };
    box.addEventListener('input', () => {
      s.text = box.value;
      wrong.textContent = '';
    });
    box.addEventListener('paste', () =>
      setTimeout(() => {
        if (box.value.trim()) check();
      }),
    );
    const li = el(
      'li',
      { class: 'find-drop' },
      el('h3', {}, 'Paste the answer'),
      el('p', { id: 'findHelp' }, 'Paste what it wrote, or drop a file here. Nothing is added until you say so.'),
      el('label', { for: 'findAnswer', class: 'sr' }, 'The answer from your AI'),
      box,
      wrong,
      el(
        'div',
        { class: 'row' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => (box.value.trim() ? check() : ((wrong.textContent = 'Paste the answer first.'), box.focus())),
          },
          'Check the answer',
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn quiet',
            onclick: () => pickFile('.json,.txt,.md,text/plain,application/json', ([f]) => read(f)),
          },
          icon('file'),
          'Choose a file',
        ),
      ),
    );
    const over = on => e => {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      li.classList.toggle('over', on);
      if (e.type === 'drop') read(e.dataTransfer.files[0]);
    };
    li.addEventListener('dragover', over(true));
    li.addEventListener('dragleave', over(false));
    li.addEventListener('drop', over(false));
    return li;
  },

  /* ---- step two: a card for everything that came back ---- */
  sourceView(x) {
    const link = safeUrl(x.url),
      site = link && new URL(link).hostname.replace(/^www\./, '');
    return el(
      'figure',
      { class: 'find-source' },
      x.words && el('blockquote', {}, `“${x.words}”`),
      el(
        'figcaption',
        {},
        link ? outLink(link, x.title || site) : x.title || 'No title',
        link && site !== x.title ? el('small', {}, site) : null,
      ),
    );
  },
  card(x, boxes, change) {
    const s = this.now(),
      f = x.finding,
      can = x.does === 'person' || x.does === 'fact',
      title = x.kind === 'fact' ? x.sub : x.title,
      sub = x.kind === 'fact' ? x.title : x.sub,
      linked = f.sources.some(q => q.url);
    const words = el('span', {}, el('b', {}, title), el('small', {}, sub));
    let top = el('div', { class: 'find-top' }, words);
    if (can) {
      const box = el('input', {
        type: 'checkbox',
        checked: x.tick,
        onchange: () => {
          x.tick = box.checked;
          change(x);
        },
      });
      boxes.set(x.key, { box, x });
      top = el('label', { class: 'find-top' }, box, words);
    }
    return el(
      'li',
      { class: 'find-card' + (can ? '' : ' off'), style: lineStyle(x.line) },
      top,
      x.detail && el('p', {}, x.detail + '.'),
      x.reason && el('p', { class: 'find-reason' }, x.reason),
      f.sources.map(q => this.sourceView(q)),
      linked ? null : el('p', { class: 'find-reason' }, 'No link was given, so nobody can check this yet.'),
      x.does === 'known' ? null : el('p', { class: 'find-sure' }, el('b', {}, cap(f.sure) + '.'), f.why && ` ${f.why}`),
      !can && x.openId && x.does !== 'wrong'
        ? el(
            'button',
            { type: 'button', class: 'btn', onclick: () => openSel('person:' + x.openId) },
            `Open ${birthName(App.ix.get(x.openId))}`,
          )
        : null,
    );
  },
  checkPanel() {
    const s = this.now(),
      items = fitFindings(App.data, s.findings),
      boxes = new Map(),
      group = (...kinds) => items.filter(x => kinds.includes(x.does)),
      can = group('person', 'fact'),
      byKey = new Map(items.map(x => [x.key, x]));
    for (const x of can) if (s.ticks.has(x.key)) x.tick = s.ticks.get(x.key);
    const add = el('button', { type: 'button', class: 'btn solid', onclick: () => this.add(can.filter(x => x.tick)) });
    const settle = x => {
      // ticking somebody brings in whoever they hang from, and drops the other answer for the same place
      if (x?.tick) {
        x.needs.forEach(k => {
          const y = byKey.get(k);
          if (y && !y.tick) {
            y.tick = true;
            settle(y);
          }
        });
        x.rivals.forEach(k => {
          const y = byKey.get(k);
          if (y?.tick) {
            y.tick = false;
            settle(y);
          }
        });
      } else if (x)
        for (const y of can)
          if (y.tick && y.needs.includes(x.key)) {
            y.tick = false;
            settle(y);
          }
    };
    const change = x => {
      settle(x);
      for (const { box, x: y } of boxes.values()) {
        box.checked = y.tick;
        s.ticks.set(y.key, y.tick);
      }
      const n = can.filter(y => y.tick).length;
      add.disabled = !n;
      add.textContent = n ? `Add ${n} to the wheel` : 'Nothing ticked';
    };
    const cards = list =>
        el(
          'ul',
          { class: 'find-cards' },
          list.map(x => this.card(x, boxes, change)),
        ),
      part = (title, list, text) =>
        list.length ? [el('h3', {}, title), text && el('p', { class: 'find-small' }, text), cards(list)] : null;
    const folded = (title, inside) => el('details', { class: 'find-read' }, el('summary', {}, title), inside),
      known = group('known'),
      body = [
        s.findings.questions.length
          ? el(
              'div',
              { class: 'note' },
              el('b', {}, 'Your AI asks'),
              el(
                'ul',
                { class: 'find-list' },
                s.findings.questions.map(q => el('li', {}, q)),
              ),
            )
          : null,
        can.length ? cards(can) : null,
        part('Different from your tree', group('clash'), 'Your tree is never changed by this.'),
        part('Doesn’t add up', group('wrong')),
        known.length ? folded(`${known.length} already in your tree`, cards(known)) : null,
        s.findings.problems.length
          ? folded(
              `${count(s.findings.problems.length, 'thing')} left out or mended`,
              el(
                'ul',
                { class: 'find-list' },
                s.findings.problems.map(p => el('li', {}, p)),
              ),
            )
          : null,
        el(
          'div',
          { class: 'find-bar' },
          can.length ? add : null,
          el('button', { type: 'button', class: 'btn', onclick: () => this.move('ask') }, 'Back'),
        ),
      ];
    change();
    const title = can.length ? `${count(can.length, 'new thing')} found` : 'Nothing new to add';
    return {
      title,
      head: heading(title),
      body: [
        el(
          'p',
          { class: 'lede' },
          can.length
            ? 'Open the links and see if you agree. New people have a dashed edge until you confirm them. ' +
                'New dates and places are marked to check in that person’s notes.'
            : 'Here is what came back, and why none of it went in.',
        ),
        body,
      ],
    };
  },
  add(chosen) {
    const s = this.now(),
      before = new Set(App.data.people.map(p => p.id)),
      next = applyFindings(App.data, chosen),
      fresh = next.people.filter(p => !before.has(p.id)).map(p => p.id),
      facts = chosen.filter(x => x.does === 'fact' && x.openId).map(x => x.openId);
    s.added = [...new Set([...fresh, ...facts])];
    s.fresh = fresh.length;
    s.before = App.data;
    s.step = 'done';
    s.text = '';
    s.asked = null;
    s.cleared = false;
    commit(
      n => {
        n.people = next.people;
        n.sources = next.sources;
      },
      `Added ${count(chosen.length, 'thing')}.`,
    );
    drawPanel(true);
  },

  /* ---- step three: what went in ---- */
  donePanel() {
    const s = this.now();
    if (App.data === s.before) {
      s.step = 'check';
      return this.checkPanel();
    } // somebody pressed Undo
    const here = s.added.filter(id => App.ix.get(id)),
      unsure = here.filter(id => App.ix.get(id).unsure),
      rest = here.filter(id => !unsure.includes(id));
    if (!here.length) {
      s.step = 'ask';
      return this.askPanel();
    }
    const title = unsure.length
        ? `${count(unsure.length, 'person', 'people')} to confirm`
        : s.fresh
          ? 'All confirmed'
          : 'Details added',
      see = () => {
        const id = here[0];
        if (App.view !== 'tree') go('tree', 'person:' + id);
        requestAnimationFrame(() => {
          if (isSmall()) closeSel();
          Tree.show('person:' + id);
        });
      };
    return {
      title,
      head: heading(title),
      body: [
        el(
          'p',
          { class: 'lede' },
          unsure.length
            ? 'They have a dashed edge in the wheel. Open each one, check its source, then say if it is right.'
            : s.fresh
              ? 'Everybody you added has been checked.'
              : 'Each person’s sources and notes say where the new details came from. Check them when you can.',
        ),
        unsure.length
          ? el(
              'div',
              { class: 'group' },
              unsure.map(id => relRow(id, `${cap(relation(App.ix, App.data.rootId, id))}`)),
            )
          : null,
        rest.length
          ? el(
              'div',
              { class: 'group' },
              el('p', {}, unsure.length || !s.fresh ? 'New details for' : 'Added'),
              rest.map(id => relRow(id)),
            )
          : null,
        el(
          'div',
          { class: 'row find-next' },
          el('button', { type: 'button', class: 'btn solid', onclick: see }, icon('target'), 'See them in the wheel'),
          el('button', { type: 'button', class: 'btn', onclick: () => this.move('ask') }, 'Look for more'),
        ),
      ],
    };
  },
};
Panels.find = () => {
  const s = Find.now();
  return s.step === 'check' && s.findings ? Find.checkPanel() : s.step === 'done' ? Find.donePanel() : Find.askPanel();
};
