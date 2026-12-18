(() => {
  "use strict";

  const SILENCE = 0.0001;
  const MASTER_LEVEL = 2.25;
  const LIMIT_THRESHOLD = -6;
  const WORLD_LEVEL = 0.88;
  const BAND_LEVEL = 0.78;
  const SCORE_MOTIF = [440, 587, 740, 880, 1175];
  const GOLD = [587.33, 739.99, 880, 987.77, 1174.66, 987.77, 880, 739.99];
  const clamp = v => Math.max(0, Math.min(1, v));

  function createAudio() {
    let context;
    let master;
    let world;
    let train;
    let trainPanner;
    let effects;
    let music;
    let score;
    let instruments;
    let environment;
    let musicLevel = 0.65;
    let effectsLevel = 0.85;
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
    let previousGap = null;
    let nextWhistle = 0;
    let nextWildlife = 0;
    let nextGold = 0;
    let nextLane = 0;
    let chain = 0;
    let noisePosition = 0;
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
      // A small speaker needs a hotter mix. The limiter holds the overlaps of
      // powers, pickups and music below full scale instead of clipping them.
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = LIMIT_THRESHOLD;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      master.connect(limiter).connect(context.destination);
      environment = makeGain(effectsLevel);
      environment.connect(master);
      world = makeGain(0);
      world.connect(environment);
      effects = makeGain(1);
      effects.connect(environment);
      music = makeGain(musicLevel);
      music.connect(master);
      instruments = makeGain(1);
      instruments.connect(music);
      score = globalThis.TrilhasMusic.create(context, musicSample);
      train = makeGain(0);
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
      wheelLevel = makeGain(0);
      bed.connect(wheelFilter).connect(wheelLevel).connect(train);
      const windFilter = makeFilter("bandpass", 465, 0.59);
      windLevel = makeGain(0.018);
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

    function submitVoice(source, nodes, bus, when, duration, offset = 0) {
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
      source.start(when, offset);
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
      noisePosition = (noisePosition + 0.1371) % 0.97;
      submitVoice(source, [filter, envelope(level, when, duration, attack)], bus, when, duration, noisePosition);
    }

    function chuff(when, pace, distance) {
      const accent = 0.83 + 0.17 * Math.sin(distance * 0.72);
      breath(train, when, {
        frequency: 710 + 240 * pace, endFrequency: 290, duration: 0.147 - 0.026 * pace,
        level: 0.32 * accent, type: "lowpass", attack: 0.012,
      });
      breath(train, when + 0.012, {
        frequency: 1950, endFrequency: 1130, duration: 0.116,
        level: 0.21 * accent, attack: 0.019,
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
      tone(train, when + 0.002, { pitch: 328, endPitch: 304, duration: 0.108, level: 0.046, type: "triangle" });
    }

    function whistle(when, distance) {
      const bend = 1 + 0.006 * Math.sin(distance * 0.019);
      const pitches = [369, 440, 554, 881];
      const levels = [0.073, 0.048, 0.034, 0.013];
      pitches.forEach((pitch, i) => {
        tone(train, when + i * 0.018, {
          pitch: pitch * bend * 1.032, endPitch: pitch * bend * 0.986,
          duration: 0.79 - i * 0.065, level: levels[i], attack: 0.17 + i * 0.018,
        });
      });
      breath(train, when, {
        frequency: 1510, endFrequency: 780, duration: 0.76, level: 0.19, q: 0.54, attack: 0.15,
      });
    }

    function footstep(when, run) {
      const landing = run.footContact === "landing";
      const timber = run.wagonMode === "inside" || (run.supportId && run.wagonMode !== "roof");
      const roof = run.wagonMode === "roof";
      const side = run.stride < Math.PI ? 0.96 : 1.04;
      const giant = run.giantTime > 0;
      const volume = giant ? 1.58 : landing ? 1.69 : run.ducking ? 0.42 : 1;
      // Heel, then the shorter scrape of the sole. The roof rings, wood resonates lower.
      breath(effects, when, {
        frequency: (timber ? 475 : roof ? 1160 : 835) * side, endFrequency: 390,
        duration: landing ? 0.123 : 0.075, level: 0.21 * volume, attack: 0.004,
      });
      tone(effects, when, { pitch: (giant ? 148 : timber ? 249 : roof ? 356 : 167) * side,
        endPitch: giant ? 69 : timber ? 154 : roof ? 329 : 91, duration: giant ? 0.21 : roof ? 0.143 : 0.091,
        type: giant ? "triangle" : "sine", level: (giant ? 0.127 : landing ? 0.09 : 0.048) * side, attack: 0.003 });
      if (!timber) breath(effects, when + 0.026, {
        frequency: roof ? 2400 : 1730, endFrequency: 840,
        duration: 0.049, level: 0.086 * volume, attack: 0.004,
      });
    }

    function pluck(bus, when, pitch, level, duration = 0.33) {
      tone(bus, when, { pitch, duration, level, type: "triangle", attack: 0.006 });
      tone(bus, when + 0.014, { pitch: pitch * 2.008, duration: duration * 0.60, level: level * 0.24 });
    }

    function musicSample(buffer, rate, when, level, duration, release = 0.044, attack = 0.004) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const amp = makeGain(0);
      level *= BAND_LEVEL;
      amp.gain.setValueAtTime(0, when);
      amp.gain.linearRampToValueAtTime(level, when + attack);
      amp.gain.setValueAtTime(level, when + duration - release);
      amp.gain.exponentialRampToValueAtTime(SILENCE, when + duration);
      submitVoice(source, [amp], instruments, when, duration);
    }

    function wildlife(when, night, distance) {
      if (night > 0.6) {
        for (let i = 0; i < 4; i++) {
          tone(world, when + i * 0.068, { pitch: 3190, endPitch: 3040, duration: 0.061,
            attack: 0.013, level: 0.005 * night });
        }
      } else {
        const pitch = 1690 + 130 * Math.sin(distance);
        tone(world, when, { pitch, endPitch: pitch * 1.56, duration: 0.18, level: 0.015, attack: 0.052 });
        tone(world, when + 0.157, { pitch: pitch * 1.37, endPitch: pitch, duration: 0.123, level: 0.012, attack: 0.03 });
      }
    }

    function highlight(when, duration, level = 0.46) {
      fade(instruments.gain, level, when, 0.012);
      instruments.gain.setTargetAtTime(1, when + duration, 0.094);
    }

    function rush(when, frequency, endFrequency, duration, level) {
      breath(effects, when, { frequency, endFrequency, duration, level, q: 0.56, attack: duration * 0.23 });
    }

    function bell(when, pitch, level, duration) {
      tone(effects, when, { pitch: pitch * 1.015, endPitch: pitch, duration, level, attack: 0.003 });
      tone(effects, when + 0.003, { pitch: pitch * 2.017, duration: duration * 0.43, level: level * 0.39, attack: 0.002 });
    }

    function thud(when, heavy) {
      tone(effects, when, { pitch: heavy ? 212 : 263, endPitch: heavy ? 59 : 96,
        duration: heavy ? 0.28 : 0.16, level: heavy ? 0.17 : 0.115, type: "triangle", attack: 0.005 });
      breath(effects, when, { frequency: 1350, endFrequency: 230, duration: 0.20, level: 0.44, attack: 0.003 });
    }

    const cues = {
      sword(when) {
        rush(when, 730, 4100, 0.23, 0.38);
        // Inharmonic partials ring together like the blade leaving its scabbard.
        [880, 1359, 2159, 3296].forEach((pitch, i) => tone(effects, when + 0.051, {
          pitch: pitch * 0.982, endPitch: pitch * 1.08, duration: 0.63 - 0.08 * i,
          level: 0.113 - 0.023 * i, attack: 0.006,
        }));
      },
      slash(when) {
        rush(when, 3540, 440, 0.18, 0.45);
        thud(when + 0.06, false);
        tone(effects, when + 0.045, { pitch: 1580, endPitch: 1220, duration: 0.23, level: 0.078, attack: 0.003 });
      },
      magnet(when) {
        // One sweep regardless of the number of pickups in the three lanes.
        rush(when, 246, 2900, 0.45, 0.30);
        tone(effects, when, { pitch: 112, endPitch: 880, type: "triangle", duration: 0.40, level: 0.079, attack: 0.17 });
        [587, 740, 880, 1175, 1480, 1760].forEach((pitch, i) => {
          tone(effects, when + i * 0.049, { pitch, duration: 0.21, level: 0.075, attack: 0.006 });
        });
      },
      giant(when) {
        thud(when, true);
        [147, 220, 294, 440, 587].forEach((pitch, i) => {
          tone(effects, when + i * 0.085, { pitch: pitch * 0.91, endPitch: pitch * 1.15,
            type: "triangle", duration: 0.36, level: 0.152, attack: 0.038 });
        });
        rush(when + 0.05, 120, 1250, 0.43, 0.26);
      },
      stomp(when) {
        thud(when, true);
        breath(effects, when + 0.061, { frequency: 2010, endFrequency: 400, duration: 0.18, level: 0.21 });
      },
      shrink(when) {
        [880, 660, 440].forEach((pitch, i) => pluck(effects, when + i * 0.107, pitch, 0.104, 0.25));
      },
      lane(when) {
        if (when < nextLane) return;
        nextLane = when + 0.064;
        rush(when, 620, 2140, 0.155, 0.28);
      },
      shield(when) {
        [440, 587, 740, 880].forEach((note, i) => bell(when + i * 0.053, note, 0.095, 0.37));
        rush(when, 310, 1450, 0.28, 0.18);
      },
      smash(when) {
        thud(when, false);
        rush(when + 0.024, 2360, 810, 0.16, 0.26);
        bell(when + 0.056, 1175, 0.079, 0.26);
      },
      jump(when) {
        rush(when, 560, 2470, 0.25, 0.22);
        tone(effects, when, { pitch: 292, endPitch: 845, duration: 0.217, level: 0.086, attack: 0.032 });
      },
      duck(when) {
        rush(when, 2110, 446, 0.315, 0.28);
        tone(effects, when, { pitch: 372, endPitch: 108, duration: 0.19, level: 0.060, attack: 0.035 });
      },
      nugget(when) {
        if (when < nextGold) return;
        if (when > nextGold + 0.55) chain = 0;
        const pitch = GOLD[chain++ % GOLD.length];
        nextGold = when + 0.095;
        bell(when, pitch, 0.079, 0.16);
      },
      diamond(when) {
        [1175, 1480, 1760].forEach((note, i) => bell(when + i * 0.043, note, 0.092 - i * 0.014, 0.34));
      },
      ticket(when) {
        breath(effects, when, { frequency: 1470, endFrequency: 2730, duration: 0.089, level: 0.15 });
        pluck(effects, when, 740, 0.118, 0.19);
        pluck(effects, when + 0.058, 1109, 0.098, 0.20);
      },
      card(when) {
        SCORE_MOTIF.forEach((pitch, i) => pluck(effects, when + i * 0.069, pitch, 0.12, 0.33));
        bell(when + 0.285, 1175, 0.075, 0.34);
      },
      hit(when) {
        thud(when, true);
        rush(when + 0.035, 802, 120, 0.20, 0.19);
        tone(effects, when + 0.033, { pitch: 370, endPitch: 147, duration: 0.32, level: 0.099, type: "triangle" });
      },
    };

    const highlights = {
      sword: 0.28, slash: 0.16, magnet: 0.4, giant: 0.51, stomp: 0.11, shrink: 0.31,
      shield: 0.29, smash: 0.18, card: 0.44, diamond: 0.22,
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
      if (effectsLevel <= 0) return;
      if (highlights[name]) highlight(when, highlights[name], name === "stomp" ? 0.77 : 0.51);
      cues[name](when);
    }

    function update(run, dt, reducedMotion = false) {
      if (!audible() || run.ended) return;
      const when = context.currentTime + 0.012;
      const distance = run.distance;
      const pace = clamp((run.speed - 13) / 14);
      const { night } = globalThis.TrilhasDaylight.phase(distance);
      const district = globalThis.TrilhasSim.districtAt(Math.max(0, distance));
      if (rebaseDistance) {
        nextSteam = distance + 0.7;
        nextRail = distance + 3.4;
        previousGap = null;
        nextWildlife = when + 2.5;
        nextMix = nextGold = nextLane = chain = 0;
        score.reset(false);
        fade(instruments.gain, 1, when, 0.02);
        rebaseDistance = false;
      }
      if (musicLevel > 0) {
        const powered = run.giantTime > 0 || run.swordCharges > 0 || run.shieldCharges > 0;
        score.update(when, pace, district, night, powered);
      }
      if (effectsLevel <= 0) return;

      // This is the same front-to-runner distance as the drawing. The tender and
      // the coach keep sounding briefly after the engine has passed the camera.
      const gap = globalThis.TrilhasTrain.position(distance, reducedMotion).separation;
      const proximity = clamp((51 - gap) / 46) * clamp((gap + 23) / 18);
      if (when >= nextMix) {
        fade(train.gain, proximity * proximity, when, 0.065);
        fade(wheelFilter.frequency, 310 + 270 * pace, when, 0.12);
        fade(wheelLevel.gain, 0.088 + 0.052 * pace, when, 0.11);
        fade(windLevel.gain, (0.029 + 0.021 * pace) * (run.wagonMode === "inside" ? 0.22 : 1), when, 0.16);
        if (trainPanner) fade(trainPanner.pan, 0.24 + 0.48 * proximity, when, 0.11);
        nextMix = when + 0.062;
      }
      if (proximity > 0.1 && distance >= nextSteam) {
        chuff(when, pace, distance);
        nextSteam = distance + 5.4 + 0.35 * Math.sin(distance * 0.57);
      }
      if (proximity > 0.1 && distance >= nextRail) {
        railJoint(when, pace);
        nextRail = distance + 8.5 + 0.65 * Math.sin(distance * 0.29);
      }
      if (previousGap !== null && previousGap > 16 && gap <= 16 && when >= nextWhistle) {
        whistle(when, distance);
        nextWhistle = when + 10;
      }
      previousGap = gap;
      if (when >= nextWildlife && proximity < 0.36 && !run.wagonMode) {
        wildlife(when, night, distance);
        nextWildlife = when + (night > 0.6 ? 3.5 : 7.7) + Math.sin(distance * 0.02);
      }
      if (run.footContact && distance !== lastContactDistance) {
        footstep(when, run);
        lastContactDistance = distance;
      }
    }

    function start() {
      playing = true;
      nextMix = nextSteam = nextRail = nextGold = nextLane = chain = nextWhistle = 0;
      previousGap = lastContactDistance = null;
      nextWildlife = (context?.currentTime ?? 0) + 3;
      rebaseDistance = false;
      if (context) {
        finishVoices(0.035);
        score.reset(true);
        fade(instruments.gain, 1, context.currentTime, 0.016);
      }
      wake();
    }

    function setLevels(melody, sounds) {
      musicLevel = clamp(melody);
      effectsLevel = clamp(sounds);
      if (!context) return;
      fade(music.gain, musicLevel, context.currentTime, 0.012);
      fade(environment.gain, effectsLevel, context.currentTime, 0.012);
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

    return { activate, setMuted, setLevels, start, pause, resume, update, play };
  }

  globalThis.TrilhasAudio = Object.freeze({ createAudio });
})();
