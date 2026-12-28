// The small panel on job pages.
(() => {
  if (document.getElementById('job-autofill-host') || window.top !== window) return;
  const JA = globalThis.JA;
  const host = document.createElement('div');
  host.id = 'job-autofill-host';
  // Closed, so the job site's scripts can't read the saved answers shown here.
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; }
    * { box-sizing: border-box; font: 14px/1.4 system-ui, sans-serif; }
    .box { --bg:#fff; --fg:#1d2733; --dim:#566372; --line:#d5dce3; --go:#14655a; --onGo:#fff; --warn:#8a4b00;
      width: 320px; max-height: 70vh; display: flex; flex-direction: column; background: var(--bg); color: var(--fg);
      border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 6px 24px #0003; }
    @media (prefers-color-scheme: dark) { .box { --bg:#1b232c; --fg:#e8edf2; --dim:#a5b1bd; --line:#38444f; --go:#6fd0bf; --onGo:#0d2a25; --warn:#f0b35f; } }
    .box[hidden], [hidden] { display: none !important; }
    header { display: flex; align-items: center; padding: 10px 8px 6px 14px; }
    header b { flex: 1; font-weight: 600; }
    main { padding: 0 14px 14px; overflow: auto; }
    button { cursor: pointer; border-radius: 7px; border: 1px solid var(--line); background: transparent; color: var(--fg); padding: 7px 12px; }
    button:focus-visible { outline: 2px solid var(--go); outline-offset: 2px; }
    button:disabled { opacity: .5; cursor: default; }
    .go { background: var(--go); border-color: var(--go); color: var(--onGo); font-weight: 600; }
    .row { display: flex; gap: 8px; margin-top: 8px; } .row button { flex: 1; }
    .plain { border: 0; padding: 4px 8px; color: var(--dim); }
    p { margin: 8px 0; } ul { list-style: none; margin: 8px 0 0; padding: 0; }
    li { border-top: 1px solid var(--line); padding: 8px 0; display: flex; gap: 8px; align-items: flex-start; }
    li div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    li .name { border: 0; padding: 0; text-align: left; font-weight: 600; }
    li .must { color: var(--warn); } li label { display: flex; gap: 6px; align-items: center; margin-top: 6px; }
    li input:not([type=checkbox]), li select { width: 100%; margin-top: 6px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--fg); }
    .many { max-height: 180px; overflow: auto; }
    li .row { flex-wrap: wrap; } li .row button { flex: 0 1 auto; padding: 5px 10px; }
    li small { display: block; color: var(--dim); font-size: 13px; }
  </style>
  <div class="box" role="region" aria-label="Job Autofill">
    <header><b>Job Autofill</b><button class="plain" id="min" aria-expanded="true">Hide</button></header>
    <main id="main">
      <div class="row"><button class="go" id="run">Fill and continue</button><button id="fill">Fill this page</button></div>
      <div class="row" id="stopRow" hidden><button id="stop">Stop</button></div>
      <p id="status" role="status">You review and submit the application yourself.</p>
      <ul id="list"></ul>
      <button class="plain" id="edit" style="padding-left:0">Edit my details</button>
    </main>
  </div>`;
  document.documentElement.append(host);
  const $ = (id) => root.getElementById(id);
  const acknowledged = new Set();
  let busy = false, marked = [], pending = [];

  function show(open) {
    $('main').hidden = !open;
    $('min').textContent = open ? 'Hide' : 'Show';
    $('min').setAttribute('aria-expanded', open);
    root.querySelector('.box').style.width = open ? '' : '190px';
  }
  async function load() {
    const { profile, resume } = await chrome.storage.local.get(['profile', 'resume']);
    return profile?.firstName ? { profile, resume } : null;
  }
  function unmark() { for (const [el, o] of marked) el.style.outline = o; marked = []; }

  // Changes the newest saved copy, so nothing saved elsewhere is lost.
  async function save(change) {
    const { profile } = await chrome.storage.local.get('profile');
    await chrome.storage.local.set({ profile: change(profile) });
  }

  // The form for one new field: a likely answer, ready to accept or change.
  function ask(item, li, div, note, data) {
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    let input, link;
    if (item.many) {
      input = make('div', { className: 'many' });
      input.setAttribute('role', 'group');
      for (const o of item.options) { const l = make('label', {}); l.append(make('input', { type: 'checkbox', value: o }), o); input.append(l); }
      const boxes = () => [...input.querySelectorAll('input')];
      Object.defineProperty(input, 'value', {
        get: () => boxes().filter((b) => b.checked).map((b) => b.value).join('; '),
        set: (v) => { const on = v.split(/;/).map(JA.norm); boxes().forEach((b) => { b.checked = on.includes(JA.norm(b.value)); }); },
      });
    } else if (item.options) {
      input = make('select', {});
      input.add(new Option('Choose an answer', ''));
      for (const o of item.options) input.add(new Option(o, o));
    } else input = make('input', { type: 'text', placeholder: 'Type your answer' });
    input.setAttribute('aria-label', `Answer for ${item.label}`);
    input.value = item.answer || '';
    if (item.canLink) {
      link = make('select', {});
      link.setAttribute('aria-label', `Saved detail for ${item.label}`);
      link.add(new Option('Type an answer', ''));
      for (const [k, l] of JA.DETAILS) { const v = JA.wantsFor(k, data.profile).find(Boolean); if (v) link.add(new Option(`${l}: ${v.slice(0, 40)}`, k)); }
      link.value = item.useKey || '';
      input.hidden = !!link.value;
      link.onchange = () => { item.touched = true; input.hidden = !!link.value; };
      div.append(link);
    }
    input.addEventListener('input', () => { item.touched = true; });
    item.offer = (v) => { // the answer was given on the page itself
      if (item.touched) return;
      if (item.options && !item.many && !item.options.includes(v)) input.add(new Option(v, v));
      input.value = v; input.hidden = false; if (link) link.value = '';
    };
    let every;
    if (item.section && !item.saveKey) {
      every = make('input', { type: 'checkbox' });
      const l = make('label', {});
      l.append(every, item.section === 'experience' ? 'Same answer for every job' : 'Same answer for all my education');
      item.everyLabel = l;
    }
    item.li = li;
    const twins = () => pending.filter((x) => x !== item && x.section && x.section === item.section && JA.norm(x.question) === JA.norm(item.question));
    const done = (x) => { pending = pending.filter((y) => y !== x); x.li.remove(); x.f.el.style.outline = ''; };
    const row = make('div', { className: 'row' });
    const act = (label, keep) => {
      const b = make('button', { textContent: label });
      b.onclick = async () => {
        if (busy) return;
        const choice = { answer: input.value.trim(), use: link?.value || '', all: !!every?.checked };
        if (!choice.answer && !choice.use) { note.textContent = 'Enter an answer first.'; input.focus(); return; }
        busy = true;
        try {
          const ok = await JA.answerOne(item, data.profile, choice);
          if (keep) { await save((p) => JA.learn(p, item, choice)); data.profile = JA.learn(data.profile, item, choice); }
          if (keep && choice.all) for (const t of twins()) if (await JA.answerOne(t, data.profile, choice)) done(t);
          pending = pending.filter((x) => x !== item);
          if (ok) { li.remove(); if (item.f) item.f.el.style.outline = ''; $('status').textContent = keep ? 'Saved for next time.' : 'Filled this time only.'; }
          else note.textContent = `${keep ? 'Saved, but it' : 'It'} could not be entered here. Answer it on the page.`;
        } finally { busy = false; }
      };
      row.append(b);
    };
    act('Save and fill', true); act('Fill once', false);
    if (!item.required) {
      const b = make('button', { textContent: 'Never ask' });
      b.onclick = async () => {
        await save((p) => ({ ...p, ignored: [...new Set([...(p.ignored || []), JA.ignoreKey(item.question, item.section)])] }));
        twins().filter((t) => !t.required).forEach(done); done(item);
      };
      row.append(b);
    }
    div.append(input);
    if (item.everyLabel) div.append(item.everyLabel);
    div.append(row);
  }

  // Notices answers typed straight into the page.
  setInterval(() => {
    if (busy) return;
    for (const item of pending) {
      const v = item.f.el.isConnected && JA.valueOf(item.f);
      if (v && v !== item.seen) { item.seen = v; item.offer(v); }
    }
  }, 700);

  // Remembers those answers. Long or sensitive ones need the button, as they may not suit the next job.
  async function keepSeen() {
    const ready = pending.filter((i) => i.seen && !i.touched && !i.sensitive && i.f.el.tagName !== 'TEXTAREA' && i.seen.length <= 120);
    pending = [];
    if (ready.length) await save((p) => ready.reduce((acc, i) => JA.learn(acc, i, { answer: i.seen }), p));
    return ready.length;
  }

  function render({ filled, items }, data) {
    unmark();
    pending = items.filter((i) => i.status === 'new');
    $('list').textContent = '';
    const order = { password: 0, manual: 1, new: 2, confirm: 3, kept: 4, info: 5 };
    for (const item of [...items].sort((a, b) => order[a.status] - order[b.status])) {
      const li = document.createElement('li'), div = document.createElement('div');
      const name = document.createElement('button'), note = document.createElement('small');
      name.className = 'name' + (item.status === 'manual' || item.status === 'password' || (item.status === 'new' && item.required) ? ' must' : '');
      name.textContent = item.label.length > 90 ? item.label.slice(0, 90) + '…' : item.label;
      note.textContent = item.status === 'confirm' ? `Your saved answer: ${item.value}` : item.note;
      name.onclick = () => { item.f?.el.scrollIntoView({ block: 'center' }); item.f?.el.focus({ preventScroll: true }); };
      div.append(name, note); li.append(div);
      if (item.status === 'new') ask(item, li, div, note, data);
      if (item.status === 'confirm') {
        const b = document.createElement('button');
        b.textContent = 'Fill';
        b.onclick = async () => {
          if (busy) return;
          b.disabled = true;
          if (await JA.confirmOne(item, data.profile)) li.remove();
          else note.textContent = `Could not enter "${item.value}". Answer it on the page.`;
        };
        li.append(b);
      }
      $('list').append(li);
      if (item.f && item.status !== 'kept' && item.status !== 'info') { const { el } = item.f; marked.push([el, el.style.outline]); el.style.outline = '2px solid #d98200'; }
    }
    const open = items.filter((i) => i.status !== 'info').length;
    return `${filled} ${filled === 1 ? 'field' : 'fields'} filled${open ? `, ${open} to check` : ''}.`;
  }

  async function start(whole) {
    if (busy) return;
    const kept = await keepSeen();
    const data = await load();
    if (!data) { $('status').textContent = 'Save your details first, using Edit my details.'; return; }
    busy = true; $('run').disabled = $('fill').disabled = true; $('stopRow').hidden = false;
    $('status').textContent = 'Filling…';
    try {
      if (whole) {
        let line = '';
        const why = await JA.run(data, (r) => { line = render(r, data); $('status').textContent = line; }, acknowledged);
        $('status').textContent = `${line} ${why}`;
      } else $('status').textContent = render(await JA.fillPage(data), data);
      if (kept) $('status').textContent += ` Remembered ${kept} ${kept === 1 ? 'answer' : 'answers'} you gave on the page.`;
    } catch (e) {
      console.error('Job Autofill', e);
      $('status').textContent = 'Something went wrong on this page. Finish it by hand or try again.';
    } finally { busy = false; $('run').disabled = $('fill').disabled = false; $('stopRow').hidden = true; }
  }

  $('run').onclick = () => start(true);
  $('fill').onclick = () => start(false);
  $('stop').onclick = () => { JA.stopped = true; $('status').textContent = 'Stopping…'; };
  $('min').onclick = () => show($('main').hidden);
  $('edit').onclick = () => chrome.runtime.sendMessage({ type: 'open-options' });
  JA.panelRoot = root; // for tests; isolated from the page

  // Optional: fill each new step as it appears.
  let last = '';
  setInterval(async () => {
    if (busy || document.hidden || !chrome.runtime?.id) return;
    const { autoFill } = await chrome.storage.local.get('autoFill');
    if (!autoFill || busy) return;
    const step = location.pathname + '|' + [...document.querySelectorAll('h1,h2')].map(JA.textOf).join('~');
    if (step === last) return;
    last = step;
    await JA.sleep(1000);
    if (JA.collect().length) start(false);
  }, 1500);
})();
