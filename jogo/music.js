(() => {
  "use strict";

  // Original 6/8 score. Each row carries a bass, two open strings and six eighth
  // notes. Zero is a rest. The harmony changes only between bars.
  const day = [
    [38, 57, 66,  69, 0, 66, 62, 0, 64],
    [43, 59, 62,  67, 0, 71, 69, 67, 0],
    [45, 57, 64,  64, 66, 67,  0, 64, 61],
    [38, 57, 66,  62, 0,  0,  0, 0, 0],
    [47, 59, 66,  66, 0, 69, 71, 0, 69],
    [43, 55, 62,  67, 0, 66, 64, 0, 62],
    [40, 59, 67,  64, 0, 67, 69, 71, 0],
    [45, 61, 64,  69, 0,  0, 64, 0, 0],
  ];
  const night = [
    [47, 54, 62, 66, 0, 0, 62, 0, 59],
    [43, 55, 62,  0, 0, 0, 59, 0, 62],
    [38, 57, 66, 64, 0, 0, 66, 0, 69],
    [45, 57, 64, 64, 0, 0,  0, 0, 0],
    [40, 55, 64, 67, 0, 0, 66, 0, 64],
    [47, 54, 62, 62, 0, 0,  0, 0, 59],
    [43, 55, 62,  0, 0, 0, 62, 0, 64],
    [45, 57, 64, 61, 0, 0,  0, 0, 0],
  ];

  // A pair of slightly detuned strings with separately decaying partials.
  // Synthesize once at two registers, then reuse the buffers for every note.
  function strings(context, midi) {
    const sampleRate = 24000;
    const buffer = context.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buffer.getChannelData(0);
    const pitch = 440 * Math.pow(2, (midi - 69) / 12);
    const partials = [0.43, 0.25, 0.15, 0.055, 0.075, 0.052, 0.018, 0.029, 0.016];
    for (const ratio of [1, 1.004]) {
      partials.forEach((strength, i) => {
        const w = 2 * Math.PI * pitch * (i + 1) * ratio / sampleRate;
        const decay = Math.exp(-(1.92 + i * 1.34) / sampleRate);
        const c = Math.cos(w) * decay;
        const s = Math.sin(w) * decay;
        let re = strength * (ratio === 1 ? 0.69 : 0.31);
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

  function create(context, emit) {
    const low = strings(context, 43);
    const high = strings(context, 64);
    let at = 0;
    let step = 0;
    let row;
    let previousNight = false;

    function pick(note, delay, volume, duration) {
      const bass = note < 52;
      const rate = Math.pow(2, (note - (bass ? 43 : 64)) / 12);
      emit(bass ? low : high, rate, at + delay, volume, duration);
    }

    function update(when, pace, district, darkness) {
      // Schedule just the next subdivision. Never replay a backlog after a pause.
      if (at < when - 0.065) at = when + 0.025;
      if (at > when + 0.095) return;
      const beat = step % 6;
      const bar = Math.floor(step / 6);
      if (!beat) {
        previousNight = darkness > 0.5;
        row = (previousNight ? night : day)[bar % 8];
      }
      const soft = previousNight ? 0.79 : 1;
      const answer = bar >= 8;
      const quiet = answer && bar % 4 === 3;
      if (beat === 0) pick(row[0], 0, 0.164 * soft, 0.72);
      if (beat === 1 || beat === 4) pick(row[1], 0.009, 0.083 * soft, 0.43);
      if (beat === 2 || (!quiet && beat === 5 && !previousNight)) pick(row[2], 0, 0.067 * soft, 0.34);
      if (beat === 3 && !quiet) {
        if (district === 1 || answer) pick(row[1] - 12, 0, 0.115 * soft, 0.51);
        else pick(row[2], 0.012, 0.079 * soft, 0.41);
      }
      const lead = row[3 + beat];
      if (lead && !quiet && !(answer && beat === 2)) {
        pick(lead, 0.004, (beat % 3 === 0 ? 0.17 : 0.122) * soft, beat % 3 === 0 ? 0.62 : 0.32);
        if (district === 2 && beat === 0) pick(lead + 12, 0.034, 0.035, 0.25);
      }
      step = (step + 1) % 96;
      at += 0.224 - 0.033 * pace + 0.019 * darkness;
    }

    function reset(restart) {
      if (restart) step = 0;
      at = context.currentTime + 0.065;
    }

    return { update, reset };
  }
  globalThis.TrilhasMusic = Object.freeze({ create });
})();
