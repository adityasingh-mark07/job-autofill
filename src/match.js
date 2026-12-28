// Pure logic: which saved detail does a form field want, and which option fits it.
// No DOM access here, so it can be tested in Node.
(() => {
  const JA = (globalThis.JA ??= {});

  const norm = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();

  // Never filled, whatever is saved.
  const NEVER = /passw|passwd|\bpwd|captcha|verification code|security code|one time (code|pass)|\botp\b|social security|\bssn\b|aadhaa?r|passport|\bpan (number|card|no)\b|tax (id|number)|national (id|identi)|bank|\biban\b|credit card/;
  const TRAP = /beecatcher|robots? only|honeypot|not enter if you/;
  const CONSENT = /agree|consent|terms|privacy|acknowledg|certify|declar|i confirm|i understand/;
  const OTHER_PERSON = /emergency|reference|referr|referee|spouse|father|mother|manager|supervisor|relative|next of kin/;

  // Filled only after a click on that one item.
  const SENSITIVE = [
    ['sponsorship', /sponsor|\bvisa\b/],
    ['workAuthorized', /authori[sz]ed to work|legally .*work|right to work|work permit|work authori[sz]ation|eligible to work/],
    ['hispanic', /are you hispanic|hispanic or latino$/],
    ['ethnicity', /ethnic|\brace\b/],
    ['disability', /disabilit|disabled/],
    ['veteran', /veteran|military/],
    ['gender', /\bgender\b|\bsex\b/],
    ['dob', /date of birth|birth ?date|\bdob\b/],
    ['nationality', /nationality|citizenship/],
  ];

  // Sensitive questions without a detail of their own.
  const SENSITIVE_OTHER = /criminal|convict|felony|arrest|religio|\bcaste\b|marital|pregnan|sexual orientation|transgender|pronoun|medical|health condition|\bage\b|trade union/;

  // Questions, which may have long labels.
  const QUESTIONS = [
    ['howHeard', /how did you (hear|find|learn)|hear about (us|this)|source source/],
    ['noticePeriod', /notice period/],
    ['expectedSalary', /(expected|desired) .{0,20}(salary|ctc|compensation|pay)|(salary|compensation|ctc) expectation/],
    ['currentSalary', /current .{0,20}(salary|ctc|compensation)/],
    ['totalExperience', /(total|years of) .{0,20}experience/],
    ['relocate', /relocat/],
  ];

  // Short labels only: "Country" is a field, "Have you worked in this country?" is not.
  const BASICS = [
    ['middleName', /middle name|middlename/],
    ['preferredName', /preferred (first )?name|known as/],
    ['firstName', /first ?name|given name|forename|\bfname\b/],
    ['lastName', /last ?name|family name|surname|\blname\b/],
    ['fullName', /^(full |your |legal )?name$/],
    ['email', /e ?mail|username/],
    ['phoneExt', /phone ext|extension/],
    ['phoneType', /phone (device )?type|phonetype|device type/],
    ['phoneCode', /country ?(region )?(phone|calling|dial\w*) ?code|phone ?code|countryphonecode|phone country/],
    ['phone', /phone|mobile|\bcell\b|telephone/],
    ['address2', /address ?(line)? ?2/],
    ['address1', /address ?(line)? ?1|street|^address (current|permanent|home|residential|present)$|\baddress$/],
    ['location', /^(current |present |your )?location$|^current location|where are you (currently )?(located|based)/],
    ['city', /\bcity\b|\btown\b/],
    ['postalCode', /postal|\bzip\b|post ?code|\bpin ?code\b/],
    ['state', /^(state|province|region|county)\b|state province|countryregion$/],
    ['country', /\bcountry\b/],
    ['linkedin', /linked ?in/],
    ['github', /git ?hub/],
    ['website', /website|portfolio|personal (site|url)/],
    ['skills', /^(type to add )?skills\b|skills skills/],
    ['currentCompany', /current (company|employer|organi[sz]ation)/],
    ['currentTitle', /current (job |position )?(title|role|designation|position)/],
  ];

  const EXP = [
    ['current', /currently work|current(ly)? ?(job|employ|here)|present employer|to present/],
    ['startDate', /start ?date|^from\b|date from|begin/],
    ['endDate', /end ?date|^to\b|date to/],
    ['description', /description|responsibilit|duties/],
    ['company', /company|employer|organi[sz]ation/],
    ['title', /title|position|designation|^role\b/],
    ['location', /location|\bcity\b/],
  ];
  // Words that make a label about something other than the plain company, title or school.
  const ABOUT = /\b(address|industry|sector|phone|e ?mail|website|size|type|reason|supervisor|manager|salary|ctc|country|reference|contact|currency|number|mode|status|code|department|level|team)\b/;
  const EDU = [
    ['startDate', /start ?date|^from\b|date from|first ?year ?attended/],
    ['endDate', /end ?date|^to\b|date to|last ?year ?attended|graduation (date|year)|expected/],
    ['field', /field ?of ?study|\bmajor\b|speciali[sz]ation|discipline|\bstudy\b/],
    ['gpa', /grade ?average|\bgpa\b|\bcgpa\b|overall result|percentage/],
    ['degree', /degree|qualification/],
    ['school', /school|universit|college|institut/],
  ];

  const find = (rules, ...texts) => {
    for (const [key, re] of rules) if (texts.some((t) => t && re.test(t))) return key;
    return null;
  };

  // field: {type, label, ids, section}. Returns {kind, key?, answer?}
  // kind: skip | never | consent | confirm | fill | custom | unknown
  function classify(field, answers = []) {
    const label = norm(field.label);
    // camelCase and separators in ids become words: "address--postalCode" -> "address postal code"
    const ids = norm(String(field.ids || '').replace(/([a-z])([A-Z])/g, '$1 $2'));
    const both = `${label} | ${ids}`;
    if (TRAP.test(both) || TRAP.test(String(field.ids).toLowerCase())) return { kind: 'skip' };
    if (field.type === 'password' || NEVER.test(both)) return { kind: 'never' };

    if (field.type !== 'file' && (field.section === 'experience' || field.section === 'education')) {
      const rules = field.section === 'experience' ? EXP : EDU;
      let key = find(rules, label);
      // "Company" is a saved detail. "Company industry" or a long question about the company is not.
      if (key && !/^(current|description|startDate|endDate)$/.test(key) && (label.split(' ').length > 6 || (ABOUT.test(label) && !/degree type/.test(label)))) key = null;
      else if (!key && !ABOUT.test(label)) key = find(rules, ids);
      if (key) return { kind: 'fill', key, section: field.section };
      if (find(SENSITIVE, label) || SENSITIVE_OTHER.test(label)) return { kind: 'confirm' };
      return { kind: 'unknown', section: field.section };
    }
    if (field.type === 'file') {
      const context = `${both} | ${norm(field.heading)}`;
      if (/cover letter/.test(label)) return { kind: 'unknown' };
      return /resume|\bcv\b|curriculum/.test(context) ? { kind: 'fill', key: 'resume' } : { kind: 'unknown' };
    }
    if (/^check/.test(field.type) && CONSENT.test(both)) return { kind: 'consent' };

    const usable = answers.filter((a) => !a.section && norm(a.question) && (a.answer || a.key));
    const exact = usable.find((a) => a.exact && norm(a.question) === label);
    const custom = usable.find((a) => !a.exact && ` ${label} `.includes(` ${norm(a.question)} `));

    const sensitive = find(SENSITIVE, label);
    if (sensitive) return { kind: 'confirm', key: sensitive };
    if (SENSITIVE_OTHER.test(label)) return { kind: 'confirm', answer: (custom || exact)?.answer };

    if (custom) return { kind: 'custom', answer: custom.answer, use: custom.key };
    // "Email me new jobs" is a yes or no, not an email field.
    const plan = field.type === 'checkbox' ? { kind: 'unknown' } : known(field, label, ids);
    // A learned answer backs up the saved detail; on its own it is the answer.
    if (exact) return plan.key ? { ...plan, answer: exact.answer, use: exact.key } : { kind: 'custom', answer: exact.answer, use: exact.key };
    return plan;
  }

  function known(field, label, ids) {
    if (OTHER_PERSON.test(label)) return { kind: 'unknown' };
    const q = find(QUESTIONS, label, ids);
    if (q) return { kind: 'fill', key: q };
    const short = label.split(' ').length <= 6;
    const key = (short && find(BASICS, label)) || find(BASICS, short || !label ? ids : '');
    return key ? { kind: 'fill', key } : { kind: 'unknown' };
  }

  // Groups of words that mean the same thing in a dropdown.
  const SAME = [
    ['united states', 'united states of america', 'usa', 'us'],
    ['united kingdom', 'uk', 'great britain', 'united kingdom of great britain and northern ireland'],
    ['united arab emirates', 'uae'],
    ['mobile', 'cell', 'cell phone', 'mobile phone', 'personal mobile', 'home cellular', 'cellular'],
    ['male', 'man'], ['female', 'woman'],
    ['bachelors', 'bachelor', 'bachelor s', 'bachelor degree', 'bachelors degree', 'bachelor s degree', 'undergraduate degree'],
    ['masters', 'master', 'master s', 'master degree', 'masters degree', 'master s degree'],
    ['doctorate', 'phd', 'ph d', 'doctoral degree', 'doctorate degree'],
    ['associate', 'associates', 'associate s degree', 'associates degree', 'associate degree'],
    ['high school', 'high school diploma', 'secondary school', 'high school diploma or equivalent', 'high school or equivalent'],
    ['prefer not to say', 'i do not wish to answer', 'i don t wish to answer', 'decline to self identify',
      'i do not want to answer', 'prefer not to answer', 'not declared', 'i choose not to disclose', 'decline to answer'],
  ];

  // Index of the option that fits one of `wants` (tried in order), or -1.
  // An unclear match returns -1: leaving a field for the person beats a wrong answer.
  function bestOption(options, wants) {
    const opts = options.map(norm);
    const only = (test) => {
      const hits = opts.map((o, i) => (o && test(o) ? i : -1)).filter((i) => i >= 0);
      return hits.length === 1 || (hits.length > 1 && hits.every((i) => opts[i] === opts[hits[0]])) ? hits[0] : -1;
    };
    for (const raw of [].concat(wants)) {
      const want = norm(raw);
      if (!want) continue;
      let i = only((o) => o === want);
      if (i >= 0) return i;
      const group = SAME.find((g) => g.includes(want));
      if (group && (i = only((o) => group.includes(o))) >= 0) return i;
      if ((i = only((o) => o.startsWith(want + ' '))) >= 0) return i;
      const words = want.split(' ');
      if (want.length > 3 && (i = only((o) => { const w = o.split(' '); return words.every((x) => w.includes(x)); })) >= 0) return i;
    }
    return -1;
  }

  // "2021-03" or "2021-03-15" -> parts
  function dateParts(s) {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(s || '');
    return m && { year: m[1], month: m[2], day: m[3] };
  }

  // Returns {text, assumedDay} or null when the expected format isn't known.
  function formatDate(value, pattern) {
    const d = dateParts(value);
    const p = String(pattern || '').trim();
    if (!d || !/y{2,4}/i.test(p) || !/^[dmy\s./-]+$/i.test(p)) return null;
    if (/m/i.test(p) && !d.month) return null;
    const needsDay = /d/i.test(p);
    const text = p.replace(/y{4}/i, d.year).replace(/y{2}/i, d.year.slice(2))
      .replace(/m{3}/i, () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1])
      .replace(/m{1,2}(?![a-z])/i, d.month).replace(/d{1,2}/i, d.day || '01');
    return { text, assumedDay: needsDay && !d.day };
  }

  // Saved details a new field can be linked to, with words that hint at each.
  const DETAILS = [
    ['firstName', 'First name', 'first given forename'], ['middleName', 'Middle name', 'middle'], ['lastName', 'Last name', 'last family surname'],
    ['fullName', 'Full name', 'name candidate applicant'], ['email', 'Email', 'email mail'], ['phone', 'Phone number', 'phone mobile contact whatsapp telephone'],
    ['fullAddress', 'Full address', 'address residence residential house locality correspondence permanent domicile'], ['location', 'City, state and country', 'location based reside living hometown'],
    ['city', 'City', 'city town district'], ['state', 'State', 'state province region'], ['postalCode', 'Postal code', 'postal zip pin pincode postcode'], ['country', 'Country', 'country nation'],
    ['currentCompany', 'Current company', 'company employer organisation organization'], ['currentTitle', 'Current job title', 'title designation role position'],
    ['latestSchool', 'School or university', 'school university college institute'], ['latestDegree', 'Degree', 'degree qualification education'], ['latestField', 'Field of study', 'major stream specialization specialisation branch discipline'],
    ['totalExperience', 'Total years of experience', 'experience years'], ['noticePeriod', 'Notice period', 'notice joining join availability'],
    ['currentSalary', 'Current salary', 'salary ctc current compensation fixed'], ['expectedSalary', 'Expected salary', 'salary ctc expected expectation compensation'],
    ['relocate', 'Willing to relocate', 'relocate relocation'], ['howHeard', 'How did you hear about us?', 'source heard hear referral'],
    ['skills', 'Skills', 'skills skill technologies tools expertise'], ['linkedin', 'LinkedIn URL', 'linkedin'], ['github', 'GitHub URL', 'github'], ['website', 'Website or portfolio', 'website portfolio blog url'],
  ];
  const SMALL = new Set('a an the of to in on for is are you your do does have has had what which this that and or with please enter select we us our be if any'.split(' '));
  const wordsOf = (s) => new Set(norm(s).split(' ').filter((w) => w && !SMALL.has(w)));

  // The saved detail a new label most likely means, or null when it's a toss-up.
  function guessKey(label) {
    if (OTHER_PERSON.test(norm(label))) return null;
    const words = wordsOf(label);
    const scored = DETAILS.map(([key, , hints]) => [hints.split(' ').filter((h) => words.has(h)).length, key]).sort((a, b) => b[0] - a[0]);
    // A long question is rarely just asking for one detail.
    return scored[0][0] && scored[0][0] > scored[1][0] && scored[0][0] / words.size >= 0.3 ? scored[0][1] : null;
  }

  // An answer given earlier to a question worded much the same. Only ever a suggestion.
  function similarAnswer(label, answers = []) {
    const a = wordsOf(label);
    let best = null, top = 0.59;
    for (const x of answers) {
      const b = wordsOf(x.question);
      const both = [...a].filter((w) => b.has(w)).length;
      const score = both / (a.size + b.size - both || 1);
      if (score > top && (x.answer || x.key)) { top = score; best = x; }
    }
    return best;
  }

  function sectionOf(text) {
    const t = norm(text).replace(/ \d+$/, '');
    if (!t || t.split(' ').length > 5) return null;
    if (/^(previous |prior |professional |outside |external )?(work|employment|professional|career|job) (experience|history)$|^(previous|prior) employment$|^experience$|^employment$/.test(t)) return 'experience';
    if (/^(formal |higher )?education( history| background| details)?$|^educational (background|history|details|qualifications?)$|^academic/.test(t)) return 'education';
    return null;
  }

  const NEXT = /^(next|next step|continue|save (and )?continue|save (and )?next)$/;
  const isNext = (text) => NEXT.test(norm(text));

  Object.assign(JA, { DETAILS, guessKey, similarAnswer, norm, classify, bestOption, formatDate, dateParts, sectionOf, isNext });
})();
