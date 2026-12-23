// node tools/check.mjs my-family/family.json     lists ids that point at nobody and lives that can't be right
import fs from 'node:fs';
import { createRequire } from 'node:module';
const load = createRequire(import.meta.url),
  { makeIndex } = load('../src/model.js'),
  { Found } = load('../src/findings.js');
const file = process.argv[2];
if (!file) throw new Error('Give the family file to check.');

const data = JSON.parse(fs.readFileSync(file, 'utf8')),
  people = data.people.map(p => ({ parents: [null, null], partners: [], events: [], ...p })),
  ix = makeIndex({ ...data, people }),
  wrong = [];
if (!ix.get(data.rootId)) wrong.push('rootId points at nobody');
for (const p of people) {
  for (const id of [...p.parents.filter(Boolean), ...p.partners.map(x => x.id)])
    if (!ix.get(id)) wrong.push(`${p.id} points at ${id}, who is missing`);
  const odd = Found.oddAmong(ix, p);
  if (odd) wrong.push(odd);
}
console.log(wrong.join('\n') || `${people.length} people, nothing wrong`);
