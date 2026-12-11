(() => {
  "use strict";

  const LANES = [-1, 0, 1];
  const STAMP_TYPES = ["station", "town", "mine"];
  const DISTRICTS = Object.freeze([
    Object.freeze({ name: "Estação", subtitle: "Ao lado da Maria Fumaça" }),
    Object.freeze({ name: "Casario histórico", subtitle: "Entre telhados e ladeiras" }),
    Object.freeze({ name: "Galeria do Lenheiro", subtitle: "Vestígios da mineração de ouro" }),
  ]);

  const MAX_SPEED = 27;
  const MAX_SUBSTEP = 1 / 120;
  const LANE_SPEED = 7;
  const JUMP_SPEED = 8.45;
  const GRAVITY = 26;
  const SLIDE_SECONDS = 0.79;
  const SLIDE_HEIGHT = 0.54;
  const STEP_HEIGHT = 0.085;
  const SURFACE_HALF_WIDTH = 0.46;
  const VIEW_DISTANCE = 190;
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
    { z: 62, kind: "ticket", lane: -1, ticket: "town" },
    { z: 75, lane: 0, ...WAGON_ROOF },
    { z: 79, kind: "barrier", lane: -1 },
    { z: 98, kind: "ticket", lane: 0, ticket: "mine", elevation: WAGON_ROOF.height },
    { z: 98, kind: "ticket", lane: 1, ticket: "mine" },
    { z: 117, kind: "barrier", lane: -1 },
    { z: 125, kind: "crate", lane: 0 },
    { z: 130, kind: "ticket", lane: 1, ticket: "station" },
    { z: 137, lane: -1, ...WAGON_INSIDE },
    { z: 151, lane: 1, ...ARCH },
    { z: 155, kind: "ticket", lane: -1, ticket: "town", elevation: WAGON_INSIDE.height },
    { z: 156, kind: "ticket", lane: 1, ticket: "town" },
    { z: 170, lane: 1, ...GAP },
    { z: 176, kind: "ticket", lane: 1, ticket: "mine" },
    { z: 186, lane: 0, ...RAMP },
    { z: 198, kind: "ticket", lane: 0, ticket: "station", elevation: RAMP.height },
    { z: 224, lane: 1, ...PLATFORM },
    { z: 229.5, kind: "ticket", lane: 1, ticket: "town", elevation: PLATFORM.height },
  ];

  function districtAt(distance) {
    const position = distance % 470;
    if (position < 155) return 0;
    if (position < 320) return 1;
    return 2;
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

  function appendObstacle(run, z, lane) {
    const choice = random(run);
    if (choice < 0.31) append(run, { z, lane, kind: "crate" });
    else if (choice < 0.58) append(run, { z, lane, kind: "barrier" });
    else append(run, { z, lane, ...(choice < 0.80 ? ARCH : GAP) });
  }

  function appendRows(run) {
    while (run.nextRow < run.distance + VIEW_DISTANCE) {
      const z = run.nextRow;
      const safeLane = LANES[Math.floor(random(run) * LANES.length)];
      const otherLanes = LANES.filter((lane) => lane !== safeLane);
      if (random(run) < 0.5) otherLanes.reverse();

      const ticket = STAMP_TYPES[run.nextStamp];
      const pattern = random(run);
      if (pattern < 0.16) {
        const wagon = pattern < 0.08
          ? (random(run) < 0.35 ? { ...WAGON_ROOF, length: 56.5, cars: 3 } : WAGON_ROOF)
          : WAGON_INSIDE;
        const middle = z + wagon.ascent + (wagon.length - wagon.ascent - wagon.descent) * 0.55;
        append(run, { z, lane: safeLane, ...wagon });
        appendObstacle(run, z + 6, otherLanes[0]);
        append(run, { z: middle, kind: "ticket", lane: safeLane, ticket, elevation: wagon.height });
        append(run, { z: middle, kind: "ticket", lane: otherLanes[1], ticket });
        run.nextRow += wagon.length + 15 + random(run) * 10;
      } else if (pattern < 0.30) {
        append(run, { z, lane: safeLane, ...RAMP });
        appendObstacle(run, z + 3, otherLanes[0]);
        append(run, { z: z + 12, kind: "ticket", lane: safeLane, ticket, elevation: RAMP.height });
        run.nextRow += 32 + random(run) * 9;
      } else if (pattern < 0.45) {
        append(run, { z, lane: otherLanes[0], ...PLATFORM });
        appendObstacle(run, z, otherLanes[1]);
        append(run, { z: z + 5.5, kind: "ticket", lane: otherLanes[0], ticket, elevation: PLATFORM.height });
        append(run, { z: z + 10, kind: "ticket", lane: safeLane, ticket });
        run.nextRow += 23 + random(run) * 9;
      } else {
        const doubleRowChance = Math.min(0.61, 0.27 + z / 3200);
        const obstacleCount = random(run) < doubleRowChance ? 2 : 1;
        for (let i = 0; i < obstacleCount; i += 1) appendObstacle(run, z, otherLanes[i]);
        append(run, { z: z + 5, kind: "ticket", lane: safeLane, ticket });

        // At top speed the gap after this ticket still fits a full two-lane move.
        run.nextRow += 22 + random(run) * 9;
      }

      run.nextStamp = (run.nextStamp + 1) % STAMP_TYPES.length;
    }
  }

  function createRun(seed) {
    const run = {
      distance: 0,
      speed: 13,
      lane: 0,
      playerX: 0,
      jumpHeight: 0,
      jumpTime: null,
      verticalSpeed: 0,
      elevation: 0,
      supportId: GROUND.id,
      wagonId: null,
      wagonMode: null,
      wolfX: -0.13,
      wolfLag: 1.93,
      wolfStride: 0,
      wolfElevation: 0,
      ducking: false,
      duckTime: 0,
      stride: 0,
      entities: [],
      ended: false,
      score: 0,
      tickets: 0,
      stamps: [],
      cards: 0,
      event: null,
      randomState: (seed >>> 0) || 0x63d83595,
      nextId: 1,
      nextRow: 250,
      nextStamp: 2,
    };

    OPENING.forEach((entity) => append(run, entity));
    appendRows(run);
    return run;
  }

  function move(run, delta) {
    if (run.ended || run.wagonMode === "inside" || !delta) return false;
    const targetLane = Math.max(-1, Math.min(1, run.lane + Math.sign(delta)));
    if (targetLane === run.lane) return false;
    run.lane = targetLane;
    return true;
  }

  function stopDucking(run) {
    run.duckTime = 0;
    run.ducking = false;
  }

  function jump(run) {
    if (run.ended || run.wagonMode === "inside" || run.jumpTime !== null) return false;
    stopDucking(run);
    run.jumpTime = 0;
    run.verticalSpeed = JUMP_SPEED;
    return true;
  }

  function duck(run) {
    if (run.ended || run.jumpTime !== null || run.ducking) return false;
    run.ducking = true;
    run.duckTime = SLIDE_SECONDS;
    return true;
  }

  function collect(run, ticket) {
    run.tickets += 1;
    if (!run.stamps.includes(ticket)) run.stamps.push(ticket);
    if (run.stamps.length === STAMP_TYPES.length) {
      run.cards += 1;
      run.stamps.length = 0;
      run.event = "card";
    } else if (run.event !== "card") {
      run.event = "ticket";
    }
  }

  function hit(run) {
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
    run.verticalSpeed = 0;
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
        hit(run);
        return;
      }

      // Leaving a raised edge gives the runner a natural fall from that height.
      stopDucking(run);
      run.jumpTime = 0;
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
      if (run.verticalSpeed <= 0 && rise <= STEP_HEIGHT) land(run, surface);
      else hit(run);
      return;
    }

    run.elevation = surface.height;
    run.jumpHeight = feet - surface.height;
  }

  function checkEntities(run, oldDistance) {
    const feet = run.elevation + run.jumpHeight;
    for (const entity of run.entities) {
      if (entity.z > run.distance + 1.2) break;
      if (isSurface(entity.kind)) continue;
      const laneDistance = Math.abs(entity.lane - run.playerX);

      switch (entity.kind) {
        case "ticket":
          if (!entity.collected && laneDistance <= 0.40 &&
              entity.z >= oldDistance - 0.85 && entity.z <= run.distance + 0.85 &&
              feet >= (entity.elevation ?? 0) - 0.30) {
            entity.collected = true;
            collect(run, entity.ticket);
          }
          break;
        case "arch":
          if (laneDistance <= 0.44 && oldDistance <= entity.z + entity.length + 0.20 &&
              run.distance >= entity.z - 0.20 && (!run.ducking || feet + SLIDE_HEIGHT > entity.height)) hit(run);
          break;
        case "gap":
          if (laneDistance <= SURFACE_HALF_WIDTH && run.distance > entity.z + 0.12 &&
              run.distance < entity.z + entity.length - 0.12 && feet < 0.14) hit(run);
          break;
        case "crate":
        case "barrier":
          if (laneDistance <= 0.42 && entity.z >= oldDistance - 0.9 &&
              entity.z <= run.distance + 0.9 && (entity.kind === "barrier" || feet < 0.62)) hit(run);
          break;
      }

      if (run.ended) break;
    }
  }

  function updateWolf(run, meters, dt) {
    const targetX = Math.max(-1.07, Math.min(1.07, run.playerX - 0.13));
    const lag = 1.88 + 0.19 * Math.sin(run.distance * 0.057) + 0.095 * (run.speed - 13) / (MAX_SPEED - 13);
    run.wolfX += (targetX - run.wolfX) * Math.min(dt * 5.1, 1);
    run.wolfLag += (lag - run.wolfLag) * Math.min(dt * 4.0, 1);
    run.wolfStride = (run.wolfStride + meters * 1.76) % (Math.PI * 2);
    const surface = surfaceAt(run.entities, run.distance - run.wolfLag, run.wolfX);
    // A short settling motion also softens the change when the wolf leaves a wagon edge.
    run.wolfElevation += (surface.height - run.wolfElevation) * Math.min(dt * 15, 1);
  }

  function advance(run, dt) {
    const oldDistance = run.distance;
    const laneChange = run.lane - run.playerX;
    run.playerX += Math.sign(laneChange) * Math.min(Math.abs(laneChange), LANE_SPEED * dt);

    const meters = run.speed * dt;
    run.distance += meters;
    run.stride = (run.stride + meters * 1.65) % (Math.PI * 2);
    run.speed = Math.min(MAX_SPEED, 13 + run.distance * 0.014);

    if (run.ducking) {
      run.duckTime -= dt;
      if (run.duckTime <= 0) stopDucking(run);
    }
    if (run.distance + 30 >= run.nextRow) appendRows(run);

    const surface = surfaceAt(run.entities, run.distance, run.playerX);
    run.wagonId = surface.wagonId;
    run.wagonMode = surface.wagonMode;
    if (run.wagonMode === "inside") run.lane = surface.lane;

    updateHeight(run, surface, dt);
    if (!run.ended) checkEntities(run, oldDistance);
    updateWolf(run, meters, dt);
  }

  function step(run, dt) {
    run.event = null;
    if (run.ended || !Number.isFinite(dt) || dt <= 0) return run;

    const substeps = Math.ceil(dt / MAX_SUBSTEP);
    const substep = dt / substeps;
    for (let i = 0; i < substeps && !run.ended; i += 1) advance(run, substep);

    run.score = Math.floor(run.distance) + run.tickets * 25 + run.cards * 150;
    run.entities = run.entities.filter((entity) =>
      !entity.collected && entity.z + (entity.length ?? 0) >= run.distance - 8);
    appendRows(run);
    return run;
  }

  globalThis.TrilhasSim = Object.freeze({ createRun, step, move, jump, duck, districtAt, DISTRICTS });
})();
