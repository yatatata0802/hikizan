(function () {
  "use strict";

  const STORAGE = {
    name: "mathHero_childName_v1",
    xp: "mathHero_xp_v1",
    stamps: "mathHero_stampsMay_v1",
  };

  const PRAISES = [
    "パパよりてがはやいかも！すごすぎ！",
    "きんきゅうこうげき、ばっちり！",
    "えがおがいちばんのほうしゃくだよ！",
    "まようところもあるけど、ちゃんとわかってるね！",
    "こんなかんたん、らくしょうだね！（パパもおどろき）",
    "ちゅうもく！　かんぺき！",
    "つぎもいっしょにエイエイオー！",
  ];

  /** @type {{ minuend: number, sub: number, ones: number, tens: number, debt: number, ballVal: number, answer: number }} */
  let current = null;
  let attemptsEarly = false;
  let sessionEnded = false;
  let stampSlots = [false, false, false, false, false];
  let totalXp = 0;
  let timerId = null;
  let timerSec = 10 * 60;
  let idleTimer = null;
  let lastInteract = Date.now();

  /** Web Audio */
  const audio = {
    ctx: null,
    ensure() {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      return this.ctx;
    },
    resume() {
      const c = this.ensure();
      if (c && c.state === "suspended") c.resume();
    },
    tone(freq, dur, type = "sine", vol = 0.08) {
      const c = this.ensure();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = vol;
      o.connect(g);
      g.connect(c.destination);
      const t0 = c.currentTime;
      o.start(t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.stop(t0 + dur + 0.02);
    },
    playPop() {
      this.tone(520, 0.08, "triangle", 0.1);
      setTimeout(() => this.tone(880, 0.06, "sine", 0.06), 40);
    },
    playSparkle() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.12, "sine", 0.07), i * 70));
    },
    playTap() {
      this.tone(380, 0.05, "square", 0.04);
    },
    playWhoosh() {
      const c = this.ensure();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(450, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(120, c.currentTime + 0.35);
      g.gain.value = 0.03;
      o.connect(g);
      g.connect(c.destination);
      const t0 = c.currentTime;
      o.start(t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      o.stop(t0 + 0.38);
    },
    playOops() {
      this.tone(180, 0.12, "triangle", 0.07);
    },
    playHint() {
      this.tone(440, 0.1, "sine", 0.06);
      setTimeout(() => this.tone(554, 0.15, "sine", 0.06), 120);
    },
  };

  function $(id) {
    return document.getElementById(id);
  }

  function loadState() {
    try {
      const xs = localStorage.getItem(STORAGE.xp);
      if (xs) totalXp = parseInt(xs, 10) || 0;
      const ss = localStorage.getItem(STORAGE.stamps);
      if (ss) {
        const arr = JSON.parse(ss);
        if (Array.isArray(arr) && arr.length === 5) stampSlots = arr.map(Boolean);
      }
    } catch (_) {}
  }

  function saveXp() {
    try {
      localStorage.setItem(STORAGE.xp, String(totalXp));
    } catch (_) {}
  }

  function saveStamps() {
    try {
      localStorage.setItem(STORAGE.stamps, JSON.stringify(stampSlots));
    } catch (_) {}
  }

  function bumpInteract() {
    lastInteract = Date.now();
    hideIdleHint();
    scheduleIdleHint();
  }

  function hideIdleHint() {
    const b = $("dad-bubble");
    b.classList.add("hidden");
    b.textContent = "";
  }

  function scheduleIdleHint() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const idleMs = Date.now() - lastInteract;
      if (idleMs >= 24000 && !sessionEnded)
        showHintBubble(
          "ゆっくりでいいよ！　ステップ2では『いちのくらいだけ』のひきざんをみようね。",
          false,
        );
    }, 24000);
  }

  function showHintBubble(text, withSound = true) {
    audio.resume();
    if (withSound) audio.playHint();
    const b = $("dad-bubble");
    b.textContent = text;
    b.classList.remove("hidden");
  }

  function randomBorrowProblem() {
    for (let i = 0; i < 80; i++) {
      const minuend = 11 + Math.floor(Math.random() * 89);
      const sub = 2 + Math.floor(Math.random() * 8);
      const ones = minuend % 10;
      if (ones >= sub) continue;
      if (ones === 0) continue;
      const tens = minuend - ones;
      const debt = sub - ones;
      const ballVal = ones - sub;
      return { minuend, sub, ones, tens, debt, ballVal, answer: minuend - sub };
    }
    return { minuend: 32, sub: 7, ones: 2, tens: 30, debt: 5, ballVal: -5, answer: 25 };
  }

  function renderStamps() {
    const row = $("stamp-row");
    row.innerHTML = "";
    stampSlots.forEach((filled, idx) => {
      const d = document.createElement("div");
      d.className = "stamp" + (filled ? " filled" : "");
      d.textContent = filled ? "★" : String(idx + 1);
      row.appendChild(d);
    });
    $("stamp-count").textContent = String(stampSlots.filter(Boolean).length);
  }

  function awardStamp() {
    let idx = stampSlots.findIndex((x) => !x);
    if (idx === -1) {
      stampSlots = [false, false, false, false, false];
      idx = 0;
    }
    stampSlots[idx] = true;
    saveStamps();
    renderStamps();
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function startSessionTimer() {
    if (timerId) clearInterval(timerId);
    timerSec = 10 * 60;
    $("timer-text").textContent = formatTime(timerSec);
    timerId = setInterval(() => {
      if (sessionEnded) return;
      timerSec -= 1;
      const pill = document.querySelector(".timer-pill");
      $("timer-text").textContent = formatTime(Math.max(timerSec, 0));
      pill.classList.toggle("low-time", timerSec <= 60);
      if (timerSec <= 0) {
        clearInterval(timerId);
        timerId = null;
        sessionEnded = true;
        $("overlay-success").classList.add("hidden");
        $("overlay-success").setAttribute("aria-hidden", "true");
        $("overlay-session").classList.remove("hidden");
        $("overlay-session").setAttribute("aria-hidden", "false");
        audio.playOops();
      }
    }, 1000);
  }

  function burstParticles() {
    const host = $("burst-particles");
    host.innerHTML = "";
    const colors = ["#fd79a8", "#ffeaa8", "#74b9ff", "#55efc4", "#a29bfe", "#fab1a0"];
    const br = host.getBoundingClientRect();
    const cx = br.left + br.width / 2;
    const cy = br.top + br.height / 2;
    for (let i = 0; i < 48; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      const ang = (Math.PI * 2 * i) / 48 + Math.random() * 0.4;
      const dist = 120 + Math.random() * 180;
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist;
      p.style.setProperty("--dx", `${dx}px`);
      p.style.setProperty("--dy", `${dy}px`);
      p.style.background = colors[i % colors.length];
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      host.appendChild(p);
    }
  }

  function resetStagePanels() {
    $("stage-intro").classList.remove("hidden");
    $("stage-ones-intro").classList.add("hidden");
    $("stage-split").classList.add("hidden");
    $("stage-result").classList.add("hidden");
    $("minus-ball-host").innerHTML = "";
    $("tap-tens-hint").classList.add("hidden");
    $("btn-next").classList.add("hidden");
    const tensEl = $("cell-tens");
    tensEl.classList.remove("tappable", "shake-hit");
    tensEl.removeAttribute("role");
    tensEl.removeAttribute("tabindex");
    tensEl.removeAttribute("aria-label");
    $("final-answer-box").innerHTML = "";
    $("ones-result-text").textContent = "?";
  }

  function loadProblem() {
    if (sessionEnded) return;
    audio.resume();
    current = randomBorrowProblem();
    attemptsEarly = false;
    resetStagePanels();
    $("minuend-full").textContent = String(current.minuend);
    $("subtrahend-full").textContent = String(current.sub);

    const tensDigit = Math.floor(current.minuend / 10);
    $("oi-full-op").textContent = `${current.minuend} − ${current.sub}`;
    $("oi-min-tens").textContent = String(tensDigit);
    $("oi-min-ones").textContent = String(current.ones);
    $("oi-sub-spacer").textContent = String(tensDigit);
    $("oi-sub-ones").textContent = String(current.sub);
    $("oi-big-left").textContent = String(current.ones);
    $("oi-big-right").textContent = String(current.sub);
    $("btn-ones-go-label").textContent = `${current.ones} − ${current.sub} をやってみる！`;
    $("oi-helper-digit").textContent = String(current.ones);
    $("oi-from-min").textContent = String(current.minuend);
    $("oi-tens-note").textContent = String(current.tens);

    $("val-tens").textContent = String(current.tens);
    $("val-ones").textContent = String(current.ones);
    $("ones-minus-label").textContent = `${current.ones} − ${current.sub}`;
    $("tap-hint-num").textContent = String(current.tens);
    bumpInteract();
  }

  function openOnesIntroStep() {
    $("stage-intro").classList.add("hidden");
    $("stage-ones-intro").classList.remove("hidden");
    audio.playTap();
  }

  function runMinusBallPhase() {
    $("stage-ones-intro").classList.add("hidden");
    $("stage-split").classList.remove("hidden");
    $("cell-tens").classList.remove("tappable");

    $("ones-result-text").textContent = "かんがえちゅう…";
    audio.playTap();

    setTimeout(() => {
      $("ones-result-text").innerHTML =
        `<span style="color:#d63031;font-weight:800">${current.ballVal}</span>（たりない）`;
      audio.playWhoosh();

      const host = $("minus-ball-host");
      host.innerHTML = "";
      const ball = document.createElement("div");
      ball.className = "minus-ball pop-in";
      ball.textContent = String(current.ballVal);
      ball.setAttribute("aria-label", `マイナスボール ${current.ballVal}`);
      host.appendChild(ball);
      ball.addEventListener(
        "animationend",
        () => {
          ball.classList.remove("pop-in");
        },
        { once: true },
      );

      setTimeout(() => {
        const cell = $("cell-tens");
        cell.classList.add("tappable");
        cell.setAttribute("role", "button");
        cell.setAttribute("tabindex", "0");
        cell.setAttribute(
          "aria-label",
          `じゅうのくらい ${current.tens}。マイナスボールをぶつける`,
        );
        $("tap-tens-hint").classList.remove("hidden");
        audio.playPop();
      }, 600);
    }, 900);
  }

  function onTensTap(ev) {
    bumpInteract();
    if (!current || sessionEnded) return;
    const cell = $("cell-tens");
    if (!cell.classList.contains("tappable")) {
      attemptsEarly = true;
      audio.playOops();
      showHintBubble("まって！　あおいボールがでてからタップだよ。", true);
      return;
    }

    cell.classList.remove("tappable");
    $("tap-tens-hint").classList.add("hidden");

    const ball = document.querySelector(".minus-ball");
    if (!ball) return;

    const rectBall = ball.getBoundingClientRect();
    const rectCell = cell.getBoundingClientRect();
    const dx = rectCell.left + rectCell.width / 2 - (rectBall.left + rectBall.width / 2);
    const dy = rectCell.top + rectCell.height / 2 - (rectBall.top + rectBall.height / 2);

    ball.classList.add("flying");
    ball.style.transform = `translate(${dx}px, ${dy}px) scale(0.35)`;
    audio.playWhoosh();

    setTimeout(() => {
      ball.style.opacity = "0";
      cell.classList.add("shake-hit");
      $("val-tens").textContent = String(current.answer);
      audio.playSparkle();
    }, 820);

    setTimeout(() => showSuccessFlow(), 1300);
  }

  function showSuccessFlow() {
    const firstTryBonus = !attemptsEarly;
    const base = 10;
    const gained = firstTryBonus ? base * 2 : base;
    totalXp += gained;
    saveXp();
    $("xp-text").textContent = String(totalXp);

    awardStamp();

    const name = $("display-name").textContent.trim() || "せんし";
    $("dad-praise").textContent = `${name}、${PRAISES[Math.floor(Math.random() * PRAISES.length)]}`;
    $("xp-gain").textContent = firstTryBonus
      ? `けいけんち +${gained}（いっぱつせいかいで2ばい！）`
      : `けいけんち +${gained}`;

    burstParticles();
    $("overlay-success").classList.remove("hidden");
    $("overlay-success").setAttribute("aria-hidden", "false");
    audio.resume();
    audio.playSparkle();
  }

  function wireEvents() {
    const titleSlot = $("title-name-placeholder");
    const inputName = $("input-name");
    inputName.addEventListener("input", () => {
      const v = inputName.value.trim();
      titleSlot.textContent = v || "〇〇";
    });

    $("btn-start").addEventListener("click", () => {
      audio.resume();
      const raw = $("input-name").value.trim();
      const name = raw || "ちびっこ";
      try {
        localStorage.setItem(STORAGE.name, name);
      } catch (_) {}
      $("display-name").textContent = name;
      document.title = `${name}専用・最強計算アプリ`;
      $("screen-name").classList.remove("active");
      $("screen-main").classList.add("active");
      $("screen-name").setAttribute("aria-hidden", "true");
      $("screen-main").setAttribute("aria-hidden", "false");
      loadState();
      $("xp-text").textContent = String(totalXp);
      renderStamps();
      startSessionTimer();
      loadProblem();
      bumpInteract();
    });

    $("btn-decompose").addEventListener("click", () => {
      if (sessionEnded) return;
      bumpInteract();
      openOnesIntroStep();
    });

    $("btn-ones-go").addEventListener("click", () => {
      if (sessionEnded) return;
      bumpInteract();
      audio.resume();
      runMinusBallPhase();
    });

    $("cell-tens").addEventListener("click", onTensTap);
    $("cell-tens").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onTensTap(e);
      }
    });

    $("btn-success-ok").addEventListener("click", () => {
      $("overlay-success").classList.add("hidden");
      $("overlay-success").setAttribute("aria-hidden", "true");
      loadProblem();
      bumpInteract();
    });

    $("btn-session-ok").addEventListener("click", () => {
      $("overlay-session").classList.add("hidden");
    });

    $("dad-hint-btn").addEventListener("click", () => {
      bumpInteract();
      showHintBubble(
        "ゆっくりでいいよ！　ステップ2ではいちのくらいだけのひきざんだよ。そのあとあおいボールがでたらじゅうのくらいをタップ！　パパもいっしょだよ。",
        true,
      );
    });

    ["click", "keydown", "touchstart"].forEach((ev) => {
      document.body.addEventListener(
        ev,
        () => {
          if ($("screen-main").classList.contains("active")) bumpInteract();
        },
        { passive: true },
      );
    });
  }

  function init() {
    loadState();
    renderStamps();
    try {
      const n = localStorage.getItem(STORAGE.name);
      if (n) $("input-name").value = n;
    } catch (_) {}
    wireEvents();
    scheduleIdleHint();
  }

  init();
})();
