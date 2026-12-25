// Home page: the large texts beside the headline play three short repairs, the story list picks which demo video is on screen,
// and the video plays while it's in view.
// The texts are written for this page, short enough to read at a glance (Alex, 2026-12-24). They aren't Apollo's exact words:
// the heat and the stove burner are shortened from two played chats of the new texting (apollo repo, branch singularity, tag mbs,
// cases H3 and A18), the plumber is made up. Only show what Apollo can do: it passes on a visit, and never books one itself.
(() => {
  "use strict";

  // "pat" is the tenant, "ap" is Apollo, "mid" is what happens out of sight, "end" is what it meant for the landlord.
  // The first one is also in index.html, still, for anyone without motion or scripts: tools/build_pages.py, CHAT.
  const CONVERSATIONS = [
    [
      ["pat", "the heat won’t come on"],
      ["ap", "Is the thermostat screen on?"],
      ["pat", "no it’s totally blank"],
      ["ap", "That’s usually dead batteries. Can you try two new AAs?"],
      ["pat", "that worked, it’s warming up!"],
      ["end", "Fixed, and nobody bothered you."],
    ],
    [
      ["pat", "it’s leaking under the sink"],
      ["ap", "Can you put a bowl under it and send a photo?"],
      ["pat", "here, it’s coming from the pipe"],
      ["mid", "Apollo sends you the details. You pick a plumber."],
      ["ap", "Your landlord confirmed a plumber for tomorrow at 9. Does that work?"],
      ["pat", "yes, I’ll be home"],
      ["end", "All you did was approve the decision."],
    ],
    [
      ["pat", "the stove burner died again"],
      ["ap", "What was done the last time?"],
      ["pat", "new coil, third one this month"],
      ["ap", "Then it may be the socket, not the coil. Do the other burners work?"],
      ["pat", "yep, all of them"],
      ["end", "You know what to check before anyone comes."],
    ],
  ];

  const card = document.getElementById("live-texts");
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
    const air = card.querySelector(".texts-body");
    const toggle = card.querySelector(".texts-toggle");
    const dots = [...card.querySelectorAll(".texts-dots i")];
    card.classList.add("playing");
    toggle.hidden = false;

    let paused = false, visible = true, wake = null, all = [];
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

    toggle.addEventListener("click", () => {
      paused = !paused;
      toggle.setAttribute("aria-label", paused ? "Play the conversation" : "Pause the conversation");
      toggle.querySelector(".i-pause").style.display = paused ? "none" : "";
      toggle.querySelector(".i-play").style.display = paused ? "" : "none";
      resume();
    });
    new IntersectionObserver((seen) => { visible = seen[0].isIntersecting; resume(); }, { threshold: 0.2 }).observe(card);
    document.addEventListener("visibilitychange", resume);

    // The newest text is lowest and large. Each older one moves up, smaller and fainter. The closing line doesn't push the last text back.
    // Together they stay in the middle of the space, so a new conversation starts level with the headline.
    const settle = (fresh) => {
      let up = 0;
      const spots = all.map((_, back) => {
        const el = all[all.length - 1 - back];
        const age = all[all.length - 1].classList.contains("end") ? Math.max(0, back - 1) : back;
        const size = [1, 0.88, 0.78, 0.7][age] || 0.64;
        const spot = { el, up, size, opacity: [1, 0.62, 0.38, 0.22][age] || 0.12 };
        up += el.offsetHeight * size + 24;
        return spot;
      });
      const lift = Math.max(0, (air.clientHeight - up + 24) / 2);
      if (fresh) {
        fresh.style.transition = "none";   // it starts just under its place, then moves in
        fresh.style.transform = `translateY(${36 - lift}px)`;
        void fresh.offsetHeight;
        fresh.style.transition = "";
      }
      for (const { el, up, size, opacity } of spots) {
        el.style.transform = `translateY(${-up - lift}px) scale(${size})`;
        el.style.opacity = opacity;
      }
    };
    new ResizeObserver(() => settle()).observe(air);

    const add = (who, text) => {
      const el = document.createElement("div");
      el.className = "text " + who;
      if (who === "ap") {
        el.append(...text.split(" ").map((word) => {
          const w = document.createElement("span");
          w.className = "word";
          w.textContent = word + " ";
          return w;
        }));
      } else el.textContent = text;
      el.style.opacity = 0;
      air.appendChild(el);
      all.push(el);
      settle(el);
      return el;
    };

    (async () => {
      for (let round = 0; ; round = (round + 1) % CONVERSATIONS.length) {
        air.replaceChildren();
        all = [];
        dots.forEach((d, i) => d.classList.toggle("on", i === round));
        await wait(350);
        for (const [who, text] of CONVERSATIONS[round]) {
          const el = add(who, text);
          if (who === "ap") {
            await wait(350);
            for (const w of el.children) { w.classList.add("on"); await wait(75); }
            await wait(1000);
          } else await wait({ end: 4200, mid: 2600 }[who] || 1500);
        }
        for (const el of all) el.style.opacity = 0;
        await wait(900);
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
