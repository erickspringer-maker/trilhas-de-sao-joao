(() => {
  "use strict";

  const sim = globalThis.TrilhasSim;
  const sound = globalThis.TrilhasAudio.createAudio();
  const world = document.getElementById("world");
  const renderer = globalThis.TrilhasRender.createRenderer(world);
  const byId = (id) => document.getElementById(id);
  const stage = byId("stage");
  const views = {
    intro: byId("intro"), opening: byId("chase-opening"), paused: byId("paused"), finished: byId("finished"), album: byId("album"),
  };
  const buttons = {
    intro: byId("start"), opening: byId("skip-opening"), paused: byId("resume"), finished: byId("restart"), album: byId("album-close"),
  };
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
  const multiplier = byId("multiplier");
  const reviveButton = byId("revive");
  let floaterSlot = 0;
  const notice = byId("notice");
  const hintAnnouncement = byId("hint-announcement");
  const announcement = byId("announcement");
  const stamps = stage.querySelectorAll(".stamp[data-ticket]");
  const numbers = new Intl.NumberFormat("pt-BR");
  const scoreKey = "trilhas-de-sao-joao.best-score";
  const characterKey = "trilhas-de-sao-joao.character";
  const characters = globalThis.TrilhasCharacters;
  const routeKey = "trilhas-de-sao-joao.route";
  const routes = globalThis.TrilhasRoutes;
  const modeKey = "trilhas-de-sao-joao.mode";
  // Corrida is the game as it always was. Passeio is the calmer pace, with its own record.
  const modes = [
    { id: "corrida", name: "Corrida", note: "ritmo normal" },
    { id: "passeio", name: "Passeio", note: "mais calmo" },
  ];
  // Goals and the postcard album: a game around the game, kept on this device only.
  const goals = globalThis.TrilhasGoals;
  const goalsKey = "trilhas-de-sao-joao.goals";
  const albumKey = "trilhas-de-sao-joao.album";
  const postcards = goals.postcards(routes.list);
  const goalToast = byId("goal-toast");
  const mutedKey = "trilhas-de-sao-joao.sound-muted";
  const vibrationKey = "trilhas-de-sao-joao.vibration";
  // Short buzzes on phones that can vibrate, for collisions, powers and cards.
  const buzzes = {
    hit: [70, 40, 110], stumble: 45, smash: 35, slash: 20,
    sword: 30, magnet: 30, giant: 30, shield: 30, card: [25, 30, 25],
  };
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const catchDuration = 920;
  const landingDuration = 230;
  const openingDuration = 3.2;

  // The trail picks districts, looks, texts and sound. Each trail keeps its own record.
  let route = routes.byId(readSetting(routeKey));
  let mode = modes.find((option) => option.id === readSetting(modeKey)) ?? modes[0];
  let best = readBest();
  let muted = readSetting(mutedKey) === "true";
  const canVibrate = typeof navigator.vibrate === "function" && window.matchMedia("(pointer: coarse)").matches;
  // Off by default for whoever asked the system for less motion. The pause menu can change it.
  let vibration = readSetting(vibrationKey) === null ? !motionPreference.matches : readSetting(vibrationKey) === "true";
  // The runner changes drawings and texts only. The simulation never sees this choice.
  let character = characters.byId(readSetting(characterKey));
  let run = sim.createRun(1, { route: route.id, mode: mode.id });
  let view = "intro";
  // Drawing only: the "+5" that rises from each pickup towards the score.
  let floaters = [];
  let counted = { nuggets: 0, diamonds: 0, tickets: 0, cards: 0 };
  let scoreAt = null;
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
  // The words come from the trail. The timing is the same on every trail.
  const hintTiming = {
    crate: { start: 0.46, end: 0.16, phase: "jump" },
    barrier: { start: 0.85, end: 0.16, phase: "blocked" },
    arch: { start: 0.54, end: 0.04 },
    gap: { start: 0.35, end: 0.04, phase: "jump" },
    platform: { start: 0.47, end: 0.14 },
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

  function bestKey() {
    const trail = route.id === sim.DEFAULT_ROUTE ? scoreKey : scoreKey + "." + route.id;
    return mode.id === sim.DEFAULT_MODE ? trail : trail + "." + mode.id;
  }

  function readBest() {
    const stored = Number(readSetting(bestKey()));
    return Number.isSafeInteger(stored) && stored > 0 ? stored : 0;
  }

  function icon(use, name) {
    use.setAttribute("href", "#ic-" + name);
  }

  function applyRoute() {
    stage.dataset.route = route.id;
    byId("route-place").textContent = route.place;
    district.textContent = route.districts[0].name;
    icon(byId("route-emblem"), route.emblem);
    icon(byId("guide-emblem"), route.emblem);
    for (const text of document.querySelectorAll("[data-route-text]")) text.textContent = route.guide[text.dataset.routeText];
    const places = byId("places").children;
    for (const [index, { ticket, icon: name, label }] of route.stamps.entries()) {
      icon(stage.querySelector('.stamp[data-ticket="' + ticket + '"] use'), name);
      icon(places[index].querySelector("use"), name);
      places[index].lastElementChild.textContent = label;
    }
    for (const option of byId("route-choice").querySelectorAll("input")) option.checked = option.value === route.id;
  }

  function buildRouteChoice() {
    const group = byId("route-choice");
    const svg = "http://www.w3.org/2000/svg";
    for (const trail of routes.list) {
      const option = document.createElement("label");
      option.className = "route-option";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "route";
      radio.value = trail.id;
      radio.className = "visually-hidden";
      radio.addEventListener("change", () => {
        route = trail;
        saveSetting(routeKey, trail.id);
        best = readBest();
        applyRoute();
        // The opening shows the first metres of the chosen trail.
        run = sim.createRun(1, { route: route.id, mode: mode.id });
        renderFrame(performance.now());
      });
      const card = document.createElement("span");
      card.className = "route-card";
      const mark = document.createElementNS(svg, "svg");
      mark.setAttribute("aria-hidden", "true");
      const use = document.createElementNS(svg, "use");
      icon(use, trail.emblem);
      mark.append(use);
      const name = document.createElement("span");
      name.textContent = trail.name;
      card.append(mark, name);
      option.append(radio, card);
      group.append(option);
    }
    applyRoute();
  }

  function buildModeChoice() {
    const group = byId("mode-choice");
    for (const option of modes) {
      const label = document.createElement("label");
      label.className = "route-option";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "mode";
      radio.value = option.id;
      radio.checked = option === mode;
      radio.className = "visually-hidden";
      radio.addEventListener("change", () => {
        mode = option;
        saveSetting(modeKey, option.id);
        best = readBest();
      });
      const card = document.createElement("span");
      card.className = "route-card";
      const name = document.createElement("span");
      name.textContent = option.name;
      const note = document.createElement("small");
      note.textContent = option.note;
      card.append(name, note);
      label.append(radio, card);
      group.append(label);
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

  function buzz(name) {
    if (!vibration || !canVibrate || !buzzes[name]) return;
    // Browsers refuse to vibrate before the first touch and complain in the console.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try {
      navigator.vibrate(buzzes[name]);
    } catch {
      // Some browsers refuse to vibrate before a touch. The game goes on without it.
    }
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
      goalToast.hidden = true;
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
    const gems = numbers.format(run.diamonds - run.diamondsSpent);
    const times = run.multiplier + "×";
    if (multiplier.hidden !== run.multiplier < 2) multiplier.hidden = run.multiplier < 2;
    if (multiplier.textContent !== times) {
      multiplier.textContent = times;
      multiplier.title = "Cada metro vale " + run.multiplier + " pontos";
    }
    if (nuggetCount.textContent !== gold) nuggetCount.textContent = gold;
    if (diamondCount.textContent !== gems) diamondCount.textContent = gems;

    const place = route.districts[sim.districtAt(run.distance, run.route)];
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
    if (run.effect === "stumble") announcement.textContent = "Tropeço. O guará encostou. Outro esbarrão agora encerra a corrida.";
    const progress = "Bilhetes " + run.stamps.length + "/3";
    if (ticketProgress.textContent !== progress) ticketProgress.textContent = progress;
    if (run.event === "card") {
      bonusUntil = worldSeconds + 1.7;
      announcement.textContent = "Cartão completo. Mais 150 pontos. Cada metro agora vale " + run.multiplier + ".";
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

  // What the run has done towards the goals. The rules never read any of this.
  let goalState = goals.read(readSetting(goalsKey));
  const album = goals.readAlbum(readSetting(albumKey), postcards);
  let stats = goals.blank();
  let news = [];
  let toasts = [];
  let toastUntil = 0;
  let albumFrom = "intro";
  let albumTimers = [];
  let shownPostcard = null;
  const pictures = new Map();

  function openPostcard() {
    // First a postcard of the trail being run, then of any other.
    const order = [run.route, ...routes.list.map((trail) => trail.id)];
    for (const id of order) {
      const card = goals.unlock(album, postcards, id);
      if (card) {
        news.push(card);
        toasts.push("Novo postal: " + card.title);
        saveSetting(albumKey, JSON.stringify(album));
        return;
      }
    }
  }

  function noteGoals() {
    const cards = stats.cards;
    goals.observe(stats, run);
    for (let count = cards; count < stats.cards; count += 1) openPostcard();
    const result = goals.advance(goalState, stats);
    if (result.met.length) {
      goalState = result.state;
      saveSetting(goalsKey, JSON.stringify(goalState));
      for (const goal of result.met) toasts.push("Meta cumprida: " + goal.text);
      if (result.completed) openPostcard();
    }
    if (worldSeconds < toastUntil) return;
    const message = toasts.shift() ?? "";
    if (message) toastUntil = worldSeconds + 2.2;
    if (goalToast.textContent !== message) goalToast.textContent = message;
    if (goalToast.hidden !== !message) goalToast.hidden = !message;
  }

  function listGoals(list, withProgress) {
    const items = goals.set(goalState.turn).map((goal, index) => {
      const done = goalState.done[index];
      const item = document.createElement("li");
      item.classList.toggle("done", done);
      const mark = document.createElement("span");
      mark.className = "goal-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = done ? "✓" : "";
      const text = document.createElement("span");
      text.className = "goal-text";
      text.textContent = goal.text;
      item.append(mark, text);
      const state = document.createElement("span");
      if (done) {
        state.className = "visually-hidden";
        state.textContent = " (cumprida)";
        item.append(state);
      } else if (withProgress) {
        state.className = "goal-count";
        state.textContent = numbers.format(goals.progress(goal, stats)) + "/" + numbers.format(goal.target);
        item.append(state);
      }
      return item;
    });
    list.replaceChildren(...items);
  }

  // The middle of the district a postcard shows, found in the rules of the trail.
  function placeOf(card) {
    let from = 0;
    while (from < 3000 && sim.districtAt(from, card.route) < card.district) from += 5;
    let to = from;
    while (to < from + 120 && sim.districtAt(to + 5, card.route) === card.district) to += 5;
    return (from + to) / 2;
  }

  // A postcard is the game's own view of the place: the empty trail drawn once on the
  // game canvas and copied from there. The frame in view is drawn again at the end.
  function paintPostcards() {
    const horizon = world.height * 0.293;
    const tall = Math.min(world.height, world.width * 0.625);
    const top = Math.max(0, Math.min(world.height - tall, horizon - tall * 0.46));
    for (const card of postcards) {
      if (!album.includes(card.id)) continue;
      const place = sim.createRun(7, { route: card.route });
      place.entities = [];
      place.distance = placeOf(card);
      renderer.draw(place, { seconds: 12, reducedMotion: true, character: character.id });
      const picture = pictures.get(card.id) ?? document.createElement("canvas");
      picture.width = 480;
      picture.height = 300;
      picture.getContext("2d").drawImage(world, 0, top, world.width, tall, 0, 0, 480, 300);
      pictures.set(card.id, picture);
    }
    renderFrame(performance.now());
    for (const tile of byId("postcard-grid").querySelectorAll("canvas")) {
      const picture = pictures.get(tile.dataset.card);
      if (picture) tile.getContext("2d").drawImage(picture, 0, 0, tile.width, tile.height);
    }
    if (shownPostcard && pictures.has(shownPostcard)) {
      byId("postcard-picture").getContext("2d").drawImage(pictures.get(shownPostcard), 0, 0);
    }
  }

  function showPostcard(card) {
    shownPostcard = card?.id ?? null;
    byId("postcard").hidden = !card;
    for (const tile of byId("postcard-grid").children) {
      tile.setAttribute("aria-pressed", String(tile.dataset.card === shownPostcard));
    }
    if (!card) return;
    byId("postcard-title").textContent = card.title;
    byId("postcard-text").textContent = card.text;
    const picture = pictures.get(card.id);
    if (picture) byId("postcard-picture").getContext("2d").drawImage(picture, 0, 0);
  }

  function buildAlbum() {
    const tiles = postcards.map((card) => {
      const open = album.includes(card.id);
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "postcard-tile";
      tile.dataset.card = card.id;
      tile.disabled = !open;
      tile.setAttribute("aria-pressed", "false");
      let face;
      if (open) {
        face = document.createElement("canvas");
        face.width = 160;
        face.height = 100;
        face.dataset.card = card.id;
        tile.addEventListener("click", () => showPostcard(card));
      } else {
        face = document.createElement("span");
        face.className = "postcard-closed";
        face.textContent = "?";
        tile.setAttribute("aria-label", card.title + ", postal fechado");
      }
      face.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.textContent = card.title;
      tile.append(face, name);
      return tile;
    });
    byId("postcard-grid").replaceChildren(...tiles);
    byId("album-count").textContent = album.length + " de " + postcards.length;
  }

  function openAlbum() {
    if (view !== "intro" && view !== "finished") return;
    albumFrom = view;
    // On the way to a new run the next three goals are already on the table.
    if (view === "intro" && goalState.done.every(Boolean)) {
      goalState = goals.renew(goalState);
      saveSetting(goalsKey, JSON.stringify(goalState));
    }
    listGoals(byId("album-goals"), albumFrom === "finished");
    buildAlbum();
    setView("album");
    paintPostcards();
    // The newest postcard opens first. With none, only the closed tiles show.
    const newest = news.at(-1) ?? postcards.findLast((card) => album.includes(card.id));
    showPostcard(newest ?? null);
    // Pictures of a trail not drawn yet may still be loading: copy them again shortly.
    albumTimers = [350, 1200].map((wait) => setTimeout(() => {
      if (view === "album") paintPostcards();
    }, wait));
  }

  function closeAlbum() {
    if (view !== "album") return;
    albumTimers.forEach(clearTimeout);
    setView(albumFrom);
    renderFrame(performance.now());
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
    let path;
    let pickup;
    let gift;
    const aligned = Math.abs(run.playerX - run.lane) <= 0.5;
    for (const item of run.entities) {
      const seconds = (item.z - run.distance) / run.speed;
      if (seconds > 1.35) break;
      if (seconds <= 0) continue;
      if (powerHints[item.kind]) {
        if (item.lane === run.lane || !pickup) pickup = item;
        continue;
      }
      if (item.bonus) gift = item;
      if (!aligned || item.lane !== run.lane) continue;
      const timing = hintTiming[item.kind];
      if (timing) {
        // The trail may give this obstacle another name in the district where it stands.
        const variant = route.variants?.[item.kind]?.[sim.districtAt(item.z, run.route)];
        const hint = { ...timing, ...route.hints[item.kind], ...variant };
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
      if (!path && route.paths[item.kind]) path = item;
    }
    if (run.stumbleTime > sim.STUMBLE_SECONDS - 1.4) return showNotice("Tropeço! O guará encostou", "blocked");
    if (run.reviveTime > 0) return showNotice("Protegida por " + Math.ceil(run.reviveTime) + " s", "shield");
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
    if (gift && route.gift && run.lane !== gift.lane && run.wagonMode !== "inside") return showNotice(route.gift, "magnet");
    if (run.giantTime > 0 || !aligned || run.wagonMode === "inside") return showNotice("");
    if (path && (!shownRoutes.has(path.kind) || shownRoutes.get(path.kind) === path.id)) {
      shownRoutes.set(path.kind, path.id);
      return showNotice(route.paths[path.kind]);
    }
    showNotice("");
  }

  function recordResult() {
    const newRecord = run.score > best;
    if (newRecord) {
      best = run.score;
      saveSetting(bestKey(), best);
    }
    byId("record-label").hidden = !newRecord;
    byId("result-score").textContent = numbers.format(run.score);
    byId("result-distance").textContent = numbers.format(Math.floor(run.distance)) + " m";
    byId("result-tickets").textContent = numbers.format(run.tickets);
    byId("result-nuggets").textContent = numbers.format(run.nuggets);
    byId("result-diamonds").textContent = numbers.format(run.diamonds - run.diamondsSpent);
    byId("result-best").textContent = numbers.format(best);
    reviveButton.hidden = !sim.canRevive(run);
    listGoals(byId("result-goals"), true);
    const opened = byId("postcard-news");
    opened.hidden = !news.length;
    opened.textContent = (news.length > 1 ? "Novos postais: " : "Novo postal: ") + news.map((card) => card.title).join(", ");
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
      floaters,
      scoreAt,
    });
  }

  // One floater per kind of pickup in a frame. The superímã shows its own total instead.
  function noteGains() {
    const now = { nuggets: run.nuggets, diamonds: run.diamonds, tickets: run.tickets, cards: run.cards };
    const gains = [
      ["gold", (now.nuggets - counted.nuggets) * 5],
      ["gem", (now.diamonds - counted.diamonds) * 40],
      ["ticket", (now.tickets - counted.tickets) * 25],
      ["card", (now.cards - counted.cards) * 150],
    ];
    counted = now;
    const reduced = motionPreference.matches;
    floaters = floaters.filter((item) => worldSeconds - item.born < (reduced ? 0.6 : 0.85));
    if (run.effect === "magnet") return;
    for (const [tone, points] of gains) {
      if (points <= 0) continue;
      floaters.push({
        text: "+" + points, tone, born: worldSeconds, side: run.playerX,
        lift: run.elevation + run.jumpHeight, slot: floaterSlot,
      });
      floaterSlot = (floaterSlot + 1) % 3;
    }
    const limit = reduced ? 4 : 12;
    if (floaters.length > limit) floaters = floaters.slice(-limit);
  }

  function locateScore() {
    const from = stage.getBoundingClientRect();
    const to = points.getBoundingClientRect();
    scoreAt = to.width ? [to.left + to.width / 2 - from.left, to.top + to.height / 2 - from.top] : null;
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
    noteGains();
    noteGoals();
    sound.update(run, dt, motionPreference.matches);
    if (run.triggeredAction) sound.play(run.triggeredAction);
    if (run.effect) {
      sound.play(run.effect);
      buzz(run.effect);
    }

    if (run.ended) {
      recordResult();
      sound.play("hit");
      buzz("hit");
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
      buzz(run.event);
    }
    offerHint();
    frameId = requestAnimationFrame(tick);
  }

  function beginFrames() {
    setView("running");
    locateScore();
    offerHint();
    previousTime = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  function resume() {
    sound.activate();
    sound.resume();
    beginFrames();
  }

  // Diamonds buy one second chance per run. The rules decide if it is allowed.
  function continueRun() {
    if (view !== "finished" || !sim.revive(run)) return;
    refreshHud();
    resume();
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
    floaters = [];
    counted = { nuggets: 0, diamonds: 0, tickets: 0, cards: 0 };
    stats = goals.blank();
    news = [];
    toasts = [];
    toastUntil = 0;
    goalToast.textContent = "";
    if (goalState.done.every(Boolean)) {
      goalState = goals.renew(goalState);
      saveSetting(goalsKey, JSON.stringify(goalState));
    }
    run = sim.createRun(Math.floor(Math.random() * 0x100000000), { route: route.id, mode: mode.id });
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
  reviveButton.addEventListener("click", continueRun);
  // Menu buttons tick. The run's own touch buttons already have their sounds.
  document.addEventListener("click", (event) => {
    const pressed = event.target.closest?.("button, summary, .route-option, .runner-option");
    if (pressed && !pressed.closest(".touch-controls")) sound.click();
  });
  byId("vibration-option").hidden = !canVibrate;
  byId("vibration").checked = vibration;
  byId("vibration").addEventListener("change", (event) => {
    vibration = event.target.checked;
    saveSetting(vibrationKey, vibration);
    if (vibration) buzz("sword");
  });
  byId("pause-menu").addEventListener("click", () => setView("intro"));
  byId("open-album").addEventListener("click", openAlbum);
  byId("finish-album").addEventListener("click", openAlbum);
  buttons.album.addEventListener("click", closeAlbum);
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
  buildRouteChoice();
  buildModeChoice();
  buildRunnerChoice();
  byId("revive-cost").textContent = sim.REVIVE_COST;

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
    if (event.key === "Escape" && view === "album") {
      event.preventDefault();
      closeAlbum();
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
    if (view === "running") locateScore();
    if (view === "opening") paintOpening();
    else renderFrame(performance.now());
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
})();
