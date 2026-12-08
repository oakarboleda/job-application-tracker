/**
 * Injected into the job tab. Must stay self-contained (no imports) so
 * chrome.scripting.executeScript can serialize it.
 *
 * Writes the chosen text into chrome.storage.session.captureDraft.companyOverride.
 */
export function startCompanyPicker(): void {
  const STYLE_ID = "cs-company-picker-style";
  const BANNER_ID = "cs-company-picker-banner";
  const HIGHLIGHT_ID = "cs-company-picker-highlight";
  const DRAFT_KEY = "captureDraft";

  const existing = document.getElementById(BANNER_ID);
  if (existing) existing.remove();
  document.getElementById(HIGHLIGHT_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #${BANNER_ID} {
      position: fixed;
      z-index: 2147483646;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      max-width: min(520px, calc(100vw - 24px));
      padding: 10px 14px;
      border-radius: 6px;
      background: #161616;
      color: #f1f1f1;
      font: 600 13px/1.4 ui-sans-serif, system-ui, sans-serif;
      box-shadow: 0 8px 24px rgba(0,0,0,.35);
      pointer-events: none;
    }
    #${HIGHLIGHT_ID} {
      position: fixed;
      z-index: 2147483645;
      pointer-events: none;
      border: 2px solid #ff973f;
      background: rgba(255, 151, 63, 0.18);
      border-radius: 2px;
    }
    body.cs-company-picking, body.cs-company-picking * {
      cursor: crosshair !important;
    }
  `;
  document.documentElement.append(style);

  const banner = document.createElement("div");
  banner.id = BANNER_ID;
  banner.textContent = "Click the company name on this page · Esc to cancel";
  document.documentElement.append(banner);

  const highlight = document.createElement("div");
  highlight.id = HIGHLIGHT_ID;
  document.documentElement.append(highlight);
  document.body.classList.add("cs-company-picking");

  let current: Element | null = null;

  const cleanText = (value: string): string =>
    value.replace(/\s+/g, " ").replace(/^[\s·|–—:-]+|[\s·|–—:-]+$/g, "").trim();

  const textFrom = (el: Element): string => {
    const labeled = el.getAttribute("aria-label") || el.getAttribute("title") || "";
    const raw = cleanText(el.textContent || "") || cleanText(labeled);
    if (!raw) return "";
    // Prefer a short company-like string; take first line if multi-line.
    const firstLine = cleanText(raw.split("\n")[0] ?? raw);
    return firstLine.length > 120 ? firstLine.slice(0, 120).trim() : firstLine;
  };

  const moveHighlight = (el: Element | null): void => {
    current = el;
    if (!el || el === banner || el === highlight) {
      highlight.style.display = "none";
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      highlight.style.display = "none";
      return;
    }
    highlight.style.display = "block";
    highlight.style.top = `${rect.top}px`;
    highlight.style.left = `${rect.left}px`;
    highlight.style.width = `${rect.width}px`;
    highlight.style.height = `${rect.height}px`;
  };

  const teardown = (): void => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    document.body.classList.remove("cs-company-picking");
    banner.remove();
    highlight.remove();
    style.remove();
  };

  const finish = async (company: string | null): Promise<void> => {
    teardown();
    try {
      const stored = await chrome.storage.session.get(DRAFT_KEY);
      const draft = stored[DRAFT_KEY];
      if (!draft || typeof draft !== "object") return;
      const next = {
        ...(draft as Record<string, unknown>),
        companyOverride: company ?? "",
        status: company ? "ready" : "needs_company",
      };
      await chrome.storage.session.set({ [DRAFT_KEY]: next });
      if (company) {
        await chrome.action.setBadgeText({ text: "Co" });
        await chrome.action.setBadgeBackgroundColor({ color: "#ff973f" });
        await chrome.action.setTitle({
          title: `Company set: ${company}. Open CareerSift Companion to finish capture.`,
        });
      }
    } catch {
      // Storage/action may fail on restricted pages; ignore.
    }
  };

  const onMove = (event: MouseEvent): void => {
    const el = document.elementFromPoint(event.clientX, event.clientY);
    if (!el || el === banner || el === highlight) return;
    moveHighlight(el);
  };

  const onClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    const el = current ?? document.elementFromPoint(event.clientX, event.clientY);
    if (!el || el === banner || el === highlight) return;
    const company = textFrom(el);
    void finish(company || null);
  };

  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      void finish(null);
    }
  };

  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
}
