# Job Autofill

A Chrome extension for job applications on Workday and SuccessFactors sites. Not affiliated with or endorsed by Workday or SAP.

Save your details once. On each application, the extension fills them in and moves through the pages. You review and submit.

## Install
1. In Chrome, open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Press **Load unpacked** and choose this `job-autofill` folder. Keep the folder where it is afterwards, because Chrome runs it from there.
4. The **My details** page opens. Fill it in, add your resume and press **Save details**.

After changing any file, press the reload arrow on the extension's card, then refresh the job page.

## Use
1. Open a job on Workday or SuccessFactors and press Apply. A **Job Autofill** panel appears at the bottom right.
2. Press **Fill and continue**. On the sign-up page it enters your email, name and country. Click the password box and accept Chrome's suggested password, agree to the terms, and press Create Account yourself. If no suggestion appears, right-click the box and choose **Suggest strong password**.
3. Press **Fill and continue** again. It fills each page and presses Next until something needs you.
4. Review the application and submit it.

### New fields
When a form asks something your details don't cover, the panel asks you, with a likely answer when it has one.
- **Save and fill** enters it and remembers it. Next time a question has the same wording, it is filled for you.
- **Fill once** enters it for this application only. Use this for company-specific questions.
- **Never ask** hides an optional question from now on.

You can also just answer on the page. Short, non-sensitive answers are remembered the next time you press a fill button. Edit or remove anything learned in **My details**, under **Your own questions**.

Inside work experience and education, an answer is saved with that one job or degree. Tick **Same answer for every job** (or **for all my education**) to reuse it across all of them. To change one later, look inside that entry in **My details**.

### Combined fields
If a form has a single address box, your address lines, city, state, postal code and country are joined into it, leaving out any part that has its own box.

If a careers site uses its own web address, click the extension's icon and choose **Open panel on this page**.

## What it won't do
- Enter passwords, ID numbers, bank details or verification codes, tick terms, or press Create Account or Submit.
- Fill sensitive answers (such as gender, disability or work authorization) until you press **Fill** beside each one.
- Replace what a page already contains, except a preselected country that differs from yours.

## Privacy
Details and resume stay in this Chrome profile's extension storage. The extension sends nothing to any server of its own. That storage is not encrypted. **Export details** creates a readable file, so store it carefully.

See the [privacy policy](PRIVACY.md).

## Known limits
- Forms must be in English.
- Tick boxes about terms, consent or declarations are always left for you.
- Forms inside an embedded frame on another site are not filled.
- Some SuccessFactors resume uploads use their own pop-up. Attach the file by hand there.

## Tests
`node --test test/*.test.mjs` checks the matching rules. `test/workday.html` and `test/successfactors.html` are mock portals; serve this folder with any static server to open them.

## License
[MIT](LICENSE)
