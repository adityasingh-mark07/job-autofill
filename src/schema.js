// The saved details, used to draw the profile page.
(() => {
  const YN = ['', 'Yes', 'No'];
  const DECLINE = 'Prefer not to say';
  globalThis.JA ??= {};
  JA.SCHEMA = [
    { title: 'Contact', fields: [
      ['firstName', 'First name'], ['middleName', 'Middle name'], ['lastName', 'Last name'], ['preferredName', 'Preferred name'],
      ['email', 'Email', { type: 'email' }],
      ['phoneCode', 'Phone country code', { hint: 'For example +91' }], ['phone', 'Phone number', { type: 'tel', hint: 'Without the country code' }],
      ['phoneType', 'Phone type', { options: ['', 'Mobile', 'Home', 'Work'] }],
    ] },
    { title: 'Address', fields: [
      ['address1', 'Address line 1', { wide: true }], ['address2', 'Address line 2', { wide: true }],
      ['city', 'City'], ['state', 'State or region'], ['postalCode', 'Postal code'],
      ['country', 'Country', { hint: 'Full English name, for example India' }],
    ] },
    { title: 'Work experience', list: 'experience', add: 'Add a job', note: 'Most recent job first.', fields: [
      ['title', 'Job title'], ['company', 'Company'], ['location', 'Location'],
      ['current', 'I work here now', { type: 'checkbox' }],
      ['startDate', 'Start month', { type: 'month' }], ['endDate', 'End month', { type: 'month' }],
      ['description', 'What you did', { type: 'textarea', wide: true }],
    ] },
    { title: 'Education', list: 'education', add: 'Add education', note: 'Highest or most recent first.', fields: [
      ['school', 'School or university', { wide: true }],
      ['level', 'Level', { options: ['', 'High school', 'Associate', 'Bachelors', 'Masters', 'Doctorate'], hint: 'Used when a dropdown lacks your exact degree' }],
      ['degree', 'Degree name', { hint: 'For example B.Tech' }],
      ['field', 'Field of study'], ['gpa', 'Grade or GPA'],
      ['startDate', 'Start month', { type: 'month' }], ['endDate', 'End month', { type: 'month' }],
    ] },
    { title: 'Skills and links', fields: [
      ['skills', 'Skills', { wide: true, hint: 'Separate with commas' }],
      ['linkedin', 'LinkedIn URL'], ['github', 'GitHub URL'], ['website', 'Website or portfolio'],
    ] },
    { title: 'Common questions', fields: [
      ['howHeard', 'How did you hear about us?', { hint: 'For example LinkedIn' }], ['noticePeriod', 'Notice period'],
      ['totalExperience', 'Total years of experience'], ['relocate', 'Willing to relocate', { options: YN }],
      ['currentSalary', 'Current salary'], ['expectedSalary', 'Expected salary'],
    ] },
    { title: 'Your own questions', list: 'answers', add: 'Add a question', note: 'New fields you answer in the panel are added here. Link one to a saved detail and it always uses your latest value.', fields: [
      ['question', 'Words in the question', { hint: 'For example highest qualification' }], ['answer', 'Your answer'],
      ['key', 'Or use a saved detail', { options: ['', ...JA.DETAILS.map(([k, l]) => [k, l])] }],
      ['section', 'Where it applies', { options: [['', 'Application questions'], ['experience', 'Every job'], ['education', 'Every education entry']] }],
      ['exact', 'Only when the question is worded exactly like this', { type: 'checkbox' }],
    ] },
    { title: 'Sensitive answers', note: 'All optional. These are never filled on their own. You click Fill for each one, on each application.', fields: [
      ['workAuthorized', 'Authorized to work in the job\'s country', { options: YN }], ['sponsorship', 'Need visa sponsorship', { options: YN }],
      ['gender', 'Gender', { hint: `For example ${DECLINE}` }], ['ethnicity', 'Ethnicity or race'], ['hispanic', 'Hispanic or Latino', { options: ['', 'Yes', 'No', DECLINE] }],
      ['disability', 'Disability', { options: ['', 'Yes', 'No', DECLINE] }], ['veteran', 'Veteran status'],
      ['nationality', 'Nationality'], ['dob', 'Date of birth', { type: 'date' }],
    ] },
  ];
})();
