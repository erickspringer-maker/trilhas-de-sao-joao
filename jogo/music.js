(() => {
  "use strict";

  // Arrasta-pé in D major. Each line is one bar of 2/4 in sixteenths.
  // The accordion calls, then the viola replies. Zero leaves space after a note.
  const D = [38, 45, 66, 69];
  const G = [43, 38, 62, 71];
  const A = [45, 40, 64, 73];
  const E7 = [40, 47, 68, 74];
  const verses = [
    [
      [D,  74, 0, 69, 71, 74, 0, 78, 0],
      [D,  76, 0, 74,  0, 69, 0,  0, 71],
      [G,  74, 0, 71, 74, 79, 0, 78, 0],
      [G,  76, 0, 74,  0, 71, 0,  0, 0],
      [A,  73, 0, 76,  0, 69, 0, 73, 76],
      [A,  79, 0, 78, 76, 73, 0,  0, 0],
      [D,  74, 0, 69, 71, 74, 0, 66, 0],
      [D,  69, 0,  0,  0,  0, 0, 69, 73],
    ], [
      [G,  71, 0, 74, 79,  0, 0, 78, 76],
      [G,  74, 0,  0, 71, 74, 0,  0, 0],
      [D,  69, 0, 74, 78,  0, 0, 76, 74],
      [D,  66, 0, 69,  0, 74, 0,  0, 0],
      [E7, 68, 0, 71, 74, 76, 0,  0, 74],
      [A,  73, 0, 69, 71, 73, 0, 76, 0],
      [D,  78, 0,  0, 76, 74, 0, 69, 0],
      [A,  64, 0,  0,  0,  0, 0, 66, 68],
    ], [
      [A,  69, 0,  0, 73, 76, 0, 73, 69],
      [D,  74, 0,  0,  0,  0, 0, 69, 0],
      [G,  71, 0,  0, 74, 79, 0, 74, 71],
      [D,  69, 0, 66,  0, 62, 0,  0, 0],
      [G,  67, 0, 69, 71, 74, 0,  0, 0],
      [D,  66, 0, 67, 69, 74, 0,  0, 0],
      [A,  76, 0, 73, 69, 67, 0, 64, 0],
      [D,  66, 0,  0, 69, 74, 0,  0, 0],
    ],
  ];
  const thirds = { 66: 62, 67: 64, 69: 66, 71: 67, 73: 69, 74: 71, 76: 73, 78: 74, 79: 76 };

  const rate = 24000;
  const transpose = semitones => Math.pow(2, semitones / 12);

  // The two reeds keep beating while a key is held. On the viola the higher
  // partials die out first. Build three small samples once per audio context.
  function pitched(context, midi, partials, damping, spread) {
    const buffer = context.createBuffer(1, rate * 0.9, rate);
    const data = buffer.getChannelData(0);
    const base = 440 * transpose(midi - 69);
    for (const detune of [1, 1 + spread]) {
      partials.forEach((strength, i) => {
        const w = 2 * Math.PI * base * (i + 1) * detune / rate;
        const decay = Math.exp(-damping * (1 + i * 0.92) / rate);
        const c = Math.cos(w) * decay;
        const s = Math.sin(w) * decay;
        let re = strength * (detune === 1 ? 0.60 : 0.40);
        let im = 0;
        for (let j = 0; j < data.length; j++) {
          data[j] += im;
          const next = re * c - im * s;
          im = im * c + re * s;
          re = next;
        }
      });
    }
    return buffer;
  }

  // One buffer per percussion pattern instead of one graph per drum hit.
  // At 120 bpm a two-beat bar is exactly one second.
  function percussion(context, pattern) {
    const drum = context.createBuffer(1, rate, rate);
    const samples = drum.getChannelData(0);
    let seed = 493;
    function hit(tick, type, level) {
      const start = Math.round(rate * tick / 8);
      const end = Math.min(rate, start + Math.round(rate * (type === "low" ? 0.22 : 0.135)));
      let last = 0;
      for (let i = start; i < end; i++) {
        const t = (i - start) / rate;
        const phase = 2 * Math.PI * t;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1;
        const high = noise - last;
        last = noise;
        let v;
        if (type === "low") {
          const skin = 86 * phase + 5.9 * (1 - Math.exp(-69 * t));
          v = (Math.sin(skin) + 0.41 * Math.sin(skin * 1.94)) * Math.exp(-19 * t)
            + noise * 0.43 * Math.exp(-137 * t);
        } else if (type === "rim") {
          v = (0.63 * Math.sin(328 * phase) + Math.sin(636 * phase) * 0.24
            + 0.41 * noise + 0.13 * high) * Math.exp(-49 * t);
        } else {
          const ring = Math.sin(3680 * phase) + Math.sin(5123 * phase) * 0.54 + 0.31 * high;
          v = ring * Math.exp(-(type === "open" ? 27 : 92) * t);
        }
        samples[i] += v * level * Math.min(1, t * 1200, (end - i) / 80);
      }
    }
    hit(0, "low", 0.78);
    hit(3, "low", 0.51);
    hit(4, "rim", 0.76);
    if (pattern !== 1) hit(6, "low", 0.42);
    if (pattern === 1) hit(7, "rim", 0.44);
    if (pattern === 2) {
      hit(5, "rim", 0.39);
      hit(6.5, "rim", 0.35);
      hit(7, "rim", 0.60);
    }
    for (let i = 0; i < 8; i++) {
      const open = i % 4 === 2;
      hit(i + (i % 2 ? 0.055 : 0), open ? "open" : "closed", open ? 0.104 : i % 2 ? 0.047 : 0.071);
    }
    return drum;
  }

  function create(context, emit) {
    const bass = pitched(context, 43, [0.54, 0.36, 0.20, 0.075, 0.04], 3.0, 0.002);
    const viola = pitched(context, 69, [0.46, 0.27, 0.20, 0.08, 0.089, 0.07, 0.023, 0.034], 3.2, 0.006);
    const accordion = pitched(context, 74, [0.40, 0.29, 0.12, 0.045, 0.083, 0.037, 0.018, 0.025], 0.39, 0.008);
    const drums = [0, 1, 2].map(pattern => percussion(context, pattern));
    let at = 0;
    let step = 0;
    let interval;
    let row;
    let reply;

    function update(when, pace, district, darkness, powered) {
      if (at < when - 0.065) at = when + 0.025;
      if (at > when + 0.095) return;
      const tick = step % 8;
      const bar = Math.floor(step / 8);
      if (!tick) {
        // Keep the whole bar locked to the same tempo, including the drum loop.
        const bpm = 126 + pace * 18 + (powered ? 4 : 0);
        interval = 15 / bpm;
        row = verses[Math.floor(bar / 8)][bar % 8];
        reply = bar % 4 === 3 || (bar % 4 === 2 && darkness > 0.5);
        const fill = bar % 8 === 7 || (powered && bar % 4 === 3);
        const pattern = fill ? 2 : bar % 2;
        emit(drums[pattern], bpm / 120, at, powered ? 0.197 : 0.158, interval * 8, 0.014, 0.001);
      }
      const [root, fifth, lower, upper] = row[0];
      if (tick === 0 || tick === 3 || tick === 6) {
        const note = tick === 3 ? fifth : root;
        emit(bass, transpose(note - 43), at, tick === 0 ? 0.183 : 0.13, interval * 1.85);
      }
      if (tick === 2 || tick === 5 || (tick === 7 && district === 1)) {
        emit(viola, transpose(lower - 69), at, 0.12, interval * 1.12);
        emit(viola, transpose(upper - 69), at + 0.012, 0.095, interval * 1.09);
      }
      const lead = row[tick + 1];
      if (lead) {
        const long = !row[tick + 2];
        const duration = interval * (long ? 1.86 : 0.97);
        if (reply) {
          emit(viola, transpose(lead - 69), at, 0.20, duration);
        } else {
          emit(accordion, transpose(lead - 74), at, long ? 0.141 : 0.124, duration, 0.032, 0.016);
        }
        if (thirds[lead] && (powered || (tick === 0 && (district === 2 || bar % 2 === 1)))) {
          emit(viola, transpose(thirds[lead] - 69), at + 0.012, 0.091, duration);
        }
      }
      step = (step + 1) % (verses.length * 64);
      at += interval;
    }

    function reset(restart) {
      step = restart ? 0 : step - step % 8;
      at = context.currentTime + 0.065;
    }

    return { update, reset };
  }

  globalThis.TrilhasMusic = Object.freeze({ create });
})();
