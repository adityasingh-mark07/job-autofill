# Chrome Web Store listing

Copy each part into the matching box in the developer dashboard.

## Store Listing tab

**Title** (from the package): Job Autofill

**Summary** (from the package): Save your details once and fill job applications on Workday and SuccessFactors sites. You review and submit.

**Description**

Tired of typing the same details into every company's application form? Save them once, and Job Autofill fills them in for you.

HOW IT WORKS
• Save your contact details, work history, education, skills and resume.
• Open a job application. A small panel appears in the corner.
• Press "Fill and continue". It fills each page and moves on until something needs you.
• Review everything and submit it yourself.

IT LEARNS NEW QUESTIONS
When a form asks something new, the panel asks you, and suggests an answer when it can. Save your answer and it is used the next time that question appears.

YOU STAY IN CONTROL
• It never submits an application or creates an account for you.
• It never fills passwords or accepts terms.
• Sensitive answers, such as gender or disability, are only filled when you click Fill for each one.

PRIVATE BY DESIGN
Your details stay in your Chrome profile. There is no account, server, advertising or tracking. What it fills in goes to the employer's site, as if you had typed it.

GOOD TO KNOW
• Works on English forms on Workday and SuccessFactors career sites. Employers customize their forms, so some fields may need filling by hand.
• Always check what was filled before you submit.

Job Autofill is an independent project. It is not affiliated with or endorsed by Workday, Inc. or SAP SE. Their names are used only to say which sites it works on.

**Category:** Productivity (pick the closest one offered)
**Language:** English
**Store icon:** icons/128.png
**Screenshots:** store/screenshot-1.png to store/screenshot-4.png
**Small promo tile:** store/promo-440x280.png
**Homepage URL:** https://github.com/adityasingh-mark07/job-autofill-
**Support URL:** https://github.com/adityasingh-mark07/job-autofill-/issues

## Privacy tab

**Single purpose**

Fill in job application forms with details the user has saved in the extension.

**Why each permission is needed**

- **storage:** Saves the user's details, resume and learned answers in their own Chrome profile, so they can be filled into later applications.
- **activeTab:** Some employers run these forms on their own web address. When the user clicks "Open panel on this page", this gives access to that one tab.
- **scripting:** Adds the fill panel to that tab after the user clicks "Open panel on this page".
- **Host permissions** (myworkdayjobs.com, myworkdaysite.com, successfactors.com, successfactors.eu, sapsf.com, sapsf.eu, sapsf.cn): These are the addresses where Workday and SuccessFactors host application forms. The extension shows its panel there and reads the form's fields in order to fill them.

**Remote code:** No, I am not using remote code.

**Data usage.** Google counts data that is only stored on the user's computer. Tick:
- Personally identifiable information (name, address, email, date of birth, employment details)
- Health information (an optional saved answer about disability)
- Financial and payment information (optional current and expected salary)
- Website content (form labels and answers)

Leave the other types unticked. Read the three certification statements and tick them if you agree. They match how the extension works: data is not sold, not used for unrelated purposes, and not used for creditworthiness or lending.

**Privacy policy URL:** https://github.com/adityasingh-mark07/job-autofill-/blob/main/PRIVACY.md

## Distribution tab

- **Price:** free
- **Visibility:** Unlisted for the first release, then Public once it has worked for a few people
- **Regions:** all

## Test instructions tab

1. After installing, the "My details" page opens. Enter at least a first name, last name, email and country, then press "Save details".
2. Open a public job on any Workday career site, press Apply and choose to apply manually. The sign-up form appears, with the Job Autofill panel at the bottom right.
3. Press "Fill this page". The email address is filled. The password, terms and Create Account button are left to the user on purpose.
4. The pages after that need a candidate account on that employer's site. No account is needed for the extension itself.
