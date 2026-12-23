// node --test "tests/*.test.mjs"      The built page: what it tells the browser to refuse, and what goes into the copies people save.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const M = createRequire(import.meta.url)('../src/model.js'),
  at = f => path.join(path.dirname(fileURLToPath(import.meta.url)), '..', f),
  read = f => fs.readFileSync(at(f), 'utf8'),
  run = (file, ...args) => execFileSync(process.execPath, [file, ...args], { encoding: 'utf8', env: { ...process.env, SITE: undefined } });

/** Gives the test an empty folder and clears it away afterwards. */
function inFolder(work) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kin-'));
  try {
    return work(dir);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}
/** Builds the example page from a copy of everything it is made of. */
const fresh = change =>
  inFolder(dir => {
    for (const f of ['build.mjs', 'src', 'data', 'fonts']) fs.cpSync(at(f), path.join(dir, f), { recursive: true });
    change?.(dir);
    run(path.join(dir, 'build.mjs'));
    return fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  });
function checkLock(html) {
  const [, rules] = /<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html) || [],
    script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  assert.ok(rules, 'the page has no lock');
  assert.deepEqual(rules.split('; '), [
    "default-src 'none'",
    `script-src 'sha256-${createHash('sha256').update(script).digest('base64')}' 'self'`,
    "style-src 'unsafe-inline'",
    'font-src data:',
    'img-src data: blob:',
    'media-src blob:',
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ]);
}

test('the page tells the browser to refuse every connection and every other script', () => {
  checkLock(read('index.html'));
  assert.match(
    read('src/app.js'),
    /const PAGE =[^\n]*\n[^;]*location\.protocol === 'file:'[^;]*script-src file:/,
    'Safari needs a second line when the page is opened from disk, just after PAGE so that it isn’t saved twice',
  );
});

test('index.html is what node build.mjs makes', () => {
  assert.ok(fresh() === read('index.html'), 'index.html is out of date. Run node build.mjs');
});

test('Windows line endings build the same page', () => {
  const windows = dir => {
    for (const f of fs.readdirSync(path.join(dir, 'src'), { recursive: true }).filter(f => /\.(js|css|html)$/.test(f))) {
      const file = path.join(dir, 'src', f);
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
    }
  };
  assert.ok(fresh(windows) === read('index.html'));
});

test('a copy to share keeps the lock, and names nobody living in its file name', async () => {
  const app = read('src/app.js'),
    saved = [],
    person = (id, given, born, died) => ({
      id,
      given,
      surname: 'Harker',
      parents: [null, null],
      birth: { date: born, place: '' },
      ...(died ? { death: { date: died, place: '' } } : {}),
    });
  const page = vm.createContext({
    ...M,
    PAGE: read('index.html').replace('<!doctype html>\n', ''),
    App: {
      data: {
        title: 'Nell Harker’s family',
        fileId: 'tree-1',
        rootId: 'nell',
        people: [{ ...person('nell', 'Nell', '1985'), parents: ['wilf', null] }, person('wilf', 'Wilfred', '1890', '1971')],
      },
    },
    placesReady: async () => {},
    packPlaces: () => ({}),
    download: (name, body) => saved.push({ name, body }),
    say: () => {},
  });
  vm.runInContext(app.slice(app.indexOf('const today ='), app.indexOf('async function mainMenu')), page);
  await vm.runInContext('saveShareCopy()', page);
  assert.match(saved[0].name, /^our-family-to-share-[\d-]+\.html$/);
  checkLock(saved[0].body);
  const inside = await M.readFamilyFile(Buffer.from(saved[0].body), 'copy.html');
  assert.equal(inside.people.length, 2);
  assert.ok(!/nell/i.test(JSON.stringify(inside)));
});

test('tools/check.mjs finds ids that point at nobody and lives that can’t be right', () => {
  const check = people =>
    inFolder(dir => {
      fs.writeFileSync(path.join(dir, 'family.json'), JSON.stringify({ rootId: 'nell', people }));
      return run(at('tools/check.mjs'), path.join(dir, 'family.json')).trim();
    });
  const nell = { id: 'nell', given: 'Nell', parents: ['wilf', null] };
  assert.equal(check([nell, { id: 'wilf', given: 'Wilfred' }]), '2 people, nothing wrong');
  assert.equal(check([nell]), 'nell points at wilf, who is missing');
  assert.match(check([nell, { id: 'wilf', given: 'Wilfred', birth: { date: '1890' }, death: { date: '1871' } }]), /Wilfred/);
});
