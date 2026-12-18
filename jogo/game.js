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
  const locationBadge = byId("location");
  const powerHud = byId("power-hud");
  const swordHud = byId("sword-hud");
  const swordLabel = byId("sword-label");
  const giantHud = byId("giant-hud");
  const giantClock = byId("giant-clock");
  const shieldHud = byId("shield-hud");
  const shieldLabel = byId("shield-label");
  const shieldClock = byId("shield-clock");
  const ticketProgress = byId("ticket-progress");
  const cardBonus = byId("card-bonus");
  const soundButton = byId("sound-button");
  const soundIcon = byId("sound-icon");
  const levels = ["music", "effects"].map(channel => ({
    range: byId(channel + "-level"),
    label: byId(channel + "-value"),
    key: "trilhas-de-sao-joao." + channel + "-level",
  }));
  const notice = byId("notice");
  const hintAnnouncement = byId("hint-announcement");
  const announcement = byId("announcement");
  const stamps = stage.querySelectorAll(".stamp[data-ticket]");
  const numbers = new Intl.NumberFormat("pt-BR");
  const scoreKey = "trilhas-de-sao-joao.best-score";
  const characterKey = "trilhas-de-sao-joao.character";
  const characters = globalThis.TrilhasCharacters;
  const mutedKey = "trilhas-de-sao-joao.sound-muted";
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const catchDuration = 920;
  const landingDuration = 230;
  const openingDuration = 3.2;

  const storedScore = Number(readSetting(scoreKey));
  let best = Number.isSafeInteger(storedScore) && storedScore > 0 ? storedScore : 0;
  let muted = readSetting(mutedKey) === "true";
  // The runner changes drawings and texts only. The simulation never sees this choice.
  let character = characters.byId(readSetting(characterKey));
  let run = sim.createRun(1);
  let view = "intro";
  let frameId = 0;
  let previousTime = 0;
  let worldSeconds = 0;
  let openingElapsed = 0;
  let openingRun;
  let bonusUntil = 0;
  let gesture = null;
  let catchStarted = 0;
  let landingAt = -Infinity;
  // Seconds to the obstacle. Preview first, then prompt within the action window.
  const obstacleHints = {
    crate: { preview: "Caixa à frente", action: "Pule a caixa", start: 0.46, end: 0.16, phase: "jump" },
    barrier: { preview: "Faixa bloqueada", action: "Mude de faixa", start: 0.85, end: 0.16, phase: "blocked" },
    arch: { preview: "Arco baixo à frente", action: "Abaixe para passar", start: 0.54, end: 0.04 },
    gap: { preview: "Vala à frente", action: "Pule a vala", start: 0.35, end: 0.04, phase: "jump" },
    platform: { preview: "Plataforma à frente", action: "Pule sobre a plataforma", start: 0.47, end: 0.14 },
  };
  const routeHints = {
    ramp: "Siga em frente para subir a rampa",
    wagonRoof: "A rampa leva ao teto dos vagões",
    wagonInside: "A rampa leva ao corredor do vagão",
  };
  const shownRoutes = new Map();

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

  function paintPortrait(canvas, runner) {
    const width = 46;
    const height = 60;
    const size = 62;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    function place() {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2, height - 3);
    }
    place();
    globalThis.TrilhasFigure.create(ctx).draw(runner.figure, { size, swing: 0.75 });
    if (!runner.atlas) return;
    // The painted sheet replaces the figure as soon as it arrives.
    const sheet = new Image();
    sheet.addEventListener("load", () => {
      const scale = size / 622;
      const [x, y] = runner.atlas.cycle[0];
      place();
      ctx.drawImage(sheet, 0, 0, 627, 627, -x * scale, -y * scale, 627 * scale, 627 * scale);
    });
    sheet.src = runner.atlas.run;
  }

  function applyCharacter() {
    for (const label of document.querySelectorAll("[data-runner-name]")) label.textContent = character.name;
    for (const option of byId("runner-choice").querySelectorAll("input")) option.checked = option.value === character.id;
  }

  function buildRunnerChoice() {
    const group = byId("runner-choice");
    for (const runner of characters.list) {
      const option = document.createElement("label");
      option.className = "runner-option";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "runner";
      radio.value = runner.id;
      radio.className = "visually-hidden";
      radio.addEventListener("change", () => {
        character = runner;
        saveSetting(characterKey, runner.id);
        applyCharacter();
        renderFrame(performance.now());
      });
      const card = document.createElement("span");
      card.className = "runner-card";
      const portrait = document.createElement("canvas");
      portrait.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "runner-name";
      name.textContent = runner.name;
      card.append(portrait, name);
      option.append(radio, card);
      group.append(option);
      paintPortrait(portrait, runner);
    }
    applyCharacter();
  }

  function applyLevels() {
    for (const { range, label } of levels) {
      label.textContent = range.value + "%";
      range.setAttribute("aria-valuetext", label.textContent);
    }
    sound.setLevels(levels[0].range.valueAsNumber / 100, levels[1].range.valueAsNumber / 100);
  }

  function refreshSoundButton() {
    sound.setMuted(muted);
    byId("enable-audio").hidden = !muted;
    soundButton.setAttribute("aria-pressed", String(!muted));
    soundButton.title = muted ? "Ativar som (M)" : "Silenciar som (M)";
    soundIcon.setAttribute("href", muted ? "#ic-muted" : "#ic-sound");
  }

  function toggleSound() {
    muted = !muted;
    saveSetting(mutedKey, muted);
    refreshSoundButton();
    if (!muted && (view === "running" || view === "opening")) sound.activate();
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
      sim.clearInput(run);
      showNotice("");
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

    const charges = run.swordCharges;
    const active = Number(!!run.shieldCharges) + Number(!!charges) + Number(!!run.giantTime);
    powerHud.hidden = !active;
    locationBadge.hidden = !!active;
    powerHud.classList.toggle("combined", active > 1);
    powerHud.classList.toggle("triple", active === 3);
    function updatePower(badge, label, value, title, seconds) {
      badge.hidden = !value;
      if (!value) return;
      if (label.textContent !== value) label.textContent = value;
      if (badge.title !== title) {
        badge.title = title;
        badge.setAttribute("aria-label", title);
      }
      const last = String(seconds > 0 && seconds <= 2);
      if (badge.dataset.last !== last) badge.dataset.last = last;
    }
    const shieldSeconds = Math.ceil(run.shieldTime);
    const giantSeconds = Math.ceil(run.giantTime);
    updatePower(shieldHud, shieldLabel, run.shieldCharges && "×" + run.shieldCharges,
      "Escudo, " + run.shieldCharges + " de 2 cargas, " + shieldSeconds + " s", shieldSeconds);
    if (run.shieldCharges && shieldClock.textContent !== shieldSeconds + " s") shieldClock.textContent = shieldSeconds + " s";
    updatePower(swordHud, swordLabel, charges && "×" + charges,
      "Espada, " + charges + " de 3 cortes");
    updatePower(giantHud, giantClock, giantSeconds && giantSeconds + " s",
      "Gigante, " + giantSeconds + " s", giantSeconds);

    if (run.effect === "giant") announcement.textContent = "Gigante por seis segundos. Passe por qualquer obstáculo.";
    if (run.effect === "sword") announcement.textContent = "Espada equipada. Três cortes automáticos.";
    if (run.effect === "slash") announcement.textContent = charges ? "Cortes restantes, " + charges + "." : "Espada esgotada.";
    if (run.effect === "shield") announcement.textContent = "Escudo ativo. Dois impactos ou sete segundos.";
    if (run.effect === "smash") announcement.textContent = run.shieldCharges ? "Um impacto restante." : "Escudo esgotado.";
    const progress = "Bilhetes " + run.stamps.length + "/3";
    if (ticketProgress.textContent !== progress) ticketProgress.textContent = progress;
    if (run.event === "card") {
      bonusUntil = worldSeconds + 1.7;
      announcement.textContent = "Cartão completo. Mais 150 pontos.";
    }
    const bonusActive = worldSeconds < bonusUntil;
    if (ticketProgress.hidden !== bonusActive) {
      ticketProgress.hidden = bonusActive;
      cardBonus.hidden = !bonusActive;
    }
    for (const stamp of stamps) {
      stamp.classList.toggle("collected", run.stamps.includes(stamp.dataset.ticket));
    }
  }

  function showNotice(message, phase = "preview") {
    if (notice.textContent === message && notice.dataset.phase === phase) return;
    notice.hidden = !message;
    notice.dataset.phase = phase;
    notice.textContent = message;
    hintAnnouncement.textContent = message;
  }

  const powerHints = { shield: "Escudo", sword: "Espada", magnet: "Superímã", giant: "Gigante 3×" };

  function offerHint() {
    if (run.distance < 18) return showNotice("Siga as pepitas");
    let route;
    let pickup;
    const aligned = Math.abs(run.playerX - run.lane) <= 0.5;
    for (const item of run.entities) {
      const seconds = (item.z - run.distance) / run.speed;
      if (seconds > 1.35) break;
      if (seconds <= 0) continue;
      if (powerHints[item.kind]) {
        if (item.lane === run.lane || !pickup) pickup = item;
        continue;
      }
      if (!aligned || item.lane !== run.lane) continue;
      const hint = obstacleHints[item.kind];
      if (hint) {
        if (seconds + .045 < run.giantTime) break;
        if (run.swordCharges && sim.isBreakable(item.kind)) {
          if (run.magnetPulse) break;
          return showNotice("Corte automático", "sword");
        }
        if (run.shieldCharges && seconds + .12 < run.shieldTime) return showNotice("Escudo ativo", "shield");
        if (seconds > hint.start) return showNotice(hint.preview, hint.phase === "jump" ? "approach" : hint.phase);
        const vertical = item.kind !== "barrier";
        if (seconds < hint.end || (vertical && run.jumpTime !== null)
          || (item.kind === "arch" && run.ducking)) return showNotice("");
        return showNotice(hint.action, hint.phase ?? "act");
      }
      if (!route && routeHints[item.kind]) route = item;
    }
    if (run.magnetPulse) {
      const { count, points } = run.magnetPulse;
      const items = count + (count === 1 ? " item" : " itens");
      return showNotice("Superímã · " + items + " · +" + numbers.format(points), "magnet");
    }
    if (run.giantTime > 0 && run.giantTime <= 1) return showNotice("Voltando ao normal", "giant");
    if (run.impact?.effect === "slash" && run.impact.age < .42) {
      return showNotice(run.swordCharges ? "Corte!" : "Último corte", "sword");
    }
    if (pickup && (run.wagonMode !== "inside" || run.giantTime)) {
      const side = pickup.lane - run.lane;
      const name = powerHints[pickup.kind];
      const message = side < 0 ? "← " + name : side > 0 ? name + " →" : name + " à frente";
      return showNotice(message, pickup.kind);
    }
    if (run.giantTime > 0 || !aligned || run.wagonMode === "inside") return showNotice("");
    if (route && (!shownRoutes.has(route.kind) || shownRoutes.get(route.kind) === route.id)) {
      shownRoutes.set(route.kind, route.id);
      return showNotice(routeHints[route.kind]);
    }
    showNotice("");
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
      character: character.id,
    });
  }

  function showResult() {
    setView("finished");
    renderFrame(performance.now());
    announcement.textContent = "O guará alcançou " + character.name + ". " + numbers.format(run.score) + " pontos.";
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
    const previousGiantTime = run.giantTime;
    sim.step(run, dt);
    if (previousGiantTime > 1 && run.giantTime <= 1) sound.play("shrink");
    if (run.footContact === "landing") landingAt = now;
    sound.update(run, dt, motionPreference.matches);
    if (run.triggeredAction) sound.play(run.triggeredAction);
    if (run.effect) sound.play(run.effect);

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
    if (run.effect !== "magnet" && (run.event === "card" || run.event === "ticket" || run.event === "nugget" || run.event === "diamond")) {
      sound.play(run.event);
    }
    offerHint();
    frameId = requestAnimationFrame(tick);
  }

  function beginFrames() {
    setView("running");
    offerHint();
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
  }

  function paintOpening() {
    const progress = openingElapsed / openingDuration;
    const step = Math.sin(progress * Math.PI);
    const distance = -38 * (1 - progress);
    openingRun.distance = distance;
    openingRun.playerX = -0.26 * step + Math.sin(progress * Math.PI * 3) * 0.035;
    openingRun.wolfX = -0.24 * step;
    openingRun.wolfVelocity = -0.24 * Math.PI / openingDuration * Math.cos(progress * Math.PI);
    openingRun.wolfLag = run.wolfLag + 0.22 * (1 - progress);
    renderer.draw(openingRun, {
      introProgress: progress,
      seconds: worldSeconds,
      reducedMotion: motionPreference.matches,
      character: character.id,
    });
  }

  function openingFrame(now) {
    frameId = 0;
    if (view !== "opening" || document.hidden) return;

    const dt = Math.min(openingDuration - openingElapsed, 0.05, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;
    openingElapsed = Math.min(openingDuration, openingElapsed + dt);
    worldSeconds += dt;
    openingRun.footContact = null;
    sim.advanceGait(openingRun, dt);
    paintOpening();
    sound.update(openingRun, dt, motionPreference.matches);
    if (openingElapsed === openingDuration) startRun();
    else frameId = requestAnimationFrame(openingFrame);
  }

  function start(withOpening) {
    shownRoutes.clear();
    bonusUntil = 0;
    worldSeconds = 0;
    openingElapsed = 0;
    catchStarted = 0;
    landingAt = -Infinity;
    run = sim.createRun(Math.floor(Math.random() * 0x100000000));
    sound.activate();
    if (withOpening) {
      openingRun = { ...run };
      // Count back from the starting pose, so the full chase ends on the same foot.
      sim.advanceGait(openingRun, -openingDuration);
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
    if (sim.move(run, action === "left" ? -1 : 1)) sound.play("lane");
  }

  function togglePause() {
    if (view === "running") {
      setView("paused");
    } else if (view === "paused") {
      resume();
    }
  }

  buttons.intro.addEventListener("click", () => start(!motionPreference.matches));
  byId("watch-opening")?.addEventListener("click", () => start(true));
  buttons.opening.addEventListener("click", startRun);
  buttons.paused.addEventListener("click", resume);
  buttons.finished.addEventListener("click", () => start(false));
  byId("pause-menu").addEventListener("click", () => setView("intro"));
  byId("finish-menu").addEventListener("click", () => setView("intro"));
  byId("pause-button").addEventListener("click", togglePause);
  for (const { range, key } of levels) {
    const value = readSetting(key);
    if (value !== null && /^\d{1,3}$/.test(value) && Number(value) <= 100) range.value = value;
    range.addEventListener("input", () => {
      applyLevels();
      saveSetting(key, range.value);
    });
  }
  applyLevels();
  byId("enable-audio").addEventListener("click", () => {
    if (muted) toggleSound();
    buttons.paused.focus({ preventScroll: true });
  });
  soundButton.addEventListener("click", toggleSound);
  refreshSoundButton();
  buildRunnerChoice();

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
