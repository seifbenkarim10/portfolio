// Behaviour shared by every public page: theme toggle, header (shadow + mobile menu),
// scroll-reveal animations and page analytics. Page-specific code stays in the page.

import { startPageTracking } from "./track";

export function initSite(): void {
  const root = document.documentElement;
  startPageTracking();

  // Theme toggle: remembers an explicit choice, otherwise follows the system.
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const current =
      root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  });

  // Header: shadow once scrolled, mobile menu.
  const header = document.getElementById("site-header");
  const menuBtn = document.getElementById("menu-toggle");
  if (header && menuBtn) {
    const onScroll = () => header.classList.toggle("scrolled", scrollY > 8);
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const setMenu = (open: boolean) => {
      header.classList.toggle("menu-open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    menuBtn.addEventListener("click", () => setMenu(!header.classList.contains("menu-open")));
    header.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && header.classList.contains("menu-open")) {
        setMenu(false);
        menuBtn.focus();
      }
    });
  }

  // Reveal cards as they scroll into view (skipped when motion is reduced).
  const reveals = document.querySelectorAll<HTMLElement>(".reveal");
  if (matchMedia("(prefers-reduced-motion: no-preference)").matches && "IntersectionObserver" in window) {
    root.classList.add("can-reveal");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    reveals.forEach((el) => io.observe(el));
  }
}
