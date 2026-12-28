const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
let dirty = false;
const say = (t) => { $('status').textContent = t; };
const touch = () => { dirty = true; say('Unsaved changes'); };

function field([key, label, o = {}], values) {
  const wrap = document.createElement('label');
  let input;
  if (o.options) {
    input = document.createElement('select');
    for (const v of o.options) { const [value, text] = [].concat(v); input.add(new Option(text || value || 'Not set', value)); }
  } else {
    input = document.createElement(o.type === 'textarea' ? 'textarea' : 'input');
    if (o.type && o.type !== 'textarea') input.type = o.type;
  }
  input.dataset.key = key;
  if (o.type === 'checkbox') { input.checked = !!values[key]; wrap.className = 'check'; wrap.append(input, label); return wrap; }
  input.value = values[key] ?? '';
  wrap.append(label, input);
  if (o.hint) { const s = document.createElement('small'); s.textContent = o.hint; wrap.append(s); }
  if (o.wide) wrap.className = 'wide';
  return wrap;
}

function grid(fields, values) {
  const g = document.createElement('div');
  g.className = 'grid';
  g.append(...fields.map((f) => field(f, values)));
  return g;
}

let ignored = [];
function showIgnored() {
  $('ignoredRow').hidden = !ignored.length;
  $('ignoredText').textContent = `${ignored.length} optional ${ignored.length === 1 ? 'question is' : 'questions are'} never asked.`;
}

// Answers learned for one job or degree.
function extras(list = []) {
  const box = document.createElement('div');
  box.dataset.extra = '';
  for (const x of list) {
    const row = document.createElement('div');
    row.className = 'extra';
    const rm = document.createElement('button');
    rm.type = 'button'; rm.textContent = 'Remove answer'; rm.onclick = () => { row.remove(); touch(); };
    row.append(grid([['question', 'Learned question'], ['answer', 'Your answer']], x), rm);
    box.append(row);
  }
  return box;
}

function draw(profile) {
  ignored = profile.ignored || [];
  showIgnored();
  $('sections').textContent = '';
  for (const s of JA.SCHEMA) {
    const sec = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = s.title; sec.append(h);
    if (s.note) { const p = document.createElement('p'); p.className = 'dim'; p.textContent = s.note; sec.append(p); }
    if (!s.list) { const g = grid(s.fields, profile); g.dataset.flat = ''; sec.append(g); $('sections').append(sec); continue; }
    const box = document.createElement('div');
    box.dataset.list = s.list;
    const addEntry = (values) => {
      const e = document.createElement('div');
      e.className = 'entry';
      const rm = document.createElement('button');
      rm.type = 'button'; rm.textContent = 'Remove'; rm.onclick = () => { e.remove(); touch(); };
      const a = document.createElement('div'); a.className = 'actions'; a.append(rm);
      e.append(grid(s.fields, values));
      if (s.list !== 'answers') e.append(extras(values.extra));
      e.append(a); box.append(e);
      return e;
    };
    (profile[s.list] || []).forEach(addEntry);
    const add = document.createElement('button');
    add.type = 'button'; add.textContent = s.add;
    add.onclick = () => { addEntry({}).querySelector('input').focus(); touch(); };
    const a = document.createElement('div'); a.className = 'actions'; a.append(add);
    sec.append(box, a); $('sections').append(sec);
  }
}

const read = (el) => Object.fromEntries([...el.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.type === 'checkbox' ? i.checked : i.value.trim()]));
function readEntry(e) {
  const out = read(e.querySelector('.grid'));
  const extra = [...e.querySelectorAll('[data-extra] > *')].map(read).filter((x) => x.question && x.answer);
  if (extra.length) out.extra = extra;
  return out;
}
function gather() {
  const p = { ignored };
  document.querySelectorAll('[data-flat]').forEach((g) => Object.assign(p, read(g)));
  document.querySelectorAll('[data-list]').forEach((l) => { p[l.dataset.list] = [...l.children].map(readEntry).filter((e) => Object.values(e).some((v) => v)); });
  return p;
}
function showResume(r) { $('resumeName').textContent = r ? `Saved: ${r.name}` : 'No resume saved.'; $('resumeRemove').hidden = !r; }

$('form').addEventListener('input', (e) => { if (e.target.dataset.key) touch(); });
$('form').onsubmit = async (e) => {
  e.preventDefault();
  try { await store.set({ profile: gather() }); dirty = false; say('Details saved.'); } catch { say('Could not save. Try again.'); }
};
$('resume').onchange = async ({ target }) => {
  const f = target.files[0];
  if (!f) return;
  if (f.size > 5e6) { say('That file is over 5 MB. Choose a smaller one.'); target.value = ''; return; }
  const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
  const resume = { name: f.name, type: f.type, data: url.slice(url.indexOf(',') + 1) };
  await store.set({ resume }); showResume(resume); say('Resume saved.');
};
$('resumeRemove').onclick = async () => { await store.remove('resume'); $('resume').value = ''; showResume(null); say('Resume removed.'); };
$('askAgain').onclick = () => { ignored = []; showIgnored(); touch(); };
$('autoFill').onchange = ({ target }) => store.set({ autoFill: target.checked });
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(gather(), null, 2)], { type: 'application/json' }));
  a.download = 'job-autofill-details.json'; a.click(); URL.revokeObjectURL(a.href);
};
$('import').onclick = () => $('importFile').click();
$('importFile').onchange = async ({ target }) => {
  try {
    const p = JSON.parse(await target.files[0].text());
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw 0;
    for (const l of ['experience', 'education', 'answers']) if (p[l] && !Array.isArray(p[l])) throw 0;
    draw(p); touch(); say('Details loaded. Press Save details to keep them.');
  } catch { say('That file is not a Job Autofill export.'); }
  target.value = '';
};
$('wipe').onclick = async () => {
  if (!confirm('Delete all saved details and your resume from this browser? This cannot be undone.')) return;
  await store.clear(); draw({}); showResume(null); $('autoFill').checked = false; dirty = false; say('Everything deleted.');
};
// The panel can save answers while this page is open. Keep them, along with any unsaved edits here.
chrome.storage.onChanged.addListener(({ profile }) => {
  const fresh = profile?.newValue;
  if (!fresh || JSON.stringify(fresh) === JSON.stringify(gather())) return;
  if (!dirty) { draw(fresh); return; }
  const mine = gather();
  for (const [k, v] of Object.entries(fresh)) if (typeof v === 'string' && v && !mine[k]) mine[k] = v;
  const id = (a) => `${a.section || ''}|${JA.norm(a.question)}`;
  const addNew = (to, from = []) => { const have = new Set(to.map(id)); to.push(...from.filter((a) => !have.has(id(a)))); return to; };
  addNew(mine.answers, fresh.answers);
  for (const [list, name] of [['experience', 'company'], ['education', 'school']]) for (const e of mine[list]) {
    const twin = (fresh[list] || []).find((x) => x[name] === e[name] && x.startDate === e.startDate);
    if (!twin) continue;
    for (const [k, v] of Object.entries(twin)) if (typeof v === 'string' && v && !e[k]) e[k] = v;
    if (twin.extra) e.extra = addNew(e.extra || [], twin.extra);
  }
  mine.ignored = [...new Set([...mine.ignored, ...(fresh.ignored || [])])];
  draw(mine);
});
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

store.get(['profile', 'resume', 'autoFill']).then(({ profile, resume, autoFill }) => { draw(profile || {}); showResume(resume); $('autoFill').checked = !!autoFill; });
