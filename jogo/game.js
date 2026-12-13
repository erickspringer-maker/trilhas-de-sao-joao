(() => {
  "use strict";

  const sim = globalThis.TrilhasSim;
  const sound = globalThis.TrilhasAudio.createAudio();
  const world = document.getElementById("world");
  const renderer = globalThis.TrilhasRender.createRenderer(world);
  const byId = (id) => document.getElementById(id);
  const stage = byId("stage");
  const views = { intro: byId("intro"), opening: byId("chase-opening"), paused: byId("paused"), finished: byId("finished") };
  const buttons = { intro: byId("start"), opening: byId("skip-opening"), paused: byId("resume"), finished: byId("restart") };
  const hud = byId("hud");
  const controls = byId("controls");
  const points = byId("points");
  const nuggetCount = byId("nugget-count");
  const diamondCount = byId("diamond-count");
  const district = byId("district");
  const ticketProgress = byId("ticket-progress");
  const soundButton = byId("sound-button");
  const soundIcon = byId("sound-icon");
  const notice = byId("notice");
  const announcement = byId("announcement");
  const stamps = stage.querySelectorAll(".stamp[data-ticket]");
  const numbers = new Intl.NumberFormat("pt-BR");
  const scoreKey = "trilhas-de-sao-joao.best-score";
  const mutedKey = "trilhas-de-sao-joao.sound-muted";
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const catchDuration = 920;
  const landingDuration = 230;
  const openingDuration = 3.2;

  const storedScore = Number(readSetting(scoreKey));
  let best = Number.isSafeInteger(storedScore) && storedScore > 0 ? storedScore : 0;
  let muted = readSetting(mutedKey) === "true";
  let run = sim.createRun(1);
  let view = "intro";
  let frameId = 0;
  let previousTime = 0;
  let worldSeconds = 0;
  let openingElapsed = 0;
  let openingRun;
  let noticeUntil = 0;
  let gesture = null;
  let catchStarted = 0;
  let landingAt = -Infinity;
  const obstacleHints = {
    arch: "Abaixe para passar sob o arco.",
    gap: "Pule a vala ou mude de faixa.",
    ramp: "Entre na faixa da rampa para subir.",
    platform: "Pule sobre a plataforma para subir.",
    wagonRoof: "Suba pela rampa e corra sobre os vagões.",
    wagonInside: "Suba pela rampa baixa e atravesse o vagão por dentro.",
  };
  const seenHints = new Set();

  function readSetting(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function saveSetting(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Storage may be unavailable in private browsing or on some file URLs.
    }
  }

  function refreshSoundButton() {
    sound.setMuted(muted);
    soundButton.setAttribute("aria-pressed", String(!muted));
    soundButton.title = muted ? "Ativar som (M)" : "Silenciar som (M)";
    soundIcon.setAttribute("href", muted ? "#ic-muted" : "#ic-sound");
  }

  function toggleSound() {
    muted = !muted;
    saveSetting(mutedKey, muted);
    refreshSoundButton();
    if (!muted && view === "running") sound.activate();
  }

  function setView(nextView) {
    view = nextView;
    stage.dataset.view = nextView;
    for (const [name, panel] of Object.entries(views)) {
      panel.hidden = name !== nextView;
    }
    const running = nextView === "running";
    hud.hidden = !running;
    controls.hidden = !running;
    if (!running) {
      sound.pause();
      gesture = null;
      notice.hidden = true;
      noticeUntil = 0;
      if (frameId) cancelAnimationFrame(frameId);
      frameId = 0;
    }
    (buttons[nextView] || stage).focus({ preventScroll: true });
  }

  function refreshHud() {
    const score = numbers.format(run.score);
    if (points.textContent !== score) points.textContent = score;
    const gold = numbers.format(run.nuggets);
    const gems = numbers.format(run.diamonds);
    if (nuggetCount.textContent !== gold) nuggetCount.textContent = gold;
    if (diamondCount.textContent !== gems) diamondCount.textContent = gems;

    const place = sim.DISTRICTS[sim.districtAt(run.distance)];
    if (district.textContent !== place.name) {
      district.textContent = place.name;
      announcement.textContent = place.name + ". " + place.subtitle;
    }

    const progress = "Bilhetes " + run.stamps.length + "/3";
    if (ticketProgress.textContent !== progress) ticketProgress.textContent = progress;
    for (const stamp of stamps) {
      stamp.classList.toggle("collected", run.stamps.includes(stamp.dataset.ticket));
    }
  }

  function showNotice(message, time) {
    notice.textContent = message;
    notice.hidden = false;
    noticeUntil = time + 1700;
    announcement.textContent = message;
  }

  function offerHint(now) {
    if (!notice.hidden || run.wagonMode === "inside") return;
    const next = run.entities.find((entity) => {
      const ahead = entity.z - run.distance;
      const isLocalHazard = entity.kind === "arch" || entity.kind === "gap";
      return ahead > 2 && ahead <= 21 && Object.hasOwn(obstacleHints, entity.kind)
        && !seenHints.has(entity.kind) && (!isLocalHazard || entity.lane === run.lane);
    });
    if (!next) return;
    seenHints.add(next.kind);
    showNotice(obstacleHints[next.kind], now);
  }

  function recordResult() {
    const newRecord = run.score > best;
    if (newRecord) {
      best = run.score;
      saveSetting(scoreKey, best);
    }
    byId("record-label").hidden = !newRecord;
    byId("result-score").textContent = numbers.format(run.score);
    byId("result-distance").textContent = numbers.format(Math.floor(run.distance)) + " m";
    byId("result-tickets").textContent = numbers.format(run.tickets);
    byId("result-nuggets").textContent = numbers.format(run.nuggets);
    byId("result-diamonds").textContent = numbers.format(run.diamonds);
    byId("result-best").textContent = numbers.format(best);
  }

  function renderFrame(now) {
    let catchProgress = null;
    if (view === "catching") catchProgress = Math.min(1, Math.max(0, (now - catchStarted) / catchDuration));
    if (view === "finished") catchProgress = 1;
    renderer.draw(run, {
      seconds: worldSeconds,
      catchProgress,
      landing: view === "running" ? Math.max(0, 1 - (now - landingAt) / landingDuration) : 0,
      reducedMotion: motionPreference.matches,
    });
  }

  function showResult() {
    setView("finished");
    renderFrame(performance.now());
    announcement.textContent = "O guará alcançou Lia. " + numbers.format(run.score) + " pontos.";
  }

  function catchFrame(now) {
    frameId = 0;
    if (view !== "catching") return;
    if (now - catchStarted >= catchDuration) {
      showResult();
      return;
    }
    renderFrame(now);
    frameId = requestAnimationFrame(catchFrame);
  }

  function tick(now) {
    frameId = 0;
    if (view !== "running") return;

    const dt = Math.min(0.05, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;
    worldSeconds += dt;
    const wasAirborne = run.jumpTime !== null;
    sim.step(run, dt);
    if (wasAirborne && run.jumpTime === null) landingAt = now;
    sound.update(run, dt);

    if (run.ended) {
      recordResult();
      sound.play("hit");
      catchStarted = now;
      setView("catching");
      renderFrame(now);
      frameId = requestAnimationFrame(catchFrame);
      return;
    }

    renderFrame(now);
    refreshHud();
    if (run.event === "card") {
      sound.play("card");
      showNotice("Cartão completo · +150 pontos", now);
    } else if (run.event === "ticket" || run.event === "nugget" || run.event === "diamond") {
      sound.play(run.event);
    }
    if (noticeUntil && now >= noticeUntil) {
      noticeUntil = 0;
      notice.hidden = true;
    }
    offerHint(now);
    frameId = requestAnimationFrame(tick);
  }

  function beginFrames() {
    setView("running");
    previousTime = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  function resume() {
    sound.activate();
    sound.resume();
    beginFrames();
  }

  function startRun() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    openingRun = null;
    refreshHud();
    beginFrames();
    showNotice("Pegue as pepitas. Pule a caixa ou mude de faixa.", previousTime);
  }

  function paintOpening() {
    const progress = openingElapsed / openingDuration;
    const step = Math.sin(progress * Math.PI);
    const distance = -38 * (1 - progress);
    openingRun.distance = distance;
    openingRun.playerX = -0.26 * step + Math.sin(progress * Math.PI * 3) * 0.035;
    openingRun.stride = distance * 1.65;
    openingRun.wolfStride = distance * 1.76;
    openingRun.wolfX = run.wolfX - 0.20 * step;
    openingRun.wolfLag = run.wolfLag + 0.22 * (1 - progress) - 0.78 * step;
    renderer.draw(openingRun, {
      introProgress: progress,
      seconds: worldSeconds,
      reducedMotion: motionPreference.matches,
    });
  }

  function openingFrame(now) {
    frameId = 0;
    if (view !== "opening" || document.hidden) return;
    if (motionPreference.matches) {
      startRun();
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;
    openingElapsed = Math.min(openingDuration, openingElapsed + dt);
    worldSeconds += dt;
    paintOpening();
    sound.update(openingRun, dt);
    if (openingElapsed === openingDuration) startRun();
    else frameId = requestAnimationFrame(openingFrame);
  }

  function start(withOpening) {
    seenHints.clear();
    worldSeconds = 0;
    openingElapsed = 0;
    catchStarted = 0;
    landingAt = -Infinity;
    run = sim.createRun(Math.floor(Math.random() * 0x100000000));
    sound.activate();
    if (withOpening && !motionPreference.matches) {
      openingRun = { ...run };
      setView("opening");
      sound.start();
      previousTime = performance.now();
      paintOpening();
      frameId = requestAnimationFrame(openingFrame);
      return;
    }
    sound.start();
    startRun();
  }

  function input(action) {
    if (view !== "running") return;
    if (action === "jump") {
      if (sim.jump(run)) sound.play("jump");
      return;
    }
    if (action === "duck") {
      if (sim.duck(run)) sound.play("duck");
      return;
    }
    sim.move(run, action === "left" ? -1 : 1);
  }

  function togglePause() {
    if (view === "running") {
      setView("paused");
    } else if (view === "paused") {
      resume();
    }
  }

  buttons.intro.addEventListener("click", () => start(true));
  buttons.opening.addEventListener("click", startRun);
  buttons.paused.addEventListener("click", resume);
  buttons.finished.addEventListener("click", () => start(false));
  byId("pause-menu").addEventListener("click", () => setView("intro"));
  byId("finish-menu").addEventListener("click", () => setView("intro"));
  byId("pause-button").addEventListener("click", togglePause);
  soundButton.addEventListener("click", toggleSound);
  refreshSoundButton();

  for (const button of controls.querySelectorAll("[data-action]")) {
    let handledTouch = false;
    button.addEventListener("pointerdown", (event) => {
      handledTouch = event.pointerType !== "mouse" && event.isPrimary;
      if (!handledTouch) return;
      event.preventDefault();
      input(button.dataset.action);
    });
    button.addEventListener("click", (event) => {
      if (!handledTouch || event.detail === 0) input(button.dataset.action);
      handledTouch = false;
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.code === "KeyM") {
      event.preventDefault();
      toggleSound();
      return;
    }
    if (event.key === "Escape" && view === "opening") {
      event.preventDefault();
      startRun();
      return;
    }
    if (event.key === "Escape" && (view === "running" || view === "paused")) {
      event.preventDefault();
      togglePause();
      return;
    }
    if (view !== "running") return;
    const actions = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "jump", ArrowDown: "duck" };
    const spaceToJump = event.code === "Space" && !(event.target instanceof HTMLButtonElement);
    const action = spaceToJump ? "jump" : actions[event.key];
    if (action) {
      event.preventDefault();
      input(action);
    }
  });

  stage.addEventListener("pointerdown", (event) => {
    if (view !== "running" || event.pointerType === "mouse" || gesture || event.target.closest("button")) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  });

  function handleSwipe(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    gesture = null;
    if (Math.abs(dx) > Math.abs(dy)) {
      input(dx < 0 ? "left" : "right");
    } else {
      input(dy < 0 ? "jump" : "duck");
    }
  }

  function clearGesture(event) {
    if (gesture?.id === event.pointerId) gesture = null;
  }

  stage.addEventListener("pointermove", handleSwipe);
  stage.addEventListener("pointerup", (event) => {
    handleSwipe(event);
    clearGesture(event);
  });
  stage.addEventListener("pointercancel", clearGesture);
  stage.addEventListener("lostpointercapture", clearGesture);

  document.addEventListener("visibilitychange", () => {
    if (view === "opening") {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        sound.pause();
      } else if (!frameId) {
        sound.resume();
        previousTime = performance.now();
        frameId = requestAnimationFrame(openingFrame);
      }
      return;
    }
    if (!document.hidden) return;
    if (view === "running") setView("paused");
    if (view === "catching") showResult();
  });

  function resize() {
    renderer.resize();
    if (view === "opening") paintOpening();
    else renderFrame(performance.now());
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
})();
