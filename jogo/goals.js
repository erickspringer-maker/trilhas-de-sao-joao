(() => {
  "use strict";

  // Goals and the postcard album are a game around the game. They read what happened
  // in a run and never touch the rules, the collisions or the score.

  // Three goals at a time, in this order. Each set asks for three different things
  // and the sets get harder. After the last one the list starts over.
  const pool = [
    { id: "run-300", text: "Corra 300 m", stat: "distance", target: 300 },
    { id: "nuggets-25", text: "Colete 25 pepitas", stat: "nuggets", target: 25 },
    { id: "jumps-6", text: "Pule 6 vezes", stat: "jumps", target: 6 },

    { id: "tickets-3", text: "Colete 3 bilhetes", stat: "tickets", target: 3 },
    { id: "powers-1", text: "Pegue 1 poder", stat: "powers", target: 1 },
    { id: "ducks-3", text: "Abaixe 3 vezes", stat: "ducks", target: 3 },

    { id: "run-500", text: "Corra 500 m", stat: "distance", target: 500 },
    { id: "diamonds-2", text: "Colete 2 diamantes", stat: "diamonds", target: 2 },
    { id: "lanes-15", text: "Troque de faixa 15 vezes", stat: "lanes", target: 15 },

    { id: "cards-1", text: "Complete 1 cartão de viagem", stat: "cards", target: 1 },
    { id: "nuggets-45", text: "Colete 45 pepitas", stat: "nuggets", target: 45 },
    { id: "clean-250", text: "Corra 250 m sem tropeçar", stat: "clean", target: 250 },

    { id: "run-800", text: "Corra 800 m", stat: "distance", target: 800 },
    { id: "powers-3", text: "Pegue 3 poderes", stat: "powers", target: 3 },
    { id: "tickets-6", text: "Colete 6 bilhetes", stat: "tickets", target: 6 },

    { id: "diamonds-4", text: "Colete 4 diamantes", stat: "diamonds", target: 4 },
    { id: "cards-2", text: "Complete 2 cartões de viagem", stat: "cards", target: 2 },
    { id: "nuggets-70", text: "Colete 70 pepitas", stat: "nuggets", target: 70 },
  ].map(Object.freeze);
  const SETS = pool.length / 3;
  const POWERS = new Set(["sword", "magnet", "giant", "shield"]);

  function set(turn) {
    const start = (((Math.floor(turn) || 0) % SETS) + SETS) % SETS * 3;
    return pool.slice(start, start + 3);
  }

  // What a run has done so far. The last fields only remember the previous frame.
  function blank() {
    return {
      distance: 0, nuggets: 0, diamonds: 0, tickets: 0, cards: 0,
      jumps: 0, ducks: 0, lanes: 0, powers: 0, clean: 0,
      cleanFrom: 0, jumping: false, ducking: false, lane: null,
    };
  }

  // Call once after each step of the rules. It only reads the run.
  function observe(stats, run) {
    stats.distance = run.distance;
    stats.nuggets = run.nuggets;
    stats.diamonds = run.diamonds;
    stats.tickets = run.tickets;
    stats.cards = run.cards;
    // A jump or a slide asked in the air starts on landing, within the same step:
    // the rules flag it. The others show as a change from the frame before.
    const jumping = run.jumpTime !== null && run.jumpTime !== undefined && run.airAction === "jump";
    if (run.triggeredAction === "jump" || (jumping && !stats.jumping)) stats.jumps += 1;
    stats.jumping = jumping;
    const ducking = Boolean(run.ducking);
    if (run.triggeredAction === "duck" || (ducking && !stats.ducking)) stats.ducks += 1;
    stats.ducking = ducking;
    if (stats.lane !== null && run.lane !== stats.lane) stats.lanes += 1;
    stats.lane = run.lane;
    if (POWERS.has(run.effect)) stats.powers += 1;
    if (run.effect === "stumble") stats.cleanFrom = run.distance;
    stats.clean = Math.max(stats.clean, run.distance - stats.cleanFrom);
    return stats;
  }

  function progress(goal, stats) {
    return Math.max(0, Math.min(goal.target, Math.floor(stats[goal.stat] ?? 0)));
  }

  // The saved state: which set is on the table and which of its goals are done.
  // A goal met in one run stays met. The three done stay on the table until the
  // next run, when renew brings the next set in.
  function fresh() {
    return { turn: 0, done: [false, false, false] };
  }

  function read(text) {
    try {
      const saved = JSON.parse(text);
      if (!Number.isSafeInteger(saved.turn) || saved.turn < 0 || !Array.isArray(saved.done)) return fresh();
      return { turn: saved.turn, done: [0, 1, 2].map((index) => saved.done[index] === true) };
    } catch {
      return fresh();
    }
  }

  // Returns the new state, the goals met just now and whether the set was completed.
  function advance(state, stats) {
    const goals = set(state.turn);
    const done = state.done.slice();
    const met = [];
    goals.forEach((goal, index) => {
      if (!done[index] && progress(goal, stats) >= goal.target) {
        done[index] = true;
        met.push(goal);
      }
    });
    return { state: { turn: state.turn, done }, met, completed: met.length > 0 && done.every(Boolean) };
  }

  function renew(state) {
    return state.done.every(Boolean) ? { turn: state.turn + 1, done: [false, false, false] } : state;
  }

  // One postcard for each district of each trail, in the order of the trails.
  function postcards(routes) {
    const cards = [];
    for (const route of routes) {
      route.districts.forEach((district, index) => {
        if (district.postcard) {
          cards.push({ id: route.id + ":" + index, route: route.id, district: index, title: district.name, text: district.postcard });
        }
      });
    }
    return cards;
  }

  function readAlbum(text, cards) {
    try {
      const known = new Set(cards.map((card) => card.id));
      return [...new Set(JSON.parse(text))].filter((id) => known.has(id));
    } catch {
      return [];
    }
  }

  // Opens the next closed postcard of a trail, in the order of its districts.
  // Returns the card, or null when that trail has none left.
  function unlock(album, cards, route) {
    const next = cards.find((card) => card.route === route && !album.includes(card.id));
    if (next) album.push(next.id);
    return next ?? null;
  }

  globalThis.TrilhasGoals = Object.freeze({
    pool, set, blank, observe, progress, fresh, read, advance, renew, postcards, readAlbum, unlock,
  });
})();
