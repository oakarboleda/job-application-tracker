import { loadCareerSiftConfig } from "./careersift.js";
import { applyCompanyPick } from "./capture-draft.js";

chrome.runtime.onInstalled.addListener(() => { void loadCareerSiftConfig().catch(() => undefined); });

chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  const tabId = sender.tab?.id;
  if (sender.id !== chrome.runtime.id || tabId === undefined || sender.frameId !== 0
      || !message || typeof message !== "object" || !("type" in message)
      || message.type !== "careersift:company-picked" || !("pickerId" in message) || typeof message.pickerId !== "string"
      || !("company" in message) || (message.company !== null && typeof message.company !== "string")) return false;

  const company = typeof message.company === "string" ? message.company.trim().slice(0, 255) : null;
  void applyCompanyPick(message.pickerId, tabId, company || null).then(async (saved) => {
    if (saved && company) {
      await chrome.action.setBadgeText({ text: "Co" });
      await chrome.action.setBadgeBackgroundColor({ color: "#ff973f" });
      await chrome.action.setTitle({ title: "Company selected. Open Career Sift Companion to continue." });
    }
    respond({ saved });
  }).catch(() => respond({ saved: false }));
  return true;
});
