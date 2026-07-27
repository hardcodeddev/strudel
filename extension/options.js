const STORAGE_KEY = "jobAutofillProfile";
const form = document.getElementById("form");
const savedEl = document.getElementById("saved");

// Load any existing profile into the form.
chrome.storage.local.get(STORAGE_KEY, (data) => {
  const profile = data[STORAGE_KEY] || {};
  for (const el of form.elements) {
    if (el.name && profile[el.name] !== undefined) el.value = profile[el.name];
  }
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const profile = {};
  for (const el of form.elements) {
    if (el.name && el.value.trim() !== "") profile[el.name] = el.value.trim();
  }
  chrome.storage.local.set({ [STORAGE_KEY]: profile }, () => {
    savedEl.textContent = "Saved ✔";
    setTimeout(() => (savedEl.textContent = ""), 2000);
  });
});
