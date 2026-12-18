(() => {
  "use strict";

  const LANES = [-1, 0, 1];
  const STAMP_TYPES = ["station", "town", "mine"];
  const DISTRICTS = Object.freeze([
    Object.freeze({ name: "Estação", subtitle: "Ao lado da Maria Fumaça" }),
    Object.freeze({ name: "Casario histórico", subtitle: "Entre telhados e ladeiras" }),
    Object.freeze({ name: "Galeria do Lenheiro", subtitle: "Vestígios da mineração de ouro" }),
  ]);

  // The route changes where each district ends and which one has more diamonds.
  // Physics, hazards and scoring are the same on every route. Names and looks live in routes.js.
  const DEFAULT_ROUTE = "sao-joao";
  // Where a train runs beside the track, every fourth pass leaves nuggets in the right lane.
  // The numbers repeat the timetable drawn by train.js, and a test keeps the two together.
  const ROUTES = Object.freeze({
    "sao-joao": Object.freeze({
      cuts: Object.freeze([155, 320, 470]), rich: 2,
      train: Object.freeze({ first: (24 + 111 * 5) / 1.42, every: 444 / 1.42 }),
    }),
    serra: Object.freeze({ cuts: Object.freeze([130, 260, 400, 520]), rich: 2 }),
  });

  // Corrida is the game as it always was. Passeio is slower, with wider gaps and more shields.
  const DEFAULT_MODE = "corrida";
  const MODES = Object.freeze({
    corrida: Object.freeze({ maxSpeed: 27, gain: 0.014, ease: 1, stretch: 1, shieldFirst: 640, shieldEvery: 390, shieldSpread: 150 }),
    passeio: Object.freeze({ maxSpeed: 20, gain: 0.010, ease: 0.6, stretch: 1.3, shieldFirst: 420, shieldEvery: 190, shieldSpread: 90 }),
  });

  const MAX_SPEED = 27;
  const SHIELD_SECONDS = 7;
  const SHIELD_CHARGES = 2;
  const SWORD_CHARGES = 3;
  const GIANT_SECONDS = 6;
  const PICKUP_RANGE = 72;
  const POWER_CYCLE = ["sword", "magnet", "giant"];
  const MAX_SUBSTEP = 1 / 120;
  const CYCLE = Math.PI * 2;
  const BUFFER_SECONDS = 0.09;
  const LANE_SPEED = 7;
  const JUMP_SPEED = 8.45;
  const GRAVITY = 26;
  const SLIDE_SECONDS = 0.79;
  const SLIDE_HEIGHT = 0.54;
  const STEP_HEIGHT = 0.085;
  const SURFACE_HALF_WIDTH = 0.46;
  const VIEW_DISTANCE = 190;
  const DIVE_SPEED = 17;
  const STUMBLE_SECONDS = 5;
  const MAX_MULTIPLIER = 5;
  const REVIVE_COST = 3;
  const REVIVE_SECONDS = 2;
  const REVIVE_CLEARANCE = 60;
  const TRAIN_TRAIL = [-6, -2.5, 1, 4.5, 8, 11.5, 15, 18.5, 22];
  const GROUND = { id: 0, height: 0, wagonId: null, wagonMode: null };

  const ARCH = { kind: "arch", length: 2.7, height: 0.91 };
  const GAP = { kind: "gap", length: 3.7, height: 0.82 };
  const RAMP = { kind: "ramp", length: 24, ascent: 7, descent: 7, height: 1.05 };
  const PLATFORM = { kind: "platform", length: 8.2, height: 0.82 };
  const WAGON_ROOF = { kind: "wagonRoof", length: 44, ascent: 9.5, descent: 9.5, height: 2.22, cars: 2 };
  const WAGON_INSIDE = { kind: "wagonInside", length: 41, ascent: 5.5, descent: 6.5, height: 0.48, cars: 2, headroom: 1.8 };

  const OPENING = [
    { z: 22, kind: "ticket", lane: 0, ticket: "station" },
    { z: 43, kind: "crate", lane: 0 },
    { z: 54, kind: "sword", lane: 0 },
    { z: 62, kind: "ticket", lane: -1, ticket: "town" },
    { z: 75, lane: 0, ...WAGON_ROOF },
    { z: 79, kind: "barrier", lane: -1 },
    { z: 98, kind: "ticket", lane: 0, ticket: "mine", elevation: WAGON_ROOF.height },
    { z: 98, kind: "ticket", lane: 1, ticket: "mine" },
    { z: 117, kind: "crate", lane: -1 },
    { z: 125, kind: "crate", lane: 0 },
    { z: 130, kind: "ticket", lane: 1, ticket: "station" },
    { z: 135, kind: "magnet", lane: 0 },
    { z: 137, lane: -1, ...WAGON_INSIDE },
    { z: 151, lane: 1, ...ARCH },
    { z: 155, kind: "ticket", lane: -1, ticket: "town", elevation: WAGON_INSIDE.height },
    { z: 156, kind: "ticket", lane: 1, ticket: "town" },
    { z: 170, lane: 1, ...GAP },
    { z: 176, kind: "ticket", lane: 1, ticket: "mine" },
    { z: 186, lane: 0, ...RAMP },
    { z: 198, kind: "ticket", lane: 0, ticket: "station", elevation: RAMP.height },
    { z: 216, kind: "giant", lane: -1 },
    { z: 224, lane: 1, ...PLATFORM },
    { z: 229.5, kind: "ticket", lane: 1, ticket: "town", elevation: PLATFORM.height },
    { z: 246, kind: "shield", lane: 0 },
    { z: 263, kind: "barrier", lane: 0 },
    { z: 287, kind: "crate", lane: 0 },
    { z: 287, kind: "barrier", lane: 1 },
  ];

  const OPENING_TREASURES = [
    { lane: 0, positions: [4, 8, 12, 16, 27, 33, 37] },
    { lane: 1, positions: [27.5, 31, 33, 36.5, 40], diamondIndex: 2 },
    { lane: -1, positions: [47, 51, 55, 59, 65, 70] },
    { lane: 0, elevation: WAGON_ROOF.height, positions: [87, 91, 95, 101, 104, 107], diamondIndex: 4 },
    { lane: 1, positions: [84, 88, 92, 95, 102, 106, 110] },
    { lane: 1, positions: [121, 124, 127, 134, 138] },
    { lane: -1, elevation: WAGON_INSIDE.height, positions: [144, 148, 152, 159, 163, 166, 169], diamondIndex: 5 },
    { lane: 0, positions: [142, 146, 151, 155, 159, 163, 169, 174] },
    { lane: 0, elevation: RAMP.height, positions: [194, 196, 201, 203] },
    { lane: 1, elevation: PLATFORM.height, positions: [226.7, 232] },
    { lane: 0, positions: [251, 255, 259, 269, 276, 281, 293] },
    { lane: -1, positions: [258, 265, 272, 279, 286, 293] },
  ];
  const byDistance = (a, b) => a.z - b.z;

  function rulesOf(route) {
    return ROUTES[route] ?? ROUTES[DEFAULT_ROUTE];
  }

  function modeOf(run) {
    return MODES[run.mode] ?? MODES[DEFAULT_MODE];
  }

  // Index of the district at this distance. Each route loops over its own cuts.
  function districtAt(distance, route) {
    const { cuts } = rulesOf(route);
    const last = cuts.length - 1;
    const position = distance % cuts[last];
    for (let index = 0; index < last; index += 1) {
      if (position < cuts[index]) return index;
    }
    return last;
  }

  function random(run) {
    let state = run.randomState;
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    run.randomState = state >>> 0;
    return run.randomState / 0x100000000;
  }

  function append(run, entity) {
    run.entities.push({ id: run.nextId, ...entity });
    run.nextId += 1;
  }

  function appendTrail(run, { lane, positions, base = 0, elevation = 0, diamondIndex = -1 }) {
    for (const [index, position] of positions.entries()) {
      const kind = index === diamondIndex ? "diamond" : "nugget";
      append(run, { z: base + position, kind, lane, elevation });
    }
  }

  function appendObstacle(run, z, lane) {
    const choice = random(run);
    if (choice < 0.31) append(run, { z, lane, kind: "crate" });
    else if (choice < 0.58) append(run, { z, lane, kind: "barrier" });
    else append(run, { z, lane, ...(choice < 0.80 ? ARCH : GAP) });
  }

  // Alongside a raised track a lane change may hit the train or the ramp.
  // Require a vertical action instead, with no two consecutive jumps in this lane.
  function appendSideObstacle(run, z, lane, previous) {
    const choice = random(run);
    const duck = previous ? previous !== "arch" : choice < 0.34;
    const obstacle = duck ? ARCH : choice < (previous ? 0.5 : 0.67) ? { kind: "crate" } : GAP;
    append(run, { z, lane, ...obstacle });
    return obstacle.kind;
  }

  // Lengths are in metres. The path along the ground never requires a shield.
  // Pace saturates at 1 km, but rows continue tightening up to 4 km.
  function difficultyAt(z) {
    const early = Math.min(1, Math.max(0, (z - 300) / 950));
    const late = Math.min(1, Math.max(0, (z - 1250) / 2750));
    return 0.64 * early + 0.36 * late;
  }

  function chooseLane(run, intensity) {
    let lane = LANES[Math.floor(random(run) * 3)];
    if (lane === run.lastLane && random(run) < 0.35 + 0.65 * intensity) {
      lane = lane === 0 ? (random(run) < 0.5 ? -1 : 1) : 0;
    }
    return lane;
  }

  function isHazard(kind) {
    return kind === "crate" || kind === "barrier" || kind === "arch" || kind === "gap";
  }

  // Nuggets left by the passing train. They take no draw from the seeded stream and
  // their ids come from a separate count, so the generated rows stay exactly the same.
  function appendTrainTrail(run, start) {
    for (const offset of TRAIN_TRAIL) {
      const z = start + offset;
      const blocked = run.entities.some((item) => item.lane === 1 && isHazard(item.kind)
        && z > item.z - 1.6 && z < item.z + (item.length ?? 0) + 1.6);
      if (blocked) continue;
      run.entities.push({
        id: run.nextGift, z, kind: "nugget", lane: 1, bonus: start,
        elevation: surfaceAt(run.entities, z, 1).height,
      });
      run.nextGift -= 1;
    }
    run.entities.sort(byDistance);
  }

  function appendRows(run) {
    const previousCount = run.entities.length;
    const mode = modeOf(run);
    while (run.nextRow < run.distance + VIEW_DISTANCE) {
      const z = run.nextRow;
      const intensity = difficultyAt(z) * mode.ease;
      const safeLane = chooseLane(run, intensity);
      const otherLanes = LANES.filter((lane) => lane !== safeLane);
      if (random(run) < 0.5) otherLanes.reverse();
      // When a pair is called for, close the previous route first.
      if (otherLanes[1] === run.lastLane) otherLanes.reverse();
      run.lastLane = safeLane;

      const ticket = STAMP_TYPES[run.nextStamp];
      const pattern = random(run);
      const diamondInterval = districtAt(z, run.route) === rulesOf(run.route).rich ? 4 : 6;
      const diamondRow = run.generatedRows % diamondInterval === 2;
      const wagonChance = 0.15 - intensity * 0.085;
      const rampChance = wagonChance + 0.13 - intensity * 0.08;
      const rowStart = run.entities.length;
      if (pattern < wagonChance) {
        const wagon = pattern < wagonChance / 2
          ? (random(run) < 0.35 ? { ...WAGON_ROOF, length: 56.5, cars: 3 } : WAGON_ROOF)
          : WAGON_INSIDE;
        const middle = z + wagon.ascent + (wagon.length - wagon.ascent - wagon.descent) * 0.55;
        append(run, { z, lane: safeLane, ...wagon });
        const first = appendSideObstacle(run, z + 6, otherLanes[0]);
        if (intensity > 0.25) {
          const second = appendSideObstacle(run, middle, otherLanes[0], first);
          if (intensity > 0.7) appendSideObstacle(run, z + wagon.length - 3, otherLanes[0], second);
        }
        append(run, { z: middle, kind: "ticket", lane: safeLane, ticket, elevation: wagon.height });
        append(run, { z: middle, kind: "ticket", lane: otherLanes[1], ticket });
        const deckLength = wagon.length - wagon.ascent - wagon.descent;
        appendTrail(run, {
          lane: safeLane, base: z, positions: [0.13, 0.26, 0.39, 0.67, 0.79, 0.91]
            .map(f => wagon.ascent + deckLength * f), elevation: wagon.height,
          diamondIndex: diamondRow ? 4 : -1,
        });
        appendTrail(run, {
          lane: otherLanes[1], base: z,
          positions: [wagon.ascent + 2, wagon.ascent + 5, middle - z - 2.6, middle - z + 3.2, middle - z + 6.4],
        });
        run.nextRow += (wagon.length + 15 + random(run) * 6) * mode.stretch;
      } else if (pattern < rampChance) {
        append(run, { z, lane: safeLane, ...RAMP });
        const first = appendSideObstacle(run, z + 3, otherLanes[0]);
        if (intensity > 0.45) appendSideObstacle(run, z + 20, otherLanes[0], first);
        append(run, { z: z + 12, kind: "ticket", lane: safeLane, ticket, elevation: RAMP.height });
        appendTrail(run, {
          lane: safeLane, base: z, positions: [7.9, 10.0, 14.1, 16.2], elevation: RAMP.height,
          diamondIndex: diamondRow ? 2 : -1,
        });
        appendTrail(run, { lane: otherLanes[1], base: z, positions: [5.0, 8.0, 11.5, 15.0] });
        run.nextRow += (RAMP.length + 13 + random(run) * 4) * mode.stretch;
      } else if (pattern < rampChance + 0.15 - intensity * 0.07) {
        append(run, { z, lane: otherLanes[0], ...PLATFORM });
        appendObstacle(run, z, otherLanes[1]);
        append(run, { z: z + 5.5, kind: "ticket", lane: otherLanes[0], ticket, elevation: PLATFORM.height });
        append(run, { z: z + 10, kind: "ticket", lane: safeLane, ticket });
        appendTrail(run, {
          lane: safeLane, base: z, positions: [2.0, 4.4, 7.0, 13.0], diamondIndex: diamondRow ? 2 : -1,
        });
        appendTrail(run, { lane: otherLanes[0], base: z, positions: [2.8, 3.9], elevation: PLATFORM.height });
        run.nextRow += (22 + random(run) * 6) * mode.stretch;
      } else {
        const pair = random(run) < 0.36 + intensity * 0.64;
        // Mix lateral sequences with rows that can be cleared by jumping/ducking.
        if (pair && random(run) < 0.5 * intensity) {
          append(run, { z, lane: otherLanes[0], kind: "barrier" });
        } else appendObstacle(run, z, otherLanes[0]);
        if (pair) appendObstacle(run, z, otherLanes[1]);
        append(run, { z: z + 5, kind: "ticket", lane: safeLane, ticket });
        appendTrail(run, {
          lane: safeLane, base: z, positions: [1.4, 3.1, 7.3, 9.8],
          diamondIndex: diamondRow ? 3 : -1,
        });
        // At least 12.3 m after a gap vs 7.72 m for a double move at full speed.
        run.nextRow += (23 - 7 * intensity + random(run) * (7 - 4 * intensity)) * mode.stretch;
      }
      // Keep shield placement and the seeded obstacle stream unchanged.
      // New powers rotate on separate rows, always beyond another magnet's reach.
      const shieldRow = z >= run.nextShield;
      if (shieldRow || z >= run.nextPower) {
        // Replace one ground nugget, never a diamond or a ticket.
        for (let i = rowStart; i < run.entities.length; i++) {
          const pickup = run.entities[i];
          if (pickup.kind === "nugget" && !pickup.elevation) {
            if (shieldRow) {
              pickup.kind = "shield";
              run.nextShield = z + mode.shieldEvery + mode.shieldSpread * random(run);
            } else {
              pickup.kind = POWER_CYCLE[run.powerIndex];
              run.powerIndex = (run.powerIndex + 1) % POWER_CYCLE.length;
              run.nextPower = pickup.z + 175;
            }
            break;
          }
        }
      }
      run.nextStamp = (run.nextStamp + 1) % STAMP_TYPES.length;
      run.generatedRows += 1;
    }
    if (run.entities.length !== previousCount) run.entities.sort(byDistance);
    // Every row that starts before nextRow exists by now, so the trail can sit on top of them.
    const train = rulesOf(run.route).train;
    while (train && run.nextTrain + TRAIN_TRAIL[TRAIN_TRAIL.length - 1] < run.nextRow) {
      appendTrainTrail(run, run.nextTrain);
      run.nextTrain += train.every;
    }
  }

  function createRun(seed, options = {}) {
    const mode = MODES[options.mode] ? options.mode : DEFAULT_MODE;
    const run = {
      route: ROUTES[options.route] ? options.route : DEFAULT_ROUTE,
      mode,
      distance: 0,
      speed: 13,
      lane: 0,
      playerX: 0,
      lean: 0,
      jumpHeight: 0,
      jumpTime: null,
      airAction: null,
      verticalSpeed: 0,
      elevation: 0,
      supportId: GROUND.id,
      wagonId: null,
      wagonMode: null,
      wolfX: 0,
      wolfVelocity: 0,
      wolfLag: 1.93,
      wolfStride: 0,
      wolfElevation: 0,
      ducking: false,
      duckTime: 0,
      stride: 0,
      footContact: null,
      pendingAction: null,
      triggeredAction: null,
      entities: [],
      ended: false,
      score: 0,
      tickets: 0,
      nuggets: 0,
      diamonds: 0,
      stamps: [],
      cards: 0,
      event: null,
      randomState: (seed >>> 0) || 0x63d83595,
      nextId: 1,
      nextRow: 311,
      lastLane: -1,
      shieldTime: 0,
      shieldCharges: 0,
      nextShield: MODES[mode].shieldFirst,
      nextPower: 410,
      powerIndex: 0,
      swordCharges: 0,
      giantTime: 0,
      magnetPulse: null,
      impact: null,
      effect: null,
      nextStamp: 2,
      generatedRows: 0,
      diving: false,
      stumbleTime: 0,
      multiplier: 1,
      bonusDistance: 0,
      diamondsSpent: 0,
      revived: false,
      reviveTime: 0,
      nextGift: -1,
      nextTrain: 0,
    };
    run.nextTrain = rulesOf(run.route).train?.first ?? Infinity;

    OPENING.forEach((entity) => append(run, entity));
    OPENING_TREASURES.forEach((trail) => appendTrail(run, trail));
    run.entities.sort(byDistance);
    appendRows(run);
    return run;
  }

  function move(run, delta) {
    if (run.ended || (run.wagonMode === "inside" && !run.giantTime) || !delta) return false;
    const targetLane = Math.max(-1, Math.min(1, run.lane + Math.sign(delta)));
    if (targetLane === run.lane) return false;
    run.lane = targetLane;
    return true;
  }

  function stopDucking(run) {
    run.duckTime = 0;
    run.ducking = false;
  }

  // A true return from jump/duck means the action and its sound start immediately.
  // During a descent only the latest request can fire, on the next actual landing.
  function bufferAction(run, action) {
    if (run.verticalSpeed <= 0 && run.wagonMode !== "inside") {
      run.pendingAction = { action, remaining: BUFFER_SECONDS };
    }
    return false;
  }

  function clearInput(run) {
    run.pendingAction = null;
  }

  function jump(run) {
    if (run.ended || run.wagonMode === "inside") return false;
    if (run.jumpTime !== null) return bufferAction(run, "jump");
    stopDucking(run);
    run.jumpTime = 0;
    run.airAction = "jump";
    run.verticalSpeed = JUMP_SPEED;
    return true;
  }

  // Ducking in the air drops the runner fast. She rolls as soon as she lands.
  function dive(run) {
    if (run.diving) return false;
    clearInput(run);
    run.diving = true;
    run.verticalSpeed = Math.min(run.verticalSpeed, -DIVE_SPEED);
    return true;
  }

  function duck(run) {
    if (run.ended || run.ducking) return false;
    if (run.jumpTime !== null) return dive(run);
    run.ducking = true;
    run.duckTime = SLIDE_SECONDS;
    return true;
  }

  function updateInput(run, elapsed) {
    const pending = run.pendingAction;
    if (!pending) return;
    pending.remaining -= elapsed;
    if (run.wagonMode === "inside" || pending.remaining < -1e-9) {
      clearInput(run);
    } else if (run.jumpTime === null) {
      clearInput(run);
      const started = pending.action === "jump" ? jump(run) : duck(run);
      if (started) run.triggeredAction = pending.action;
    }
  }

  function collectTicket(run, ticket) {
    run.tickets += 1;
    if (!run.stamps.includes(ticket)) run.stamps.push(ticket);
    if (run.stamps.length === STAMP_TYPES.length) {
      run.cards += 1;
      run.multiplier = Math.min(MAX_MULTIPLIER, run.multiplier + 1);
      run.stamps.length = 0;
      run.event = "card";
    } else if (run.event !== "card") {
      run.event = "ticket";
    }
  }

  function collectTreasure(run, kind) {
    if (kind === "nugget") run.nuggets += 1;
    else run.diamonds += 1;

    // A diamond outranks a nugget. The current ticket, card or hit feedback persists.
    if (run.event === null || (kind === "diamond" && run.event === "nugget")) run.event = kind;
  }

  function pickupPoints(run) {
    return run.tickets * 25 + run.cards * 150 + run.nuggets * 5 + (run.diamonds - run.diamondsSpent) * 40;
  }

  function collect(run, item) {
    item.collected = true;
    switch (item.kind) {
      case "ticket":
        collectTicket(run, item.ticket);
        return;
      case "nugget":
      case "diamond":
        collectTreasure(run, item.kind);
        return;
      case "shield":
        run.shieldTime = SHIELD_SECONDS;
        run.shieldCharges = SHIELD_CHARGES;
        break;
      case "sword":
        run.swordCharges = SWORD_CHARGES;
        break;
      case "giant":
        run.giantTime = GIANT_SECONDS;
        break;
      case "magnet":
        pullAhead(run);
        break;
    }
    if (run.effect !== "magnet") run.effect = item.kind;
  }

  function pullAhead(run) {
    const before = pickupPoints(run);
    const items = [];
    for (const item of run.entities) {
      if (item.z > run.distance + PICKUP_RANGE) break;
      if (item.collected || item.z < run.distance) continue;
      const { kind, z, lane, elevation = 0, ticket } = item;
      if (kind !== "nugget" && kind !== "diamond" && kind !== "ticket" &&
          kind !== "shield" && kind !== "giant" && kind !== "sword") continue;
      items.push({ kind, lane, z, elevation, ticket });
      collect(run, item);
    }
    run.magnetPulse = { age: 0, items, count: items.length, points: pickupPoints(run) - before };
  }

  function isBreakable(kind) {
    return kind === "barrier" || kind === "crate" || kind === "arch";
  }

  function absorb(run, kind) {
    let effect;
    if (run.giantTime > 0) {
      effect = "stomp";
    } else if (run.swordCharges && isBreakable(kind)) {
      run.swordCharges -= 1;
      effect = "slash";
    } else if (run.shieldCharges) {
      run.shieldCharges -= 1;
      if (!run.shieldCharges) run.shieldTime = 0;
      run.multiplier = Math.max(1, run.multiplier - 1);
      effect = "smash";
    } else return false;
    if (run.effect !== "magnet") run.effect = effect;
    run.impact = { x: run.playerX, kind, effect, age: 0 };
    return true;
  }

  // A side contact costs the stride, not the run: the runner bounces back to the lane she
  // came from and the guará closes in. A second one before it falls back ends the run.
  function stumble(run, beforeX) {
    run.lane = run.playerX > beforeX ? Math.floor(beforeX + 1e-9) : Math.ceil(beforeX - 1e-9);
    run.playerX = beforeX;
    run.stumbleTime = STUMBLE_SECONDS;
    run.multiplier = Math.max(1, run.multiplier - 1);
    if (run.effect !== "magnet") run.effect = "stumble";
  }

  // beforeX is where the runner was before this step's sideways move. The contact is
  // lateral when it would not have happened from there.
  function collide(run, item, reach, beforeX) {
    if (run.reviveTime > 0 || absorb(run, item.kind)) item.collected = true;
    else if (!run.stumbleTime && Math.abs(item.lane - beforeX) > reach) stumble(run, beforeX);
    else hit(run);
  }

  function canRevive(run) {
    return run.ended && !run.revived && run.diamonds - run.diamondsSpent >= REVIVE_COST;
  }

  // Once a run, diamonds buy a second chance: a clear track ahead and a short protection.
  function revive(run) {
    if (!canRevive(run)) return false;
    run.diamondsSpent += REVIVE_COST;
    run.revived = true;
    run.ended = false;
    run.event = null;
    run.reviveTime = REVIVE_SECONDS;
    run.stumbleTime = 0;
    run.diving = false;
    run.lane = Math.round(run.playerX);
    run.entities = run.entities.filter((item) => !isHazard(item.kind)
      || item.z + (item.length ?? 0) < run.distance - 1 || item.z > run.distance + REVIVE_CLEARANCE);
    stopDucking(run);
    land(run, surfaceAt(run.entities, run.distance, run.playerX));
    run.score = Math.floor(run.distance + run.bonusDistance) + pickupPoints(run);
    return true;
  }

  function hit(run) {
    clearInput(run);
    run.triggeredAction = null;
    run.footContact = null;
    run.ended = true;
    run.event = "hit";
  }

  function isWagon(kind) {
    return kind === "wagonRoof" || kind === "wagonInside";
  }

  function isSurface(kind) {
    return kind === "ramp" || kind === "platform" || isWagon(kind);
  }

  function surfaceAt(entities, distance, x) {
    for (const entity of entities) {
      if (entity.z > distance) break;
      if (!isSurface(entity.kind)) continue;
      const forward = distance - entity.z;
      const remaining = entity.length - forward;
      if (remaining <= 0 || Math.abs(entity.lane - x) > SURFACE_HALF_WIDTH) continue;

      const wagon = isWagon(entity.kind);
      const inside = entity.kind === "wagonInside" && forward >= entity.ascent && remaining > entity.descent;
      const height = entity.ascent === undefined
        ? entity.height
        : entity.height * Math.min(forward / entity.ascent, remaining / entity.descent, 1);
      return {
        id: entity.id,
        height,
        wagonId: wagon ? entity.id : null,
        wagonMode: inside ? "inside" : entity.kind === "wagonRoof" ? "roof" : null,
        lane: entity.lane,
        headroom: entity.headroom,
      };
    }
    return GROUND;
  }

  function land(run, surface) {
    run.elevation = surface.height;
    run.supportId = surface.id;
    run.jumpHeight = 0;
    run.jumpTime = null;
    run.airAction = null;
    run.verticalSpeed = 0;
    if (run.diving) {
      run.diving = false;
      run.ducking = true;
      run.duckTime = SLIDE_SECONDS;
    }
  }

  // True when this surface stands as a wall in front of the runner's feet.
  function blocks(run, surface) {
    return surface.id !== run.supportId && surface.height - (run.elevation + run.jumpHeight) > STEP_HEIGHT;
  }

  function updateHeight(run, surface, dt) {
    const previousFeet = run.elevation + run.jumpHeight;
    const rise = surface.height - previousFeet;

    if (run.jumpTime === null) {
      if (run.supportId === surface.id || Math.abs(rise) <= STEP_HEIGHT) {
        land(run, surface);
        return;
      }
      if (rise > 0) {
        if (run.reviveTime > 0 || absorb(run, "surface")) land(run, surface);
        else hit(run);
        return;
      }

      // Leaving a raised edge gives the runner a natural fall from that height.
      stopDucking(run);
      run.jumpTime = 0;
      run.airAction = "fall";
      run.verticalSpeed = 0;
    }

    let feet = previousFeet + run.verticalSpeed * dt - GRAVITY * dt * dt / 2;
    run.jumpTime += dt;
    run.verticalSpeed -= GRAVITY * dt;
    if (surface.wagonMode === "inside") {
      const highestFeet = surface.height + surface.headroom - 1.34;
      if (feet > highestFeet) {
        feet = highestFeet;
        run.verticalSpeed = Math.min(run.verticalSpeed, 0);
      }
    }
    if (feet < surface.height) {
      if (run.verticalSpeed <= 0 && rise <= STEP_HEIGHT) {
        // Only charge the input buffer for the fraction before contact.
        const contactTime = dt * run.jumpHeight / (run.jumpHeight + surface.height - feet);
        land(run, surface);
        return contactTime;
      }
      if (run.reviveTime > 0 || absorb(run, "surface")) land(run, surface);
      else hit(run);
      return;
    }

    run.elevation = surface.height;
    run.jumpHeight = feet - surface.height;
  }

  function checkEntities(run, oldDistance, beforeX) {
    const feet = run.elevation + run.jumpHeight;
    // Clear a touched hazard even mid-jump so a power ending inside cannot hit twice.
    for (const entity of run.entities) {
      if (entity.z > run.distance + 1.2) break;
      if (entity.collected || isSurface(entity.kind)) continue;
      const laneDistance = Math.abs(entity.lane - run.playerX);
      const giant = run.giantTime > 0;

      switch (entity.kind) {
        case "shield":
        case "sword":
        case "magnet":
        case "giant":
          if (laneDistance <= 0.40 && Math.abs(entity.z - run.distance) <= 0.85 && feet <= 1.1) {
            collect(run, entity);
          }
          break;
        case "ticket":
        case "nugget":
        case "diamond": {
          const pickupHeight = entity.elevation ?? 0;
          const ticket = entity.kind === "ticket";
          if (laneDistance <= 0.40 &&
              entity.z >= oldDistance - 0.85 && entity.z <= run.distance + 0.85 &&
              feet >= pickupHeight - 0.30 && (ticket || feet <= pickupHeight + 0.96)) {
            collect(run, entity);
          }
          break;
        }
        case "arch":
          if (laneDistance <= 0.44 && oldDistance <= entity.z + entity.length + 0.20 &&
              run.distance >= entity.z - 0.20 && (giant || !run.ducking || feet + SLIDE_HEIGHT > entity.height)) collide(run, entity, 0.44, beforeX);
          break;
        case "gap":
          if (laneDistance <= SURFACE_HALF_WIDTH && run.distance > entity.z + (giant ? 0 : 0.12) &&
              run.distance < entity.z + entity.length - 0.12 && (giant || feet < 0.14)) collide(run, entity, SURFACE_HALF_WIDTH, beforeX);
          break;
        case "crate":
        case "barrier":
          if (laneDistance <= 0.42 && entity.z >= oldDistance - 0.9 &&
              entity.z <= run.distance + 0.9 && (giant || entity.kind === "barrier" || feet < 0.62)) collide(run, entity, 0.42, beforeX);
          break;
      }

      if (run.ended) break;
    }
  }

  function wrapPhase(angle) {
    let phase = angle % CYCLE;
    if (phase < 0) phase += CYCLE;
    // Tiny rounding errors at the end of the opening must not lose a contact.
    if (phase < 1e-10 || CYCLE - phase < 1e-10) return 0;
    return Math.abs(phase - Math.PI) < 1e-10 ? Math.PI : phase;
  }

  // A cycle contains two foot contacts. The opening uses the same clock.
  function advanceGait(run, dt, landed = false) {
    const pace = Math.max(0, Math.min(1, (run.speed - 13) / (MAX_SPEED - 13)));
    const previousHalf = run.stride >= Math.PI;
    run.stride = wrapPhase(run.stride + CYCLE * dt * (2.1 + 0.65 * pace));
    run.wolfStride = wrapPhase(run.wolfStride + CYCLE * dt * (2.2 + 0.8 * pace));
    if (landed) {
      run.stride = Math.round(run.stride / Math.PI) % 2 * Math.PI;
      run.footContact = "landing";
    } else if (dt > 0 && run.jumpTime === null && !run.ducking && previousHalf !== (run.stride >= Math.PI)) {
      run.footContact = "step";
    }
  }

  function updateWolf(run, dt) {
    // A critically damped pursuit keeps the animal aligned even after a quick reversal.
    // Integrate both position and velocity so a turn points along the actual path.
    const rate = 11;
    const offset = run.wolfX - run.playerX;
    const drift = run.wolfVelocity + rate * offset;
    const decay = Math.exp(-rate * dt);
    run.wolfX = run.playerX + (offset + drift * dt) * decay;
    run.wolfVelocity = (run.wolfVelocity - rate * drift * dt) * decay;
    if (Math.abs(run.wolfX - run.playerX) < 0.0001 && Math.abs(run.wolfVelocity) < 0.001) {
      run.wolfX = run.playerX;
      run.wolfVelocity = 0;
    }
    // After a stumble the guará runs at the runner's heels until the time is up.
    const lag = run.stumbleTime > 0 ? 0.92
      : 1.88 + 0.19 * Math.sin(run.distance * 0.057) + 0.095 * (run.speed - 13) / (MAX_SPEED - 13);
    run.wolfLag += (lag - run.wolfLag) * Math.min(dt * 4.0, 1);
    const surface = surfaceAt(run.entities, run.distance - run.wolfLag, run.wolfX);
    // A short settling motion also softens the change when the wolf leaves a wagon edge.
    run.wolfElevation += (surface.height - run.wolfElevation) * Math.min(dt * 15, 1);
  }

  function advance(run, dt) {
    if (run.shieldCharges) {
      run.shieldTime = Math.max(0, run.shieldTime - dt);
      if (run.shieldTime < 1e-9) {
        run.shieldTime = 0;
        run.shieldCharges = 0;
      }
    }
    if (run.giantTime > 0) {
      run.giantTime -= dt;
      if (run.giantTime < 1e-9) run.giantTime = 0;
    }
    if (run.magnetPulse && (run.magnetPulse.age += dt) >= 1.15 - 1e-9) run.magnetPulse = null;
    if (run.impact && (run.impact.age += dt) >= 0.48) run.impact = null;
    if (run.stumbleTime > 0) run.stumbleTime = Math.max(0, run.stumbleTime - dt);
    if (run.reviveTime > 0) run.reviveTime = Math.max(0, run.reviveTime - dt);
    const oldDistance = run.distance;
    const beforeX = run.playerX;
    const laneChange = run.lane - run.playerX;
    const shift = Math.sign(laneChange) * Math.min(Math.abs(laneChange), LANE_SPEED * dt);
    run.playerX += shift;
    const lateral = shift / (LANE_SPEED * dt);
    run.lean += (lateral - run.lean) * (1 - Math.exp(-dt * (shift ? 24 : 17)));
    if (Math.abs(run.lean) < 1e-5) run.lean = 0;

    const meters = run.speed * dt;
    run.distance += meters;
    // Each full card makes the metres worth more. The extra is kept apart from the distance.
    run.bonusDistance += meters * (run.multiplier - 1);
    const mode = modeOf(run);
    run.speed = Math.min(mode.maxSpeed, 13 + run.distance * mode.gain);

    if (run.ducking) {
      run.duckTime -= dt;
      if (run.duckTime <= 0) stopDucking(run);
    }
    if (run.distance + 30 >= run.nextRow) appendRows(run);

    let surface = surfaceAt(run.entities, run.distance, run.playerX);
    // Stepping sideways into the flank of a ramp, a platform or a wagon is a stumble.
    if (shift && !run.stumbleTime && !run.reviveTime && !run.giantTime && !run.shieldCharges && blocks(run, surface)) {
      const prior = surfaceAt(run.entities, run.distance, beforeX);
      if (!blocks(run, prior)) {
        stumble(run, beforeX);
        surface = prior;
      }
    }
    run.wagonId = surface.wagonId;
    run.wagonMode = surface.wagonMode;
    if (run.wagonMode === "inside" && !run.giantTime) run.lane = surface.lane;

    const contactTime = updateHeight(run, surface, dt);
    if (!run.ended) checkEntities(run, oldDistance, beforeX);
    if (!run.ended) {
      advanceGait(run, dt, contactTime !== undefined);
      updateInput(run, contactTime ?? dt);
    }
    updateWolf(run, dt);
  }

  function step(run, dt) {
    run.event = null;
    run.effect = null;
    run.footContact = null;
    run.triggeredAction = null;
    if (run.ended || !Number.isFinite(dt) || dt <= 0) return run;

    const substeps = Math.ceil(dt / MAX_SUBSTEP);
    const substep = dt / substeps;
    for (let i = 0; i < substeps && !run.ended; i += 1) advance(run, substep);

    run.score = Math.floor(run.distance + run.bonusDistance) + pickupPoints(run);
    run.entities = run.entities.filter((entity) =>
      !entity.collected && entity.z + (entity.length ?? 0) >= run.distance - 8);
    appendRows(run);
    return run;
  }

  globalThis.TrilhasSim = Object.freeze({
    createRun, step, move, jump, duck, clearInput, advanceGait, districtAt, difficultyAt, isBreakable, canRevive, revive,
    DISTRICTS, ROUTES, DEFAULT_ROUTE, MODES, DEFAULT_MODE, SHIELD_SECONDS, SHIELD_CHARGES, SWORD_CHARGES, GIANT_SECONDS, PICKUP_RANGE,
    STUMBLE_SECONDS, MAX_MULTIPLIER, REVIVE_COST, REVIVE_SECONDS,
  });
})();
