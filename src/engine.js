// Decides what to write where, page by page.
(() => {
  const JA = globalThis.JA;
  const { norm, classify, formatDate, dateParts, collect, valueOf, write, sleep, waitFor } = JA;
  const split = (s) => String(s || '').split(/[;\n]/.test(s || '') ? /[;\n]/ : /,/).map((x) => x.trim()).filter(Boolean);
  const same = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

  // Values to try for a key, best first.
  function wantsFor(key, p, entry) {
    if (entry) {
      if (key === 'current') return [entry.current ? 'yes' : 'no'];
      if (key === 'endDate' && entry.current) return [];
      if (key === 'degree') return [entry.degree, entry.level];
      if (key === 'school') return [entry.school, 'Other'];
      return [entry[key]];
    }
    const now = (p.experience || []).find((e) => e.current);
    const edu = (p.education || [])[0];
    const join = (...xs) => xs.filter(Boolean).join(', ');
    switch (key) {
      case 'fullName': return [[p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')];
      case 'phoneCode': return [p.phoneCode && p.country && `${p.country} ${p.phoneCode}`, p.country, p.phoneCode];
      case 'phoneType': return [p.phoneType];
      case 'currentCompany': return [now?.company];
      case 'currentTitle': return [now?.title];
      case 'location': return [join(p.city, p.state, p.country), join(p.city, p.country), p.city];
      case 'fullAddress': return [join(p.address1, p.address2, p.city, [p.state, p.postalCode].filter(Boolean).join(' '), p.country), join(p.address1, p.address2), p.address1];
      case 'latestSchool': return [edu?.school];
      case 'latestDegree': return [edu?.degree, edu?.level];
      case 'latestField': return [edu?.field];
      default: return [p[key]];
    }
  }

  // Groups experience/education fields into rows and pairs each row with a saved entry.
  function assignRows(fields, p) {
    for (const section of ['experience', 'education']) {
      const mine = fields.filter((f) => f.section === section && f.plan.section === section);
      const rows = [];
      let row = null;
      for (const f of mine) {
        const k = (f.plan.key || `? ${norm(f.label)}`) + (f.part || '');
        if (!row || (f.rowId ? row.id !== f.rowId : row.keys.has(k))) rows.push((row = { id: f.rowId, keys: new Set(), fields: [] }));
        row.keys.add(k); row.fields.push(f); f.row = row;
      }
      // A lone question under an "Education" heading isn't an entry. Treat it as a normal question.
      for (const r of rows.filter((x) => !x.fields.some((f) => f.plan.key))) {
        rows.splice(rows.indexOf(r), 1);
        for (const f of r.fields) { f.section = f.row = null; f.plan = classify(f, p.answers || []); }
      }
      const unused = [...(p[section] || [])];
      const nameKey = section === 'experience' ? 'company' : 'school';
      // Rows the page already filled (from a resume) keep their own entry.
      for (const r of rows) {
        const f = r.fields.find((x) => x.plan.key === nameKey);
        const v = f && valueOf(f);
        if (!v) continue;
        const i = unused.findIndex((e) => same(e[nameKey], v));
        r.taken = true;
        if (i >= 0) r.entry = unused.splice(i, 1)[0];
      }
      for (const r of rows) if (!r.taken) r.entry = unused.shift();
      fields[section] = { rows, unused };
    }
  }

  // One address box gets every part that has no box of its own on this page.
  function addressFor(f, fields, p) {
    const has = (k) => fields.some((x) => x.plan.key === k && !x.row);
    const street = [p.address1, !has('address2') && p.address2];
    const lineOnly = /line ?1|street/.test(norm(f.label)) || has('address2');
    const rest = lineOnly || has('city') || has('postalCode') ? []
      : [p.city, [!has('state') && p.state, p.postalCode].filter(Boolean).join(' '), !has('country') && p.country];
    const join = (xs) => xs.filter(Boolean).join(', ');
    return p.address1 ? [join([...street, ...rest]), join(street), p.address1] : [];
  }

  const sameQuestion = (a, f) => norm(a.question) === norm(f.label) && a.answer;
  // What was learned for this field: on this job or degree first, then for all of them.
  const learnedFor = (f, p) => ((f.row.entry.extra || []).find((a) => sameQuestion(a, f))
    || (p.answers || []).find((a) => a.section === f.plan.section && sameQuestion(a, f)))?.answer;

  function scan(p) {
    const fields = collect();
    for (const f of fields) f.plan = classify(f, p.answers || []);
    assignRows(fields, p);
    for (const f of fields) {
      const { plan } = f;
      if (plan.section) {
        const learned = f.row?.entry && learnedFor(f, p);
        if (learned && !plan.key) plan.kind = 'custom';
        if (learned) plan.answer = learned;
        f.wants = f.row?.entry ? [...(plan.key ? wantsFor(plan.key, p, f.row.entry) : []), learned].filter(Boolean) : [];
        continue;
      }
      if (plan.kind === 'custom') f.wants = plan.use ? wantsFor(plan.use, p) : [plan.answer];
      else if (plan.key === 'address1') f.wants = addressFor(f, fields, p);
      else if (plan.key && plan.key !== 'resume') f.wants = wantsFor(plan.key, p);
      if (plan.kind !== 'custom') f.wants = [...(f.wants || []), plan.answer, ...(plan.use ? wantsFor(plan.use, p) : [])];
      f.wants = (f.wants || []).filter(Boolean);
    }
    return fields;
  }

  async function fillField(f, notes) {
    const { plan, el } = f;
    let wants = f.wants;
    const isDate = /Date$/.test(plan.key || '') || plan.key === 'dob';
    if (isDate) {
      const d = dateParts(wants[0]);
      if (!d) return false;
      if (f.part) {
        if (f.part === 'day' && !d.day) return false;
        return write(f, String(Number(d[f.part])).padStart(f.part === 'year' ? 4 : 2, '0'));
      }
      if (f.type === 'select' || f.type === 'listbox') return write(f, [d.year]);
      const label = norm(f.label);
      const pattern = el.type === 'date' ? 'YYYY-MM-DD' : el.type === 'month' ? 'YYYY-MM'
        : [el.placeholder, /\(([dmy\s./-]+)\)/i.exec(f.label)?.[1]].find((x) => formatDate(wants[0], x)) || (/\byear\b/.test(label) ? 'YYYY' : '');
      const out = formatDate(wants[0], pattern);
      if (!out) return false;
      const ok = await write(f, out.text);
      if (ok && out.assumedDay) notes.push({ f, text: 'Day set to the 1st. Change it if that is wrong.' });
      return ok;
    }
    if (f.many && (plan.key === 'skills' || plan.kind === 'custom' || plan.answer || f.several)) {
      if (plan.key !== 'skills' && !/[;\n]/.test(wants[0]) && (await write(f, wants))) { if (split(wants[0]).length < 2) return true; }
      let any = false; const missed = [];
      for (const s of split(wants[0])) {
        if (JA.stopped) break;
        const live = f.el.isConnected ? f : collect().find((x) => x.sig === f.sig);
        live && (await write(live, s)) ? (any = true) : missed.push(s);
      }
      if (any && missed.length) notes.push({ f, text: `Not in the list: ${missed.join(', ')}` });
      return any;
    }
    if (plan.key === 'phone' && f.type === 'text') wants = [wants[0].replace(/[^\d]/g, '')];
    if (plan.key === 'phoneType' && f.type === 'text') return false;
    // A box with a length limit gets the longest version that fits.
    if (f.type === 'text') return write(f, wants.find((w) => !(el.maxLength > 0) || w.length <= el.maxLength) || wants[0]);
    return write(f, wants);
  }

  async function addRows(p) {
    for (const section of ['experience', 'education']) {
      for (let guard = 0; guard < 15 && !JA.stopped; guard++) {
        const s = scan(p)[section];
        if (!s.unused.length) break;
        const btn = JA.addButton(section);
        if (!btn) break;
        const n = s.rows.length;
        JA.click(btn);
        if (!(await waitFor(() => scan(p)[section].rows.length > n, 3000))) break;
      }
    }
  }

  const describe = (f) => (f.row ? `${f.label} (${f.plan.section === 'experience' ? 'job' : 'education'} ${f.row.entry ? f.row.entry.company || f.row.entry.school || '' : ''})`.replace(' )', ')') : f.label) || 'Unnamed field';

  // Fills the current page. Returns what was done and what is left.
  async function fillPage({ profile: p, resume }) {
    JA.stopped = false;
    const tries = {}, filled = new Set(), notes = [];
    if (!document.querySelector('input[type=password]')) await addRows(p);
    const waiting = (f, limit) => {
      if (!/^(fill|custom)$/.test(f.plan.kind) || (tries[f.sig] || 0) >= limit) return false;
      const now = valueOf(f);
      if (f.plan.key === 'resume') return !!resume && !now && !tries[f.sig] && !document.body.innerText.includes(resume.name);
      if (!f.wants.length) return false;
      if (f.type === 'checkbox') return !!now !== (norm(f.wants[0]) === 'yes');
      if (!now) return true;
      // Portals preselect the employer's country. That one is worth correcting.
      return f.plan.key === 'country' && !f.row && !filled.has(f.sig) && JA.bestOption([now], f.wants) < 0;
    };
    // The page is read again before every field, because answering one can redraw the rest.
    for (const limit of [1, 2]) {
      for (let guard = 0; guard < 400 && !JA.stopped; guard++) {
        const f = scan(p).find((x) => waiting(x, limit));
        if (!f) break;
        tries[f.sig] = (tries[f.sig] || 0) + 1;
        if (f.plan.key === 'resume') {
          if (f.el.accept && !f.el.accept.split(',').some((a) => resume.name.toLowerCase().endsWith(a.trim().toLowerCase()) || a.trim() === resume.type)) continue;
          JA.attach(f, resume); filled.add(f.sig);
          notes.push({ f, text: `Attached ${resume.name}. Check that the page shows it.` });
          await sleep(1200);
        } else if (await fillField(f, notes)) {
          filled.add(f.sig);
          if (f.type !== 'text') await sleep(200);
        }
      }
      await sleep(200);
    }
    return report(p, filled, notes);
  }

  // Asks about a field the saved details don't cover, with a likely answer.
  async function question(f, p, note) {
    const options = await JA.optionsOf(f);
    const known = f.plan.kind !== 'unknown' && f.plan.kind !== 'custom' && f.plan.key;
    const { section } = f.plan;
    const entry = f.row?.entry;
    // Inside an entry, look at that entry, then its siblings. Never suggest your contact details there.
    const near = JA.similarAnswer(f.label, section
      ? [...(entry.extra || []), ...(p[section] || []).flatMap((e) => e.extra || []), ...(p.answers || []).filter((a) => a.section === section)]
      : (p.answers || []).filter((a) => !a.section));
    const key = !section && !options && !known ? near?.key || JA.guessKey(f.label) : null;
    let answer = near?.answer || '';
    if (options) {
      const guess = near?.key || (section ? null : JA.guessKey(f.label));
      const i = JA.bestOption(options, [answer, ...(guess ? wantsFor(guess, p) : [])].filter(Boolean));
      answer = i < 0 ? '' : options[i];
    }
    const sensitive = f.plan.kind === 'confirm';
    return { status: 'new', label: describe(f), question: f.label, f, sig: f.sig, required: f.required, options, sensitive, note,
      // Fill a gap in My details when there is one, else remember the question itself.
      saveKey: known && !f.wants.length ? f.plan.key : null,
      section, entry, many: f.many && !!options, canLink: !section && !options && !known && !sensitive,
      answer: sensitive ? '' : answer, useKey: key && wantsFor(key, p).some(Boolean) ? key : null };
  }

  // Puts an answer on the page. `use` links to a saved detail instead of text.
  async function answerOne(item, p, { answer, use }) {
    const f = scan(p).find((x) => x.sig === item.sig);
    if (!f) return false;
    if (answer && norm(valueOf(f)) === norm(answer)) return true;
    f.several = true;
    f.wants = use ? wantsFor(use, p).filter(Boolean) : [answer];
    return f.wants.length ? fillField(f, []) : false;
  }

  // Adds an answer to the saved details. Returns the updated copy.
  const sameEntry = (a, b) => ['title', 'company', 'school', 'degree', 'startDate'].every((k) => (a[k] || '') === (b[k] || ''));
  function learn(p, item, { answer, use, all }) {
    const out = structuredClone(p);
    if (item.section) {
      const e = (out[item.section] || []).find((x) => sameEntry(x, item.entry));
      const others = (list) => (list || []).filter((a) => norm(a.question) !== norm(item.question));
      if (all) {
        for (const x of out[item.section] || []) if (x.extra) x.extra = others(x.extra);
        out.answers = [...(out.answers || []).filter((a) => !(a.section === item.section && norm(a.question) === norm(item.question))),
          { question: item.question, answer, key: '', exact: true, section: item.section }];
      } else if (e && item.saveKey) e[item.saveKey] = answer;
      else if (e) e.extra = [...others(e.extra), { question: item.question, answer }];
      return out;
    }
    if (item.saveKey && !use) { out[item.saveKey] = answer; return out; }
    const entry = { question: item.question, answer: use ? '' : answer, key: use || '', exact: true };
    out.answers = [...(out.answers || []).filter((a) => !(a.exact && !a.section && norm(a.question) === norm(item.question))), entry];
    return out;
  }

  // Optional questions someone never wants to see. Inside entries, that covers every job or degree.
  const ignoreKey = (question, section) => (section ? `${section}: ` : '') + norm(question);

  async function report(p, filled, notes) {
    const items = [];
    const add = (status, f, note, extra) => items.push({ status, label: describe(f), note, f, sig: f.sig, ...extra });
    const fields = scan(p);
    const ignored = new Set(p.ignored || []);
    const asked = new Set();
    const canAsk = (f) => {
      const q = norm(f.label);
      if (JA.stopped || !q || (f.section && !(f.plan.section && f.row?.entry)) || !/^(text|select|radio|checkbox|checks|listbox|combo|multi)$/.test(f.type) || !/^(unknown|fill|custom|confirm)$/.test(f.plan.kind)) return false;
      if (!f.required && (ignored.has(ignoreKey(q, f.plan.section)) || /\b(search|keyword|filter|middle name|extension|address line [2-9])\b/.test(q))) return false;
      const once = f.row ? `${q}|${f.section}|${p[f.section].indexOf(f.row.entry)}` : q;
      if (asked.has(once)) return false;
      asked.add(once);
      return true;
    };
    const pw = fields.filter((f) => f.type === 'password' && !f.el.value);
    if (pw.length) add('password', pw[0], pw.length > 1 || /new|conf|pwd|verify/i.test(pw[0].el.autocomplete + pw[0].ids)
      ? 'Click the password box and pick Chrome\'s suggested password. Chrome saves it for this company.'
      : 'Sign in with the password Chrome saved for this company.');
    for (const f of fields) {
      const { plan } = f, value = valueOf(f);
      if (plan.kind === 'skip' || f.type === 'password') continue;
      if (plan.kind === 'consent') { if (!value) add('manual', f, 'Read this and tick it yourself.'); continue; }
      if (plan.kind === 'confirm') {
        if (value) continue;
        if (f.wants.length) add('confirm', f, '', { value: f.wants[0] });
        else if (canAsk(f)) items.push(await question(f, p, 'Sensitive. If saved, it is still only filled when you click Fill.'));
        else if (f.required) add('manual', f, 'Sensitive question. Answer it yourself.');
        continue;
      }
      if (value && filled.has(f.sig) && (plan.kind === 'custom' || plan.answer)) add('info', f, `Used your saved answer: ${value.slice(0, 80)}`);
      if (value) {
        if (!filled.has(f.sig) && plan.kind === 'fill' && f.wants.length && !f.many && !/^(checkbox|file)$/.test(f.type) && !/Date$/.test(plan.key)
          && !f.wants.some((w) => same(w, value) || JA.bestOption([value], w) === 0)
          && !(plan.key === 'phone' && value.replace(/\D/g, '').endsWith(f.wants[0].replace(/\D/g, ''))))
          add('kept', f, `The page already had "${value.slice(0, 60)}". Your saved answer is "${f.wants[0].slice(0, 60)}".`);
        continue;
      }
      if (f.type === 'checkbox' && (plan.key || f.wants.length)) continue; // deliberately left unticked
      if (canAsk(f) && !/Date$/.test(plan.key || '')) {
        items.push(await question(f, p, f.wants.length ? `Could not enter "${f.wants[0].slice(0, 60)}" here. What should it be?` : 'New field. What should it be?'));
        continue;
      }
      if (f.required) add('manual', f, plan.kind === 'never' ? 'Never filled automatically.' : f.wants.length ? `Could not enter "${f.wants[0].slice(0, 60)}".` : 'No saved answer for this.');
      else if (f.wants.length) add('kept', f, `Could not enter "${f.wants[0].slice(0, 60)}". This field is optional.`);
    }
    for (const s of ['experience', 'education']) {
      const { rows, unused } = fields[s];
      if (rows.length && unused.length) items.push({ status: 'kept', label: s === 'experience' ? 'Work experience' : 'Education', note: `${unused.length} saved entries were not added. Add them by hand if the form allows.`, sig: s });
    }
    for (const n of notes) {
      const f = fields.find((x) => x.sig === n.f.sig);
      if (f) add('kept', f, n.text);
    }
    return { filled: filled.size, items };
  }

  async function confirmOne(item, p) {
    const f = scan(p).find((x) => x.sig === item.sig);
    return f ? fillField(f, []) : false;
  }

  const stepKey = () => location.pathname + location.search + '|' + collect().map((f) => f.sig).join('~')
    + '|' + [...document.querySelectorAll('h1,h2,h3')].map(JA.textOf).join('~');

  // Fill, press Next, repeat. Stops at anything the person must look at, and never submits.
  async function run(data, onPage, acknowledged) {
    for (let page = 0; page < 12; page++) {
      const result = await fillPage(data);
      onPage(result);
      if (JA.stopped) return 'Stopped.';
      if (result.items.some((i) => i.status === 'password')) return 'Finish signing up or signing in, then press Fill and continue again.';
      if (result.items.some((i) => i.status === 'manual' || (i.status === 'new' && i.required))) return 'Answer the items below, then press Fill and continue again.';
      const open = result.items.filter((i) => i.status !== 'info');
      const mark = `${stepKey()}::${open.map((i) => i.sig + i.status).join()}`;
      if (open.length && !acknowledged.has(mark)) {
        acknowledged.add(mark);
        return 'Check the items below. Press Fill and continue again to move on.';
      }
      const next = JA.nextButton();
      if (!next) return 'No Next button here. Review everything, then submit it yourself.';
      const before = stepKey();
      JA.click(next);
      const moved = await waitFor(() => JA.stopped || stepKey() !== before || JA.pageError(), 15000);
      if (JA.stopped) return 'Stopped.';
      if (!moved) return 'The page did not move on. Check it for errors.';
      await sleep(1200); // let the next step finish drawing
      if (JA.pageError()) return 'The page reports an error. Fix it, then press Fill and continue again.';
      if (!collect().length) return 'Nothing left to fill. Review everything, then submit it yourself.';
    }
    return 'Stopped after 12 pages. Check where you are.';
  }

  Object.assign(JA, { wantsFor, ignoreKey, answerOne, learn, fillPage, run, confirmOne, stepKey });
})();
