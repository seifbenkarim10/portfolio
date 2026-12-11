// Anonymous visitor analytics: sends small events to /api/track (stored by worker/track.ts).
//
// No cookies and nothing stored in the browser for visitors. A random page-view id lives in memory
// only, to group the events of one visit. Visitors who ask not to be tracked (Global Privacy
// Control or Do Not Track) send nothing, and neither does a browser where you turned tracking off
// on the /stats page.

const OPT_OUT_KEY = "analytics-opt-out";

function trackingAllowed(): boolean {
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || navigator.doNotTrack === "1") return false;
  try {
    if (localStorage.getItem(OPT_OUT_KEY) === "1") return false;
  } catch {}
  return true;
}

const enabled = trackingAllowed();
const pageView =
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Sends one event. `keepalive` lets it finish even while the page is closing. */
export function track(event: string, label = "", value = 0, extra: Record<string, string> = {}): void {
  if (!enabled) return;
  const body = JSON.stringify({ e: event, l: label, v: value, pv: pageView, p: location.pathname, ...extra });
  fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
    credentials: "omit",
  }).catch(() => {});
}

/** For the /stats page: stop (or resume) counting this browser's visits. */
export function setOptOut(optOut: boolean): void {
  try {
    if (optOut) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {}
}
export function isOptedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Short, readable text for a clicked element: its data-track, aria-label or visible text. */
function describe(el: HTMLElement): string {
  const text = el.dataset.track ?? el.getAttribute("aria-label") ?? el.textContent ?? "";
  return text.replace(/[↗→↑]/g, "").replace(/\s+/g, " ").trim().slice(0, 50);
}

/** Where on the page an element is: a project's title, the section id, header or footer. */
function areaOf(el: HTMLElement): string {
  const project = el.closest(".project")?.querySelector("h3")?.textContent?.trim();
  if (project) return `project ${project}`;
  if (el.closest("header")) return "header";
  if (el.closest("footer")) return "footer";
  const id = el.closest<HTMLElement>("section[id]")?.id;
  return id === "top" ? "hero" : id || "page";
}

/** Starts the page-wide listeners: page view, sections reached, clicks, scroll depth, time spent. */
export function startPageTracking(): void {
  if (!enabled) return;

  const params = new URLSearchParams(location.search);
  track("page_view", "", 0, { ref: document.referrer, utm: params.get("utm_source") ?? params.get("ref") ?? "" });

  // Sections reached: counted once each, when a good part of the section is on screen.
  const seen = new Set<string>();
  const sections = document.querySelectorAll<HTMLElement>("main section[id]");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          const id = (e.target as HTMLElement).id;
          if (!e.isIntersecting || seen.has(id)) return;
          seen.add(id);
          track("section_view", id);
          io.unobserve(e.target);
        }),
      // Visible in the middle of the screen: a section scrolled past quickly still counts,
      // one only peeking at the bottom edge doesn't.
      { rootMargin: "-30% 0px -30% 0px" },
    );
    sections.forEach((s) => io.observe(s));
  }

  // Clicks on links and buttons, labeled by where they are ("hero: Start a project").
  // The chat and project filters report their own, more precise events.
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>("a, button");
      if (!el || el.closest("#chat-panel, #chat-launcher, [data-open-chat], .filters, #contact-form") || el.dataset.trackIgnore !== undefined) return;
      track("click", `${areaOf(el)}: ${describe(el)}`);
    },
    { capture: true },
  );

  // Scroll depth: 25 / 50 / 75 / 100 %, each once.
  const marks = [25, 50, 75, 100];
  let next = 0;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const pct = max > 0 ? (scrollY / max) * 100 : 100;
    while (next < marks.length && pct >= marks[next] - 1) track("scroll_depth", "", marks[next++]);
    if (next >= marks.length) removeEventListener("scroll", onScroll);
  };
  addEventListener("scroll", onScroll, { passive: true });

  // Engaged time: only while the tab is visible; sent once, when the visitor leaves or hides it.
  let visibleSince = document.visibilityState === "visible" ? performance.now() : 0;
  let engagedMs = 0;
  let sent = 0;
  const flush = () => {
    if (visibleSince) engagedMs += performance.now() - visibleSince;
    visibleSince = 0;
    // Report the time added since the last report, so a visitor who switches tabs and comes
    // back isn't counted twice. Very short glances (under a second) are skipped.
    const seconds = Math.round((engagedMs - sent) / 1000);
    if (seconds >= 1) {
      track("engaged", "", seconds);
      sent += seconds * 1000;
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
    else visibleSince = performance.now();
  });
  addEventListener("pagehide", flush);
}
