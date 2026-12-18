(() => {
  "use strict";

  // Arrasta-pé in D major. Each line is one bar of 2/4 in sixteenths.
  // The accordion calls, then the viola replies. Zero leaves space after a note.
  const D = [38, 45, 66, 69];
  const G = [43, 38, 62, 71];
  const A = [45, 40, 64, 73];
  const E7 = [40, 47, 68, 74];
  const Bm = [47, 42, 66, 71];
  const Em = [40, 47, 67, 71];
  const Fs7 = [42, 49, 70, 76];
  const A7 = [45, 40, 67, 73];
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
    ], [
      // Part B, in the relative minor. The dance turns inward before it comes home.
      [Bm,  78, 0, 74, 71, 78, 0, 74, 0],
      [Bm,  76, 0, 74,  0, 71, 0,  0, 73],
      [Em,  79, 0, 76, 71, 79, 0, 76, 0],
      [Em,  78, 0, 76,  0, 71, 0,  0, 0],
      [Fs7, 78, 0, 76,  0, 73, 0, 70, 73],
      [Fs7, 76, 0, 73, 70, 66, 0,  0, 0],
      [Bm,  71, 0, 74, 78, 74, 0, 71, 0],
      [A7,  73, 0,  0,  0,  0, 0, 76, 79],
    ], [
      // The way back to D, over the subdominant.
      [G,   79, 0, 78, 76, 74, 0, 71, 0],
      [G,   74, 0,  0, 71, 67, 0,  0, 0],
      [D,   78, 0, 76, 74, 69, 0, 66, 0],
      [D,   69, 0,  0, 66, 69, 0,  0, 0],
      [Em,  67, 0, 71, 74, 76, 0,  0, 74],
      [A7,  73, 0, 76, 79, 81, 0, 79, 76],
      [D,   74, 0, 78,  0, 74, 0, 69, 0],
      [A7,  76, 0,  0,  0,  0, 0, 73, 76],
    ],
  ];
  // Eighty bars before the dance starts over: A A' B B' A C B B', then A a tone
  // higher and C to land back in D. Each entry is a verse and its key shift.
  const form = [[0, 0], [1, 0], [3, 0], [4, 0], [0, 0], [2, 0], [3, 0], [4, 0], [0, 2], [2, 0]];
  // Two bars before the first verse: the drums count in, the accordion climbs the dominant.
  const intro = [
    [A7,  0, 0,  0,  0,  0, 0,  0, 0],
    [A7, 69, 0, 73,  0, 76, 0, 79, 81],
  ];
  const thirds = { 66: 62, 67: 64, 69: 66, 70: 66, 71: 67, 73: 69, 74: 71, 76: 73, 78: 74, 79: 76, 81: 78 };

  const rate = 24000;
  const transpose = semitones => Math.pow(2, semitones / 12);

  // The two reeds keep beating while a key is held. On the viola the higher
  // partials die out first. Build three small samples once per audio context.
  // air adds the bellows under the reeds, pick the nail on the string.
  function pitched(context, midi, partials, damping, spread, air = 0, pick = 0) {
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
    if (air || pick) {
      let seed = 7919 + midi;
      let last = 0;
      let soft = 0;
      for (let j = 0; j < data.length; j++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1;
        const t = j / rate;
        soft += (noise - soft) * 0.22;
        const bright = noise - last;
        last = noise;
        // The reed speaks with a puff of air, and the bellows keep hissing under the note.
        data[j] += soft * air * (0.35 + 1.9 * Math.exp(-t / 0.028));
        // A bright tick, gone in a few milliseconds.
        data[j] += bright * pick * Math.exp(-t / 0.0035);
      }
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
          // The upper modes of the skin and the mallet are what a phone speaker can play:
          // the 86 Hz fundamental is below its reach.
          v = (Math.sin(skin) + 0.41 * Math.sin(skin * 1.94)) * Math.exp(-19 * t)
            + (0.55 * Math.sin(skin * 3.07) + 0.38 * Math.sin(skin * 4.15)) * Math.exp(-28 * t)
            + 0.2 * Math.sin(1180 * phase) * Math.exp(-160 * t)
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
    if (pattern === 4) {
      // The last stroke of the tag that closes a run.
      hit(0, "rim", 0.5);
      return drum;
    }
    hit(3, "low", 0.51);
    hit(4, "rim", 0.76);
    if (pattern === 3) {
      // The turn that closes every eight bars: the zabumba rolls into the next verse.
      hit(5, "low", 0.4);
      hit(6, "low", 0.52);
      hit(6.5, "rim", 0.4);
      hit(7, "low", 0.66);
      hit(7.5, "rim", 0.46);
    }
    if (pattern !== 1 && pattern !== 3) hit(6, "low", 0.42);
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
    const bass = pitched(context, 43, [0.50, 0.38, 0.24, 0.10, 0.05], 3.0, 0.002);
    const viola = pitched(context, 69, [0.46, 0.27, 0.20, 0.08, 0.089, 0.07, 0.023, 0.034, 0.02, 0.014], 3.2, 0.006, 0, 0.3);
    const accordion = pitched(context, 74,
      [0.40, 0.29, 0.12, 0.045, 0.083, 0.037, 0.018, 0.025, 0.02, 0.012, 0.014, 0.008], 0.39, 0.008, 0.05);
    const drums = [0, 1, 2, 3, 4].map(pattern => percussion(context, pattern));
    const first = -8 * intro.length;
    let at = 0;
    let step = first;
    let interval;
    let row;
    let reply;
    let shift = 0;

    // calm (0 to 1) slows the bar, softens the drums and hands more phrases to the viola.
    function update(when, pace, district, darkness, powered, calm = 0) {
      if (at < when - 0.065) at = when + 0.025;
      if (at > when + 0.095) return;
      const tick = ((step % 8) + 8) % 8;
      const bar = Math.floor(step / 8);
      if (!tick) {
        // Keep the whole bar locked to the same tempo, including the drum loop.
        const bpm = (126 + pace * 18 + (powered ? 4 : 0)) * (1 - calm * 0.2);
        interval = 15 / bpm;
        let pattern;
        if (bar < 0) {
          row = intro[bar + intro.length];
          shift = 0;
          reply = false;
          pattern = bar === -1 ? 3 : 1;
        } else {
          const part = Math.floor(bar / 8);
          const [verse, key] = form[part];
          row = verses[verse][bar % 8];
          shift = key;
          // The second half of the dance swaps which bars the viola answers.
          const answer = part >= 4 ? 1 : 3;
          reply = bar % 4 === answer || (bar % 4 === 2 && darkness > 0.5) || (calm > 0.3 && bar % 4 === 4 - answer);
          pattern = bar % 8 === 7 ? 3 : powered && bar % 4 === 3 ? 2 : bar % 2;
        }
        emit(drums[pattern], bpm / 120, at, (powered ? 0.197 : 0.158) * (1 - calm * 0.6), interval * 8, 0.014, 0.001);
      }
      const [root, fifth, lower, upper] = row[0];
      if (tick === 0 || tick === 3 || tick === 6) {
        const note = tick === 3 ? fifth : root;
        emit(bass, transpose(note + shift - 43), at, tick === 0 ? 0.183 : 0.13, interval * 1.85);
      }
      // On the third district the bass walks up to the next strong beat.
      if (tick === 5 && district === 2 && bar >= 0) {
        emit(bass, transpose(fifth + shift - 43), at, 0.1, interval * 0.95);
      }
      if (tick === 2 || tick === 5 || (tick === 7 && district === 1)) {
        emit(viola, transpose(lower + shift - 69), at, 0.12, interval * 1.12);
        emit(viola, transpose(upper + shift - 69), at + 0.012, 0.095, interval * 1.09);
      }
      const lead = row[tick + 1];
      if (lead) {
        const long = !row[tick + 2];
        const duration = interval * (long ? 1.86 : 0.97);
        if (reply) {
          emit(viola, transpose(lead + shift - 69), at, 0.20, duration);
        } else {
          emit(accordion, transpose(lead + shift - 74), at, long ? 0.141 : 0.124, duration, 0.032, 0.016);
        }
        if (thirds[lead] && (powered || (tick === 0 && (district === 2 || bar % 2 === 1)))) {
          emit(viola, transpose(thirds[lead] + shift - 69), at + 0.012, 0.091, duration);
        }
        // The fourth district, the arrival, is a pair of violas: the lead doubled an octave down.
        if (district === 3 && !reply && tick % 2 === 0) {
          emit(viola, transpose(lead + shift - 81), at + 0.008, 0.07, duration);
        }
      }
      step += 1;
      if (step >= form.length * 64) step = 0;
      at += interval;
    }

    function reset(restart) {
      step = restart ? first : step - ((step % 8) + 8) % 8;
      at = context.currentTime + 0.065;
    }

    // The tag when a run ends: three steps down over the dominant and the tonic held.
    function finish(when) {
      const beat = 0.15;
      [78, 76, 74].forEach((note, i) => {
        emit(accordion, transpose(note - 74), when + i * beat, 0.13, beat * 0.95, 0.03, 0.012);
      });
      emit(bass, transpose(45 - 43), when, 0.15, beat * 2.6);
      const end = when + beat * 3;
      emit(drums[4], 1, end, 0.17, 0.5, 0.014, 0.001);
      emit(bass, transpose(38 - 43), end, 0.19, 0.8);
      [62, 66, 69, 74].forEach((note, i) => emit(viola, transpose(note - 69), end + i * 0.018, 0.11, 0.85));
      emit(accordion, transpose(0), end, 0.12, 0.7, 0.2, 0.02);
      return beat * 3 + 0.054 + 0.85;
    }

    return { update, reset, finish, bars: form.length * 8 };
  }

  globalThis.TrilhasMusic = Object.freeze({ create });
})();
