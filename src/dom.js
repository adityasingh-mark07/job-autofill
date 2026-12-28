// Reads form fields off the page and writes values into them.
(() => {
  const JA = globalThis.JA;
  const { norm, bestOption, sectionOf } = JA;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(fn, ms = 2500) {
    const end = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(80);
    }
  }

  // Document order, including open shadow roots (newer SAP pages use them).
  function* walk(root) {
    for (const el of root.children || []) {
      if (el.id === 'job-autofill-host' || /^(SCRIPT|STYLE|SVG|NOSCRIPT)$/i.test(el.tagName)) continue;
      yield el;
      if (el.shadowRoot) yield* walk(el.shadowRoot);
      yield* walk(el);
    }
  }

  const visible = (el) => {
    if (!el.getClientRects().length) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const text = (el) => (el?.innerText ?? el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const clean = (s) => String(s || '').replace(/\*/g, '').replace(/\s+/g, ' ').replace(/[:\s]+$/, '').trim();
  const parentOf = (el) => el.parentElement || el.getRootNode()?.host || null;
  const FORM_FIELD = '[data-automation-id^="formField"]';
  const CONTROL = 'input:not([type=hidden]):not([type=button]):not([type=submit]),select,textarea,button[aria-haspopup=listbox],[role=combobox],[role=checkbox],[role=radio],[role=switch]';
  const CHOICE_LIST = '[role=listbox],[role=option],[role=menu],[data-automation-id="promptLeafNode"]';
  const isNativeCheck = (el) => el.tagName === 'INPUT' && /^(checkbox|radio)$/.test(el.type);
  const isOn = (el) => (isNativeCheck(el) ? el.checked : el.getAttribute('aria-checked') === 'true');

  function byIds(el, attr) {
    const root = el.getRootNode();
    return (el.getAttribute(attr) || '').split(/\s+/).filter(Boolean)
      .map((id) => text(root.getElementById?.(id))).filter(Boolean).join(' ');
  }

  // Text that sits before a control in the smallest box holding only that control.
  function textBefore(el, own) {
    let box = parentOf(el);
    for (let i = 0; box && i < 6; i++, box = parentOf(box)) {
      if (box === document.body || [...box.querySelectorAll(CONTROL)].some((c) => !own.some((o) => o === c || o.contains(c) || c.contains(o)))) return '';
      if (!box.contains(el)) { const t = box.getAttribute('label') || ''; if (t) return t; continue; }
      const r = document.createRange();
      r.setStart(box, 0);
      r.setEndBefore(el);
      const t = r.toString().replace(/\s+/g, ' ').trim();
      if (clean(t)) return t.slice(-200);
    }
    return '';
  }

  function hostLabel(el) {
    const host = el.getRootNode()?.host;
    if (!host) return '';
    const root = host.getRootNode();
    return host.getAttribute('accessible-name') || host.getAttribute('label') || host.getAttribute('aria-label')
      || (host.id && text(root.querySelector(`[for="${CSS.escape(host.id)}"]`))) || '';
  }

  function labelOf(el, own = [el]) {
    const ff = el.closest(FORM_FIELD);
    const group = own.length > 1;
    const options = [
      () => ff && text(ff.querySelector('legend') || (group ? ff.querySelector('label:not([for])') : ff.querySelector('label'))),
      () => group && text(el.closest('fieldset')?.querySelector('legend')),
      () => { const g = group && el.closest('[role=radiogroup],[role=group]'); return g && (byIds(g, 'aria-labelledby') || g.getAttribute('aria-label')); },
      () => !group && el.labels && text(el.labels[0]),
      () => !group && byIds(el, 'aria-labelledby'),
      () => !group && el.getAttribute('aria-label'),
      () => hostLabel(el),
      () => textBefore(el, own),
      () => !group && (el.title || el.placeholder),
    ];
    for (const o of options) { const v = o(); if (clean(v)) return { raw: v, label: clean(v) }; }
    return { raw: '', label: '' };
  }
  const optionLabel = (el) => clean(text(el.labels?.[0]) || el.getAttribute('aria-label') || byIds(el, 'aria-labelledby') || text(el) || text(el.nextElementSibling) || el.value || '');

  // Portals build dropdowns, tick boxes and radios from plain elements with a role, often with a
  // hidden input inside. The element with the role is the real control; the hidden input is not.
  function typeOf(el) {
    const role = el.getAttribute('role');
    const input = el.tagName === 'INPUT';
    if (role !== 'combobox' && el.closest(CHOICE_LIST)) return null; // a choice inside an open list
    const outer = el.parentElement?.closest('[role=combobox],[role=checkbox],[role=radio],[role=switch]');
    if (outer && typeOf(outer)) return null;
    if (!input && role === 'combobox') {
      if (el.tagName === 'SELECT') return 'select';
      const typed = [...el.querySelectorAll('input')].some((i) => i.type !== 'hidden' && i.getAttribute('aria-hidden') !== 'true' && !i.readOnly && visible(i));
      return typed ? null : 'listbox';
    }
    if (!input && (role === 'checkbox' || role === 'switch')) return 'checkbox';
    if (!input && role === 'radio') return 'radio';
    if (el.tagName === 'SELECT') return 'select';
    if (el.tagName === 'TEXTAREA') return 'text';
    if (el.tagName === 'BUTTON') return el.getAttribute('aria-haspopup') === 'listbox' ? 'listbox' : null;
    if (!input) return null;
    if (/^(hidden|button|submit|reset|image|range|color)$/.test(el.type)) return null;
    if (/^(radio|checkbox|file|password)$/.test(el.type)) return el.type;
    if (el.getAttribute('aria-hidden') === 'true') return null;
    if (el.closest('[data-automation-id="multiSelectContainer"],[data-uxi-widget-type="selectinput"]')) return 'multi';
    if (role === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox' || el.getAttribute('aria-autocomplete') === 'list') return el.readOnly ? 'listbox' : 'combo';
    return 'text';
  }
  const takesMany = (el) => /multi/i.test(el.getAttribute('aria-roledescription') || '') || el.getAttribute('aria-multiselectable') === 'true';

  function datePart(el) {
    const m = /dateSection(Month|Day|Year)/.exec(`${el.id} ${el.dataset.automationId || ''}`);
    return m ? m[1].toLowerCase() : null;
  }

  // Several tick boxes under one question ("Select all that apply") are one field.
  function joinCheckboxes(fields) {
    const groups = new Map();
    for (const f of fields) {
      if (f.type !== 'checkbox') continue;
      const g = f.el.closest('fieldset,[role=group]');
      if (g && (text(g.querySelector('legend')) || byIds(g, 'aria-labelledby') || g.getAttribute('aria-label'))) groups.set(g, [...(groups.get(g) || []), f]);
    }
    for (const [g, list] of groups) {
      if (list.length < 2 || fields.some((f) => !list.includes(f) && g.contains(f.el))) continue;
      list[0].type = 'checks'; list[0].many = true; list[0].els = list.map((f) => f.el);
      for (const f of list.slice(1)) fields.splice(fields.indexOf(f), 1);
    }
  }

  function collect() {
    const fields = [];
    const radios = new Map();
    let heading = '', section = null;
    for (const el of walk(document.body)) {
      if (/^H[1-6]$/.test(el.tagName) || el.getAttribute('role') === 'heading') {
        const t = text(el);
        if (t && visible(el)) { heading = t; section = sectionOf(t); }
        continue;
      }
      const type = typeOf(el);
      if (!type || el.disabled || el.getAttribute('aria-disabled') === 'true' || (el.readOnly && type === 'text')) continue;
      const loose = /^(radio|checkbox|file)$/.test(type); // these are often hidden behind styled ones
      if (!(visible(el) || (loose && parentOf(el) && [parentOf(el), parentOf(parentOf(el))].some((p) => p && visible(p))))) continue;

      const group = type === 'radio' ? el.name || el.closest('[role=radiogroup]') || el.parentElement : null;
      if (group) {
        const known = radios.get(group);
        if (known) { known.els.push(el); continue; }
      }
      const f = { type, el, els: [el], heading, section, part: datePart(el), many: type === 'multi' || (/^(combo|listbox)$/.test(type) && takesMany(el)) };
      if (group) radios.set(group, f);
      fields.push(f);
    }
    joinCheckboxes(fields);
    for (const f of fields) {
      const { el } = f;
      const l = f.els.length > 1 && f.type === 'checks' && text(el.closest('fieldset')?.querySelector('legend'))
        ? { raw: text(el.closest('fieldset').querySelector('legend')), label: clean(text(el.closest('fieldset').querySelector('legend'))) } : labelOf(el, f.els);
      f.label = l.label;
      const ff = el.closest(FORM_FIELD);
      f.ids = [el.id, el.name, el.dataset.automationId, ff?.dataset.automationId?.replace('formField-', '')].filter(Boolean).join(' ');
      const wd = /(workExperience|education)-(\d+)/i.exec(f.ids);
      if (wd) { f.section = wd[1].toLowerCase() === 'education' ? 'education' : 'experience'; f.rowId = wd[2]; }
      else for (let g = el.closest('[role=group],[role=region],fieldset'); g; g = g.parentElement?.closest('[role=group],[role=region],fieldset')) {
        const s = sectionOf(byIds(g, 'aria-labelledby') || g.getAttribute('aria-label'));
        if (s) { f.section = s; break; }
      }
      f.required = f.els.some((e) => e.required || e.getAttribute('aria-required') === 'true')
        || el.closest('[role=radiogroup]')?.getAttribute('aria-required') === 'true'
        || /\*/.test(l.raw) || /\brequired$/i.test(l.raw) || /\brequired\b/i.test((type => type === 'listbox' ? el.getAttribute('aria-label') || '' : '')(f.type));
      f.sig = [f.type, f.section, f.rowId, f.part, norm(f.label), /\d{3,}|:/.test(f.ids) ? '' : f.ids].join('|');
    }
    // Same signature twice on a page (repeated rows): number them.
    const seen = {};
    for (const f of fields) { seen[f.sig] = (seen[f.sig] || 0) + 1; f.sig += '#' + seen[f.sig]; }
    return fields;
  }

  const EMPTY = /^(select( one)?|please select|choose( one)?|no selection|none selected|search|any|)$/;
  // The input can itself carry the widget marker, so look for the outer container first.
  const multiBox = (el) => el.closest('[data-automation-id="multiSelectContainer"]') || el.closest(FORM_FIELD) || el.parentElement;
  // The smallest box around a control that holds no other control.
  function boxOf(el) {
    let box = el;
    for (let i = 0; i < 5; i++) {
      const up = parentOf(box);
      if (!up || up === document.body || [...up.querySelectorAll(CONTROL)].some((c) => c !== el && !el.contains(c) && !c.contains(el) && c.getAttribute('aria-hidden') !== 'true' && !c.closest(CHOICE_LIST))) break;
      box = up;
    }
    return box;
  }
  // Text shown for a dropdown built from plain elements.
  function pickedText(el) {
    if (el.tagName === 'INPUT') return el.value;
    if (el.tagName === 'BUTTON') return text(el);
    const inner = el.querySelector('input:not([type=hidden])');
    if (inner) return inner.value;
    if (text(el)) return text(el);
    const copy = el.parentElement.cloneNode(true);
    copy.querySelectorAll('[role=listbox],[role=option],[role=combobox],label,button,input').forEach((x) => x.remove());
    return copy.textContent;
  }
  function valueOf(f) {
    const { el } = f;
    if (f.type === 'radio') { const c = f.els.find(isOn); return c ? optionLabel(c) : ''; }
    if (f.type === 'checks') return f.els.filter(isOn).map(optionLabel).join('; ');
    if (f.type === 'checkbox') return isOn(el) ? 'Yes' : '';
    if (f.type === 'file') return el.files?.length ? el.files[0].name : '';
    if (f.type === 'multi') return [...multiBox(el).querySelectorAll('[data-automation-id="selectedItem"]')].map(text).join('; ');
    if (f.type === 'combo' && f.many) return [...boxOf(el).querySelectorAll('[role=option]')].map(text).filter(Boolean).join('; ');
    const v = f.type === 'select' ? (el.value === '' ? '' : text(el.selectedOptions[0])) : f.type === 'listbox' ? pickedText(el).trim() : el.value.trim();
    return EMPTY.test(norm(v)) ? '' : v;
  }

  // The page may redraw a field while it is being filled: read the current copy.
  const shown = (f) => valueOf(f.el.isConnected ? f : collect().find((x) => x.sig === f.sig) || f);

  const fire = (el, type, Ctor = Event, init = {}) => el.dispatchEvent(new Ctor(type, { bubbles: true, composed: true, ...init }));
  function setText(el, value, { blur = true } = {}) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus({ preventScroll: true });
    // The prototype setter, so frameworks that track the value notice the change.
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    fire(el, 'input', InputEvent, { data: value, inputType: 'insertText' });
    if (!blur) return;
    fire(el, 'change');
    if (el.getRootNode().activeElement === el && document.hasFocus()) el.blur();
    else { fire(el, 'blur', FocusEvent, { bubbles: false }); fire(el, 'focusout', FocusEvent); }
  }
  // A full press, as a mouse makes it. Some portals listen for the press, some for the click.
  function click(el) {
    el.scrollIntoView?.({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window, cancelable: true, detail: 1 };
    fire(el, 'pointerdown', PointerEvent, { ...at, buttons: 1, pointerId: 1, isPrimary: true, pointerType: 'mouse' });
    fire(el, 'mousedown', MouseEvent, { ...at, buttons: 1 });
    fire(el, 'pointerup', PointerEvent, { ...at, pointerId: 1, isPrimary: true, pointerType: 'mouse' });
    fire(el, 'mouseup', MouseEvent, at);
    el.click();
  }
  const key = (el, k) => { for (const t of ['keydown', 'keyup']) fire(el, t, KeyboardEvent, { key: k, code: k, keyCode: k === 'Enter' ? 13 : 27, which: k === 'Enter' ? 13 : 27, cancelable: true }); };

  const OPTION = '[role=option],[data-automation-id="promptOption"]';
  // Choices on the page before a list was opened belong to other fields.
  let others = new Set();
  const noteOthers = (el) => { others = new Set(); if (el.getAttribute('aria-expanded') !== 'true') others = new Set(openOptions(el)); };
  function openOptions(el) {
    const root = el.getRootNode();
    let found = [];
    for (const id of `${el.getAttribute('aria-controls') || ''} ${el.getAttribute('aria-owns') || ''}`.split(/\s+/)) {
      const list = id && root.getElementById?.(id);
      if (list) found.push(...[...list.querySelectorAll(OPTION)].filter(visible));
    }
    if (!found.length) {
      const own = boxOf(el);
      for (const e of walk(document.body)) {
        if (!e.matches(OPTION) || others.has(e) || !visible(e) || own.contains(e)) continue; // choices already made sit inside the field
        if (e.closest('[data-automation-id="selectedItemList"],[data-automation-id="selectedItem"]')) continue;
        found.push(e);
      }
    }
    return found.filter((e) => !found.some((o) => o !== e && o.contains(e)));
  }
  const optText = (o) => text(o) || o.getAttribute('aria-label') || o.dataset.automationLabel || '';
  const pick = (el, wants) => { const o = openOptions(el); const i = bestOption(o.map(optText), wants); return i < 0 ? null : o[i]; };

  const NOT_YET = /^(no data|no items?|no results?|loading|please wait|)$/;
  const ready = (el) => openOptions(el).some((o) => !NOT_YET.test(norm(optText(o))));

  // Opens a list. Some only react to the arrow or box inside them, and some load from a server.
  async function openList(el) {
    if (ready(el) && el.getAttribute('aria-expanded') === 'true') return true;
    const inner = el.tagName === 'INPUT' || el.tagName === 'BUTTON' ? [] : [...el.querySelectorAll('button,[role=button]')].slice(0, 1);
    const arrows = el.tagName === 'BUTTON' || inner.length ? [] : [...boxOf(el).querySelectorAll('button,[role=button]')].filter((b) => b !== el && visible(b)).slice(-2).reverse();
    for (const t of [...inner, el, ...arrows]) {
      click(t);
      if (await waitFor(() => ready(el), inner.length ? 6000 : 1500)) return true;
    }
    return false;
  }
  async function closeList(el) {
    if (!openOptions(el).length) return;
    const at = document.activeElement && document.activeElement !== document.body ? document.activeElement : el;
    key(at, 'Escape'); if (at !== el) key(el, 'Escape');
    if (await waitFor(() => !openOptions(el).length, 400)) return;
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click']) fire(document.body, t, MouseEvent, { view: window });
    if (await waitFor(() => !openOptions(el).length, 400)) return;
    if (el.isConnected && el.getAttribute('aria-expanded') === 'true') click(el);
  }

  // Long lists only draw what is on screen, so scroll through until `test` finds something.
  async function scrollList(el, test) {
    let hit = test();
    let box = openOptions(el)[0];
    while (box && box !== document.body && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = parentOf(box);
    if (!box || box === document.body) return hit;
    // Track the position ourselves: the browser shifts it when the list redraws its rows.
    const anchor = box.style.overflowAnchor;
    box.style.overflowAnchor = 'none';
    const step = Math.max(40, box.clientHeight * 0.8);
    for (let at = box.scrollTop + step, i = 0; !hit && i < 150; at += step, i++) {
      const rows = () => openOptions(el).map(optText).join('|');
      const old = rows();
      box.scrollTop = at;
      box.dispatchEvent(new Event('scroll')); // browsers hold the real one back in background tabs
      await waitFor(() => rows() !== old, 300);
      hit = test();
      if (at + box.clientHeight >= box.scrollHeight) break;
    }
    box.style.overflowAnchor = anchor;
    return hit;
  }

  // The row itself may ignore clicks: the tick box or text inside it is what reacts.
  async function choose(f, o) {
    const row = o.closest('[role=option],[data-automation-id="promptLeafNode"],[data-automation-id="menuItem"],li') || o;
    const tick = row.querySelector('input[type=checkbox],input[type=radio],[role=checkbox],[role=radio]');
    let leaf = o;
    while (leaf.children.length === 1 && text(leaf.children[0]) === text(o)) leaf = leaf.children[0];
    const label = norm(optText(o));
    const before = shown(f);
    // Not aria-selected: some lists set that on the row that is merely highlighted.
    const on = () => row.isConnected && (tick?.isConnected ? isOn(tick) : row.getAttribute('aria-checked') === 'true');
    if (f.many && (on() || before.split('; ').some((x) => norm(x) === label))) return true;
    const took = () => (f.many ? on() || shown(f) !== before
      : f.type === 'combo' ? !visible(o) && norm(shown(f)) === label
        : shown(f) !== before && !!shown(f));
    for (const t of new Set([tick, leaf, o, row].filter(Boolean))) {
      if (!t.isConnected) break;
      click(t);
      if (await waitFor(took, 1200)) return true;
    }
    return false;
  }

  // Ticks or picks one control, trying what is inside or beside it if it ignores the press.
  async function turnOn(el, on = true) {
    for (const t of [el, el.querySelector('input'), el.labels?.[0]].filter(Boolean)) {
      if (isOn(el) === on) return true;
      click(t);
      await waitFor(() => !el.isConnected || isOn(el) === on, 500);
      if (!el.isConnected) return true; // redrawn: the caller checks the new copy
    }
    return isOn(el) === on;
  }

  // Writes one of `wants` into the field. True only if the page now shows a value.
  async function write(f, wants) {
    const { el } = f;
    wants = [].concat(wants).filter(Boolean).map(String);
    if (!wants.length || !el.isConnected) return false;
    noteOthers(el);
    if (f.type === 'text') {
      if (el.maxLength > 0 && wants[0].length > el.maxLength) return false;
      setText(el, wants[0]);
      await sleep(30);
      return !!shown(f);
    }
    if (f.type === 'select') {
      const i = bestOption([...el.options].map((o) => o.text), wants);
      if (i < 0 || el.options[i].value === '') return false;
      el.selectedIndex = i;
      fire(el, 'input'); fire(el, 'change');
      await sleep(30);
      return !!shown(f);
    }
    if (f.type === 'radio' || f.type === 'checks') {
      const i = bestOption(f.els.map(optionLabel), wants);
      if (i < 0) return false;
      await turnOn(f.els[i]);
      return !!shown(f);
    }
    if (f.type === 'checkbox') {
      const on = norm(wants[0]) === 'yes';
      await turnOn(el, on);
      return !!shown(f) === on;
    }
    if (f.type === 'listbox') {
      if (!(await openList(el))) return false;
      await waitFor(() => pick(el, wants), 500);
      const o = await scrollList(el, () => pick(el, wants));
      const ok = o ? await choose(f, o) : false;
      if (el.isConnected) await closeList(el);
      return ok;
    }
    if (f.type === 'combo' || f.type === 'multi') {
      let ok = false;
      // Search for each wording. Last, open the full list, where a synonym may be on offer.
      for (const want of [...wants, ...(f.type === 'combo' ? [''] : [])]) {
        const before = shown(f);
        if (want) { click(el); setText(el, want, { blur: false }); } else { setText(el, '', { blur: false }); await openList(el); }
        if (f.type === 'multi') key(el, 'Enter');
        let o = await waitFor(() => pick(el, wants), want ? 2500 : 800);
        if (!o && !want) o = await scrollList(el, () => pick(el, wants));
        if (f.type === 'multi' && !o && shown(f) !== before) { ok = true; break; } // single result picked by the page
        if (o && (ok = await choose(f, o))) break;
        if (!el.isConnected) { ok = shown(f) !== before; break; }
      }
      if (el.isConnected) {
        if (!ok || f.many) setText(el, '', { blur: false }); // never leave typed text that isn't a real choice
        await closeList(el);
        fire(el, 'change'); fire(el, 'focusout', FocusEvent);
      }
      return ok && !!(await waitFor(() => shown(f), 800));
    }
    return false;
  }

  // The choices a field offers, or null if they can't be listed.
  async function optionsOf(f) {
    let out = null;
    noteOthers(f.el);
    if (f.type === 'select') out = [...f.el.options].filter((o) => o.value !== '').map((o) => o.text);
    if (f.type === 'checkbox') return ['Yes', 'No'];
    if (f.type === 'radio' || f.type === 'checks') out = f.els.map(optionLabel);
    if (f.type === 'listbox' || f.type === 'combo') {
      if (await openList(f.el)) {
        // Wait for real choices: some lists first show "No data" or "Loading".
        let last = '';
        await waitFor(() => { const now = openOptions(f.el).map(optText).join('|'); const same = now === last; last = now; return same && !NOT_YET.test(norm(now)); }, 2500);
        const all = new Set();
        const read = () => { openOptions(f.el).forEach((o) => all.add(optText(o))); return all.size > 300; };
        await scrollList(f.el, read);
        out = [...all];
      }
      if (f.el.isConnected) await closeList(f.el);
    }
    out = out?.map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t && !EMPTY.test(norm(t)) && norm(t) !== 'select all' && !NOT_YET.test(norm(t)));
    return out?.length ? [...new Set(out)] : null;
  }

  function attach(f, resume) {
    const bytes = Uint8Array.from(atob(resume.data), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], resume.name, { type: resume.type }));
    f.el.files = dt.files;
    fire(f.el, 'input'); fire(f.el, 'change');
    return true;
  }

  function buttons() {
    const out = [];
    for (const el of walk(document.body)) {
      const isBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' || (el.tagName === 'INPUT' && /^(button|submit)$/.test(el.type));
      if (isBtn && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && visible(el)) out.push(el);
    }
    return out;
  }
  const buttonText = (el) => (el.tagName === 'INPUT' ? el.value : text(el) || el.getAttribute('aria-label') || '');
  const nextButton = () => buttons().find((b) => JA.isNext(buttonText(b)) && !b.closest('[role=dialog],[role=alertdialog]'));

  // The Add button belonging to the experience or education section.
  function addButton(section) {
    let current = null;
    for (const el of walk(document.body)) {
      if (/^H[1-6]$/.test(el.tagName) || el.getAttribute('role') === 'heading') { if (visible(el)) current = sectionOf(text(el)); continue; }
      if (el.tagName !== 'BUTTON' && el.getAttribute('role') !== 'button' && el.tagName !== 'A') continue;
      if (!visible(el) || el.disabled) continue;
      const g = el.closest('[role=group],[role=region]');
      const own = g && sectionOf(byIds(g, 'aria-labelledby') || g.getAttribute('aria-label'));
      const t = norm(`${text(el) || el.getAttribute('aria-label') || el.title}`).replace(/^\+ ?/, '');
      if ((own || current) === section && (/^add( another| more| new| row)?$/.test(t) || (/^add /.test(t) && sectionOf(t.replace(/^add (another |new )?/, '')) === section))) return el;
    }
    return null;
  }

  const pageError = () => [...document.querySelectorAll('[data-automation-id="errorBanner"],[data-automation-id="errorMessage"],[data-automation-id="inputAlert"],[role=alert]')].some((e) => visible(e) && /error|required|invalid|must/i.test(text(e)));

  Object.assign(JA, { sleep, waitFor, collect, valueOf, shown, optionsOf, write, attach, click, nextButton, addButton, pageError, textOf: text });
})();
