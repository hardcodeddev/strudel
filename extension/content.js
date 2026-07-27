/**
 * Job Application Autofill — content script.
 *
 * Scans the current page for form fields, works out what each one is asking
 * for, and fills it from the saved profile. Runs on demand (popup button or
 * the Alt+Shift+F shortcut), never automatically, so it can't submit anything
 * behind your back.
 */

const STORAGE_KEY = "jobAutofillProfile";

/**
 * Field definitions. Each entry maps a profile key to the signals we look for
 * on a form control. `keywords` are matched against the control's label, name,
 * id, placeholder and autocomplete attribute (all lower-cased, spaces/hyphens
 * stripped). `autocomplete` matches the HTML autocomplete token exactly, which
 * is the most reliable signal when a site provides it. Order matters: more
 * specific fields (firstName) are listed before greedy ones (name).
 */
const FIELDS = [
  { key: "firstName", autocomplete: ["given-name"], keywords: ["firstname", "givenname", "fname", "legalfirstname"] },
  { key: "lastName", autocomplete: ["family-name"], keywords: ["lastname", "familyname", "surname", "lname", "legallastname"] },
  { key: "fullName", autocomplete: ["name"], keywords: ["fullname", "yourname", "legalname", "name"] },
  { key: "email", autocomplete: ["email"], keywords: ["email", "emailaddress", "e-mail"] },
  { key: "phone", autocomplete: ["tel"], keywords: ["phone", "mobile", "telephone", "cell", "phonenumber"] },
  { key: "address", autocomplete: ["street-address", "address-line1"], keywords: ["address", "streetaddress", "addressline1", "street"] },
  { key: "city", autocomplete: ["address-level2"], keywords: ["city", "town", "addresscity"] },
  { key: "state", autocomplete: ["address-level1"], keywords: ["state", "province", "region", "addressstate"] },
  { key: "zip", autocomplete: ["postal-code"], keywords: ["zip", "zipcode", "postal", "postcode"] },
  { key: "country", autocomplete: ["country", "country-name"], keywords: ["country"] },
  { key: "linkedin", keywords: ["linkedin", "linkedinurl", "linkedinprofile"] },
  { key: "github", keywords: ["github", "githuburl"] },
  { key: "website", autocomplete: ["url"], keywords: ["website", "portfolio", "personalwebsite", "portfoliourl"] },
  { key: "currentCompany", autocomplete: ["organization"], keywords: ["currentcompany", "employer", "company", "organization"] },
  { key: "currentTitle", autocomplete: ["organization-title"], keywords: ["currenttitle", "jobtitle", "title", "position", "role"] },
  { key: "yearsExperience", keywords: ["yearsofexperience", "yearsexperience", "experienceyears"] },
  { key: "salary", keywords: ["salary", "compensation", "expectedsalary", "salaryexpectation", "desiredsalary"] },
  { key: "school", keywords: ["school", "university", "college", "institution"] },
  { key: "degree", keywords: ["degree", "qualification"] },
  { key: "major", keywords: ["major", "fieldofstudy", "discipline", "concentration"] },
  { key: "gradYear", keywords: ["graduationyear", "gradyear", "yearofgraduation"] },
  { key: "workAuthorized", keywords: ["authorizedtowork", "workauthorization", "legallyauthorized", "eligibletowork"] },
  { key: "requiresSponsorship", keywords: ["sponsorship", "requiresponsorship", "needsponsorship", "visasponsorship"] },
  { key: "coverLetter", keywords: ["coverletter", "message", "additionalinformation", "anythingelse", "whyareyouinterested"] },
];

const normalize = (s) => (s || "").toLowerCase().replace(/[\s_\-]/g, "");

/** Collect every scrap of descriptive text attached to a control. */
function signalsFor(el) {
  const parts = [];
  if (el.name) parts.push(el.name);
  if (el.id) parts.push(el.id);
  if (el.placeholder) parts.push(el.placeholder);
  if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));

  // <label for="id">
  if (el.id) {
    const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (forLabel) parts.push(forLabel.textContent);
  }
  // wrapping <label>
  const wrapping = el.closest("label");
  if (wrapping) parts.push(wrapping.textContent);
  // aria-labelledby
  const labelledby = el.getAttribute("aria-labelledby");
  if (labelledby) {
    labelledby.split(/\s+/).forEach((id) => {
      const node = document.getElementById(id);
      if (node) parts.push(node.textContent);
    });
  }
  return normalize(parts.join(" "));
}

/**
 * Extra descriptive text for controls whose question sits nearby but isn't
 * formally linked — typical of radio/checkbox groups where the prompt is a
 * heading or a preceding label. Reads a <fieldset> legend and a few preceding
 * siblings of the control's block.
 */
function contextSignals(el) {
  const parts = [];
  const fs = el.closest("fieldset");
  if (fs) {
    const legend = fs.querySelector("legend");
    if (legend) parts.push(legend.textContent);
  }
  // Walk out from the control to its block, then scan preceding siblings.
  let block = el.closest("label") || el;
  for (let hops = 0; hops < 3 && block; hops++) {
    let sib = block.previousElementSibling;
    let scanned = 0;
    while (sib && scanned < 4) {
      const text = sib.textContent.trim();
      if (text && sib.querySelectorAll("input, select, textarea").length === 0) {
        parts.push(text);
        if (text.length > 8) return normalize(parts.join(" ")); // a real question — stop
      }
      sib = sib.previousElementSibling;
      scanned++;
    }
    block = block.parentElement;
  }
  return normalize(parts.join(" "));
}

/** Pick the profile field a control is asking for, or null. */
function matchField(el) {
  const autocomplete = normalize(el.getAttribute("autocomplete"));
  const type = (el.type || "").toLowerCase();
  let signals = signalsFor(el);
  if (type === "radio" || type === "checkbox") signals += contextSignals(el);
  for (const field of FIELDS) {
    if (field.autocomplete && field.autocomplete.some((a) => normalize(a) === autocomplete && autocomplete)) {
      return field;
    }
  }
  for (const field of FIELDS) {
    if (field.keywords.some((k) => signals.includes(normalize(k)))) {
      return field;
    }
  }
  return null;
}

/**
 * Set a value in a way React/Vue-controlled inputs will actually notice.
 * Frameworks patch the value setter to track changes, so we call the native
 * setter directly and then dispatch the events they listen for.
 */
function setNativeValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function fillTextInput(el, value) {
  if (el.value && el.value.trim()) return false; // don't clobber existing input
  setNativeValue(el, value);
  return true;
}

function fillSelect(el, value) {
  const target = normalize(value);
  for (const opt of el.options) {
    if (normalize(opt.value) === target || normalize(opt.textContent) === target) {
      el.value = opt.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  // Loose contains-match as a fallback (e.g. "United States" vs "US").
  for (const opt of el.options) {
    const optText = normalize(opt.textContent);
    if (optText && (optText.includes(target) || target.includes(optText))) {
      el.value = opt.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  return false;
}

/** Yes/no fields map to booleans; turn one into the string a control expects. */
function boolToText(value) {
  if (value === true || value === "true" || value === "yes") return "yes";
  if (value === false || value === "false" || value === "no") return "no";
  return String(value);
}

const BOOL_KEYS = new Set(["workAuthorized", "requiresSponsorship"]);

function fillRadioGroup(name, value) {
  const radios = document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`);
  if (!radios.length) return false;
  const want = normalize(boolToText(value));
  for (const radio of radios) {
    const label = signalsFor(radio) + normalize(radio.value);
    if (label.includes(want) || (want === "yes" && label.includes("yes")) || (want === "no" && label.includes("no"))) {
      radio.checked = true;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  return false;
}

function runAutofill(profile) {
  let filled = 0;
  const handledRadioGroups = new Set();
  const controls = document.querySelectorAll("input, select, textarea");

  for (const el of controls) {
    if (el.disabled || el.readOnly) continue;
    const type = (el.type || "").toLowerCase();
    if (["hidden", "submit", "button", "file", "image", "reset", "password"].includes(type)) continue;

    const field = matchField(el);
    if (!field) continue;
    const value = profile[field.key];
    if (value === undefined || value === null || value === "") continue;

    if (el.tagName === "SELECT") {
      if (fillSelect(el, BOOL_KEYS.has(field.key) ? boolToText(value) : value)) filled++;
    } else if (type === "radio") {
      if (el.name && !handledRadioGroups.has(el.name)) {
        handledRadioGroups.add(el.name);
        if (fillRadioGroup(el.name, value)) filled++;
      }
    } else if (type === "checkbox") {
      if (BOOL_KEYS.has(field.key)) {
        const want = boolToText(value) === "yes";
        if (el.checked !== want) {
          el.checked = want;
          el.dispatchEvent(new Event("change", { bubbles: true }));
          filled++;
        }
      }
    } else {
      if (fillTextInput(el, String(BOOL_KEYS.has(field.key) ? boolToText(value) : value))) filled++;
    }
  }
  return filled;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "AUTOFILL") {
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      const profile = data[STORAGE_KEY];
      if (!profile) {
        sendResponse({ ok: false, error: "no-profile" });
        return;
      }
      const filled = runAutofill(profile);
      sendResponse({ ok: true, filled });
    });
    return true; // keep the message channel open for the async response
  }
});
