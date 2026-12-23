// The header's light or dark button. dashboard/theme.js set the theme before the page drew; the choice is kept where the
// dashboard keeps its own, so both follow it.
(() => {
  "use strict";
  const button = document.getElementById("theme");
  const root = document.documentElement;
  const draw = () => button.setAttribute("aria-label", root.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("apollo.dashboard.theme", root.dataset.theme); } catch {}
    draw();
  });
  button.hidden = false;
  draw();
})();
