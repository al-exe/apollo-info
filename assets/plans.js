// Plans page: the plan picker shows one plan at a time, and the calculator adds up a month.
// Prices are Alex's (filler prices from the 2026-12-20 design brief): $ for each of a landlord's first 4 units, then for units 5 to 20.
(() => {
  "use strict";
  const PRICES = { blue: [20, 10], gold: [30, 16] };

  const picks = [...document.querySelectorAll(".pick")];
  for (const b of picks) {
    b.addEventListener("click", () => {
      for (const o of picks) {
        const on = o === b;
        o.setAttribute("aria-pressed", on ? "true" : "false");
        document.getElementById("plan-" + o.dataset.plan).hidden = !on;
      }
    });
  }

  const input = document.getElementById("units");
  if (!input) return;
  const show = () => {
    const units = Math.max(1, Math.min(99, parseInt(input.value, 10) || 1));
    for (const [key, [first, after]] of Object.entries(PRICES)) {
      const sum = document.getElementById("sum-" + key);
      const per = sum.nextElementSibling;
      if (units > 20) { sum.textContent = "Talk to us"; per.textContent = "Over 20 units"; }
      else { sum.textContent = "$" + (Math.min(units, 4) * first + Math.max(units - 4, 0) * after); per.textContent = "a month"; }
    }
  };
  const set = (n) => { input.value = Math.max(1, Math.min(99, n)); show(); };
  document.getElementById("less").addEventListener("click", () => set((parseInt(input.value, 10) || 1) - 1));
  document.getElementById("more").addEventListener("click", () => set((parseInt(input.value, 10) || 0) + 1));
  input.addEventListener("input", show);
  show();
})();
