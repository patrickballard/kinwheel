// The written story, shown only when a tree has one.
const Story = {
  mount(view) {
    this.view = view;
    view.addEventListener('scroll', () => this.where(), { passive: true });
  },
  draw() {
    const s = App.data.story;
    if (!s) return this.view.replaceChildren();
    const used = [];
    const cite = id => {
      if (!srcOf(id)) return null;
      let n = used.indexOf(id);
      if (n < 0) n = used.push(id) - 1;
      return el(
        'sup',
        {},
        el(
          'a',
          {
            href: '#note-' + id,
            'aria-label': `Source ${n + 1}`,
            onclick: e => {
              e.preventDefault();
              $('#note-' + id).scrollIntoView({ block: 'center', behavior: REDUCED.matches ? 'auto' : 'smooth' });
            },
          },
          n + 1,
        ),
      );
    };
    const block = b =>
      typeof b === 'string'
        ? el('p', {}, rich(b, cite))
        : b.doc && docById(b.doc)
          ? el('figure', {}, picture(docById(b.doc)), el('figcaption', {}, docById(b.doc).caption))
          : null;
    const chapters = s.chapters.map(c =>
      el('section', { id: 'ch-' + c.id }, el('h2', {}, c.title), el('p', { class: 'when' }, c.when), c.body.map(block)),
    );
    this.view.replaceChildren(
      el(
        'article',
        { class: 'story' },
        el('header', {}, el('h1', {}, s.title), el('p', {}, rich(s.intro, cite))),
        chapters,
        used.length
          ? el(
              'section',
              { id: 'ch-notes' },
              el('h2', {}, 'Sources'),
              el(
                'ol',
                { class: 'notes', style: { 'margin-top': '16px' } },
                used.map(id => {
                  const x = srcOf(id);
                  return el('li', { id: 'note-' + id }, `${x.publisher}. `, outLink(x.url, x.title), '.');
                }),
              ),
            )
          : null,
      ),
      el(
        'nav',
        { class: 'toc', 'aria-label': 'Chapters' },
        s.chapters.map(c =>
          el(
            'a',
            {
              href: '#ch-' + c.id,
              onclick: e => {
                e.preventDefault();
                $('#ch-' + c.id).scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth' });
              },
            },
            el('span', {}, c.title),
          ),
        ),
      ),
    );
    this.where();
  },
  where() {
    const secs = [...this.view.querySelectorAll('section[id]')],
      links = [...this.view.querySelectorAll('.toc a')];
    let on = 0;
    secs.forEach((s, i) => {
      if (s.getBoundingClientRect().top < innerHeight * 0.4) on = i;
    });
    links.forEach((a, i) =>
      i === Math.min(on, links.length - 1) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
    );
  },
};
