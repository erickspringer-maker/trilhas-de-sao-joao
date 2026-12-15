(() => {
  "use strict";

  const SILENCE = 0.0001;
  const MASTER_LEVEL = 1.34;
  const WORLD_LEVEL = 0.86;
  const SCORE_MOTIF = [392, 494, 587, 659, 784];
  const TRAIL_MELODY = [[0, 294], [0.40, 370], [0.76, 440], [1.22, 494],
    [1.54, 440], [2.00, 370], [2.38, 330], [2.84, 294]];

  function createAudio() {
    let context;
    let master;
    let world;
    let train;
    let trainPanner;
    let effects;
    let music;
    let noiseBuffer;
    let wheelFilter;
    let wheelLevel;
    let windLevel;
    let playing = false;
    let muted = false;
    let sleepTimer = null;
    let nextMix = 0;
    let nextSteam = 0;
    let nextRail = 2.5;
    let lastContactDistance = null;
    let nextWhistle = 8;
    let nextMelody = 58;
    let rebaseDistance = false;
    const voices = new Map();

    function makeGain(level) {
      const gain = context.createGain();
      gain.gain.value = level;
      return gain;
    }

    function makeFilter(type, frequency, q = 0.7) {
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      return filter;
    }

    function makeNoise() {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 2), context.sampleRate);
      const data = buffer.getChannelData(0);
      let rng = 0x99b64b5d;
      let body = 0;
      let bass = 0;
      for (let i = 0; i < data.length; i += 1) {
        rng ^= rng << 13;
        rng ^= rng >>> 17;
        rng ^= rng << 5;
        const white = (rng >>> 0) / 0x80000000 - 1;
        body += (white - body) * 0.033;
        bass += (white - bass) * 0.0025;
        data[i] = white * 0.50 + body * 1.20 + bass * 0.48;
      }
      return buffer;
    }

    function initialize(AudioContext) {
      context = new AudioContext();
      master = makeGain(0);
      master.connect(context.destination);
      world = makeGain(0);
      world.connect(master);
      effects = makeGain(0.93);
      effects.connect(master);
      music = makeGain(0.63);
      music.connect(world);
      train = makeGain(1);
      if (context.createStereoPanner) {
        trainPanner = context.createStereoPanner();
        trainPanner.pan.value = 0.58;
        train.connect(trainPanner).connect(world);
      } else {
        train.connect(world);
      }

      noiseBuffer = makeNoise();
      const bed = context.createBufferSource();
      bed.buffer = noiseBuffer;
      bed.loop = true;
      wheelFilter = makeFilter("lowpass", 410, 1.05);
      wheelLevel = makeGain(0.12);
      bed.connect(wheelFilter).connect(wheelLevel).connect(train);
      const windFilter = makeFilter("bandpass", 465, 0.59);
      windLevel = makeGain(0.064);
      bed.connect(windFilter).connect(windLevel).connect(world);
      bed.start();
    }

    function fade(param, value, when, constant) {
      param.cancelScheduledValues(when);
      param.setTargetAtTime(value, when, constant);
    }

    function clearSleep() {
      if (sleepTimer !== null) clearTimeout(sleepTimer);
      sleepTimer = null;
    }

    function ignoreRejection(promise) {
      if (promise) promise.catch(() => {});
    }

    function wake() {
      if (!context || muted) return;
      clearSleep();
      if (playing) {
        fade(master.gain, MASTER_LEVEL, context.currentTime, 0.024);
        fade(world.gain, WORLD_LEVEL, context.currentTime, 0.058);
      }
      if (context.state !== "closed") ignoreRejection(context.resume());
    }

    function sleepAfter(seconds) {
      if (!context) return;
      clearSleep();
      fade(master.gain, 0, context.currentTime + seconds, 0.018);
      sleepTimer = setTimeout(() => {
        sleepTimer = null;
        if ((!playing || muted) && context.state === "running") {
          ignoreRejection(context.suspend());
        }
      }, (seconds + 0.09) * 1000);
    }

    function activate() {
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContext || muted) return;
      if (!context) {
        try {
          initialize(AudioContext);
        } catch {
          if (context) ignoreRejection(context.close());
          context = undefined;
          return;
        }
      }
      // Strive to resume within the user interaction, including on the first run.
      wake();
      if (!playing) sleepAfter(0.1);
    }

    function envelope(level, when, duration, attack) {
      const gain = makeGain(0);
      gain.gain.setValueAtTime(SILENCE, when);
      gain.gain.linearRampToValueAtTime(level, when + attack);
      gain.gain.exponentialRampToValueAtTime(SILENCE, when + duration);
      return gain;
    }

    function submitVoice(source, nodes, bus, when, duration) {
      let tail = source;
      for (const node of nodes) tail = tail.connect(node);
      tail.connect(bus);
      const end = when + duration + 0.005;
      voices.set(source, end);
      source.onended = () => {
        source.disconnect();
        for (const node of nodes) node.disconnect();
        voices.delete(source);
      };
      source.start(when);
      source.stop(end);
    }

    function finishVoices(after) {
      const end = context.currentTime + after;
      for (const [source, stopAt] of voices) {
        if (stopAt > end) {
          source.stop(end);
          voices.set(source, end);
        }
      }
    }

    function tone(bus, when, {
      pitch, endPitch = pitch, duration, level, type = "sine", attack = 0.010,
    }) {
      const source = context.createOscillator();
      source.type = type;
      source.frequency.setValueAtTime(pitch, when);
      if (endPitch !== pitch) source.frequency.exponentialRampToValueAtTime(endPitch, when + duration);
      submitVoice(source, [envelope(level, when, duration, attack)], bus, when, duration);
    }

    function breath(bus, when, {
      frequency, endFrequency = frequency, duration, level, type = "bandpass", attack = 0.010, q = 0.8,
    }) {
      const source = context.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = makeFilter(type, frequency, q);
      if (endFrequency !== frequency) {
        filter.frequency.setValueAtTime(frequency, when);
        filter.frequency.exponentialRampToValueAtTime(endFrequency, when + duration);
      }
      submitVoice(source, [filter, envelope(level, when, duration, attack)], bus, when, duration);
    }

    function chuff(when, pace, distance) {
      const accent = 0.83 + 0.17 * Math.sin(distance * 0.72);
      breath(train, when, {
        frequency: 710 + 240 * pace, endFrequency: 290, duration: 0.147 - 0.026 * pace,
        level: 0.29 * accent, type: "lowpass", attack: 0.012,
      });
      breath(train, when + 0.012, {
        frequency: 1950, endFrequency: 1130, duration: 0.116,
        level: 0.16 * accent, attack: 0.019,
      });
      tone(train, when, { pitch: 103, endPitch: 73, duration: 0.070, level: 0.043 * accent, attack: 0.009 });
    }

    function railJoint(when, pace) {
      breath(train, when, {
        frequency: 890, endFrequency: 440, duration: 0.073, level: 0.19 + 0.05 * pace, attack: 0.004,
      });
      breath(train, when + 0.047 - 0.016 * pace, {
        frequency: 1250, endFrequency: 820, duration: 0.064, level: 0.115, attack: 0.003,
      });
      tone(train, when + 0.002, { pitch: 308, endPitch: 284, duration: 0.068, level: 0.030 });
    }

    function whistle(when, distance) {
      const bend = 0.98 + 0.047 * Math.sin(distance * 0.019);
      const pitches = [386, 478, 579, 960];
      const levels = [0.062, 0.046, 0.031, 0.011];
      pitches.forEach((pitch, i) => {
        tone(train, when + i * 0.018, {
          pitch: pitch * bend * 1.032, endPitch: pitch * bend * 0.986,
          duration: 0.81 - i * 0.088, level: levels[i], attack: 0.15 + i * 0.016,
        });
      });
      breath(train, when, {
        frequency: 1510, endFrequency: 780, duration: 0.77, level: 0.14, q: 0.54, attack: 0.12,
      });
    }

    function footstep(when, landing = false) {
      breath(effects, when, {
        frequency: landing ? 415 : 580, endFrequency: 385, duration: landing ? 0.11 : 0.07,
        level: landing ? 0.29 : 0.17, attack: 0.006,
      });
      if (landing) tone(effects, when, { pitch: 120, endPitch: 83, duration: 0.072, level: 0.047 });
    }

    function pluck(bus, when, pitch, level, duration = 0.33) {
      tone(bus, when, { pitch, duration, level, type: "triangle", attack: 0.006 });
      tone(bus, when + 0.014, { pitch: pitch * 2.008, duration: duration * 0.60, level: level * 0.24 });
    }

    function trailMelody(when) {
      for (const [offset, pitch] of TRAIL_MELODY) pluck(music, when + offset, pitch, 0.053, 0.45);
      pluck(music, when, 147, 0.044, 0.88);
      pluck(music, when + 1.22, 165, 0.041, 0.85);
      pluck(music, when + 2.84, 147, 0.047, 0.99);
    }

    const cues = {
      shield(when) {
        [523, 784, 1047].forEach((note, i) => pluck(effects, when + i * 0.065, note, 0.09, 0.33));
      },
      smash(when) {
        breath(effects, when, { frequency: 1470, endFrequency: 210, duration: 0.17, level: 0.21 });
        tone(effects, when, { pitch: 190, endPitch: 58, duration: 0.12, level: 0.08 });
        pluck(effects, when + 0.055, 784, 0.065, 0.18);
      },
      jump(when) {
        breath(effects, when, { frequency: 820, endFrequency: 1710, duration: 0.14, level: 0.18 });
        tone(effects, when, { pitch: 224, endPitch: 540, duration: 0.15, level: 0.055 });
      },
      duck(when) {
        breath(effects, when, { frequency: 1240, endFrequency: 420, duration: 0.23, level: 0.14, q: 0.71 });
      },
      nugget(when) {
        tone(effects, when, { pitch: 675, endPitch: 923, duration: 0.085, level: 0.035 });
      },
      diamond(when) {
        pluck(effects, when, 1095, 0.088, 0.24);
        pluck(effects, when + 0.045, 1520, 0.062, 0.26);
      },
      ticket(when) {
        pluck(effects, when, 880, 0.111, 0.204);
        pluck(effects, when + 0.049, 1319, 0.070, 0.217);
      },
      card(when) {
        SCORE_MOTIF.forEach((pitch, i) => pluck(effects, when + i * 0.071, pitch, 0.118, 0.32));
        pluck(effects, when + 0.243, 294, 0.047, 0.40);
      },
      district(when) {
        pluck(effects, when, 349, 0.076, 0.23);
        pluck(effects, when + 0.145, 523, 0.069, 0.38);
      },
      hit(when) {
        breath(effects, when, { frequency: 385, endFrequency: 170, duration: 0.20, level: 0.43, attack: 0.012 });
        tone(effects, when + 0.007, { pitch: 143, endPitch: 69, duration: 0.22, level: 0.18 });
        tone(effects, when + 0.055, { pitch: 275, endPitch: 174, duration: 0.32, level: 0.068, type: "triangle" });
      },
    };

    function audible() {
      return playing && !muted && context?.state === "running";
    }

    function play(name) {
      if (!audible() || !Object.hasOwn(cues, name)) return;
      const when = context.currentTime + 0.012;
      if (name === "hit") {
        playing = false;
        fade(world.gain, 0, context.currentTime, 0.038);
        finishVoices(0.043);
        sleepAfter(0.39);
      }
      cues[name](when);
    }

    function update(run) {
      if (!audible() || run.ended) return;

      const when = context.currentTime + 0.012;
      const distance = run.distance;
      const pace = Math.max(0, Math.min(1, (run.speed - 13) / 14));
      if (rebaseDistance) {
        nextSteam = distance + 0.7;
        nextRail = distance + 3.4;
        nextWhistle = Math.max(nextWhistle, distance + 8);
        nextMelody = Math.max(nextMelody, distance + 24);
        nextMix = 0;
        rebaseDistance = false;
      }

      if (when >= nextMix) {
        const openAir = 0.5 + 0.5 * Math.sin(distance * 0.026);
        fade(wheelFilter.frequency, 350 + 345 * pace, when, 0.14);
        fade(wheelLevel.gain, 0.095 + 0.090 * pace, when, 0.12);
        fade(windLevel.gain, 0.052 + 0.037 * openAir + 0.025 * pace, when, 0.18);
        if (trainPanner) fade(trainPanner.pan, 0.55 + 0.13 * Math.sin(distance * 0.039), when, 0.19);
        nextMix = when + 0.095;
      }
      if (distance >= nextSteam) {
        chuff(when, pace, distance);
        nextSteam = distance + 6.3 + 0.42 * Math.sin(distance * 0.57);
      }
      if (distance >= nextRail) {
        railJoint(when, pace);
        nextRail = distance + 9.7 + 0.63 * Math.sin(distance * 0.29);
      }
      if (distance >= nextWhistle) {
        whistle(when, distance);
        nextWhistle = distance + 164 + 31 * Math.sin(distance * 0.018);
      }
      if (distance >= nextMelody) {
        trailMelody(when);
        nextMelody = distance + 203;
      }
      // Contacts are emitted at the same half-cycle boundaries used to draw Lia.
      if (run.footContact && distance !== lastContactDistance) {
        footstep(when, run.footContact === "landing");
        lastContactDistance = distance;
      }
    }

    function start() {
      playing = true;
      nextMix = 0;
      nextSteam = 0;
      nextRail = 2.5;
      lastContactDistance = null;
      nextWhistle = 8;
      nextMelody = 58;
      rebaseDistance = false;
      if (context) finishVoices(0.035);
      wake();
    }

    function pause() {
      if (!playing) return;
      playing = false;
      if (!context) return;
      finishVoices(0.034);
      sleepAfter(0);
    }

    function resume() {
      if (playing) return;
      playing = true;
      rebaseDistance = true;
      wake();
    }

    function setMuted(value) {
      const next = Boolean(value);
      if (muted === next) return;
      muted = next;
      if (!context) return;
      if (muted) {
        finishVoices(0.032);
        sleepAfter(0);
      } else if (playing) {
        rebaseDistance = true;
        wake();
      }
    }

    return { activate, setMuted, start, pause, resume, update, play };
  }

  globalThis.TrilhasAudio = Object.freeze({ createAudio });
})();
