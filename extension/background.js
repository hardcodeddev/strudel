/** Handles the Alt+Shift+F keyboard shortcut by asking the active tab to autofill. */
chrome.commands.onCommand.addListener((command) => {
  if (command !== "autofill") return;
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL" }, () => void chrome.runtime.lastError);
  });
});
