import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/match.js';
const { classify, bestOption, formatDate, sectionOf, isNext } = globalThis.JA;
const c = (label, o = {}) => { const r = classify({ type: 'text', label, ...o }, [{ question: 'highest qualification', answer: 'B.Tech' }]); return r.key ? `${r.kind}:${r.key}` : r.kind; };

test('fields', () => {
  const cases = {
    'First Name': 'fill:firstName', 'Given Name(s)': 'fill:firstName', 'Family Name': 'fill:lastName', 'Retype Email Address': 'fill:email',
    'Country/Region of Residence': 'fill:country', 'Country / Territory Phone Code': 'fill:phoneCode', 'Phone Number': 'fill:phone', 'Phone Device Type': 'fill:phoneType',
    'State': 'fill:state', 'Postal Code': 'fill:postalCode', 'How Did You Hear About Us?': 'fill:howHeard',
    'Emergency contact phone': 'unknown', 'Have you ever worked in another country for this group of companies before?': 'unknown',
    'Are you legally authorized to work in the country?': 'confirm:workAuthorized', 'Will you require visa sponsorship?': 'confirm:sponsorship',
    'Gender': 'confirm:gender', 'What is your highest qualification?': 'custom',
    'Passport Number': 'never', 'Social Security Number': 'never', 'PAN Card': 'never', 'Bank account': 'never',
  };
  for (const [l, want] of Object.entries(cases)) assert.equal(c(l), want, l);
  assert.equal(c('Enter website. This input is for robots only, do not enter if you\'re human.', { ids: 'beecatcher website' }), 'skip');
  assert.equal(c('', { ids: 'address--postalCode' }), 'fill:postalCode');
  assert.equal(c('I agree to the terms', { type: 'checkbox' }), 'consent');
  assert.equal(c('Password', { type: 'password' }), 'never');
  assert.equal(c('Job Title', { section: 'experience' }), 'fill:title');
  assert.equal(c('School or University', { section: 'education' }), 'fill:school');
  assert.equal(c('From', { section: 'experience' }), 'fill:startDate');
  assert.equal(c('Field of Study', { section: 'education' }), 'fill:field');
});
test('options', () => {
  assert.equal(bestOption(['United States Minor Outlying Islands', 'United States of America'], 'United States'), 1);
  assert.equal(bestOption(['British Indian Ocean Territory', 'India'], 'India'), 1);
  assert.equal(bestOption(['Canada (+1)', 'India (+91)', 'United States of America (+1)'], ['India +91', 'India', '+91']), 1);
  assert.equal(bestOption(['Canada (+1)', 'United States of America (+1)'], '+1'), -1);
  assert.equal(bestOption(['Female', 'Male'], 'Male'), 1);
  assert.equal(bestOption(['Yes, I have a disability', 'No, I do not have a disability', 'I do not want to answer'], 'No'), 1);
  assert.equal(bestOption(['Yes', 'No', 'I do not wish to answer'], 'Prefer not to say'), 2);
  assert.equal(bestOption(['Select One', "Bachelor's Degree", "Master's Degree"], ['B.Tech', 'Bachelors']), 1);
});
test('dates', () => {
  assert.deepEqual(formatDate('2021-03', 'MM/DD/YYYY'), { text: '03/01/2021', assumedDay: true });
  assert.equal(formatDate('2021-03', 'MM/YYYY').text, '03/2021');
  assert.equal(formatDate('2021-03-09', 'dd.mm.yyyy').text, '09.03.2021');
  assert.equal(formatDate('2021-03', 'YYYY').text, '2021');
  assert.equal(formatDate('2021-03', 'pick a date'), null);
});
test('sections and buttons', () => {
  assert.equal(sectionOf('Work Experience 2'), 'experience');
  assert.equal(sectionOf('My Experience'), null);
  assert.equal(sectionOf('Education'), 'education');
  for (const t of ['Next', 'Save and Continue', 'Save & Continue']) assert.ok(isNext(t), t);
  for (const t of ['Submit', 'Create Account', 'Apply', 'Submit and Continue', 'Continue with LinkedIn', 'Accept and Continue']) assert.ok(!isNext(t), t);
});
test('address, learned answers and suggestions', () => {
  const { guessKey, similarAnswer } = globalThis.JA;
  for (const l of ['Address', 'Permanent Address', 'Residential Address', 'Address Line 1']) assert.equal(c(l), 'fill:address1', l);
  assert.equal(c('Address Line 2'), 'fill:address2');
  assert.equal(c('Address Line 3'), 'unknown');
  assert.equal(c('Email Address'), 'fill:email');
  assert.equal(c('Current Location'), 'fill:location');
  const learned = [{ question: 'T-shirt size', answer: 'M', exact: true }, { question: 'City', answer: 'Poona', exact: true }];
  assert.deepEqual(classify({ type: 'text', label: 'T-Shirt Size *' }, learned).answer, 'M');
  assert.equal(classify({ type: 'text', label: 'Partner T-shirt size' }, learned).kind, 'unknown');
  assert.equal(classify({ type: 'text', label: 'City' }, learned).key, 'city');
  assert.equal(classify({ type: 'text', label: 'Marital status' }, [{ question: 'Marital status', answer: 'Single', exact: true }]).kind, 'confirm');
  assert.equal(guessKey('House and locality'), 'fullAddress');
  assert.equal(guessKey('Favourite colour'), null);
  assert.equal(guessKey('Emergency Contact Phone'), null);
  assert.equal(similarAnswer('What is your preferred shift timing?', [{ question: 'Preferred shift timing', answer: 'Day' }]).answer, 'Day');
  assert.equal(similarAnswer('Preferred city', [{ question: 'Preferred shift timing', answer: 'Day' }]), null);
});
test('new fields inside entries', () => {
  const x = (l) => c(l, { section: 'experience' }), e = (l) => c(l, { section: 'education' });
  for (const l of ['Reason for leaving', 'Company Industry', 'Employer Address', 'Position type', 'Supervisor name', 'How many people did you manage at this company?']) assert.equal(x(l), 'unknown', l);
  assert.equal(x('Company Name'), 'fill:company');
  assert.equal(x('Position Title'), 'fill:title');
  assert.equal(e('Degree Type'), 'fill:degree');
  assert.equal(e('Mode of study'), 'unknown');
  assert.equal(c('Reason for leaving'), 'unknown');
  // A section-wide answer must not leak into ordinary questions.
  assert.equal(classify({ type: 'text', label: 'Industry' }, [{ question: 'Industry', answer: 'Retail', section: 'experience', exact: true }]).kind, 'unknown');
});
