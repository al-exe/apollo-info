// Phones, in demo mode only: Pat's and Lee's pretend phones side by side, to text Apollo as either and watch what comes back, and what
// the operator is alerted to. The made-up tenant and landlord of the practice home on OMEN (bot/gold_practice.py in the apollo repo),
// through bot/dashboard/modules/practice.py. Texts here reach nobody real.

const WHO = { tenant: ["Pat", "Tenant at Maple Court"], landlord: ["Lee", "Landlord"] };
const EVERY = 2000, AFTER_TROUBLE = 5000;   // how often it looks for new texts
const PAGE_LINK = /(https?:\/\/\S*?#\/((?:desk|requests)\/\d+))/;
const drafts = { tenant: "", landlord: "" };   // what's typed, while another page is open
let timer = null;

const clock = (at) => new Date(at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// A text's own words, where a link to a request opens it here (the practice home's own address opens nowhere else).
function words(h, text) {
  const parts = text.split(PAGE_LINK);   // words, link, where it goes, words, …
  return parts.map((part, i) => (i % 3 === 0 ? part
    : i % 3 === 1 ? h("a", { href: `#/${parts[i + 1]}` }, `${location.host}/dashboard/#/${parts[i + 1]}`) : ""));
}

async function phones(main, params, ctx) {
  const { api, h } = ctx;
  clearTimeout(timer);
  let run = 0, events = [], working = 0;
  const notice = h("p", { class: "desk-notice", role: "status", "aria-live": "polite" });
  const alerts = h("ul", { class: "notes" });
  const say = (text) => { notice.textContent = text; };

  function phone(who) {
    const [name, is] = WHO[who];
    const talk = h("div", { class: "talk", role: "log", tabindex: "0", "aria-label": `${name}'s texts` });
    const box = h("textarea", { rows: 1, maxlength: 1600, placeholder: `Text Apollo as ${name}`, "aria-label": `Text Apollo as ${name}` });
    box.value = drafts[who];
    const go = h("button", { type: "submit", class: "primary" }, "Send");
    const grow = () => { box.style.height = "auto"; box.style.height = `${Math.min(box.scrollHeight + 2, 140)}px`; };
    const ready = () => { go.disabled = !box.value.trim(); };
    const form = h("form", { class: "desk-in", onsubmit: async (ev) => {
      ev.preventDefault();
      const text = box.value;
      if (!text.trim() || go.disabled) return;
      go.disabled = box.readOnly = true;
      try {
        await api("POST", "/phones/send", { who, text });
        box.value = drafts[who] = "";
        grow();
        say("");
        look();
      } catch (e) {
        if (e.message !== "signed out") say(e.message);
      }
      box.readOnly = false;
      ready();
    } }, box, go);
    box.addEventListener("input", () => { drafts[who] = box.value; grow(); ready(); });
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    ready();
    queueMicrotask(grow);
    const draw = () => {
      const texts = events.filter((e) => e.who === who && !e.setup);
      const atEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 40;
      talk.replaceChildren(...(texts.length ? texts.map((e) => h("div", { class: `msg${e.kind === "sent" ? " ours" : ""}` },
        h("p", { class: "bubble" }, words(h, e.text)), h("span", { class: "by" }, `${e.kind === "sent" ? name : "Apollo"}, ${clock(e.at)}`)))
        : [h("p", { class: "muted" }, who === "tenant" ? "No texts yet. Tell Apollo what's wrong at home."
          : "No texts yet. Pat's request shows up here once Pat says YES.")]));
      if (atEnd) talk.scrollTop = talk.scrollHeight;
    };
    return { draw, node: h("section", { class: "sec phone", "aria-label": `${name}'s phone` },
      h("div", { class: "sec-head" }, h("h2", {}, name, h("span", { class: "n" }, is))), talk, form) };
  }

  const both = Object.keys(WHO).map(phone);
  const answering = h("p", { class: "muted", role: "status", "aria-live": "polite" });
  const page = h("div", { class: "page phones-page" },
    h("div", { class: "title" }, h("h1", {}, "Phones"), answering),
    notice,
    h("div", { class: "phones" }, both.map((p) => p.node)),
    h("section", { class: "group" }, h("h2", {}, "The operator's alerts"), alerts));

  function draw() {
    both.forEach((p) => p.draw());
    answering.textContent = working ? "Apollo is answering…" : "";
    const notes = events.filter((e) => e.kind === "note");
    alerts.replaceChildren(...(notes.length ? notes.map((e) => h("li", {},
      h("span", { class: "words" }, words(h, e.text.replace(/^The operator's Telegram: /, ""))), h("span", { class: "by" }, clock(e.at))))
      : [h("li", {}, h("span", { class: "muted" }, "None yet. Reply HANDLE as Lee to hand a request to the operator."))]));
  }

  let looking = false, again = false;
  async function look() {
    if (looking) { again = true; return; }
    clearTimeout(timer);
    if (!page.isConnected) return;   // another page is open
    looking = true;
    let wait = EVERY;
    if (document.visibilityState === "visible") {
      try {
        const got = await api("GET", `/phones/${run}/${events.length}`);
        const other = got.run !== run;
        if (other || got.events.length || got.working !== working) {
          events = other ? got.events : [...events, ...got.events];
          run = got.run;
          working = got.working;
          draw();
          if (!working) ctx.recount();   // a request may have come in, or been handed over
        }
        if (notice.dataset.trouble) { delete notice.dataset.trouble; say(""); }
      } catch (e) {
        if (e.message === "signed out") return;   // demo mode was left, or started over: another page is drawn
        notice.dataset.trouble = "1";
        say(e.message);
        wait = AFTER_TROUBLE;
      }
    }
    looking = false;
    if (!page.isConnected) return;
    timer = setTimeout(look, again ? 0 : wait);
    again = false;
  }

  const first = await api("GET", "/phones/0/0");
  if (ctx.stale()) return;
  ({ run, events, working } = first);
  main.className = "";
  main.replaceChildren(page);
  draw();
  window.scrollTo(0, 0);
  timer = setTimeout(look, EVERY);
}

export default {
  id: "phones",
  routes: { phones },
  forget: () => { clearTimeout(timer); drafts.tenant = drafts.landlord = ""; },
};
