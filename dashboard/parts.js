// What the Desk, the Dashboard's requests and Properties share, so that they look and move the same: a list that minimizes to a strip,
// Details that fold, and the box at the bottom.

// The date, the time and the time zone, in the zone of whoever is looking.
export function clock(at) {
  const d = new Date(at * 1000);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
    ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
}

// Details fold to one line, and stay as they were left on this device (`kept`: where that's written down). Until then: open on a
// computer, folded on a phone, where the summary would be off the screen.
export function details({ h, icon }, kept, short, ...inside) {
  let left = null;
  try { left = localStorage.getItem(kept); } catch {}
  const box = h("details", { class: "meta", open: left ? left === "open" : matchMedia("(min-width: 900px)").matches }, h("summary", { onclick: () => {
    try { localStorage.setItem(kept, box.open ? "closed" : "open"); } catch {}   // it's about to change
  } }, "Details", h("span", { class: "short" }, short), icon("down")), ...inside);
  return box;
}

// The list beside what's open can be minimized to a strip, and stays as it was left, on this device (`kept`). `what`: what it lists.
export function minimize(pane, { h, icon }, kept, what) {
  const button = h("button", { type: "button", class: "list-toggle", onclick: () => {
    const mini = !pane.classList.contains("mini");
    try { localStorage.setItem(kept, mini ? "mini" : ""); } catch {}
    set(mini);
  } }, icon("list"));
  const set = (mini) => {
    pane.classList.toggle("mini", mini);
    button.setAttribute("aria-expanded", String(!mini));
    button.setAttribute("aria-label", mini ? `Show the list of ${what}` : `Minimize the list of ${what}`);
    button.title = mini ? "Show the list" : "Minimize the list";
  };
  let mini = false;
  try { mini = localStorage.getItem(kept) === "mini"; } catch {}
  set(mini);
  pane.prepend(button);
}

// The box grows with what's typed
export function grow(box) {
  box.style.height = "auto";
  box.style.height = `${Math.min(box.scrollHeight + box.offsetHeight - box.clientHeight, 140)}px`;
}

// On a phone the box sits at the bottom, above the keyboard when it's open (the visual viewport), and the page leaves room for it.
export function keyboard(node) {
  const vv = window.visualViewport;
  if (!vv) return;
  let shown = false;
  const place = () => {
    if (!node.isConnected) {   // not on the page yet, or gone from it
      if (shown) { vv.removeEventListener("resize", place); vv.removeEventListener("scroll", place); }
      return;
    }
    shown = true;
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    node.style.bottom = matchMedia("(min-width: 900px)").matches ? "" : `${covered}px`;
  };
  vv.addEventListener("resize", place);
  vv.addEventListener("scroll", place);
  requestAnimationFrame(place);
}

export function fit(page, dock) {
  new ResizeObserver(() => {
    page.style.paddingBottom = matchMedia("(min-width: 900px)").matches ? "" : `${dock.offsetHeight + 16}px`;
  }).observe(dock);
}
