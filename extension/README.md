# Job Application Autofill

A small Chrome/Edge extension that fills out job application forms for you. Enter
your details once, then press a button (or `Alt+Shift+F`) on any application page
and it fills in the fields it recognizes.

It works on plain HTML forms and on the framework-based forms most applicant
tracking systems use (Greenhouse, Lever, Workday-style React/Vue forms), because
it sets values through the native setter and dispatches the `input`/`change`
events those frameworks listen for.

## What it fills

Name, email, phone, address, LinkedIn/GitHub/website, current company & title,
years of experience, salary expectation, education (school/degree/major/grad
year), work-authorization and sponsorship yes/no questions, and a default
message for open-ended "anything else?" boxes.

It matches each form field using its label, `name`, `id`, `placeholder`,
`aria-label`, and `autocomplete` attributes — and, for yes/no radio groups, the
question text sitting next to the group.

## Install (unpacked)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the extension icon → **Edit my profile**, fill it in, and **Save**.

## Use

- Open a job application, then either click the extension icon → **Autofill this
  page**, or press **`Alt+Shift+F`**.
- The popup tells you how many fields were filled.
- It never submits the form and never overwrites a field you've already typed
  into — you stay in control and can review before submitting.

## Try it

Open `demo-application.html` in the browser after loading the extension and run
the autofill to see it work on a sample form.

## Privacy

Your profile is stored with `chrome.storage.local` — on your machine only. The
extension has no server, makes no network requests, and sends your data nowhere.

## Note

Autofill covers the common fields; unusual or custom questions on a given
application may still need a manual pass. Always review before you submit.
