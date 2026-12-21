// Home page: the chat card plays a few short conversations from the landlord's side, the story list picks which demo video
// is on screen, and the video plays while it's in view.
// Every text below is word for word from Apollo's demo recordings (apollo repo,
// demo-videos/2026-12-17-next-steps: h1-ac-out-on-friday, a4-oven-before-dinner-party, e1-gas-smell).
// Apollo's texts are never edited here: to change one, take it from a newer recording.
(() => {
  "use strict";

  const CONVERSATIONS = [
    // A tenant's request arrives, asked first, then next steps, unasked.
    [
      ["in", "Pat Tenant at Maple Court sent a request.\n\nUrgent: AC stopped working this afternoon and it's really hot\n\n\"The AC stopped working this afternoon and it's really hot in here. It's Friday, so can someone come before the weekend?\"\n\nAsked: Can you manage for now, or do you need it by a certain day?\n\n\"I don't know if I can manage for now, but it is really hot in here and it would be great if someone could come before the weekend.\"\n\nAsked: Is only the AC broken, or are other things affected too? Anything else you notice about it, like a noise, a leak, marks, or something that sets it off? Have you tried anything so far?\n\n\"The only issue is that the AC stopped working this afternoon, and I haven't tried anything or noticed anything else.\"\n\nRequest #1001"],
      ["in", "Next steps for request #1001, my suggestion (not checked):\n\nMost likely AC unit failure or thermostat issue.\n\nCall CoolFlow HVAC at 555-0188 to come before the weekend.\n\nTell the technician the AC stopped working this afternoon and no other issues were noticed.\n\nNot known yet: whether the thermostat is the cause or the AC unit itself is broken.\n\nTell me when someone's going and I'll let Pat know."],
    ],
    // A danger to life doesn't wait.
    [
      ["in", "EMERGENCY case #1001 from Pat Tenant (tenant at Maple Court): gas smell.\n\n\"I can smell gas since they replaced the heater, and the alarm keeps going off.\"\n\nI sent them safety steps. Nobody has been sent to help: that's up to you.\n\nText GOT IT and I'll tell them you've seen this, or \"1001 on the way\" once someone is."],
      ["in", "Update on EMERGENCY case #1001 from Pat Tenant (tenant at Maple Court):\n\n\"The alarm stopped. Can I go back in?\"\n\nText GOT IT and I'll tell them you've seen this, or \"1001 on the way\" once someone is."],
      ["out", "What's happening at Pat's place?"],
      ["in", "There's an open emergency request, number 1001. Pat reported a gas smell after the heater was replaced and the alarm was going off. Pat just texted that the alarm stopped and asked if they could go back in."],
    ],
    // The landlord's update reaches the tenant, after a YES.
    [
      ["out", "The earliest any repair firm can come is Tuesday, and nothing is booked yet. Mark the oven in progress."],
      ["in", "Mark this in progress? Oven not heating at all since yesterday (#1001)\n\nI'll text Pat Tenant at Maple Court your words:\n\n\"The earliest any repair firm can come is Tuesday, and nothing is booked yet.\"\n\nReply YES to approve or NO to skip."],
      ["out", "YES"],
      ["in", "Marked in progress. I texted Pat. (#1001)"],
    ],
  ];

  const card = document.getElementById("live-chat");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (card && !reduce) playChat(card);
  setUpStories();
  setUpVideos();

  // One demo film at a time: picking a story shows its sentence and swaps the film.
  function setUpStories() {
    const stories = [...document.querySelectorAll(".story")];
    const film = document.getElementById("film");
    if (!stories.length || !film) return;
    for (const s of stories) {
      s.addEventListener("click", () => {
        if (s.getAttribute("aria-pressed") === "true") return;
        for (const o of stories) o.setAttribute("aria-pressed", o === s ? "true" : "false");
        const name = "assets/video/" + s.dataset.film;
        film.poster = name + ".jpg";
        film.setAttribute("aria-label", s.dataset.alt);
        film.querySelector("source").src = name + ".mp4";
        film.load();
        delete film.dataset.stopped;
        if (!reduce) film.play().catch(() => {});
      });
    }
  }

  function playChat(card) {
    const body = card.querySelector(".chat-body");
    const toggle = card.querySelector(".chat-toggle");
    const dots = document.createElement("div");
    dots.className = "chat-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.innerHTML = CONVERSATIONS.map(() => "<span></span>").join("");
    card.appendChild(dots);
    card.classList.add("playing");
    toggle.hidden = false;

    let paused = false, visible = true, wake = null;
    const running = () => !paused && visible && !document.hidden;
    const resume = () => { if (running() && wake) { const w = wake; wake = null; w(); } };
    // Waits ms of running time: the clock stops while paused, scrolled away or in a hidden tab.
    const wait = (ms) => new Promise((done) => {
      let left = ms, last = performance.now();
      const tick = (now) => {
        if (!running()) { wake = () => { last = performance.now(); requestAnimationFrame(tick); }; return; }
        left -= now - last; last = now;
        left <= 0 ? done() : requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // Scrolls the chat to y at a reading pace (px per second), pausing with the rest.
    const scrollTo = (y, pace) => new Promise((done) => {
      let last = performance.now();
      const step = (now) => {
        if (!running()) { wake = () => { last = performance.now(); requestAnimationFrame(step); }; return; }
        const dist = y - body.scrollTop, move = Math.min(Math.abs(dist), pace * (now - last) / 1000);
        last = now;
        if (Math.abs(dist) < 1) { body.scrollTop = y; return done(); }
        body.scrollTop += Math.sign(dist) * Math.max(move, 0.5);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    toggle.addEventListener("click", () => {
      paused = !paused;
      toggle.setAttribute("aria-label", paused ? "Play the conversation" : "Pause the conversation");
      toggle.querySelector(".i-pause").style.display = paused ? "none" : "";
      toggle.querySelector(".i-play").style.display = paused ? "" : "none";
      resume();
    });
    new IntersectionObserver((seen) => { visible = seen[0].isIntersecting; resume(); }, { threshold: 0.2 }).observe(card);
    document.addEventListener("visibilitychange", resume);

    const add = (cls, html) => {
      const el = document.createElement("div");
      el.className = "bubble " + cls;
      if (html) el.innerHTML = html; else el.textContent = "";
      body.appendChild(el);
      return el;
    };
    const bottom = () => Math.max(0, body.scrollHeight - body.clientHeight);

    (async () => {
      // The page opens on the last conversation (the static one in index.html), then plays them in order.
      body.scrollTop = bottom();
      [...dots.children].forEach((d, i) => d.classList.toggle("on", i === CONVERSATIONS.length - 1));
      await wait(3500);
      for (let round = 0; ; round = (round + 1) % CONVERSATIONS.length) {
        body.classList.add("fade");
        await wait(500);
        body.replaceChildren();
        body.scrollTop = 0;
        body.classList.remove("fade");
        [...dots.children].forEach((d, i) => d.classList.toggle("on", i === round));
        await wait(400);
        for (const [side, text] of CONVERSATIONS[round]) {
          if (side === "in") {
            const typing = add("incoming typing", "<i></i><i></i><i></i>");
            await scrollTo(bottom(), 900);
            await wait(1100);
            typing.remove();
          } else {
            await wait(900);
          }
          const el = add(side === "in" ? "incoming" : "outgoing");
          el.textContent = text;
          // Show a long text from its top, then read down through it.
          const top = el.offsetTop - 12;
          if (el.offsetHeight > body.clientHeight * 0.6) {
            await scrollTo(Math.min(top, bottom()), 900);
            await wait(1400);
            await scrollTo(bottom(), 65);
            await wait(1800);
          } else {
            await scrollTo(bottom(), 900);
            await wait(Math.min(3500, 900 + text.split(/\s+/).length * 60));
          }
        }
        await wait(2600);
      }
    })();
  }

  // The demo videos are silent: each plays muted while it's in view and pauses when it isn't.
  // With reduced motion they wait for the play button.
  function setUpVideos() {
    const videos = [...document.querySelectorAll("video.autoplay")];
    if (!videos.length || reduce || !("IntersectionObserver" in window)) return;
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const v = e.target;
        if (e.isIntersecting && !v.dataset.stopped) v.play().catch(() => {});
        else if (!e.isIntersecting && !v.paused) { v.dataset.auto = "1"; v.pause(); }
      }
    }, { threshold: 0.6 });
    for (const v of videos) {
      // Someone who pauses a video themselves keeps it paused.
      v.addEventListener("pause", () => { if (!v.dataset.auto && !document.hidden) v.dataset.stopped = "1"; delete v.dataset.auto; });
      v.addEventListener("play", () => { delete v.dataset.stopped; });
      seen.observe(v);
    }
  }
})();
