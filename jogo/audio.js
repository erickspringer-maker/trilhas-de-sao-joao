(() => {
  "use strict";

  const SILENCE = 0.0001;
  const MASTER_LEVEL = 1.16;
  const WORLD_LEVEL = 0.83;
  const SCORE_MOTIF = [392, 494, 587, 659, 784];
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
      master.connect(context.destination);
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
      score = globalThis.TrilhasMusic.create(context, stringNote);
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

    function footstep(when, run) {
      const landing = run.footContact === "landing";
      const timber = run.wagonMode === "inside" || (run.supportId && run.wagonMode !== "roof");
      const roof = run.wagonMode === "roof";
      const side = run.stride < Math.PI ? 0.96 : 1.04;
      const volume = landing ? 1.7 : run.ducking ? 0.42 : 1;
      // Heel, then the shorter scrape of the sole. The roof rings, wood resonates lower.
      breath(effects, when, {
        frequency: (timber ? 475 : roof ? 1160 : 835) * side, endFrequency: 390,
        duration: landing ? 0.123 : 0.075, level: 0.21 * volume, attack: 0.004,
      });
      tone(effects, when, { pitch: (timber ? 235 : roof ? 356 : 156) * side,
        endPitch: timber ? 170 : roof ? 330 : 96, duration: roof ? 0.132 : 0.086,
        level: (landing ? 0.083 : 0.044) * side, attack: 0.003 });
      if (!timber) breath(effects, when + 0.026, {
        frequency: roof ? 2400 : 1730, endFrequency: 840,
        duration: 0.049, level: 0.086 * volume, attack: 0.004,
      });
    }

    function pluck(bus, when, pitch, level, duration = 0.33) {
      tone(bus, when, { pitch, duration, level, type: "triangle", attack: 0.006 });
      tone(bus, when + 0.014, { pitch: pitch * 2.008, duration: duration * 0.60, level: level * 0.24 });
    }

    function stringNote(buffer, rate, when, level, duration) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const amp = makeGain(0);
      amp.gain.setValueAtTime(0, when);
      amp.gain.linearRampToValueAtTime(level, when + 0.004);
      amp.gain.setValueAtTime(level, when + duration * 0.52);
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

    function highlight(when, duration) {
      fade(instruments.gain, 0.38, when, 0.016);
      instruments.gain.setTargetAtTime(1, when + duration, 0.105);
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
        if (when < nextGold) return;
        if (when > nextGold + 0.55) chain = 0;
        const pitch = GOLD[chain++ % GOLD.length];
        nextGold = when + 0.088;
        tone(effects, when, { pitch, duration: 0.17, level: 0.068, attack: 0.004 });
        tone(effects, when, { pitch: pitch * 2.01, duration: 0.10, level: 0.023, attack: 0.002 });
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
      if (name === "shield" || name === "smash" || name === "card" || name === "diamond") {
        highlight(when, name === "card" ? 0.44 : 0.25);
      }
      if (effectsLevel > 0) cues[name](when);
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
        nextMix = nextGold = chain = 0;
        score.reset(false);
        fade(instruments.gain, 1, when, 0.02);
        rebaseDistance = false;
      }
      if (musicLevel > 0) score.update(when, pace, district, night);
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
      nextMix = nextSteam = nextRail = nextGold = chain = nextWhistle = 0;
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
