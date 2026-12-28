// Stands in for the Chrome extension APIs so the content scripts can run on the mock pages.
const DATA = {
  profile: { firstName: 'Asha', lastName: 'Verma', email: 'asha.verma@example.com', phone: '98765 43210', phoneCode: '+91', phoneType: 'Mobile',
    address1: '12 Lake Road', address2: 'Flat 4B', city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India', howHeard: 'LinkedIn', skills: 'Python, SQL, Basketweaving',
    linkedin: 'https://www.linkedin.com/in/example', noticePeriod: '30 days', gender: 'Female', disability: 'Prefer not to say', workAuthorized: 'Yes',
    experience: [{ title: 'Analyst', company: 'Acme Ltd', location: 'Pune', current: true, startDate: '2022-04', description: 'Built reports.' },
      { title: 'Intern', company: 'Globex', location: 'Delhi', current: false, startDate: '2021-01', endDate: '2022-03', description: 'Helped.' }],
    education: [{ school: 'Example University', level: 'Bachelors', degree: 'B.Tech', field: 'Computer Science', gpa: '8.1', startDate: '2017-07', endDate: '2021-05' }],
    answers: [{ question: 'worked for us before', answer: 'No' }] },
  resume: { name: 'asha.pdf', type: 'application/pdf', data: btoa('%PDF-1.4 test') },
};
window.chrome = { storage: { local: { get: async () => structuredClone({ ...DATA, ...JSON.parse(sessionStorage.saved || '{}') }), set: async (x) => { sessionStorage.saved = JSON.stringify({ ...JSON.parse(sessionStorage.saved || '{}'), ...x }); } }, onChanged: { addListener() {} } }, runtime: { id: 'x', sendMessage() {} } };
