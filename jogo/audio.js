(() => {
  "use strict";

  const SILENCE = 0.0001;
  const MASTER_LEVEL = 2.25;
  const LIMIT_THRESHOLD = -6;
  const WORLD_LEVEL = 0.88;
  const BAND_LEVEL = 0.78;
  const SCORE_MOTIF = [440, 587, 740, 880, 1175];
  const GOLD = [587.33, 739.99, 880, 987.77, 1174.66, 987.77, 880, 739.99];
  // Sounds that happen where the runner is. They follow her lane across the stereo field.
  const PLACED = new Set(["slash", "smash", "stumble", "stomp", "lane", "jump", "duck", "nugget", "diamond", "ticket", "hit"]);
  const SOLID = new Set(["crate", "barrier", "arch", "platform"]);
  const LANE_PAN = 0.34;
  const clamp = v => Math.max(0, Math.min(1, v));

  function createAudio() {
    let context;
    let master;
    let world;
    let train;
    let trainPanner;
    let effects;
    let spot;
    let spotPanner;
    let out;
    let roomLevel;
    let roomTone;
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
    let waterLevel;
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
    let nextPant = 0;
    let nextBell = 0;
    let nextClick = 0;
    let nextWhoosh = 0;
    let inBells = false;
    let lastLane = null;
    let laneChangedAt = -1;
    let previousDistance = null;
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

    // One room for everything. The start is dense and short. A much quieter tail lasts
    // far longer, so a higher send is heard as a longer space, not only a louder one.
    function makeRoom() {
      const length = Math.ceil(context.sampleRate * 1.9);
      const buffer = context.createBuffer(2, length, context.sampleRate);
      let rng = 0x2f6e2b1;
      for (let channel = 0; channel < 2; channel += 1) {
        const data = buffer.getChannelData(channel);
        let soft = 0;
        for (let i = 0; i < length; i += 1) {
          rng ^= rng << 13;
          rng ^= rng >>> 17;
          rng ^= rng << 5;
          const white = (rng >>> 0) / 0x80000000 - 1;
          const t = i / context.sampleRate;
          // Stone keeps the lows longer than the highs.
          soft += (white - soft) * (0.5 * Math.exp(-t * 1.7) + 0.06);
          data[i] = soft * (Math.exp(-t / 0.085) + 0.2 * Math.exp(-t / 0.42)) * Math.min(1, t / 0.004);
        }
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
      out = effects;
      spot = makeGain(1);
      if (context.createStereoPanner) {
        // A centred panner gives each side 3 dB less than the plain bus. Make that up,
        // so steps and pickups are as loud in the middle lane as they were before.
        spot.gain.value = Math.SQRT2;
        spotPanner = context.createStereoPanner();
        spot.connect(spotPanner).connect(effects);
      } else {
        spot.connect(effects);
      }
      music = makeGain(musicLevel);
      music.connect(master);
      instruments = makeGain(1);
      instruments.connect(music);
      // The room hears both channels after their volume controls, so it obeys them.
      const room = context.createConvolver();
      room.buffer = makeRoom();
      roomTone = makeFilter("lowpass", 5200, 0.5);
      roomLevel = makeGain(0.15);
      const musicSend = makeGain(0.5);
      environment.connect(room);
      music.connect(musicSend).connect(room);
      room.connect(roomTone).connect(roomLevel).connect(master);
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
      // Falling water, heard only on a trail that has a waterfall.
      const waterFilter = makeFilter("bandpass", 1650, 0.42);
      waterLevel = makeGain(0);
      bed.connect(waterFilter).connect(waterLevel).connect(world);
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
      frequency, endFrequency = frequency, duration, level, type = "bandpass", attack = 0.010, q = 0.8, pan = 0,
    }) {
      const source = context.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = makeFilter(type, frequency, q);
      if (endFrequency !== frequency) {
        filter.frequency.setValueAtTime(frequency, when);
        filter.frequency.exponentialRampToValueAtTime(endFrequency, when + duration);
      }
      noisePosition = (noisePosition + 0.1371) % 0.97;
      const nodes = [filter, envelope(level, when, duration, attack)];
      if (pan && context.createStereoPanner) {
        const side = context.createStereoPanner();
        side.pan.value = pan;
        nodes.push(side);
      }
      submitVoice(source, nodes, bus, when, duration, noisePosition);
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

    // The Maria Fumaça far below in the valley: low partials only, and quiet.
    function farWhistle(when, distance) {
      const bend = 1 + 0.006 * Math.sin(distance * 0.019);
      for (const [index, pitch] of [369, 440].entries()) {
        tone(world, when + index * 0.02, {
          pitch: pitch * bend * 1.02, endPitch: pitch * bend * 0.99,
          duration: 1.25 - index * 0.1, level: 0.011 - index * 0.004, attack: 0.36,
        });
      }
    }

    function cicada(when, distance) {
      const pitch = 4350 + 260 * Math.sin(distance * 0.7);
      for (let pulse = 0; pulse < 14; pulse += 1) {
        tone(world, when + pulse * 0.052, {
          pitch, endPitch: pitch * 0.985, duration: 0.04, attack: 0.008,
          level: 0.0034 * Math.sin(Math.PI * (pulse + 0.5) / 14),
        });
      }
    }

    function dragonflyBuzz(when, distance) {
      const frequency = 235 + 30 * Math.sin(distance * 0.31);
      breath(world, when, { frequency, endFrequency: frequency * 1.3, duration: 0.44, level: 0.05, q: 6, attack: 0.13 });
    }

    // A bronze bell: hum, prime, minor third, fifth and octave, each fading at its own pace.
    function churchBell(bus, when, pitch, level, length = 1.7) {
      const partials = [[0.5, 0.55, 1], [1, 1, 0.82], [1.19, 0.62, 0.6], [1.5, 0.4, 0.46], [2, 0.5, 0.36], [2.74, 0.22, 0.2]];
      for (const [ratio, strength, hold] of partials) {
        tone(bus, when, { pitch: pitch * ratio, duration: length * hold, level: level * strength, attack: 0.004 });
      }
      breath(bus, when, { frequency: pitch * 4.2, endFrequency: pitch * 2, duration: 0.05, level: level * 0.9, attack: 0.002 });
    }

    // The guará at her heels after a stumble: a quick breath in and out.
    function pant(when) {
      breath(effects, when, { frequency: 1500, endFrequency: 900, duration: 0.11, level: 0.085, q: 1.4, attack: 0.03 });
      breath(effects, when + 0.15, { frequency: 800, endFrequency: 1250, duration: 0.1, level: 0.06, q: 1.4, attack: 0.03 });
    }

    // Air pushed aside by something solid that just missed her, on the side it passed.
    function whoosh(when, side) {
      breath(effects, when, {
        frequency: 2600, endFrequency: 700, duration: 0.2, level: 0.16, q: 0.7, attack: 0.05,
        pan: side > 0 ? 0.6 : -0.6,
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
      breath(spot, when, {
        frequency: (timber ? 475 : roof ? 1160 : 835) * side, endFrequency: 390,
        duration: landing ? 0.123 : 0.075, level: 0.21 * volume, attack: 0.004,
      });
      tone(spot, when, { pitch: (giant ? 148 : timber ? 249 : roof ? 356 : 167) * side,
        endPitch: giant ? 69 : timber ? 154 : roof ? 329 : 91, duration: giant ? 0.21 : roof ? 0.143 : 0.091,
        type: giant ? "triangle" : "sine", level: (giant ? 0.127 : landing ? 0.09 : 0.048) * side, attack: 0.003 });
      if (!timber) breath(spot, when + 0.026, {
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

    // rush, bell and thud play on the bus chosen for the cue: centred, or at the runner's lane.
    function rush(when, frequency, endFrequency, duration, level) {
      breath(out, when, { frequency, endFrequency, duration, level, q: 0.56, attack: duration * 0.23 });
    }

    function bell(when, pitch, level, duration) {
      tone(out, when, { pitch: pitch * 1.015, endPitch: pitch, duration, level, attack: 0.003 });
      tone(out, when + 0.003, { pitch: pitch * 2.017, duration: duration * 0.43, level: level * 0.39, attack: 0.002 });
    }

    function thud(when, heavy) {
      tone(out, when, { pitch: heavy ? 212 : 263, endPitch: heavy ? 59 : 96,
        duration: heavy ? 0.28 : 0.16, level: heavy ? 0.17 : 0.115, type: "triangle", attack: 0.005 });
      breath(out, when, { frequency: 1350, endFrequency: 230, duration: 0.20, level: 0.44, attack: 0.003 });
    }

    const cues = {
      sword(when) {
        rush(when, 730, 4100, 0.23, 0.38);
        // Inharmonic partials ring together like the blade leaving its scabbard.
        [880, 1359, 2159, 3296].forEach((pitch, i) => tone(out, when + 0.051, {
          pitch: pitch * 0.982, endPitch: pitch * 1.08, duration: 0.63 - 0.08 * i,
          level: 0.113 - 0.023 * i, attack: 0.006,
        }));
      },
      slash(when) {
        rush(when, 3540, 440, 0.18, 0.45);
        thud(when + 0.06, false);
        tone(out, when + 0.045, { pitch: 1580, endPitch: 1220, duration: 0.23, level: 0.078, attack: 0.003 });
      },
      magnet(when) {
        // One sweep regardless of the number of pickups in the three lanes.
        rush(when, 246, 2900, 0.45, 0.30);
        tone(out, when, { pitch: 112, endPitch: 880, type: "triangle", duration: 0.40, level: 0.079, attack: 0.17 });
        [587, 740, 880, 1175, 1480, 1760].forEach((pitch, i) => {
          tone(out, when + i * 0.049, { pitch, duration: 0.21, level: 0.075, attack: 0.006 });
        });
      },
      giant(when) {
        thud(when, true);
        [147, 220, 294, 440, 587].forEach((pitch, i) => {
          tone(out, when + i * 0.085, { pitch: pitch * 0.91, endPitch: pitch * 1.15,
            type: "triangle", duration: 0.36, level: 0.152, attack: 0.038 });
        });
        rush(when + 0.05, 120, 1250, 0.43, 0.26);
      },
      // A side bump: a dull knock, a scuffed step and a short yelp from the guará closing in.
      stumble(when) {
        thud(when, false);
        breath(out, when + 0.03, { frequency: 900, endFrequency: 260, duration: 0.21, level: 0.2, attack: 0.004 });
        tone(out, when + 0.16, { pitch: 620, endPitch: 880, duration: 0.11, level: 0.05, type: "triangle", attack: 0.012 });
        tone(out, when + 0.27, { pitch: 700, endPitch: 520, duration: 0.14, level: 0.045, type: "triangle", attack: 0.012 });
      },
      stomp(when) {
        thud(when, true);
        breath(out, when + 0.061, { frequency: 2010, endFrequency: 400, duration: 0.18, level: 0.21 });
      },
      shrink(when) {
        [880, 660, 440].forEach((pitch, i) => pluck(out, when + i * 0.107, pitch, 0.104, 0.25));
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
        tone(out, when, { pitch: 292, endPitch: 845, duration: 0.217, level: 0.086, attack: 0.032 });
      },
      duck(when) {
        rush(when, 2110, 446, 0.315, 0.28);
        tone(out, when, { pitch: 372, endPitch: 108, duration: 0.19, level: 0.060, attack: 0.035 });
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
        breath(out, when, { frequency: 1470, endFrequency: 2730, duration: 0.089, level: 0.15 });
        pluck(out, when, 740, 0.118, 0.19);
        pluck(out, when + 0.058, 1109, 0.098, 0.20);
      },
      card(when) {
        SCORE_MOTIF.forEach((pitch, i) => pluck(out, when + i * 0.069, pitch, 0.12, 0.33));
        bell(when + 0.285, 1175, 0.075, 0.34);
        // The card is stamped and the church answers with two strokes.
        churchBell(out, when + 0.36, 587.33, 0.05, 1.1);
        churchBell(out, when + 0.62, 880, 0.036, 0.9);
      },
      // A button on a menu.
      click(when) {
        tone(out, when, { pitch: 1750, endPitch: 1180, duration: 0.045, level: 0.075, type: "triangle", attack: 0.002 });
        breath(out, when, { frequency: 3200, duration: 0.02, level: 0.07, attack: 0.001 });
      },
      hit(when) {
        thud(when, true);
        rush(when + 0.035, 802, 120, 0.20, 0.19);
        tone(out, when + 0.033, { pitch: 370, endPitch: 147, duration: 0.32, level: 0.099, type: "triangle" });
        // The guará's yip as it catches up: up, then down, over in a third of a second.
        tone(out, when + 0.09, { pitch: 700, endPitch: 1150, duration: 0.09, level: 0.06, type: "triangle", attack: 0.01 });
        tone(out, when + 0.18, { pitch: 1150, endPitch: 640, duration: 0.2, level: 0.07, type: "triangle", attack: 0.008 });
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
        // The band closes the run with a short tag before the sound goes to sleep.
        const tag = musicLevel > 0 ? 0.34 + score.finish(when + 0.34) : 0;
        if (tag) fade(instruments.gain, 1, when, 0.012);
        sleepAfter(Math.max(0.39, tag + 0.12));
      }
      if (effectsLevel <= 0) return;
      if (highlights[name]) highlight(when, highlights[name], name === "stomp" ? 0.77 : 0.51);
      out = PLACED.has(name) ? spot : effects;
      cues[name](when);
      out = effects;
    }

    // A menu button outside a run: wake the output just long enough for the tick.
    function click() {
      if (muted || effectsLevel <= 0) return;
      activate();
      if (!context) return;
      const when = context.currentTime + 0.015;
      if (when < nextClick) return;
      nextClick = when + 0.06;
      if (!playing) {
        clearSleep();
        fade(world.gain, 0, context.currentTime, 0.005);
        fade(master.gain, MASTER_LEVEL, context.currentTime, 0.008);
        sleepAfter(0.2);
      }
      cues.click(when);
    }

    function update(run, dt, reducedMotion = false) {
      if (!audible() || run.ended) return;
      const when = context.currentTime + 0.012;
      const distance = run.distance;
      const pace = clamp((run.speed - 13) / 14);
      const { night } = globalThis.TrilhasDaylight.phase(distance);
      const district = globalThis.TrilhasSim.districtAt(Math.max(0, distance), run.route);
      const traits = globalThis.TrilhasRoutes.byId(run.route).sound;
      if (rebaseDistance) {
        nextSteam = distance + 0.7;
        nextRail = distance + 3.4;
        previousGap = previousDistance = lastLane = null;
        inBells = traits.bells === district;
        nextBell = when + 9;
        nextWildlife = when + 2.5;
        nextMix = nextGold = nextLane = chain = 0;
        score.reset(false);
        fade(instruments.gain, 1, when, 0.02);
        rebaseDistance = false;
      }
      if (musicLevel > 0) {
        const powered = run.giantTime > 0 || run.swordCharges > 0 || run.shieldCharges > 0;
        score.update(when, pace, district, night, powered, traits.calm);
      }
      if (effectsLevel <= 0) return;

      // This is the same front-to-runner distance as the drawing. The tender and
      // the coach keep sounding briefly after the engine has passed the camera.
      // A trail without rails has no train beside it: no wheels, steam or near whistle.
      const gap = traits.train ? globalThis.TrilhasTrain.position(distance, reducedMotion).separation : Infinity;
      const proximity = traits.train ? clamp((51 - gap) / 46) * clamp((gap + 23) / 18) : 0;
      const crest = !traits.train && district === 2;
      if (when >= nextMix) {
        fade(train.gain, proximity * proximity, when, 0.065);
        fade(wheelFilter.frequency, 310 + 270 * pace, when, 0.12);
        fade(wheelLevel.gain, 0.088 + 0.052 * pace, when, 0.11);
        const open = traits.train ? 1 : crest ? 1.9 : 1.25;
        fade(windLevel.gain, (0.029 + 0.021 * pace) * open * (run.wagonMode === "inside" ? 0.22 : 1), when, 0.16);
        fade(waterLevel.gain, traits.water && district === 0 ? 0.03 : 0, when, 0.9);
        // The room: short in the street, long in the gallery, dull inside a wagon or a
        // passage, nearly none on the open crest.
        const inside = run.wagonMode === "inside";
        const echo = traits.echo === district;
        fade(roomLevel.gain, inside ? 0.09 : echo ? 0.4 : crest ? 0.07 : 0.15, when, 0.25);
        fade(roomTone.frequency, inside ? 1100 : echo ? 3400 : 5200, when, 0.25);
        if (spotPanner) fade(spotPanner.pan, Math.max(-1, Math.min(1, run.playerX)) * LANE_PAN, when, 0.05);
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
      // The pass that leaves nuggets in the right lane always whistles, even inside the usual rest.
      const gift = previousGap !== null && previousGap > 16 && gap <= 16
        && run.entities.some((item) => item.bonus && item.z > distance && item.z < distance + 34);
      if (previousGap !== null && previousGap > 16 && gap <= 16 && (gift || when >= nextWhistle)) {
        whistle(when, distance);
        nextWhistle = when + 10;
      }
      if (crest && when >= nextWhistle) {
        farWhistle(when, distance);
        nextWhistle = when + 27;
      }
      previousGap = gap;
      // Church bells mark the old town: three strokes on arriving, then a distant one now and then.
      const bells = traits.bells === district;
      if (bells && !inBells) {
        [587.33, 440, 587.33].forEach((pitch, i) => churchBell(world, when + 0.3 + i * 0.62, pitch, 0.03 - i * 0.004));
        nextBell = when + 14;
      } else if (bells && when >= nextBell && !run.wagonMode) {
        churchBell(world, when, 440, 0.017, 1.5);
        nextBell = when + 15 + 3 * Math.sin(distance * 0.05);
      }
      inBells = bells;
      if (run.stumbleTime > 0 && when >= nextPant) {
        pant(when);
        nextPant = when + 0.36;
      }
      if (run.lane !== lastLane) {
        if (lastLane !== null) laneChangedAt = when;
        lastLane = run.lane;
      }
      // A near miss: she changed lanes a moment ago and something solid passes beside her.
      if (previousDistance !== null && when - laneChangedAt < 0.5 && when >= nextWhoosh) {
        for (const item of run.entities) {
          if (item.z > distance) break;
          if (item.z <= previousDistance || !SOLID.has(item.kind)) continue;
          const side = item.lane - run.playerX;
          if (Math.abs(side) > 0.4 && Math.abs(side) < 1.35) {
            whoosh(when, side);
            nextWhoosh = when + 0.4;
            break;
          }
        }
      }
      previousDistance = distance;
      if (when >= nextWildlife && proximity < 0.36 && !run.wagonMode) {
        const turn = Math.floor(distance / 7) % 2;
        if (traits.train || night > 0.6 || district === 3 || turn) wildlife(when, night, distance);
        else if (district === 2) dragonflyBuzz(when, distance);
        else cicada(when, distance);
        nextWildlife = when + (night > 0.6 ? 3.5 : 7.7) + Math.sin(distance * 0.02);
      }
      if (run.footContact && distance !== lastContactDistance) {
        footstep(when, run);
        lastContactDistance = distance;
      }
    }

    function start() {
      playing = true;
      nextMix = nextSteam = nextRail = nextGold = nextLane = chain = nextWhistle = nextPant = nextWhoosh = 0;
      previousGap = lastContactDistance = previousDistance = lastLane = null;
      inBells = false;
      nextBell = 0;
      laneChangedAt = -1;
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

    return { activate, setMuted, setLevels, start, pause, resume, update, play, click };
  }

  globalThis.TrilhasAudio = Object.freeze({ createAudio });
})();
