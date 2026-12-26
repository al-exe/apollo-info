// The operator and Claude on one request, for the Desk: what was said, what Claude did, and the texts it drafted, as it happens.
// The API half is bot/desk_chat.py in the apollo repo, for the practice homes only so far. The Desk shows this only when the server
// says `chat: true`. Claude can't text anyone: a draft goes when the operator presses Send on it here, and the server sends exactly
// what the card showed, once. A landlord has the same beside their own request on the Dashboard (bot/landlord_chat.py), without drafts and
// with how much of the week's usage is left. Everything Claude writes is put on the page as text (words() below), never as HTML.

const LINK = /https:\/\/[^\s<>()[\]"'`]+[^\s<>()[\]"'`.,;:!?]/;
const INLINE = new RegExp(`\\*\\*(.+?)\\*\\*|\`([^\`]+)\`|\\[([^\\]]+)\\]\\((${LINK.source})\\)|(${LINK.source})`, "g");

function link(h, url, label) {
  return h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, label);
}

// Bold, `code` and https links. Any other mark stays as typed.
function inline(h, line) {
  const out = [];
  let from = 0;
  for (const m of line.matchAll(INLINE)) {
    out.push(line.slice(from, m.index));
    if (m[1]) out.push(h("strong", {}, m[1]));
    else if (m[2]) out.push(h("code", {}, m[2]));
    else out.push(link(h, m[4] || m[5], m[3] || new URL(m[5]).hostname));
    from = m.index + m[0].length;
  }
  return [...out, line.slice(from)];
}

// Paragraphs, simple lists, and words quoted to copy ("> ").
export function words(h, text) {
  const out = [];
  let list = null;
  let quote = null;
  for (const line of text.split("\n")) {
    const quoted = line.match(/^\s*>\s?(.*)$/);
    if (quoted) {
      list = null;
      if (!quote) out.push(quote = h("blockquote", {}));
      if (quoted[1].trim()) quote.append(h("p", {}, inline(h, quoted[1])));
      continue;
    }
    if (line.trim()) quote = null;
    const item = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/);
    if (item) {
      const tag = item[1] ? "UL" : "OL";
      if (list?.tagName !== tag) out.push(list = h(tag, item[2] && item[2] !== "1" ? { start: item[2] } : {}));
      list.append(h("li", {}, inline(h, item[3])));
    } else if (line.trim()) {
      list = null;
      const title = line.match(/^#{1,6}\s+(.*)$/);
      out.push(h("p", {}, title ? h("strong", {}, inline(h, title[1])) : inline(h, line)));
    }
  }
  return out;
}

const DESK = { name: "Claude", base: "/desk", asks: ["What's likely wrong?", "What should I ask the tenant next?", "Does someone have to come?"],
  can: "Claude can open this request, look things up, keep notes and draft texts. Nothing is texted until you press Send on it." };
export const LANDLORD = { name: "Apollo AI", base: "/requests", asks: ["What's likely wrong?", "What should I do next?", "Does someone have to come?"],
  can: "Apollo AI can open your requests, look things up and keep notes. It can't text anyone." };
const TO = { tenant: "the tenant", landlord: "the landlord" };

// When a week's usage starts over, in the zone of whoever is looking.
const resets = (u) => new Date(u.resets * 1000).toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

// A small ring that fills. How much of the week it is, and when it starts over, show when it's pointed at, focused or tapped.
function usage(h) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  const [, arc] = ["track", "arc"].map((name) => {
    const c = svg.appendChild(document.createElementNS(NS, "circle"));
    for (const [k, v] of Object.entries({ class: name, cx: 10, cy: 10, r: 7.5, pathLength: 100 })) c.setAttribute(k, v);
    return c;
  });
  const tip = h("span", { class: "tip", "aria-hidden": "true" });
  const button = h("button", { type: "button", onclick: () => button.classList.toggle("open"), onblur: () => button.classList.remove("open"),
    onkeydown: (e) => { if (e.key === "Escape") { button.classList.remove("open"); button.blur(); } } }, svg);
  const node = h("span", { class: "chat-usage", hidden: true }, button, tip);
  return { node, show(u) {
    node.hidden = !u;
    if (!u) return;
    arc.setAttribute("stroke-dasharray", `${u.used} 100`);
    arc.toggleAttribute("hidden", !u.used);
    const words = [`${u.used}% used this week`, `Resets ${resets(u)}`];
    if (button.getAttribute("aria-label") === words.join(". ")) return;
    button.setAttribute("aria-label", words.join(". "));
    tip.replaceChildren(h("strong", {}, words[0]), h("span", {}, words[1]));
  } };
}

// ctx: the module's. post(path, body): the Desk's, which says what went wrong. changed(): something on the request did. draft: what was
// typed before, and keep(text) keeps it. open(): whether this page is still the one shown. who: DESK or LANDLORD.
export function deskChat(ctx, { id, post, changed, draft, keep, open, grow, who = DESK }) {
  const { api, h, icon } = ctx;
  const at_ = `${who.base}/${encodeURIComponent(id)}`;
  const nodes = new Map(), last = new Map();   // event n -> its node, and the event as last heard
  let run = 0, rev = 0, caseRev = 0, state = {};

  const log = h("div", { class: "chat-log", role: "log", "aria-label": `You and ${who.name}` });
  const start = h("div", { class: "chat-start" });
  const status = h("p", { class: "chat-status", role: "status" });
  const fresh = h("button", { type: "button", class: "link small", onclick: () => act({ do: "new" }) }, "New chat");
  const cost = h("span", { class: "chat-cost" });   // nothing while the Max plan answers
  const meter = usage(h);   // a landlord's
  const past = h("div", { class: "chat-past" });   // History: the chats about this request, or an old one to read
  const history = h("button", { type: "button", class: "link small", onclick: () => (looking ? back() : earlier()) }, "History");
  const acts = h("span", { class: "chat-acts" }, fresh, history);
  let looking = 0;   // over the chat: History is open. Counts up, so that an answer that comes late isn't shown
  const models = h("span", { class: "chat-models", role: "group", "aria-label": "Which model answers" });
  const box = h("textarea", { id: "claude-text", rows: 1, maxlength: 6000, placeholder: `Ask ${who.name} about this request` });
  const go = h("button", { type: "button", class: "chat-go" });
  box.value = draft;

  function scroller() {   // Claude's own card, the request's card when it's a tab in it, or the page on a phone
    for (let el = log.parentElement; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).overflowY === "auto") return el;
    return document.scrollingElement;
  }
  const atEnd = () => { const s = scroller(); return s.scrollHeight - s.scrollTop - s.clientHeight < 120; };
  const toEnd = () => { const s = scroller(); s.scrollTop = s.scrollHeight; };

  async function act(body, path = "/chat") {
    const ok = await post(path, body);
    if (ok) look?.();
    return ok;
  }

  // ---- what happened, one node each

  function card(e, old) {
    const send = (label) => h("button", { type: "button", class: "primary small", onclick: (ev) => settle(ev, "send") }, label);
    const settle = async (ev, what) => {
      ev.currentTarget.closest(".draft").querySelectorAll("button").forEach((b) => { b.disabled = true; });
      if (!await act({ n: e.n, do: what }, "/chat/draft") && last.has(e.n)) draw(last.get(e.n));   // the reason is above the bar
    };
    const foot = {
      waiting: () => [e.to === "tenant" && e.reads.includes("$") && h("p", { class: "why" }, "There's a $ in this. Tenants don't see costs: "
          + "don't send it unless you mean them to."),
      h("div", { class: "buttons" }, send(`Send to ${e.goes_to}`),
        h("button", { type: "button", class: "link small quiet", onclick: (ev) => settle(ev, "drop") }, "Don't send"))],
      sending: () => h("p", { class: "by" }, "Sending…"),
      unsure: () => [h("p", { class: "why" }, e.why), h("div", { class: "buttons" }, send("Send again"))],
      failed: () => h("p", { class: "why" }, e.why),
      sent: () => h("p", { class: "by" }, `Sent to ${e.goes_to}.`),
      dropped: () => h("p", { class: "by" }, "You didn't send this."),
      old: () => h("p", { class: "by" }, e.state === "waiting" ? "Not sent: this chat has ended." : "Apollo didn't say whether this went. Look at the conversation."),
      replaced: () => h("p", { class: "by" }, "Not sent: there's a newer draft."),
    }[old && ["waiting", "sending", "unsure"].includes(e.state) ? "old" : e.state];
    if (["dropped", "replaced"].includes(e.state)) {   // done with: one line, and its text a press away
      return h("details", { class: "draft past" }, h("summary", {}, `Draft for ${TO[e.to]}. `, foot().textContent), h("p", { class: "text" }, e.reads));
    }
    return h("div", { class: `draft ${e.state}` }, h("span", { class: "label" }, e.state === "waiting" ? `Draft for ${TO[e.to]}. ${e.goes_to} would read:`
      : `Draft for ${TO[e.to]}`), h("p", { class: "text" }, e.reads), foot && foot());
  }

  function node(e, old) {
    if (e.kind === "you") return h("div", { class: "you" }, h("p", { class: "bubble" }, e.text));
    if (e.kind === "claude") {
      const sources = (e.sources || []).filter((s) => s.url.startsWith("https://") && !e.text.includes(s.url));   // the others are links in the text
      return h("div", { class: "claude" }, words(h, e.text), sources.length > 0 && h("p", { class: "sources" }, "Sources: ",
        sources.flatMap((s, i) => [i > 0 && ", ", link(h, s.url, s.title)])));
    }
    if (e.kind === "draft") return card(e, old);
    if (e.kind === "update") return h("p", { class: "update" }, e.text);
    if (e.kind === "step") return h("p", { class: `step${e.ok === null && !old ? " now" : ""}` }, e.text, e.ok === false && " (that didn't work)");
    return h("p", { class: e.kind === "error" ? "why" : "update" }, e.text);
  }

  function draw(e) {
    const drawn = node(e);
    if (nodes.has(e.n)) nodes.get(e.n).replaceWith(drawn);
    else log.append(drawn);
    nodes.set(e.n, drawn);
    last.set(e.n, e);
  }

  function bar() {
    const stop = state.working && !box.value.trim();
    go.replaceChildren(icon(stop ? "stop" : "send"));
    go.setAttribute("aria-label", stop ? "Stop" : `Send to ${who.name}`);
    const spent = !state.off && state.usage?.used >= 100 && !state.working && `You've used all of ${who.name} for this week. It resets ${resets(state.usage)}.`;
    const off = state.off || spent;
    go.disabled = Boolean(off) || (!stop && !box.value.trim());
    log.setAttribute("aria-busy", String(Boolean(state.working)));
    meter.show(state.usage);
    status.replaceChildren(...(off ? [off]
      : state.working ? [h("span", { class: "working" }, `${who.name} is working`)]
      : state.failed ? [h("button", { type: "button", class: "link small", onclick: () => act({ do: "again" }) }, "Try again")] : []));
    fresh.hidden = !nodes.size || looking > 0;
    cost.hidden = looking > 0;
    history.hidden = state.past === undefined;   // a server from before has none
    acts.hidden = fresh.hidden && history.hidden;
    cost.replaceChildren(...(state.cost >= 0.005 ? [`About $${state.cost.toFixed(2)}`, h("span", { class: "of" }, " of API credit")] : []));
    start.hidden = nodes.size > 0 || Boolean(off) || looking > 0;
    pick();
  }

  // On the Desk, Opus or Sonnet for the next message on. The server says which there are. A landlord has none to pick, and nothing shows
  function pick() {
    const all = Object.entries(state.off ? {} : state.models || {});
    if (models.childElementCount !== all.length) {
      models.replaceChildren(...all.map(([id, name]) => h("button", { type: "button", "data-model": id, title: name,
        onclick: () => state.model !== id && act({ do: "model", model: id }) }, name.split(" ")[0])));
    }
    models.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.model === state.model)));
  }

  function show(got) {
    const stick = atEnd(), first = !run;
    if (got.run !== run) { nodes.clear(); last.clear(); log.replaceChildren(); }
    ({ run, rev } = got);
    state = got;
    got.events.forEach(draw);
    bar();
    if (!looking && got.events.length && (first ? log.closest(".chat-scroll") : stick)) toEnd();
    if (caseRev && got.case_rev !== caseRev) changed();
    caseRev = got.case_rev;
  }

  // ---- History

  const when = (at) => new Date(at * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  let turn = 0;
  function over(on) {   // History, or the open chat with its bar
    looking = on ? ++turn : 0;
    history.textContent = on ? "Back to chat" : "History";
    for (const n of [log, status, input]) n.hidden = Boolean(on);
    past.hidden = !on;
    bar();
    if (on) start.hidden = true;
  }
  function back() {
    over(false);
    requestAnimationFrame(toEnd);
  }
  async function read(path, draw_) {   // what the server says about old chats, or why it doesn't
    over(true);
    const mine = looking;
    past.replaceChildren(h("p", { class: "muted" }, "Loading…"));
    let shown;
    try {
      shown = draw_(await api("GET", `${at_}/chats${path}`));
    } catch (e) {
      if (e.message === "signed out") return;
      shown = [h("p", { class: "why" }, e.message)];
    }
    if (looking !== mine) return;
    past.replaceChildren(...shown);
    if (log.closest(".chat-scroll")) scroller().scrollTop = 0;
    else past.scrollIntoView({ block: "start" });   // a tab: it's under the summary
  }
  const earlier = () => read("", ({ chats }) => [h("p", { class: "muted" }, chats.length ? "Chats about this request" : "No chats about this request yet."),
    ...chats.map((c) => h("button", { type: "button", class: `old${c.open ? " on" : ""}`, onclick: () => (c.open ? back() : one(c)) },
      h("strong", {}, c.began), h("span", {}, when(c.at)), h("span", {}, c.open ? "Now open" : `${c.messages} ${c.messages === 1 ? "message" : "messages"}`)))]);
  const one = (c) => read(`/${c.run}`, ({ events }) => [h("div", { class: "old-head" }, h("span", { class: "muted" }, `Ended chat, ${when(c.at)}`),
    h("button", { type: "button", class: "link small", onclick: earlier }, "All chats")), h("div", { class: "chat-log" }, events.map((e) => node(e, true)))]);

  // ---- the operator

  async function send() {
    const text = box.value.trim();
    if (!text) return state.working ? act({ do: "stop" }) : null;
    go.disabled = true;
    if (await act({ text })) {
      if (box.value.trim() === text) { box.value = ""; keep(""); grow(box); }
      requestAnimationFrame(toEnd);
    }
    bar();
    return null;
  }
  go.addEventListener("click", send);
  box.addEventListener("input", () => { grow(box); keep(box.value); bar(); });
  box.addEventListener("keydown", (e) => {   // Enter sends, as in a chat. On a phone it's a new line
    if (e.key !== "Enter" || e.isComposing || e.shiftKey || (!matchMedia("(pointer: fine)").matches && !e.metaKey && !e.ctrlKey)) return;
    e.preventDefault();
    if (box.value.trim() && !go.disabled) send();
  });
  start.append(h("p", { class: "muted" }, who.can),
    h("div", { class: "asks" }, who.asks.map((q) => h("button", { type: "button", onclick: () => {
      box.value = q; keep(q); grow(box); bar(); box.focus();
    } }, q))));

  // ---- what's new, asked for again and again: the server answers as soon as there is something, or after 7 seconds
  let look = null;   // ends a pause early
  const pause = (ms) => new Promise((done) => { look = done; setTimeout(done, ms); });
  async function watch() {
    let trouble = 0;
    while (open()) {
      if (document.visibilityState !== "visible") { await pause(1000); continue; }
      try {
        const got = await api("GET", `${at_}/chat/${run}/${rev}`);
        if (!open()) return;
        if (got.run) show(got);
        trouble = 0;
        if (got.usage && !got.run) { state.usage = got.usage; bar(); }
        if (got.idle) await pause(5000);   // that server doesn't wait for news: this does, unless something is sent
      } catch (e) {
        if (e.message === "signed out" || e.status === 404) return;
        await pause(Math.min(15000, 1000 * 2 ** trouble++));
      }
    }
  }

  const input = h("div", { class: "composer" }, h("label", { class: "vh", for: "claude-text" }, `Ask ${who.name} about this request`), box, go);
  const foot = h("div", { class: "chat-foot" }, models, cost, meter.node, acts);
  past.hidden = true;
  bar();
  start.hidden = fresh.hidden = acts.hidden = true;   // until the first answer says what there is
  queueMicrotask(() => grow(box));
  return { body: h("div", { class: "chat-body" }, start, log, status, past), input, foot, watch, toEnd };
}
