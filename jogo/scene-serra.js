(() => {
  "use strict";

  // Serra de São José, between Santa Cruz de Minas and Tiradentes: waterfall and forest,
  // the old stone causeway, the open crest and the arrival in town. Everything here is
  // drawn in code until the painted panoramas exist. The composition is fictional.
  const ROUTE = "serra";
  const TAU = Math.PI * 2;
  const NEAR = -4.38;
  const TRAIL = 1.5;
  const BLEND = 18;
  const TRAIL_LOOK = [
    { base: "#8a6a4b", edge: "#5d4633", tile: 3, span: 5.2, grain: 0.34 },
    { base: "#8f897f", edge: "#57514b", tile: 0, span: 6.4, grain: 0.7 },
    { base: "#c6b9ab", edge: "#8d8178", tile: 3, span: 7.1, grain: 0.3 },
    { base: "#a38360", edge: "#6b513a", tile: 0, span: 6.4, grain: 0.24 },
  ];

  function noise(number) {
    const seed = Math.sin(number * 127.1 + 37.4) * 43758.5453;
    return seed - Math.floor(seed);
  }

  function smooth(value) {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  }

  // Small plants and rocks are painted once and stamped along the margins.
  function makeSprite(painter) {
    const canvas = globalThis.document?.createElement("canvas");
    const c = canvas?.getContext?.("2d");
    if (!c) return null;
    canvas.width = canvas.height = 192;
    c.scale(1.92, 1.92);
    c.lineCap = c.lineJoin = "round";
    const pen = {
      oval(x, y, rx, ry, color, angle = 0) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, Math.abs(rx), Math.abs(ry), angle, 0, TAU);
        c.fill();
      },
      shape(points, color) {
        c.fillStyle = color;
        c.beginPath();
        points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.fill();
      },
      stroke(points, color, size) {
        c.strokeStyle = color;
        c.lineWidth = size;
        c.beginPath();
        points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
      },
    };
    painter(pen);
    return canvas;
  }

  const along = (a, b, c, t) => [
    (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0],
    (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1],
  ];

  function fern(pen) {
    pen.oval(50, 96, 26, 3.4, "#1f33264d");
    for (let frond = 0; frond < 9; frond += 1) {
      const angle = -1.3 + frond * 0.325 + (noise(frond * 5.1) - 0.5) * 0.16;
      const reach = 36 + noise(frond * 2.3 + 1) * 16;
      const base = [50, 95];
      const tip = [50 + Math.sin(angle) * reach, 95 - Math.cos(angle) * reach * 0.82 + Math.abs(angle) * 9];
      const bend = [50 + Math.sin(angle) * reach * 0.4, 95 - Math.cos(angle) * reach * 1.05 - 9];
      const tone = ["#2c6a3c", "#3d8446", "#5f9f50"][frond % 3];
      for (let step = 3; step <= 19; step += 1) {
        const t = step / 20;
        const [x, y] = along(base, bend, tip, t);
        const [nx, ny] = along(base, bend, tip, t + 0.03);
        const heading = Math.atan2(ny - y, nx - x);
        const size = (1 - t) * 5.6 + 1.3;
        for (const turn of [-1, 1]) {
          pen.oval(x + Math.cos(heading + turn * 1.25) * size * 0.8, y + Math.sin(heading + turn * 1.25) * size * 0.8,
            size, 1.25, tone, heading + turn * 1.05);
        }
      }
      const spine = [];
      for (let step = 0; step <= 10; step += 1) spine.push(along(base, bend, tip, step / 10));
      pen.stroke(spine, "#8fbf6a", 0.7);
    }
  }

  function canelaDeEma(pen) {
    pen.oval(50, 96, 22, 3.2, "#2a221d4d");
    const limbs = [
      [[50, 96], [48, 80], [47, 64]],
      [[47, 64], [38, 54], [29, 43]],
      [[47, 64], [55, 52], [64, 38]],
      [[55, 52], [50, 42], [48, 31]],
    ];
    for (const [index, limb] of limbs.entries()) {
      pen.stroke(limb, "#3a2e27", index ? 6.2 : 8.4);
      pen.stroke(limb, "#6b5646", index ? 4.4 : 6.4);
      pen.stroke(limb.map(([x, y]) => [x - 1.2, y]), "#9a826b", index ? 1.6 : 2.4);
      for (let ring = 1; ring < 5; ring += 1) {
        const [x, y] = along(...limb, ring / 5);
        pen.stroke([[x - 2.6, y + 0.6], [x + 2.6, y - 0.6]], "#1f18148c", 0.7);
      }
    }
    for (const [index, [x, y]] of [[29, 43], [64, 38], [48, 31]].entries()) {
      for (let blade = 0; blade < 19; blade += 1) {
        const angle = -2.05 + blade * 0.228;
        const reach = 19 + noise(blade * 3.3 + index * 7) * 11;
        const tip = [x + Math.sin(angle) * reach, y - Math.cos(angle) * reach * 0.9 + Math.abs(angle) * 4];
        const tone = ["#6f8a55", "#9db36c", "#c9d58e"][(blade + index) % 3];
        pen.shape([[x - 1.7, y + 0.6], [tip[0], tip[1]], [x + 1.7, y + 0.6]], tone);
      }
      pen.oval(x, y, 3.4, 2.6, "#566b44");
    }
    for (let petal = 0; petal < 6; petal += 1) {
      const angle = petal * TAU / 6;
      pen.oval(64 + Math.cos(angle) * 3.3, 27 + Math.sin(angle) * 3.3, 2.9, 1.6, "#8f6fd0", angle);
    }
    pen.oval(64, 27, 1.7, 1.7, "#f6d25c");
  }

  function sempreViva(pen) {
    pen.oval(50, 96, 20, 2.8, "#2a221d40");
    for (let blade = 0; blade < 11; blade += 1) {
      const lean = (blade - 5) * 3.1;
      pen.shape([[49 + lean * 0.2, 96], [50 + lean, 78 - noise(blade) * 8], [51 + lean * 0.2, 96]],
        blade % 2 ? "#7d8f50" : "#9aa863");
    }
    for (let stem = 0; stem < 10; stem += 1) {
      const lean = (stem - 4.5) * 5.4 + (noise(stem * 4.1) - 0.5) * 5;
      const tall = 36 + noise(stem * 7.7 + 2) * 30;
      const top = [50 + lean, 96 - tall];
      pen.stroke([[50 + lean * 0.18, 95], [50 + lean * 0.7, 96 - tall * 0.55], top], "#b7a970", 0.75);
      pen.oval(top[0], top[1], 3.1, 2.8, "#e6d7a8");
      pen.oval(top[0] - 0.5, top[1] - 0.6, 2.3, 2.0, "#fffaec");
    }
  }

  function bromelia(pen) {
    pen.oval(50, 96, 24, 3, "#1f33264d");
    for (let leaf = 0; leaf < 12; leaf += 1) {
      const angle = -1.45 + leaf * 0.264;
      const reach = 30 + noise(leaf * 3.9) * 10;
      const tip = [50 + Math.sin(angle) * reach, 94 - Math.cos(angle) * reach * 0.6 + Math.abs(angle) * 11];
      const bend = [50 + Math.sin(angle) * reach * 0.5, 94 - Math.cos(angle) * reach * 0.95 - 4];
      const edge = [];
      for (let step = 0; step <= 8; step += 1) edge.push(along([50, 94], bend, tip, step / 8));
      const back = edge.slice().reverse().map(([x, y], index) => [x + Math.cos(angle) * (0.4 + index * 0.6), y + 1.2 + index * 0.35]);
      pen.shape([...edge, ...back], leaf % 2 ? "#3c7c49" : "#57985a");
    }
    for (let leaf = 0; leaf < 7; leaf += 1) {
      const angle = -0.9 + leaf * 0.3;
      pen.shape([[48.2, 93], [50 + Math.sin(angle) * 15, 93 - Math.cos(angle) * 17], [51.8, 93]],
        leaf % 2 ? "#d8473f" : "#f07a5a");
    }
    pen.oval(50, 91, 3.4, 2.6, "#f6c15c");
  }

  function boulder(tones, variant) {
    return (pen) => {
      const [body, light, dark, moss] = tones;
      const outlines = [
        [[14, 96], [10, 76], [22, 55], [41, 44], [64, 47], [82, 62], [90, 82], [86, 96]],
        [[18, 96], [16, 70], [30, 50], [52, 40], [70, 50], [84, 74], [83, 96]],
        [[8, 96], [12, 80], [30, 64], [56, 60], [78, 66], [92, 84], [90, 96]],
      ][variant];
      pen.oval(50, 96, 42, 4, "#2a221d59");
      pen.shape(outlines.map(([x, y]) => [x + (x < 50 ? -1.4 : 1.4), y - (y < 95 ? 1.4 : 0)]), "#352f2c");
      pen.shape(outlines, body);
      const peak = outlines.reduce((best, point) => (point[1] < best[1] ? point : best));
      pen.shape([outlines[1], outlines[2], peak, [peak[0] + 9, peak[1] + 14], [outlines[1][0] + 12, outlines[1][1] + 4]], light);
      const last = outlines.length - 1;
      pen.shape([outlines[last], outlines[last - 1], outlines[last - 2], [peak[0] + 12, peak[1] + 16], [outlines[last][0] - 16, 96]], dark);
      pen.stroke([[peak[0] - 6, peak[1] + 12], [peak[0] - 2, peak[1] + 26], [peak[0] - 10, peak[1] + 38]], "#3a333080", 0.9);
      pen.stroke([[peak[0] + 14, peak[1] + 22], [peak[0] + 10, peak[1] + 36]], "#3a333066", 0.8);
      pen.oval(outlines[1][0] + 10, 90, 8, 3.4, moss);
      pen.oval(peak[0] + 3, peak[1] + 5, 6, 2.2, moss);
    };
  }

  function create(kit) {
    const { ctx, view, project, polygon, line, ellipse, strip, panel, sidePanel, trackFace,
      texturedGround, daylight, skyLife, deckPiece, laneLimits, climbingArrow } = kit;
    const sim = globalThis.TrilhasSim;
    const cuts = sim.ROUTES[ROUTE].cuts;
    const loop = cuts[cuts.length - 1];
    let width = 1;
    let height = 1;
    let horizon = 0;
    let meter = 0;
    let cameraTravel = 0;
    let openingPan = 0;
    let night = 0;
    let cameraSide = 0;
    let sky;
    let grounds = [];
    let trailLight;
    let cliffTone;
    const tree = globalThis.TrilhasVegetation.create(ctx);
    const sprites = {};
    const painters = {
      fern, canelaDeEma, sempreViva, bromelia,
      wet0: boulder(["#6c6f6b", "#9da097", "#45494a", "#5f8a4a"], 0),
      wet1: boulder(["#676a68", "#959990", "#424647", "#6a9552"], 2),
      quartz0: boulder(["#c2b6aa", "#ece1d3", "#8a7f78", "#b3ad63"], 1),
      quartz1: boulder(["#b9ada2", "#e4d8ca", "#847a73", "#a9a55e"], 2),
    };

    function sprite(name) {
      if (!(name in sprites)) sprites[name] = makeSprite(painters[name]);
      return sprites[name];
    }

    function sync() {
      ({ width, height, horizon, meter, cameraTravel, openingPan, night, cameraSide } = view);
    }

    function gradient(from, to, stops) {
      const made = ctx.createLinearGradient(0, from, 0, to);
      for (const [at, color] of stops) made.addColorStop(at, color);
      return made;
    }

    function resize() {
      sync();
      sky = gradient(0, horizon * 1.15, [[0, "#3d7d9b"], [0.55, "#a8d2d6"], [1, "#f1e6c2"]]);
      grounds = [
        gradient(horizon * 0.96, height, [[0, "#3f6f4c"], [0.2, "#3a6846"], [0.6, "#335b40"], [1, "#223e35"]]),
        gradient(horizon * 0.96, height, [[0, "#4a7850"], [0.2, "#47734a"], [0.6, "#3d6443"], [1, "#284338"]]),
        gradient(horizon * 0.96, height, [[0, "#cfca92"], [0.2, "#b3b06d"], [0.6, "#939659"], [1, "#5f6a48"]]),
        gradient(horizon * 0.96, height, [[0, "#a9c475"], [0.2, "#82a85b"], [0.6, "#63904f"], [1, "#3d6444"]]),
      ];
      trailLight = ctx.createLinearGradient(0, horizon, width * 0.18, height);
      trailLight.addColorStop(0, "#f3e3c6c9");
      trailLight.addColorStop(0.22, "#e0c79c1c");
      trailLight.addColorStop(0.65, "#2b3f4a1c");
      trailLight.addColorStop(1, "#22323e38");
      cliffTone = gradient(horizon * 0.15, horizon, [[0, "#e6d6c2"], [0.6, "#c2b2a3"], [1, "#a39386"]]);
    }

    // Share of each district in the picture. Neighbours cross-fade around every cut.
    function weights(distance) {
      const mix = [0, 0, 0, 0];
      const at = distance % loop;
      // The first metres are all Bom Despacho: the lap has not come round yet.
      if (distance < BLEND) {
        mix[0] = 1;
        return mix;
      }
      const local = sim.districtAt(at, ROUTE);
      const start = local ? cuts[local - 1] : 0;
      const count = cuts.length;
      if (at - start < BLEND) {
        const share = smooth(0.5 + (at - start) / (2 * BLEND));
        mix[local] = share;
        mix[(local + count - 1) % count] = 1 - share;
      } else if (cuts[local] - at < BLEND) {
        const share = smooth(0.5 + (cuts[local] - at) / (2 * BLEND));
        mix[local] = share;
        mix[(local + 1) % count] = 1 - share;
      } else {
        mix[local] = 1;
      }
      return mix;
    }

    function ridge(base, shift, level, spread, tone, seed) {
      const crest = [];
      for (let index = -2; index <= 26; index += 1) {
        const x = index / 24;
        const shoulder = 0.4 + Math.sin(x * 5.3 + seed) * 0.36 + Math.sin(x * 11.7 + seed * 1.7) * 0.14;
        crest.push([x * width + shift, base - horizon * (level + shoulder * spread + noise(index + seed) * spread * 0.22)]);
      }
      polygon([...crest, [width * 1.1, base + height * 0.08], [-width * 0.1, base + height * 0.08]], tone);
    }

    // The quartzite wall of the serra, with forest at its foot and the waterfall of Bom Despacho.
    function cliff(base, shift, mix, seconds, reducedMotion) {
      const present = mix[0] + mix[1] + mix[3];
      const rise = (0.60 * mix[0] + 0.84 * mix[1] + 0.50 * mix[3]) / present;
      const away = mix[3] / present;
      const top = (u) => {
        const stays = 1 - away * smooth((u - 0.1) / 0.5);
        const notch = noise(Math.round(u * 24) * 3.7 + 5) * 0.09 + Math.sin(u * 9 + 1.3) * 0.035;
        return base - horizon * (0.1 + (rise - 0.1) * stays * (0.88 + notch));
      };
      const foot = (u) => {
        const stays = 1 - away * smooth((u - 0.1) / 0.5);
        return base - horizon * (0.1 + (rise - 0.1) * stays * (0.4 + Math.sin(u * 13 + 2) * 0.03));
      };
      const crest = [];
      const talus = [];
      for (let index = -2; index <= 26; index += 1) {
        const u = index / 24;
        crest.push([u * width + shift, top(u)]);
        talus.push([u * width + shift, foot(u)]);
      }
      ctx.save();
      ctx.globalAlpha *= Math.min(1, present);
      polygon([...crest, ...talus.slice().reverse()], cliffTone);
      for (let streak = 0; streak < 22; streak += 1) {
        const u = noise(streak * 7.3 + 2) * 1.04 - 0.02;
        const x = u * width + shift;
        const from = top(u) + horizon * 0.012;
        const to = from + (foot(u) - from) * (0.35 + noise(streak * 3.1) * 0.6);
        line([[x, from], [x + (noise(streak) - 0.5) * width * 0.012, to]],
          streak % 3 ? "#7b6c6657" : "#f5eada6e", Math.max(0.8, width * (0.003 + noise(streak * 9) * 0.006)));
      }
      for (const share of [0.34, 0.68]) {
        line(crest.map(([x, y], index) => [x, y + (talus[index][1] - y) * share]), "#8f807850", 1);
      }
      if (mix[0] > 0.01) {
        const u = 0.27;
        const x = u * width + shift;
        const from = top(u) + 1;
        const to = foot(u) + horizon * 0.07;
        const half = width * 0.007;
        ctx.save();
        ctx.globalAlpha *= mix[0];
        polygon([[x - half, from], [x + half, from], [x + half * 2.4, to], [x - half * 2.4, to]], "#f4fbff");
        polygon([[x - half * 0.4, from], [x + half * 0.2, from], [x + half * 0.6, to], [x - half * 1.3, to]], "#c9e7f1");
        for (let drop = 0; drop < 6; drop += 1) {
          const fall = reducedMotion ? drop / 6 : (seconds * 0.55 + drop / 6) % 1;
          const y = from + (to - from) * fall * fall;
          const spread = half * (1 + fall * 1.2);
          line([[x - spread * 0.7, y], [x + spread * 0.7, y + 1]], "#ffffffd9", Math.max(1, half * 0.55));
        }
        ellipse(x, to, half * 5.5, half * 2.2, "#ffffff8c");
        ellipse(x - half * 2, to + half, half * 3.6, half * 1.5, "#eaf8fb7a");
        ctx.restore();
      }
      // Rows of crowns step down from the foot of the wall to the horizon.
      const tones = ["#6c987a", "#578867", "#447655", "#366647"];
      const lights = ["#8db592", "#76a37b", "#5f9168", "#4d8058"];
      for (let row = 0; row < 4; row += 1) {
        const share = row / 4;
        const count = 26 + row * 8;
        const crowns = [];
        for (let index = -1; index <= count + 1; index += 1) {
          const u = index / count;
          const level = foot(u) + (base + horizon * 0.03 - foot(u)) * share;
          const bump = horizon * (0.016 + row * 0.006) * (0.4 + noise(index * 3.1 + row * 17) * 1.1);
          crowns.push([u * width + shift * (0.6 + share * 0.4), level - bump]);
        }
        polygon([...crowns, [width * 1.1, base + height * 0.06], [-width * 0.1, base + height * 0.06]], tones[row]);
        for (let index = row % 2; index < crowns.length; index += 2) {
          const [x, y] = crowns[index];
          ellipse(x - width * 0.004, y + horizon * 0.01, width * (0.02 + row * 0.004), horizon * (0.012 + row * 0.003), lights[row]);
        }
      }
      ctx.restore();
    }

    // The valley of the Rio das Mortes seen from the crest, with the Maria Fumaça far below.
    function valley(base, shift, share, distance, reducedMotion) {
      ctx.save();
      ctx.globalAlpha *= share;
      const top = base - horizon * 0.15;
      const plain = ctx.createLinearGradient(0, top, 0, base);
      plain.addColorStop(0, "#b9cbb000");
      plain.addColorStop(0.35, "#b4c692");
      plain.addColorStop(1, "#9bb072");
      ctx.fillStyle = plain;
      ctx.fillRect(0, top, width, base - top + 2);
      const river = [];
      for (let index = 0; index <= 18; index += 1) {
        const u = 0.36 + index / 18 * 0.7;
        river.push([u * width + shift * 0.5, base - horizon * (0.045 + Math.sin(u * 14) * 0.022)]);
      }
      line(river, "#d6eef2", Math.max(1.4, width * 0.006));
      const unit = width / 375;
      const travel = reducedMotion ? 0.62 : (((distance * 0.0031 + 0.2) % 1) + 1) % 1;
      const x = (0.48 + travel * 0.5) * width + shift * 0.5;
      const y = base - horizon * 0.088;
      line([[width * 0.42 + shift * 0.5, y + 2.2 * unit], [width * 1.05, y + 2.2 * unit]], "#5f5a4e99", Math.max(0.6, unit * 0.7));
      for (let car = 0; car < 4; car += 1) {
        ctx.fillStyle = car ? ["#2f6f73", "#a94c36", "#2f6f73"][car - 1] : "#2b2a28";
        ctx.fillRect(x - car * 7.4 * unit, y - 1.3 * unit, 6.4 * unit, 3.3 * unit);
      }
      ctx.fillStyle = "#2b2a28";
      ctx.fillRect(x + 4.4 * unit, y - 3 * unit, 1.3 * unit, 2 * unit);
      for (let puff = 0; puff < 3; puff += 1) {
        ellipse(x + (3 - puff * 5.2) * unit, y - (4.6 + puff * 2.3) * unit, (2 + puff * 1.2) * unit, (1.5 + puff * 0.8) * unit, "#ffffffb3");
      }
      ctx.restore();
    }

    // Tiradentes ahead: the two towers of the Matriz de Santo Antônio above the houses.
    function town(base, shift, share) {
      ctx.save();
      ctx.globalAlpha *= share;
      const unit = horizon * 0.0046;
      const x0 = width * 0.6 + shift * 0.6;
      const floor = base - horizon * 0.012;
      for (let house = 0; house < 13; house += 1) {
        const offset = (house - 6) * 15.5 + (noise(house * 3.3) - 0.5) * 5;
        if (Math.abs(offset) < 21) continue;
        const wide = 11 + noise(house * 5.1) * 7;
        const tall = 6.5 + noise(house * 2.7) * 4.5;
        const x = x0 + offset * unit;
        const y = floor + noise(house * 8.8) * unit * 3;
        ctx.fillStyle = house % 4 ? "#f4ecdc" : "#ecd9a6";
        ctx.fillRect(x - wide * unit * 0.5, y - tall * unit, wide * unit, tall * unit);
        polygon([[x - wide * unit * 0.58, y - tall * unit], [x - wide * unit * 0.3, y - (tall + 3.4) * unit],
          [x + wide * unit * 0.3, y - (tall + 3.4) * unit], [x + wide * unit * 0.58, y - tall * unit]], "#b3603f");
        ctx.fillStyle = "#5c4a3fb0";
        ctx.fillRect(x - wide * unit * 0.22, y - tall * unit * 0.66, unit * 1.6, unit * 2.4);
        ctx.fillRect(x + wide * unit * 0.1, y - tall * unit * 0.66, unit * 1.6, unit * 2.4);
      }
      const y = floor;
      ctx.fillStyle = "#f7f0e2";
      ctx.fillRect(x0 - 12 * unit, y - 23 * unit, 24 * unit, 23 * unit);
      polygon([[x0 - 12.6 * unit, y - 23 * unit], [x0, y - 32 * unit], [x0 + 12.6 * unit, y - 23 * unit]], "#f7f0e2");
      line([[x0 - 12.6 * unit, y - 23 * unit], [x0, y - 32 * unit], [x0 + 12.6 * unit, y - 23 * unit]], "#d6a344", Math.max(0.8, unit * 1.1));
      for (const side of [-1, 1]) {
        const x = x0 + side * 15.5 * unit;
        ctx.fillStyle = "#fbf5e9";
        ctx.fillRect(x - 4.6 * unit, y - 35 * unit, 9.2 * unit, 35 * unit);
        polygon([[x - 5.4 * unit, y - 35 * unit], [x, y - 44.5 * unit], [x + 5.4 * unit, y - 35 * unit]], "#8a4936");
        ctx.fillStyle = "#d6a344";
        ctx.fillRect(x - 4.6 * unit, y - 35 * unit, 1.1 * unit, 35 * unit);
        ctx.fillRect(x + 3.5 * unit, y - 35 * unit, 1.1 * unit, 35 * unit);
        ctx.fillRect(x - 5 * unit, y - 24.6 * unit, 10 * unit, 1.1 * unit);
        ellipse(x, y - 29.5 * unit, 1.7 * unit, 2.5 * unit, "#4b3a33");
        ctx.fillStyle = "#4b3a33";
        ctx.fillRect(x - 1.2 * unit, y - 18 * unit, 2.4 * unit, 4.4 * unit);
      }
      ellipse(x0, y - 16.5 * unit, 2.5 * unit, 2.5 * unit, "#4b3a33");
      ctx.fillStyle = "#5a3b2b";
      ctx.fillRect(x0 - 2.7 * unit, y - 9 * unit, 5.4 * unit, 9 * unit);
      ellipse(x0, y - 9 * unit, 2.7 * unit, 2.4 * unit, "#5a3b2b");
      for (let crown = 0; crown < 9; crown += 1) {
        const offset = (crown - 4) * 22 + (noise(crown * 4.4) - 0.5) * 14;
        ellipse(x0 + offset * unit, floor + unit, (5 + noise(crown) * 4) * unit, (3.6 + noise(crown * 2) * 2.4) * unit,
          crown % 2 ? "#3f6f4a" : "#588a55");
      }
      ctx.restore();
    }

    function backdrop(distance, mix, seconds, reducedMotion) {
      const base = horizon + cameraTravel * 0.27;
      const shift = Math.sin(distance * 0.003) * width * 0.02 - cameraSide * width * 0.035 + openingPan * 0.12;
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, base + height * 0.1);
      daylight.glow(width * 0.8, horizon * 0.34, horizon * 0.75, "#fff3c9", 0.62);
      ridge(base, shift * 0.4, 0.3, 0.13, "#a9c3cd", 11);
      ridge(base, shift * 0.6, 0.19, 0.12, "#87a9a8", 47);
      const wall = 1 - mix[2];
      if (wall > 0.01) cliff(base, shift, mix, seconds, reducedMotion);
      if (mix[2] > 0.01) valley(base, shift, mix[2], distance, reducedMotion);
      ridge(base, shift, 0.015 + 0.05 * wall, 0.055, mix[2] > 0.5 ? "#8f9a62" : "#4d7a4f", 83);
      if (mix[3] > 0.01) town(base, shift, mix[3]);
    }

    function terrain(mix) {
      const base = horizon + cameraTravel * 0.27;
      for (let index = 0; index < grounds.length; index += 1) {
        if (mix[index] < 0.01) continue;
        ctx.save();
        ctx.globalAlpha = index && mix[index] < 1 ? mix[index] : 1;
        ctx.fillStyle = grounds[index];
        ctx.fillRect(0, base - 1, width, height - base + 1);
        ctx.restore();
      }
    }

    // Stretches of one district inside the view, from the camera to the horizon.
    function stretches(distance) {
      const list = [];
      let depth = -4.4;
      while (depth < 138) {
        const at = distance + depth + 0.0001;
        const local = sim.districtAt(at, ROUTE);
        const end = Math.min(138, depth + cuts[local] - at % loop);
        list.push([local, depth, end]);
        depth = end > depth ? end : depth + 1;
      }
      return list;
    }

    function trail(distance) {
      const parts = stretches(distance).reverse();
      for (const [local, near, far] of parts) {
        const look = TRAIL_LOOK[local];
        strip(-TRAIL - 0.2, TRAIL + 0.2, near, far, look.edge);
        strip(-TRAIL - 0.13, TRAIL + 0.13, near, far, local === 1 ? "#a9a297" : look.base);
        strip(-TRAIL, TRAIL, near, far, look.base);
      }
      for (const [local, near, far] of parts) {
        const look = TRAIL_LOOK[local];
        texturedGround(look.tile, -TRAIL, TRAIL, near, Math.min(far, 96), distance, look.span, look.grain);
      }
      strip(-TRAIL, TRAIL, -4.4, 138, trailLight);

      const first = Math.floor((distance - 4.2) / 1.3);
      for (let index = first + 30; index >= first; index -= 1) {
        const depth = index * 1.3 - distance;
        if (depth < -4.3) continue;
        const local = sim.districtAt(index * 1.3, ROUTE);
        const side = (noise(index * 3.1) - 0.5) * 2.7;
        const [x, y, scale] = project(side, depth);
        const unit = meter * scale;
        if (local === 2) {
          const [x2, y2] = project(side + 0.2 + noise(index) * 0.3, depth + 0.5 + noise(index * 2) * 0.6);
          line([[x, y], [(x + x2) * 0.5 + unit * 0.05, (y + y2) * 0.5], [x2, y2]], "#8a7d7480", Math.max(0.6, unit * 0.014));
        } else if (local !== 1) {
          ellipse(x, y, unit * (0.05 + noise(index * 5) * 0.05), unit * 0.026, index % 2 ? "#5f4a39" : "#bda283");
          ellipse(x - unit * 0.012, y - unit * 0.008, unit * 0.03, unit * 0.013, "#e2cdaa8c");
        }
      }
      for (const separator of [-TRAIL, -0.5, 0.5, TRAIL]) {
        const edge = Math.abs(separator) > 1;
        const joint = edge ? 0.034 : 0.016;
        strip(separator - joint, separator + joint, -4.4, 116, edge ? "#463a30" : "#3d312a70");
        strip(separator - joint + 0.008, separator + joint - 0.005, -4.4, 116, edge ? "#d8c9b4" : "#f3e2c463");
      }
    }

    function stamp(name, side, depth, tall, altitude = 0) {
      const image = sprite(name);
      if (!image) return;
      const [x, y, scale] = project(side, depth, altitude);
      const size = meter * scale * tall;
      if (x < -size || x > width + size) return;
      ctx.drawImage(image, x - size * 0.5, y - size * 0.965, size, size);
    }

    function treeAt(side, depth, index, rock = false, grow = 1) {
      if (depth < -4.1 || depth > 168) return;
      const shape = noise(index * 5.75 + 124);
      const [x, y, scale] = project(side, depth);
      const size = meter * scale * (0.49 + shape * 0.77) * grow;
      if (x < -1.35 * size || x > width + 1.35 * size) return;
      if (depth > 71) {
        ellipse(x, y - size * 0.62, size * 0.5, size * 0.56, rock ? "#a79c8f" : "#38603f");
        ellipse(x - size * 0.13, y - size * 0.78, size * 0.3, size * 0.3, rock ? "#cdc2b3" : "#62904f");
        return;
      }
      tree(x, y, size, index, rock);
    }

    function dragonfly(side, depth, index, seconds, reducedMotion) {
      const hover = reducedMotion ? 0 : seconds * 1.7 + index;
      const [x, y, scale] = project(side + Math.sin(hover * 0.9) * 0.22, depth, 1.15 + Math.sin(hover * 1.3) * 0.18);
      const span = meter * scale * 0.2;
      if (span < 1.4) return;
      const beat = reducedMotion ? 0.7 : 0.45 + 0.5 * Math.abs(Math.sin(hover * 9));
      const heading = index % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading * 0.2 + Math.sin(hover) * 0.15);
      for (const wing of [-1, 1]) {
        ellipse(span * 0.12, wing * span * 0.3 * beat, span * 0.13, span * 0.32 * beat, "#e6fbfcbd", wing * 0.25);
        ellipse(-span * 0.08, wing * span * 0.27 * beat, span * 0.11, span * 0.28 * beat, "#d4f2f4a6", -wing * 0.2);
      }
      line([[-span * 0.6, 0], [span * 0.34, 0]], index % 3 ? "#1f7f8f" : "#c2452f", Math.max(1, span * 0.1));
      ellipse(span * 0.4, 0, span * 0.1, span * 0.09, "#143c46");
      ctx.restore();
    }

    function quintal(side, depth, index) {
      const wide = 1.5 + noise(index * 4.1) * 0.8;
      const tall = 1.9 + noise(index * 2.2) * 0.5;
      const inner = side > 0 ? side : side - wide;
      const outer = inner + wide;
      const near = depth;
      const far = depth + 2.6;
      if (near < -3.6) return;
      const face = side > 0 ? inner : outer;
      sidePanel(face, near, far, 0, tall, index % 2 ? "#f1e7d3" : "#ecd9a8");
      panel(inner, outer, near, 0, tall, "#fbf4e6");
      panel(inner, outer, near, 0, 0.3, "#8a735f");
      const ridgeLine = (inner + outer) * 0.5;
      polygon([project(inner - 0.12, near, tall), project(ridgeLine, near, tall + 0.75), project(outer + 0.12, near, tall)], "#f3e9d7");
      polygon([project(face, near - 0.1, tall), project(ridgeLine, near - 0.1, tall + 0.78),
        project(ridgeLine, far, tall + 0.78), project(face, far, tall)], "#b5603f");
      const mid = (inner + outer) * 0.5;
      panel(mid - 0.22, mid + 0.22, near - 0.01, 0, 1.25, index % 2 ? "#2f6f73" : "#7a4a36");
      panel(inner + 0.16, inner + 0.5, near - 0.01, 0.8, 1.35, "#3f4f5c");
    }

    function margins(distance, seconds, reducedMotion) {
      const step = 4.35;
      const start = Math.floor((distance - 6) / step);
      for (let index = start + 34; index >= start; index -= 1) {
        const at = index * step + 1.7;
        const depth = at - distance;
        if (depth < -4.1) continue;
        const local = sim.districtAt(at, ROUTE);
        const n = noise(index * 3.7 + 1.3);
        const m = noise(index * 9.1 + 4.2);
        const side = index % 2 ? 1 : -1;
        if (local === 2) {
          // Open campo rupestre: rock outcrops and a few low trees far from the trail.
          treeAt(side * (6.4 + n * 4.6), depth, index + 131, true, 1.5);
          if (index % 2) treeAt(-side * (9.5 + m * 4), depth + 1.3, index + 207, true, 1.9);
          if (index % 4 === 1) treeAt(-side * (7.5 + m * 3), depth + 2.1, index + 19);
        } else if (local === 3) {
          treeAt(side * (5.2 + n * 3.1), depth + 2.0, index + 131, false, 1.7);
          treeAt(-side * (7.4 + m * 3.4), depth + 0.8, index + 207, false, 1.9);
        } else {
          // Closed forest: three rows a side, taller towards the back.
          treeAt(side * (9.2 + n * 3.4), depth + 2.6, index + 311, false, 3.1);
          treeAt(-side * (8.6 + m * 3.6), depth + 0.4, index + 207, false, 3.0);
          treeAt(side * (5.9 + m * 1.6), depth + 2.0, index + 131, false, 2.7);
          treeAt(-side * (5.6 + n * 1.7), depth + 1.2, index + 19, false, 2.6);
        }
        if (depth > 62) continue;
        if (local === 0) {
          treeAt(side * (3.5 + n * 0.7), depth + 1.6, index + 55, false, 2.2);
          treeAt(-side * (3.7 + m * 0.8), depth + 3.4, index + 77, false, 2.3);
          if (index % 3 === 0) stamp(index % 2 ? "wet0" : "wet1", -side * (2.2 + m * 0.8), depth + 0.6, 0.7 + n * 0.7);
          if (depth < 48) {
            stamp("fern", side * (1.95 + m * 0.5), depth, 0.9 + n * 0.5);
            stamp("fern", -side * (1.9 + n * 0.45), depth + 2.1, 0.8 + m * 0.5);
            stamp("fern", side * (2.6 + n * 0.5), depth + 3.1, 1.0 + m * 0.4);
          }
        } else if (local === 1) {
          treeAt(side * (3.4 + n * 0.8), depth + 1.6, index + 55, false, 2.1);
          treeAt(-side * (3.6 + m * 0.8), depth + 3.2, index + 77, false, 2.2);
          if (depth < 48 && index % 3 === 1) stamp("bromelia", side * 1.8, depth, 0.55 + n * 0.2, 0.8);
          if (depth < 40 && index % 2 === 0) stamp("fern", -side * (2.3 + m * 0.5), depth + 1, 0.8 + n * 0.4);
        } else if (local === 2) {
          const [px, py, pscale] = project(-side * (2.4 + m * 2.6), depth + 1.5);
          ellipse(px, py, meter * pscale * (0.6 + n * 0.7), meter * pscale * (0.14 + n * 0.1), "#d9cebfa6");
          stamp(index % 4 === 1 ? "quartz0" : "quartz1", -side * (2.7 + n * 1.9), depth + 0.9, 0.8 + m * 1.2);
          stamp("canelaDeEma", side * (2.0 + n * 1.2), depth, 1.6 + m * 0.8);
          if (index % 2) stamp("canelaDeEma", -side * (3.6 + m * 1.4), depth + 2.6, 1.5 + n * 0.9);
          if (depth < 46) {
            stamp("sempreViva", -side * (1.85 + m * 0.8), depth + 2.2, 0.7 + n * 0.3);
            stamp("sempreViva", side * (2.9 + n * 0.9), depth + 1.2, 0.6 + m * 0.3);
          }
          if (index % 4 === 2 && depth < 34 && depth > 0.5) dragonfly(side * (1.2 + n * 0.9), depth, index, seconds, reducedMotion);
        } else {
          if (index % 5 === 0) quintal(side * (3.5 + n * 0.8), depth, index);
          else treeAt(side * (2.9 + n * 0.9), depth + 1.6, index + 55, false, 1.5);
          if (depth < 40 && index % 3 === 2) stamp("bromelia", -side * (2.05 + m * 0.3), depth + 1, 0.5 + n * 0.2);
        }
      }
    }

    // Dry-stone walls on the causeway and bamboo fences at the first yards of Tiradentes.
    function edges(distance) {
      const step = 2.5;
      const front = Math.floor((distance - 3.8) / step);
      for (let index = front + 26; index >= front; index -= 1) {
        const near = Math.max(-3.8, index * step - distance);
        const far = (index + 1) * step - distance;
        if (far <= near) continue;
        const local = sim.districtAt((index + 0.5) * step, ROUTE);
        if (local === 1) {
          const tall = 0.8 + noise(index * 6.1) * 0.12;
          for (const side of [-1, 1]) {
            const inner = side * 1.68;
            const outer = side * 1.88;
            strip(Math.min(inner, side * 1.56), Math.max(inner, side * 1.56), near, far, "#2b25213d");
            sidePanel(outer, near, far, 0, tall, "#57514b");
            sidePanel(inner, near, far, 0, tall, index % 2 ? "#807970" : "#8a8279");
            trackFace(Math.min(inner, outer), Math.max(inner, outer), near, far, tall, tall, "#aaa195");
            if (near > 34) continue;
            for (const course of [0.34, 0.67]) {
              sidePanel(inner, near, far, tall * course - 0.012, tall * course + 0.012, "#4a443f99");
            }
            for (let joint = 0; joint < 6; joint += 1) {
              const row = joint % 3;
              const depth = near + (far - near) * (Math.floor(joint / 3) + 0.2 + noise(index * 3 + joint) * 0.6) / 2;
              line([project(inner, depth, tall * row / 3), project(inner, depth, tall * (row + 1) / 3)], "#4a443f99", 0.8);
            }
            sidePanel(inner, near, far, tall - 0.04, tall, "#cfc6b9");
          }
        } else if (local === 3) {
          for (const side of [-1.72, 1.72]) {
            sidePanel(side, near, far, 0.4, 0.47, "#c9b468");
            sidePanel(side, near, far, 0.8, 0.87, "#d8c57a");
            for (let cane = 1; cane <= 4; cane += 1) {
              const depth = far - step * cane / 5;
              if (depth < near) continue;
              const a = project(side, depth, 0.05);
              const b = project(side, depth, 0.98 + noise(index * 5 + cane) * 0.12);
              line([a, b], cane % 2 ? "#a9964f" : "#bca95c", Math.max(0.6, a[2] * meter * 0.035));
            }
            if (index * step - distance < -3.8) continue;
            const a = project(side, near);
            const b = project(side, near, 1.18);
            line([a, b], "#8a7a3d", Math.max(1, a[2] * meter * 0.085));
            line([[a[0] - a[2] * meter * 0.018, a[1]], [b[0] - b[2] * meter * 0.018, b[1]]], "#e2d28c", Math.max(0.5, a[2] * meter * 0.028));
          }
        }
      }
    }

    function tufts(distance) {
      const spacing = 2.14;
      const first = Math.floor((distance - 4.2) / spacing);
      for (let index = first + 20; index >= first; index -= 1) {
        const z = index * spacing - distance + noise(index * 4.67) * 0.92;
        if (z < -4.12 || z > 40) continue;
        const local = sim.districtAt(index * spacing, ROUTE);
        const palette = local === 2 ? ["#a7a45f", "#c2bb74", "#8c9455"] : ["#4f8a4a", "#6aa457", "#3c7242"];
        for (const side of [-1, 1]) {
          const reach = local === 1 || local === 3 ? 2.02 : 1.76;
          const [x, y, factor] = project(side * (reach + noise(index * 11 + side) * 0.36), z);
          const size = meter * factor * (0.26 + noise(index * 5.3 + side) * 0.38);
          for (let leaf = 0; leaf < (z > 20 ? 4 : 7); leaf += 1) {
            const lean = (noise(index * 17 + leaf * 9.7 + side) - 0.45) * size * 1.1;
            const tall = size * (0.26 + noise(index + leaf * 3.1) * 0.56);
            const origin = x + (leaf - 3) * size * 0.07;
            polygon([[origin - size * 0.034, y], [origin + lean * 0.28, y - tall * 0.56], [origin + lean, y - tall],
              [origin + lean * 0.54, y - tall * 0.46], [origin + size * 0.042, y]], palette[(leaf + Math.abs(index)) % 3]);
          }
          if (z < 20 && index % 3 === 0) {
            const flower = local === 2 ? "#fff6dc" : local === 3 ? "#f2c14e" : "#f4e3f0";
            for (let spot = 0; spot < 3; spot += 1) {
              ellipse(x + size * (noise(index + spot * 2.6) - 0.5), y - size * (0.13 + spot * 0.12), size * 0.09, size * 0.05, flower, -0.42);
            }
          }
        }
      }
    }

    function haze(mix) {
      const top = horizon - meter * 0.62 + cameraTravel * 0.3;
      const base = project(0, 30)[1];
      if (base <= top) return;
      const air = mix[2] > 0.5 ? "246, 236, 200" : "221, 236, 226";
      const veil = ctx.createLinearGradient(0, top, 0, base);
      veil.addColorStop(0, "rgba(" + air + ", 0)");
      veil.addColorStop((horizon + cameraTravel * 0.3 - top) / (base - top), "rgba(" + air + ", 0.42)");
      veil.addColorStop(1, "rgba(" + air + ", 0)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, top, width, base - top);
    }

    // After the night veil: a paler trail, fireflies in the forest and lamps on the fences.
    function nightLights(distance, seconds, reducedMotion) {
      if (night < 0.04) return;
      ctx.save();
      ctx.globalAlpha = night * 0.13;
      strip(-TRAIL, TRAIL, -4.4, 70, "#c4d3f0");
      ctx.restore();
      const step = 4.35;
      const start = Math.floor((distance - 6) / step);
      for (let index = start + 12; index >= start; index -= 1) {
        const at = index * step + 1.7;
        const depth = at - distance;
        if (depth < -3) continue;
        const local = sim.districtAt(at, ROUTE);
        const side = index % 2 ? 1 : -1;
        if (local === 3 && index % 3 === 0) {
          const [x, y, scale] = project(side * 1.72, depth, 1.3);
          const [gx, gy] = project(side * 1.2, depth);
          ctx.save();
          ctx.translate(gx, gy);
          ctx.scale(1, 0.36);
          daylight.glow(0, 0, meter * scale * 2.3, "#ffc878", night * 0.5);
          ctx.restore();
          daylight.glow(x, y, meter * scale * 0.9, "#ffd591", night * 0.85);
          ellipse(x, y, meter * scale * 0.05, meter * scale * 0.06, "#fffbd6");
        } else if (local < 2) {
          for (let fly = 0; fly < 3; fly += 1) {
            const blink = reducedMotion ? 0.7 : 0.5 + 0.5 * Math.sin(seconds * (1.3 + fly * 0.4) + index * 2.1 + fly);
            if (blink < 0.25) continue;
            const [x, y, scale] = project(side * (1.9 + noise(index * 3 + fly) * 2.6) * (fly % 2 ? 1 : -1),
              depth + fly, 0.5 + noise(index + fly * 5) * 1.4);
            daylight.glow(x, y, meter * scale * 0.3, "#e6ff9a", night * blink * 0.9);
          }
        }
      }
    }

    // The two raised paths of the rules, as rock: a high quartzite crest that is run on top,
    // and a floor between rock walls. Same lengths, slopes and heights as the train cars.
    function passage(item, run) {
      const from = item.z - run.distance;
      const to = from + item.length;
      const first = from + item.ascent;
      const last = to - item.descent;
      if (!(to > NEAR && last > first)) return 0;
      const inside = item.kind === "wagonInside";
      const [left, right] = laneLimits(item, 0.035);
      const top = item.height;
      const rock = { side: "#978c83", shade: "#5c5450", top: inside ? "#b9ada1" : "#cdc1b4" };
      const slope = { side: "#8d827a", shade: "#585050", top: "#b3a79b" };

      const down = Math.max(NEAR, last);
      if (to > down) {
        deckPiece(left, right, down, to, top * (to - down) / item.descent, 0, slope);
        const middle = (last + to) * 0.5;
        if (middle > down) climbingArrow(item.lane, middle, top * 0.5, false);
      }
      const near = Math.max(NEAR, first);
      if (last > near) {
        deckPiece(left, right, near, last, top, top, rock);
        for (const share of [0.36, 0.7]) {
          line([project(left, near, top * share), project(left, last, top * share)], "#5f565080", 0.9);
          line([project(right, near, top * share), project(right, last, top * share)], "#3d373480", 0.9);
        }
        for (let depth = last - 1.1; depth > near; depth -= 2.3) {
          const skew = (noise(Math.round(item.z + depth + run.distance)) - 0.5) * 0.5;
          line([project(left + 0.03, depth, top + 0.02), project(right - 0.03, depth + skew, top + 0.02)], "#7f746c80", 0.9);
        }
        line([project(left + 0.01, near, top + 0.03), project(left + 0.01, last, top + 0.03)], "#efe5d8", 1.4);
        line([project(right - 0.01, near, top + 0.03), project(right - 0.01, last, top + 0.03)], "#4c4541", 1.3);
      }
      if (inside && last > near) {
        // The runner is between the walls. Nothing is drawn between her and the camera.
        const open = item.id === run.wagonId ? Math.max(near, 0.2) : near;
        const crown = top + (item.headroom ?? 1.8) + 0.11;
        const thick = 0.13;
        const walls = item.lane === 0 ? [[left, 1, crown], [right, -1, crown]]
          : item.lane < 0 ? [[left, 1, crown], [right, -1, top + 0.32]]
            : [[right, -1, crown], [left, 1, top + 0.32]];
        if (last > open) {
          for (const [edge, turn, crest] of walls) {
            const inner = edge + turn * thick;
            const low = Math.min(edge, inner);
            const high = Math.max(edge, inner);
            // Blocks of rock with an uneven crown, far to near.
            const block = 2.6;
            const start = Math.floor((item.z + item.ascent) / block);
            for (let index = Math.ceil((run.distance + last) / block); index >= start; index -= 1) {
              const far = Math.min(last, (index + 1) * block - run.distance);
              const close = Math.max(open, index * block - run.distance);
              if (far - close < 0.05) continue;
              const grain = noise(index * 7.3 + item.lane * 31 + turn * 5);
              const tall = crest + (crest > top + 1 ? (grain - 0.5) * 0.44 : (grain - 0.5) * 0.12);
              const tone = grain > 0.5 ? 0 : 1;
              sidePanel(edge, close, far, top, tall, (turn > 0 ? ["#8a7f77", "#80766e"] : ["#6b625d", "#625a55"])[tone]);
              sidePanel(inner, close, far, top, tall, (turn > 0 ? ["#a69a8f", "#9b8f85"] : ["#7d736c", "#756b65"])[tone]);
              trackFace(low, high, close, far, tall, tall, tone ? "#c6baac" : "#d6cabc");
              panel(low, high, close, top, tall, tone ? "#a4988d" : "#b0a498");
              if (close > 34) continue;
              const seam = top + (tall - top) * (0.34 + grain * 0.3);
              line([project(inner, close, seam), project(inner, far, seam)], "#5a514c70", 0.9);
              line([project(inner, far, top), project(inner, far, tall)], "#4a423e80", 0.9);
            }
          }
          if (item.lane === 0) {
            for (let depth = last - 1.6; depth > open + 2.6; depth -= 5.2) {
              ctx.save();
              ctx.globalAlpha *= smooth((depth - 2.6) / 4);
              trackFace(left, right, depth, depth + 0.55, crown + 0.16, crown + 0.16, "#d8ccbe");
              panel(left, right, depth, crown, crown + 0.16, "#8f847b");
              ctx.restore();
            }
          }
        }
      }
      if (first > NEAR) {
        deckPiece(left, right, Math.max(NEAR, from), first, top * Math.max(0, NEAR - from) / item.ascent, top, slope);
        for (const edge of [left, right - 0.038]) {
          const start = Math.max(NEAR, from);
          const rise = (depth) => top * (depth - from) / item.ascent + 0.025;
          trackFace(edge, edge + 0.038, start, first, rise(start), rise(first), "#ffe3a0");
          for (let z = first - 0.41; z > start; z -= 0.86) {
            trackFace(edge, edge + 0.038, z, Math.min(first, z + 0.36), rise(z), rise(Math.min(first, z + 0.36)), "#603323");
          }
        }
        const middle = (from + first) * 0.5;
        if (middle > NEAR) climbingArrow(item.lane, middle, top * 0.5, true);
      }
      return 1;
    }

    function paint(frame) {
      sync();
      const { distance, environment, light, reducedMotion, seconds = 0 } = frame;
      const mix = weights(distance);
      backdrop(distance, mix, seconds, reducedMotion);
      skyLife?.(environment);
      daylight.sky(environment, light);
      terrain(mix);
      trail(distance);
      tufts(distance);
      margins(distance, seconds, reducedMotion);
      edges(distance);
      haze(mix);
      daylight.street(width, height, light);
      nightLights(distance, seconds, reducedMotion);
    }

    const skin = {
      obstacles: "trail",
      deck: "stone",
      wagon: { draw: passage, drawOverlay() {} },
    };

    return { resize, paint, skin };
  }

  globalThis.TrilhasScenes = Object.assign(globalThis.TrilhasScenes ?? {}, { [ROUTE]: { create } });
})();
