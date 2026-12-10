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
  const VIEW_DISTANCE = 190;

  const OPENING = [
    { z: 22, kind: "ticket", lane: 0, ticket: "station" },
    { z: 43, kind: "crate", lane: 0 },
    { z: 62, kind: "ticket", lane: -1, ticket: "town" },
    { z: 79, kind: "barrier", lane: -1 },
    { z: 98, kind: "ticket", lane: 0, ticket: "mine" },
    { z: 121, kind: "barrier", lane: -1 },
    { z: 121, kind: "crate", lane: 0 },
    { z: 127, kind: "ticket", lane: 1, ticket: "station" },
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

  function appendRows(run) {
    while (run.nextRow < run.distance + VIEW_DISTANCE) {
      const z = run.nextRow;
      const safeLane = Math.floor(random(run) * LANES.length) - 1;
      const otherLanes = LANES.filter((lane) => lane !== safeLane);
      if (random(run) < 0.5) otherLanes.reverse();

      const doubleRowChance = Math.min(0.6, 0.25 + z / 3200);
      const obstacleCount = random(run) < doubleRowChance ? 2 : 1;
      for (let i = 0; i < obstacleCount; i += 1) {
        const kind = random(run) < 0.6 ? "crate" : "barrier";
        append(run, { z, kind, lane: otherLanes[i] });
      }

      const ticket = STAMP_TYPES[run.nextStamp];
      append(run, { z: z + 5, kind: "ticket", lane: safeLane, ticket });
      run.nextStamp = (run.nextStamp + 1) % STAMP_TYPES.length;

      // Even at top speed this gap exceeds a full two-lane move from the previous ticket.
      run.nextRow += 21 + random(run) * 9;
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
      nextRow: 149,
      nextStamp: 1,
    };

    OPENING.forEach((entity) => append(run, entity));
    appendRows(run);
    return run;
  }

  function move(run, delta) {
    if (run.ended || !delta) return false;
    const targetLane = Math.max(-1, Math.min(1, run.lane + Math.sign(delta)));
    if (targetLane === run.lane) return false;
    run.lane = targetLane;
    return true;
  }

  function jump(run) {
    if (run.ended || run.jumpTime !== null) return false;
    run.jumpTime = 0;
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

  function advance(run, dt) {
    const oldDistance = run.distance;
    const laneChange = run.lane - run.playerX;
    run.playerX += Math.sign(laneChange) * Math.min(Math.abs(laneChange), LANE_SPEED * dt);
    if (run.jumpTime !== null) {
      run.jumpTime += dt;
      run.jumpHeight = Math.max(0, run.jumpTime * (JUMP_SPEED - GRAVITY * run.jumpTime / 2));
      if (run.jumpHeight === 0) run.jumpTime = null;
    }

    const meters = run.speed * dt;
    run.distance += meters;
    run.stride = (run.stride + meters * 1.65) % (Math.PI * 2);
    run.speed = Math.min(MAX_SPEED, 13 + run.distance * 0.014);

    for (const entity of run.entities) {
      if (entity.z > run.distance + 1.2) break;
      const isTicket = entity.kind === "ticket";
      const depth = isTicket ? 0.85 : 0.9;
      if (entity.z < oldDistance - depth || entity.z > run.distance + depth) continue;
      if (Math.abs(entity.lane - run.playerX) > (isTicket ? 0.4 : 0.42)) continue;

      if (isTicket) {
        if (entity.collected) continue;
        entity.collected = true;
        collect(run, entity.ticket);
      } else if (entity.kind === "barrier" || run.jumpHeight < 0.62) {
        run.ended = true;
        run.event = "hit";
        break;
      }
    }
  }

  function step(run, dt) {
    run.event = null;
    if (run.ended || !Number.isFinite(dt) || dt <= 0) return run;

    const substeps = Math.ceil(dt / MAX_SUBSTEP);
    const substep = dt / substeps;
    for (let i = 0; i < substeps && !run.ended; i += 1) advance(run, substep);

    run.score = Math.floor(run.distance) + run.tickets * 25 + run.cards * 150;
    run.entities = run.entities.filter((entity) => !entity.collected && entity.z >= run.distance - 8);
    appendRows(run);
    return run;
  }

  globalThis.TrilhasSim = Object.freeze({ createRun, step, move, jump, districtAt, DISTRICTS });
})();
