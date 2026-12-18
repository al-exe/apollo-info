// Light or dark before the page draws, so it never flashes: the person's last choice, else their device's.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("apollo.dashboard.theme"); } catch (e) {}
  var dark = saved ? saved === "dark" : window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
