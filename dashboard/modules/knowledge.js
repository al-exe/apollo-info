// Property info: each property's document, which Apollo answers tenants' questions from, one section at a time.
// The API half is bot/dashboard/modules/knowledge.py in the apollo repo: it decides who may read and edit,
// checks a document before it's saved, and keeps the version each save replaces.
//
// Tenants are told every section that isn't staff only, word for word, as fact. So the editor says which
// sections tenants see, and a save waits for its check, and for warnings to be accepted.

// Into the page, leaving out what's false or empty (h() does the same for a node's children).
const show = (main, ...nodes) => main.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false && n !== ""));

async function list(main, params, { api, h }) {
  const { properties } = await api("GET", "/knowledge");
  show(main, 
    h("h1", {}, "Property info"),
    h("p", { class: "lede" }, "What Apollo knows about each home, and tells tenants who ask."),
    properties.length
      ? h("div", { class: "cards" }, properties.map((p) => h("a", { class: "card card-link", href: `#/knowledge/${encodeURIComponent(p.id)}` },
        h("h2", {}, p.name),
        p.address && h("p", { class: "address" }, p.address),
        h("p", { class: "count" }, p.has_doc
          ? `${p.sections} for tenants · ${p.staff_sections} staff only`
          : "No information yet"),
        p.updated && h("p", { class: "hint" }, `Updated ${p.updated}`))))
      : h("p", { class: "dash-note" }, "No properties yet."));
}

async function doc(main, { pid }, ctx) {
  const { api, h } = ctx;
  const d = await api("GET", `/knowledge/${encodeURIComponent(pid)}`);
  const head = [h("p", { class: "dash-back" }, h("a", { href: "#/knowledge" }, "← Property info")), h("h1", {}, d.name),
    d.address && h("p", { class: "lede" }, d.address)];

  if (!d.exists && !d.can_edit) {
    return show(main, ...head, h("p", { class: "dash-note" }, "There's no information about this property yet."));
  }
  const view = () => show(main, ...head,
    d.can_edit && h("p", {}, h("button", { type: "button", class: "button small", onclick: edit }, "Edit")),
    h("div", { class: "sections" }, d.sections.map((s) => h("section", { class: `panel${s.staff_only ? " staff" : ""}` },
      h("h2", {}, s.heading, s.staff_only && h("span", { class: "chip" }, "Staff only")),
      h("p", { class: "words" }, s.text)))),
    history());
  const history = () => d.history.length ? h("p", { class: "hint" },
    `${d.history.length} earlier version${d.history.length === 1 ? " is" : "s are"} kept. Last change: `
    + `${new Date(d.history[0].replaced_at * 1000).toLocaleString()}${d.history[0].by ? ` by ${d.history[0].by}` : ""}.`) : null;

  // ---- editing

  function edit() {
    const sections = d.sections.length ? d.sections.map((s) => ({ ...s })) : [
      { heading: "Overview", text: "", staff_only: false },
      { heading: "Emergencies and shutoffs", text: "", staff_only: false },
      { heading: "Trash, recycling and compost", text: "", staff_only: false }];
    const box = h("div", { class: "sections" });
    const result = h("div", { class: "preview", hidden: true });
    const error = h("p", { class: "dash-error", role: "alert" });
    const name = h("input", { id: "doc-name", value: d.exists ? d.name : "", maxlength: 160 });
    const address = h("input", { id: "doc-address", value: d.address, maxlength: 160 });
    const save = h("button", { type: "button", class: "button small" }, "Check");
    let checked = null;

    const dirty = () => { checked = null; result.hidden = true; save.textContent = "Check"; };

    function draw() {
      box.replaceChildren(...sections.map((s, i) => {
        const heading = h("input", { class: "heading-input", value: s.heading, maxlength: 120, "aria-label": `Section ${i + 1} heading` });
        const text = h("textarea", { rows: Math.min(14, Math.max(4, s.text.split("\n").length + 1)), "aria-label": `Section ${i + 1} text` });
        text.value = s.text;
        const staff = h("input", { type: "checkbox", id: `staff-${i}`, checked: s.staff_only });
        heading.addEventListener("input", () => { s.heading = heading.value; dirty(); });
        text.addEventListener("input", () => { s.text = text.value; dirty(); });
        staff.addEventListener("change", () => { s.staff_only = staff.checked; dirty(); draw(); });
        const move = (to) => { sections.splice(to, 0, ...sections.splice(i, 1)); dirty(); draw(); };
        return h("section", { class: `panel form${s.staff_only ? " staff" : ""}` },
          heading, text,
          h("div", { class: "section-tools" },
            h("label", { class: "check", for: `staff-${i}` }, staff, "Staff only (tenants never see it)"),
            i > 0 && h("button", { type: "button", class: "link", onclick: () => move(i - 1) }, "Move up"),
            i < sections.length - 1 && h("button", { type: "button", class: "link", onclick: () => move(i + 1) }, "Move down"),
            h("button", { type: "button", class: "link danger", onclick: () => { sections.splice(i, 1); dirty(); draw(); } }, "Remove")));
      }));
    }

    save.addEventListener("click", async () => {
      error.textContent = "";
      save.disabled = true;
      try {
        if (!checked) {
          checked = await api("POST", `/knowledge/${encodeURIComponent(pid)}/check`, { sections });
          const accept = h("input", { type: "checkbox", id: "accept" });
          result.replaceChildren(
            checked.errors.length
              ? h("div", {}, h("p", { class: "dash-error" }, "Fix these first:"), h("ul", {}, checked.errors.map((e) => h("li", {}, e))))
              : h("p", { class: "dash-ok" }, "Ready to save."),
            checked.warnings.length > 0 && h("div", { class: "warn" }, h("p", {}, "Have a second look:"),
              h("ul", {}, checked.warnings.map((w) => h("li", {}, w))),
              h("label", { class: "check", for: "accept" }, accept, "I've read these. Save anyway.")),
            !checked.errors.length && h("p", { class: "hint" },
              `Tenants can be told: ${checked.tenants_see.join(", ") || "nothing"}. Staff only: ${checked.staff_only.join(", ") || "nothing"}.`));
          result.hidden = false;
          if (checked.errors.length) checked = null;
          else save.textContent = "Save";
        } else {
          const accept = result.querySelector("#accept");
          const out = await api("POST", `/knowledge/${encodeURIComponent(pid)}`, {
            sections, version: d.version, accept_warnings: accept ? accept.checked : false,
            ...(d.exists ? {} : { name: name.value, address: address.value }) });
          Object.assign(d, { sections: out.sections, version: out.version, exists: true });
          doc(main, { pid }, ctx);
        }
      } catch (e) {
        if (e.message !== "signed out") error.textContent = e.message;
      } finally {
        save.disabled = false;
      }
    });

    draw();
    show(main, ...head,
      h("p", { class: "hint" }, "Write each section so it stands alone: Apollo may read one section with nothing around it. "
        + "Never guess: write \"Unknown: ask staff\". No door, gate or lockbox codes or Wi-Fi passwords in sections tenants see."),
      !d.exists && h("section", { class: "panel form" },
        h("label", { for: "doc-name" }, "Name"), name, h("label", { for: "doc-address" }, "Address"), address),
      box,
      h("p", {}, h("button", { type: "button", class: "link", onclick: () => {
        sections.push({ heading: "", text: "", staff_only: false }); dirty(); draw(); } }, "+ Add a section")),
      result, h("div", { class: "form-end" }, save,
        h("button", { type: "button", class: "link", onclick: () => (d.exists ? view() : doc(main, { pid }, ctx)) }, "Cancel")),
      error);
  }

  if (!d.exists) return edit();
  view();
}

export default {
  id: "knowledge",
  routes: { knowledge: list, "knowledge/{pid}": doc },
};
