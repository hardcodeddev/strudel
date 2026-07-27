const statusEl = document.getElementById("status");

document.getElementById("options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("fill").addEventListener("click", async () => {
  statusEl.textContent = "Filling…";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    statusEl.textContent = "No active tab.";
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL" }, (res) => {
    if (chrome.runtime.lastError) {
      statusEl.textContent = "Can't run on this page. Open a job application first.";
      return;
    }
    if (!res?.ok) {
      if (res?.error === "no-profile") {
        statusEl.textContent = "No profile yet — click “Edit my profile”.";
      } else {
        statusEl.textContent = "Nothing to fill.";
      }
      return;
    }
    statusEl.textContent = res.filled > 0
      ? `Filled ${res.filled} field${res.filled === 1 ? "" : "s"}. ✔`
      : "No matching fields found on this page.";
  });
});
