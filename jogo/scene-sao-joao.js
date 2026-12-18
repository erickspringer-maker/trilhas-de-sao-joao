(() => {
  "use strict";

  // São João del-Rei: panorama, calçamento, trilhos, casario, galeria e cerca.
  // O núcleo em renderer.js cuida da projeção, da câmera, dos itens e dos personagens.
  const ROAD_EDGE = 1.5;
  const ROAD_TILES = [
    "#a18d72", "#b7a185", "#92897b", "#c1aa8a", "#9d8069", "#aaa28b",
    "#b39f88", "#a48d75", "#b8aa92", "#948472", "#af9275", "#c4ab89",
  ];
  const STATION_PAINT = [
    ["#d39b43", "#225d64", "#fff0c9"], ["#a7c7bf", "#1c6766", "#f1e5d0"],
    ["#f0e1c4", "#75423f", "#ddb05b"], ["#c28c74", "#415878", "#f7d3a0"],
  ];
  const TOWN_PAINT = [
    ["#edc46a", "#226b64", "#fff0c9"], ["#97c2d2", "#31568c", "#f5e8d5"],
    ["#df998d", "#713f5d", "#ffdec0"], ["#a6c394", "#285d52", "#f4e5b2"],
    ["#b8a9c9", "#495783", "#f4ddac"], ["#eadfc7", "#a34939", "#f9e9c3"],
  ];
  const LEAF_PALETTE = ["#294c39", "#356b4c", "#528c59", "#76a05d", "#b4ae62"];
  const FLOWER_PALETTE = ["#e06070", "#f2ba4f", "#a682c7", "#ec835e", "#f4db86"];
  const ROOFS = ["#99402c", "#b85036", "#a06545", "#714957", "#b16a45"];

  // Same stable pseudo-noise as the core, so every lot keeps its look.
  function noise(number) {
    const seed = Math.sin(number * 127.1 + 37.4) * 43758.5453;
    return seed - Math.floor(seed);
  }

  function makePavers() {
    return Array.from({ length: 38 }, (_, row) => {
      const tiles = [];
      for (let band = 0; band < 3; band += 1) {
        const left = band - 1.5;
        let start = left + 0.031;
        const count = noise(row * 13 + band * 39) > 0.44 ? 4 : 3;
        for (let index = 0; index < count; index += 1) {
          const seed = row * 84.1 + band * 16.2 + index * 6.7;
          const variation = (noise(seed + 5) - 0.5) * 0.14;
          const end = index === count - 1 ? left + 0.97 : left + 0.97 * (index + 1) / count + variation;
          const radius = Math.min(0.045, (end - start) * 0.22);
          const bottom = 0.030 + noise(seed + 2) * 0.043;
          const top = 0.73 + noise(seed + 8.7) * 0.038;
          const shape = [
            [start + radius, top - noise(seed + 15) * 0.04], [end - radius, top],
            [end, top - 0.096], [end - 0.008, bottom + 0.13],
            [end - radius, bottom + 0.011], [start + radius * 0.45, bottom],
            [start, bottom + 0.12], [start - 0.003, top - 0.109],
          ];
          const center = (start + end) * 0.5;
          const light = [shape[7], shape[0], shape[1], [center, top - 0.049], [start + radius * 0.5, top - 0.085]];
          const dark = [shape[3], shape[4], shape[5], [center, bottom + 0.054], [end - radius * 0.7, bottom + 0.072]];
          tiles.push({
            shape, light, dark, center,
            stagger: [-0.10, 0.21, 0.075][band],
            mark: 0.25 + noise(seed + 6.4) * 0.25,
            shift: noise(seed + 28),
            fill: ROAD_TILES[Math.floor(noise(seed + 9.5) * ROAD_TILES.length)],
            shine: noise(seed + 1) > 0.65 ? "#f4d19b68" : "#ead1af4d",
          });
          start = end + 0.013;
        }
      }
      return tiles;
    });
  }

  const PAVERS = makePavers();

  function create(kit) {
    const { ctx, view, project, polygon, line, ellipse, rectangle, strip, panel, sidePanel, trackFace,
      materialPanel, materialTile, texturedGround, materialAtlas, daylight, skyLife, sceneryFx } = kit;
    // Cópias locais das medidas do núcleo, atualizadas a cada quadro e a cada redimensionamento.
    let width = 1;
    let height = 1;
    let ratio = 1;
    let horizon = 0;
    let foot = 0;
    let center = 0;
    let meter = 0;
    let cameraTravel = 0;
    let openingPan = 0;
    let night = 0;
    let cameraSide = 0;
    let sun = { night: 0, evening: 0, morning: 0 };
    let sky;
    let stone;
    let stoneLight;
    let terrainPlate;
    let ground;
    let mineGround;
    let warmLight;
    const panorama = kit.loadImage("visual/campo-das-vertentes.webp");
    const miningPanorama = kit.loadImage("visual/serra-do-lenheiro.webp");
    const vegetation = globalThis.TrilhasVegetation.create(ctx);

    function sync() {
      ({ width, height, ratio, horizon, foot, center, meter, cameraTravel, openingPan, night, cameraSide } = view);
    }

    function resize() {
      sync();
      terrainPlate = null;
      sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.18);
      sky.addColorStop(0, "#427584");
      sky.addColorStop(0.49, "#e1b78b");
      sky.addColorStop(1, "#f8dfb0");
      ground = ctx.createLinearGradient(0, horizon * 0.97, 0, height);
      ground.addColorStop(0, "#9b8d6400");
      ground.addColorStop(0.16, "#b3a4557d");
      ground.addColorStop(0.245, "#75845c");
      ground.addColorStop(0.54, "#627651");
      ground.addColorStop(1, "#344d46");
      mineGround = ctx.createLinearGradient(0, horizon * 0.97, 0, height);
      mineGround.addColorStop(0, "#99917000");
      mineGround.addColorStop(0.18, "#80795191");
      mineGround.addColorStop(0.245, "#71767c");
      mineGround.addColorStop(0.54, "#6c687e");
      mineGround.addColorStop(1, "#393c52");
      stone = ctx.createLinearGradient(0, horizon, 0, height);
      stone.addColorStop(0, "#ac9b7e");
      stone.addColorStop(0.32, "#746151");
      stone.addColorStop(1, "#574f57");
      stoneLight = ctx.createLinearGradient(0, horizon, width * 0.18, height);
      stoneLight.addColorStop(0, "#ddc39fcc");
      stoneLight.addColorStop(0.22, "#c5a07417");
      stoneLight.addColorStop(0.65, "#30405d21");
      stoneLight.addColorStop(1, "#29395636");
      warmLight = ctx.createLinearGradient(0, 0, width, height * 0.6);
      warmLight.addColorStop(0, "#ffd99813");
      warmLight.addColorStop(0.62, "#fff2d100");
      warmLight.addColorStop(1, "#29374623");
    }

    function wallMaterial(side, near, far, bottom, top, opacity = 0.79) {
      if (near > 31 || far - near < 0.11) return;
      const sections = Math.ceil((far - near) / (near > 10 ? 4.1 : 3.1));
      for (let section = 0; section < sections; section += 1) {
        const start = near + (far - near) * section / sections;
        const end = near + (far - near) * (section + 1) / sections;
        materialPanel(2, [project(side, end, top), project(side, start, top),
          project(side, start, bottom), project(side, end, bottom)], opacity);
      }
    }

    function sceneryFloor(blend) {
      const source = materialTile(3);
      if (!source) return;
      const top = horizon + (foot - horizon) * 0.045 + cameraTravel * 0.27;
      const viewHeight = height - top;
      if (!terrainPlate) {
        const w = Math.max(256, Math.ceil(width * ratio * 0.83));
        const h = Math.max(250, Math.ceil(viewHeight * ratio * 0.83));
        const plate = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : globalThis.document?.createElement("canvas");
        const material = plate?.getContext("2d");
        if (!material) return;
        plate.width = w;
        plate.height = h;
        material.drawImage(materialAtlas, ...source, 0, 0, w, h);
        // Keep the terrain behind the road without a hard seam at the panorama's edge.
        material.globalCompositeOperation = "destination-in";
        const fade = material.createLinearGradient(0, 0, 0, h);
        fade.addColorStop(0, "#00000000");
        fade.addColorStop(0.13, "#00000027");
        fade.addColorStop(0.33, "#0000008f");
        fade.addColorStop(0.77, "#000000ee");
        fade.addColorStop(1, "#000");
        material.fillStyle = fade;
        material.fillRect(0, 0, w, h);
        terrainPlate = plate;
      }
      ctx.save();
      ctx.globalAlpha = 0.76 + blend * 0.09;
      ctx.drawImage(terrainPlate, 0, top, width, viewHeight);
      ctx.restore();
    }

    function windowFront(left, right, depth, bottom, top, accent) {
      if (right <= left) return;
      panel(left - 0.035, right + 0.035, depth, bottom - 0.07, top + 0.09, "#6c4930");
      panel(left - 0.018, right + 0.018, depth - 0.004, bottom - 0.036, top + 0.056, "#dfc5a0");
      panel(left, right, depth - 0.006, bottom, top, accent);
      panel(left + 0.026, right - 0.026, depth - 0.008, bottom + 0.05, top - 0.054, "#213635");
      panel(left + 0.034, right - 0.034, depth - 0.011, bottom + (top - bottom) * 0.55, top - 0.065, "#577671");
      if (night) {
        ctx.save();
        ctx.globalAlpha = night;
        panel(left + 0.026, right - 0.026, depth - 0.011, bottom + 0.05, top - 0.054, "#ffda89");
        ctx.restore();
      }
      panel((left + right) * 0.5 - 0.009, (left + right) * 0.5 + 0.009, depth - 0.014, bottom + 0.028, top - 0.039, accent);
      panel(left + 0.021, right - 0.021, depth - 0.014, bottom + (top - bottom) * 0.53, bottom + (top - bottom) * 0.57, accent);
      panel(left - 0.049, right + 0.045, depth - 0.023, bottom - 0.057, bottom + 0.011, "#d3b491");
    }

    function paintedRidge(distance) {
      const drift = Math.sin(distance * 0.003) * width * 0.026;
      const glow = ctx.createRadialGradient(width * 0.16, height * 0.19, 0, width * 0.16, height * 0.19, height * 0.26);
      glow.addColorStop(0, "#fff2cdce");
      glow.addColorStop(1, "#fff2cd00");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, horizon * 1.32);
      const profiles = [
        { level: 0.78, spread: 0.12, tone: "#b9a67e", seed: 58 },
        { level: 0.96, spread: 0.34, tone: "#88876a", seed: 24 },
        { level: 1.17, spread: 0.16, tone: "#848265", seed: 89 },
      ];
      for (const range of profiles) {
        const crest = [];
        for (let i = -2; i <= 26; i += 1) {
          const x = i / 24;
          const shoulder = 0.35 + Math.sin(x * 5.3 + range.seed) * 0.37 + Math.sin(x * 11 + range.seed) * 0.13;
          crest.push([x * width + drift, (range.level - shoulder * range.spread - noise(i + range.seed) * 0.08) * horizon]);
        }
        polygon([...crest, [width * 1.1, height * 0.52], [-width * 0.1, height * 0.52]], range.tone);
        if (range.seed === 24) {
          for (let i = 3; i < crest.length - 7; i += 1) {
            const [x, y] = crest[i];
            const size = (0.025 + noise(i * 11) * 0.10) * width;
            const shift = horizon * (0.025 + noise(i * 21) * 0.08);
            polygon([[x, y + shift], [x + size * 0.33, y + shift - 3], [x + size, y + shift + 4], [x + size * 0.66, y + shift + 8]], "#ceb5918b");
            line([[x + size * 0.12, y + shift + 4], [x + size * 0.81, y + shift + 6]], "#665f5260", 0.95);
          }
        }
      }
    }

    function miningBlend(distance) {
      let start = Math.max(0, distance - 14);
      let end = distance + 14;
      const before = globalThis.TrilhasSim.districtAt(start) === 2;
      const after = globalThis.TrilhasSim.districtAt(end) === 2;
      if (before === after) return before ? 1 : 0;
      // Bracket the district boundary without keeping a second copy of the route lengths.
      for (let pass = 0; pass < 7; pass += 1) {
        const middle = (start + end) * 0.5;
        if ((globalThis.TrilhasSim.districtAt(middle) === 2) === before) start = middle;
        else end = middle;
      }
      const t = Math.max(0, Math.min(1, 0.5 + (distance - (start + end) * 0.5) / 28));
      const blend = t * t * (3 - 2 * t);
      return before ? 1 - blend : blend;
    }

    function paintPanorama(image, distance) {
      const viewHeight = height * 0.465 + cameraTravel * 0.23;
      const scale = Math.max(width * 1.045 / image.naturalWidth, viewHeight / image.naturalHeight);
      const imageWidth = image.naturalWidth * scale;
      const imageHeight = image.naturalHeight * scale;
      // The far view answers the sideways camera with a small share of the spare width.
      const drift = Math.sin(distance * 0.004) * (imageWidth - width) * 0.055 + openingPan * 0.12
        - cameraSide * (imageWidth - width) * 0.2;
      ctx.drawImage(image, (width - imageWidth) * 0.5 + drift, viewHeight - imageHeight, imageWidth, imageHeight);
    }

    function landscape(distance, blend) {
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const cityReady = panorama?.complete && panorama.naturalWidth;
      const mineReady = miningPanorama?.complete && miningPanorama.naturalWidth;
      if (cityReady) paintPanorama(panorama, distance);
      else if (!mineReady || blend < 1) paintedRidge(distance);
      if (mineReady && blend > 0) {
        ctx.globalAlpha = blend;
        paintPanorama(miningPanorama, distance);
        ctx.globalAlpha = 1;
      }
      const terrainTop = horizon * 0.97;
      ctx.fillStyle = ground;
      ctx.fillRect(0, terrainTop, width, height - terrainTop);
      if (blend > 0) {
        ctx.globalAlpha = blend;
        ctx.fillStyle = mineGround;
        ctx.fillRect(0, terrainTop, width, height - terrainTop);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = warmLight;
      ctx.fillRect(0, 0, width, height);
    }

    function church() {
      const s = Math.min(width * 0.0075, height * 0.0045) * 0.76;
      const [, base] = project(0, 107);
      ctx.save();
      ctx.translate(center - width * 0.046, base);
      ctx.scale(s, s);
      for (const [x, w, h] of [[-37, 12, 8], [-27, 12, 11], [15, 12, 10], [26, 11, 8]]) {
        rectangle(x, -h, w, h, 0.45, "#d6c29e");
        polygon([[x - 1, -h], [x + w * 0.53, -h - 4], [x + w + 1, -h]], "#a3785c");
        rectangle(x + w * 0.38, -h + 2, w * 0.16, h * 0.41, 0.4, "#877e5c");
      }
      polygon([[-17, 0], [-17, -24], [-8, -24], [-8, -27], [-3, -29], [0, -35], [3, -29], [8, -27], [8, -24], [17, -24], [17, 0]], "#f5e4c4");
      polygon([[-17, 0], [-17, -31], [-11, -31], [-11, 0]], "#f2ddba");
      polygon([[11, 0], [11, -31], [17, -31], [17, 0]], "#e8cdab");
      for (const x of [-14, 14]) {
        polygon([[x - 4, -31], [x - 3, -35], [x, -40], [x + 3, -35], [x + 4, -31]], "#91604d");
        line([[x, -40], [x, -44]], "#765849", 0.85);
        line([[x - 1.6, -42.5], [x + 1.6, -42.5]], "#765849", 0.85);
        rectangle(x - 1.45, -26, 2.9, 6.1, 1.3, "#7c6e57");
        line([[x - 3, -18], [x + 3, -18]], "#ba926b", 0.8);
      }
      rectangle(-2.6, -13, 5.2, 13, 2.3, "#77644b");
      ellipse(0, -23, 1.7, 2.4, "#a9886b");
      line([[-17, -15], [17, -15]], "#cda880", 0.7);
      ctx.restore();
    }

    function trackBed(distance) {
      strip(1.67, 3.18, -4.4, 120, "#806d53");
      strip(1.84, 3.03, -4.4, 120, "#564d40");
      if (texturedGround(3, 1.68, 3.13, -4.4, 87, distance, 7.8, 0.73)) {
        strip(1.84, 3.03, -4.4, 119, "#40362e69");
      }
      const first = Math.floor((distance - 4.4) / 1.67);
      for (let index = first + 34; index >= first; index -= 1) {
        const world = index * 1.67;
        const depth = world - distance;
        if (depth < -4.36) continue;
        strip(1.84, 3.06, depth, depth + 0.32, index % 5 ? "#493d32" : "#63503a");
        strip(1.85, 3.03, depth + 0.24, depth + 0.33, "#937653");
        if (depth > 14) continue;
        for (const x of [1.76, 1.91, 2.45, 2.62, 3.11]) {
          const bulk = noise(x * 6 + index);
          const [px, py, scale] = project(x + bulk * 0.04, depth + bulk * 0.98);
          ellipse(px, py, meter * scale * (0.035 + bulk * 0.09), meter * scale * 0.028, bulk > 0.5 ? "#b29b755d" : "#251f1b62");
        }
      }
      for (const rail of [2.03, 2.83]) {
        strip(rail - 0.024, rail + 0.071, -4.4, 120, "#231f20");
        strip(rail, rail + 0.061, -4.4, 120, "#71665a");
        strip(rail + 0.006, rail + 0.029, -4.4, 120, "#e2cda5");
        strip(rail + 0.029, rail + 0.049, -4.4, 120, "#9a866f");
      }
    }

    function pavingRow(index, distance) {
      const start = index * 0.79 - distance;
      if (start + 0.79 < -4.4) return;
      const row = PAVERS[((index % PAVERS.length) + PAVERS.length) % PAVERS.length];
      for (const tile of row) {
        const stoneStart = start + tile.stagger;
        const depth = Math.max(-4.38, stoneStart);
        const draw = (shape, color) => {
          polygon(shape.map(([x, z]) => project(x, Math.max(depth, stoneStart + z))), color);
        };
        draw(tile.shape, tile.fill);
        if (start > 20 || start + 0.79 < -4.36) continue;
        draw(tile.light, tile.shine);
        draw(tile.dark, "#453a3035");
        if (start > 8) continue;
        let [x, y, factor] = project(tile.center, Math.max(depth, stoneStart + tile.mark));
        ellipse(x, y, meter * factor * 0.034, meter * factor * 0.009, "#fff0c325", -0.13);
        x += (tile.shift - 0.5) * meter * factor * 0.14;
        y += meter * factor * 0.048;
        ellipse(x, y, meter * factor * 0.026, meter * factor * 0.011, "#3a2f2739", -0.13);
      }
    }

    function road(distance) {
      strip(-1.80, 1.66, -4.4, 141, "#76624a");
      strip(-1.77, 1.63, -4.4, 141, "#b5a088");
      strip(-1.77, -1.51, -4.4, 112, "#9e9277");
      strip(1.49, 1.63, -4.4, 112, "#b5a282");
      strip(-ROAD_EDGE, ROAD_EDGE, -4.4, 138, stone);
      if (texturedGround(0, -ROAD_EDGE, ROAD_EDGE, -4.4, 138, distance, 6.4, 0.66)) {
        strip(-ROAD_EDGE, ROAD_EDGE, -4.4, 138, stoneLight);
      } else {
        const first = Math.floor((distance - 4.4) / 0.79);
        for (let index = first + 48; index >= first; index -= 1) pavingRow(index, distance);
      }

      for (const separator of [-ROAD_EDGE, -0.5, 0.5, ROAD_EDGE]) {
        const edge = Math.abs(separator) > 1;
        const joint = edge ? 0.039 : 0.018;
        strip(separator - joint, separator + joint, -4.4, 116, "#594937");
        strip(separator - joint + 0.009, separator + joint - 0.005, -4.4, 116, edge ? "#d4bea2" : "#c7ad85c4");
        strip(separator - joint + 0.007, separator - joint + 0.012, -4.4, 100, "#f3d6a15c");
        const firstMark = Math.floor((distance - 4.2) / 1.08);
        for (let index = firstMark; index <= firstMark + 26; index += 1) {
          const depth = index * 1.08 - distance;
          if (depth < -4.37) continue;
          line([project(separator - joint, depth), project(separator + joint, depth + 0.035)], "#66513d", 0.76);
        }
      }
    }

    function timberWindow(side, near, far, floor, tall, accent, shuttered) {
      const middle = (near + far) * 0.5;
      const top = floor + tall;
      sidePanel(side + 0.010, near - 0.1, far + 0.1, floor - 0.09, top + 0.12, "#9b7356");
      sidePanel(side + 0.012, near - 0.075, far + 0.074, floor - 0.064, top + 0.079, "#ddbe94");
      sidePanel(side + 0.015, near - 0.03, far + 0.033, floor - 0.03, top + 0.032, accent);
      sidePanel(side + 0.019, near + 0.05, far - 0.052, floor + 0.043, top - 0.075, "#242f2c");
      sidePanel(side + 0.018, near - 0.10, far + 0.12, floor - 0.085, floor - 0.024, "#8d6f58");
      if (near > 24) return;
      sidePanel(side + 0.021, near + 0.067, far - 0.067, floor + tall * 0.51, top - 0.107, "#557269");
      sidePanel(side + 0.022, near + 0.08, far - 0.08, floor + tall * 0.55, top - 0.128, "#77988c50");
      if (night) {
        ctx.save();
        ctx.globalAlpha = night;
        sidePanel(side + 0.023, near + 0.05, far - 0.052, floor + 0.043, top - 0.075, "#ffcb6d");
        ctx.restore();
      }
      sidePanel(side + 0.024, middle - 0.032, middle + 0.033, floor + 0.022, top - 0.057, accent);
      sidePanel(side + 0.025, near + 0.022, far - 0.026, floor + tall * 0.50, floor + tall * 0.56, accent);
      if (shuttered) {
        sidePanel(side + 0.031, near - 0.18, near + 0.04, floor + 0.038, top - 0.042, accent);
        sidePanel(side + 0.031, far - 0.04, far + 0.17, floor + 0.038, top - 0.042, accent);
        for (const percent of [0.21, 0.34, 0.47, 0.61, 0.75]) {
          const altitude = floor + tall * percent;
          sidePanel(side + 0.033, near - 0.163, near + 0.023, altitude, altitude + 0.018, "#202d2980");
          sidePanel(side + 0.033, far - 0.022, far + 0.15, altitude, altitude + 0.018, "#202d2980");
        }
      }
    }

    function doorway(side, near, far, tall, accent) {
      sidePanel(side + 0.012, near - 0.13, far + 0.10, 0.018, tall + 0.16, "#987151");
      sidePanel(side + 0.014, near - 0.08, far + 0.075, 0.021, tall + 0.108, "#dec098");
      sidePanel(side + 0.016, near - 0.032, far + 0.034, 0.03, tall + 0.04, accent);
      sidePanel(side + 0.018, near + 0.06, far - 0.065, 0.06, tall - 0.053, "#343c2d");
      sidePanel(side + 0.021, near + 0.10, far - 0.116, 0.066, tall - 0.13, accent);
      if (near > 22) return;
      const middle = (near + far) * 0.5;
      for (const [bottom, top] of [[0.21, 0.65], [0.79, 1.19], [1.31, tall - 0.19]]) {
        for (const [start, end] of [[near + 0.15, middle - 0.038], [middle + 0.038, far - 0.15]]) {
          sidePanel(side + 0.023, start, end, bottom, top, "#1c261f44");
          sidePanel(side + 0.025, start + 0.026, end, bottom + 0.025, top - 0.027, "#f2d7a028");
        }
      }
      sidePanel(side + 0.027, middle - 0.051, middle + 0.047, 0.87, 0.937, "#c4a05b");
      polygon([project(side - 0.035, near - 0.10, 0.03), project(side + 0.11, near - 0.13, 0.035),
        project(side + 0.11, far + 0.13, 0.035), project(side - 0.035, far + 0.10, 0.03)], "#b49a7b");
    }

    function eaves(inner, outer, near, far, top, pitch, seed) {
      const verge = inner + 0.105;
      const ridge = inner - (inner - outer) * 0.54;
      const nearEdge = Math.max(-4.2, near - 0.15);
      const farEdge = far + 0.19;
      const roofTone = ROOFS[Math.floor(noise(seed + 10) * ROOFS.length)];
      const shadedRoof = [project(ridge, farEdge, top + pitch), project(ridge, nearEdge, top + pitch),
        project(outer - 0.06, nearEdge, top), project(outer - 0.06, farEdge, top)];
      const sunRoof = [project(ridge, farEdge, top + pitch), project(ridge, nearEdge, top + pitch),
        project(verge, nearEdge, top), project(verge, farEdge, top)];
      polygon(shadedRoof, "#6a4438");
      if (near < 39) materialPanel(1, shadedRoof, 0.65);
      polygon(sunRoof, roofTone);
      if (near < 53) {
        materialPanel(1, sunRoof, 0.83);
        polygon(sunRoof, roofTone + "37");
      }
      polygon([project(verge, nearEdge, top), project(outer - 0.04, nearEdge, top),
        project(ridge, nearEdge, top + pitch)], "#825944");
      for (const band of materialAtlas?.naturalWidth ? [] : [0.18, 0.37, 0.58, 0.78]) {
        const side = verge + (ridge - verge) * band;
        const altitude = top + pitch * band;
        line([project(side, farEdge, altitude), project(side, nearEdge, altitude)], "#ebaa795c", near < 11 ? 1.3 : 0.75);
      }
      if (near < 31 && !materialAtlas?.naturalWidth) {
        const interval = near > 16 ? 1.10 : 0.47;
        for (let z = farEdge - 0.1; z > nearEdge + 0.015; z -= interval) {
          const slant = (noise(seed * 4 + z + nearEdge) - 0.5) * 0.15;
          line([project(verge, z, top), project(ridge, Math.max(nearEdge, z + slant), top + pitch)], "#4b302661", near < 11 ? 0.93 : 0.58);
        }
      }
      if (near < 27) {
        line([project(outer, nearEdge, top), project(ridge, nearEdge, top + pitch), project(verge, nearEdge, top)], "#663624", 3.2);
        line([project(ridge, nearEdge, top + pitch + 0.035), project(verge, nearEdge, top + 0.03)], "#ffbe73", 1.52);
        if (seed % 3 === 0) {
          const a = project((outer + inner) / 2, nearEdge, top + pitch * 0.35);
          ellipse(a[0], a[1], meter * a[2] * 0.12, meter * a[2] * 0.1, "#472c20");
        }
      }
      line([project(ridge, farEdge, top + pitch), project(ridge, nearEdge, top + pitch)], "#efb16f", 1.7);
      sidePanel(verge, nearEdge, farEdge, top - 0.12, top + 0.003, "#563a2b");
      line([project(verge, farEdge, top - 0.019), project(verge, nearEdge, top - 0.019)], "#e4ae84", 1.05);
    }

    function flowerPot(side, depth, seed) {
      if (depth < -3.95 || depth > 25) return;
      const [x, y, scale] = project(side, depth);
      const s = meter * scale;
      ellipse(x + s * 0.06, y + s * 0.025, s * 0.26, s * 0.085, "#241b1459");
      polygon([[x - s * 0.14, y - s * 0.25], [x + s * 0.13, y - s * 0.25],
        [x + s * 0.075, y], [x - s * 0.069, y]], "#a76140");
      polygon([[x + s * 0.03, y - s * 0.24], [x + s * 0.13, y - s * 0.24],
        [x + s * 0.075, y], [x + s * 0.03, y]], "#73462e");
      ellipse(x, y - s * 0.247, s * 0.15, s * 0.064, "#d39660");
      ellipse(x, y - s * 0.277, s * 0.126, s * 0.044, "#56402a");
      for (let stem = 0; stem < 5; stem += 1) {
        const size = s * (0.11 + noise(seed * 5 + stem) * 0.13);
        const shift = s * (stem - 2) * 0.063;
        ellipse(x + shift, y - s * 0.29 - size * 0.72, size * 0.47, size, stem % 2 ? "#73834f" : "#404e30", shift / (s || 1) * 3);
        if (seed % 3 !== 0 && stem % 2 === 0) {
          const flower = FLOWER_PALETTE[(seed + stem) % FLOWER_PALETTE.length];
          const bloom = y - s * 0.32 - size * 1.44;
          ellipse(x + shift, bloom, s * 0.065, s * 0.051, flower, shift * 0.02);
          if (depth < 10) ellipse(x + shift, bloom - s * 0.009, s * 0.020, s * 0.018, "#f9d991");
        }
      }
    }

    function house(at, distance, district) {
      const lot = Math.abs(Math.round(at / 8.7));
      const side = -1.82 - noise(lot * 7.1 + 0.5) * 0.22;
      const rawNear = at - distance;
      const span = (district === 0 ? 5.15 : 4.02) + noise(lot * 4.6 + 6) * 2.85;
      const far = rawNear + span;
      if (far < -3.9 || rawNear > 69) return;
      const near = Math.max(-4.0, rawNear);
      const outer = side - (0.56 + noise(lot * 2.17 + 17) * 0.73);
      const twoFloors = (lot % 5 === 2 || lot % 7 === 3) && district === 1;
      const top = twoFloors ? 5.28 : 2.72 + noise(lot * 2.4 + 4) * 1.08;
      const pitch = 0.43 + noise(lot * 9.5 + 3) * 0.67;
      const paints = district === 0 ? STATION_PAINT : TOWN_PAINT;
      const [plaster, accent, trim] = paints[(lot + (district === 0 ? 0 : 2)) % paints.length];
      if (near < 41) {
        trackFace(outer - 0.16, side + 0.04, near - 0.18, far + 0.24, 0, 0, "#42231645");
        trackFace(outer, side + 0.02, near - 0.065, far, 0, 0, "#37201763");
        // The shadow reaches into the left lane by day and across the road at dusk and dawn.
        const low = Math.max(sun.evening, sun.morning);
        const edge = (twoFloors ? -0.63 : -0.89 - noise(lot + 6) * 0.24) + low * 1.15;
        const slant = 2.16 + low * 1.9;
        ctx.save();
        ctx.globalAlpha *= 1 - night * 0.85;
        polygon([project(side, near), project(side, far), project(edge, far + slant), project(edge + 0.13, near + slant - 0.31)],
          "#3f322a38");
        ctx.restore();
      }
      sidePanel(side, near, far, 0.05, top, plaster);
      wallMaterial(side + 0.001, near, far, 0.05, top, 0.62);
      sidePanel(side + 0.002, near, far, 0.05, top, plaster + "5e");
      sidePanel(side + 0.003, near, far, top - 0.18, top - 0.10, trim + "d9");
      if (rawNear >= -4) {
        const front = [project(outer, near, top), project(side, near, top), project(side, near), project(outer, near)];
        polygon(front, plaster);
        if (near < 40) materialPanel(2, front, 0.60);
        panel(outer, side, near - 0.004, 0, top, plaster + "5e");
        const wall = ctx.createLinearGradient(0, project(side, near, top)[1], 0, project(side, near)[1]);
        wall.addColorStop(0, "#4e281b88");
        wall.addColorStop(0.16, "#75412a2c");
        wall.addColorStop(0.75, "#47344137");
        wall.addColorStop(1, "#251b208e");
        panel(outer, side, near - 0.005, 0, top, wall);
        panel(side - 0.047, side, near - 0.01, 0.37, top, "#ffdda0bb");
        panel(outer, side, near - 0.005, 0.018, 0.36, "#796d57");
        panel(outer, side, near - 0.006, 0.36, 0.425, "#b49a77");
        panel(outer, side, near - 0.006, top - 0.18, top - 0.105, trim);
        if (near < 30) {
          const bays = side - outer < 0.78 ? [0.5] : [0.27, 0.72];
          for (const fraction of bays) {
            const x = outer + (side - outer) * fraction;
            windowFront(x - 0.087, x + 0.087, near - 0.015, 0.78, 1.87, accent);
            if (twoFloors) windowFront(x - 0.095, x + 0.095, near - 0.015, 3.18, 4.38, accent);
          }
        }
      }
      sidePanel(side + 0.003, near, far, top - 0.44, top, "#7735203b");
      sidePanel(side + 0.004, near, far, top - 0.235, top, "#46201e68");
      sidePanel(side + 0.004, near, far, 0.49, top - 0.45, "#ffe5ae3b");
      sidePanel(side + 0.007, near, far, 0.011, 0.39, "#7d6a58");
      materialPanel(3, [project(side + 0.008, far, 0.39), project(side + 0.008, near, 0.39),
        project(side + 0.008, near, 0.011), project(side + 0.008, far, 0.011)], near < 24 ? 0.72 : 0);
      sidePanel(side + 0.008, near, far, 0.39, 0.48, "#ab8f6c");
      for (const corner of [near, far - 0.19]) {
        sidePanel(side + 0.010, corner, corner + 0.16, 0.48, top - 0.16, trim);
      }
      if (twoFloors) {
        sidePanel(side + 0.012, near, far, 2.75, 2.87, "#b18c68");
        sidePanel(side + 0.012, near, far, 2.87, 2.91, "#ebd3ab");
      }

      if (near < 20 && twoFloors) {
        const balcony = Math.max(near, rawNear + span * 0.08);
        sidePanel(side + 0.12, balcony, far - 0.12, 2.89, 3.04, "#603923");
        for (let z = far - 0.20; z > balcony; z -= 0.27)
          line([project(side + 0.12, z, 3.02), project(side + 0.12, z, 3.57)], "#352a24", 1);
        sidePanel(side + 0.12, balcony, far - 0.12, 3.53, 3.61, "#613d26");
      }
      const doorZone = lot % 2 ? 0.36 : 0.68;
      const door = rawNear + span * doorZone;
      if (door >= near + 0.06 && door < far - 0.75) doorway(side, door, door + 0.79, 2.03, accent);
      const windows = district === 0 ? [0.16, 0.70] : lot % 2 ? [0.12, 0.77] : [0.13, 0.39];
      for (const along of windows) {
        const z = rawNear + span * along;
        if (z + 0.66 > far - 0.12 || z < near + 0.12 || Math.abs(z - door) < 0.77) continue;
        timberWindow(side, z, z + 0.71, 0.90, 1.07, accent, lot % 3 > 0);
      }
      if (twoFloors) {
        for (const along of [0.14, 0.46, 0.78]) {
          const z = rawNear + span * along;
          if (z > near + 0.06 && z + 0.62 < far - 0.05) timberWindow(side, z, z + 0.64, 3.43, 1.20, accent, true);
        }
      }
      if (near < 17) {
        for (let index = 0; index < 10; index += 1) {
          const z = rawNear + 0.23 + noise(lot * 6 - index * 3.2) * (span - 0.46);
          if (z <= near + 0.12) continue;
          const y = index % 4 ? 0.16 + noise(lot * 4 + index) * 0.16 : 0.61 + noise(lot - index * 1.4) * 0.26;
          sidePanel(side + 0.011, z, Math.min(far, z + 0.12 + noise(index * 8.2) * 0.27),
            y, y + (index % 4 ? 0.029 : 0.052), index % 3 ? "#392c2452" : "#ffdca136");
        }
      }
      if (lot % 4 === 1 && near < 31 && rawNear + 1.2 > near) {
        const lampDepth = rawNear + 1.20;
        const [x, y, scale] = project(side + 0.16, lampDepth, 2.52);
        const s = meter * scale;
        line([project(side + 0.015, lampDepth, 2.62), [x - s * 0.07, y - s * 0.13], [x, y - s * 0.12]], "#40382d", Math.max(0.65, s * 0.026));
        polygon([[x - s * 0.072, y - s * 0.07], [x + s * 0.065, y - s * 0.07], [x + s * 0.05, y + s * 0.066], [x - s * 0.043, y + s * 0.066]], "#3d3429");
        daylight.glow(x, y, s * 0.83, "#ffc365", night);
        ellipse(x, y, s * 0.041, s * 0.052, night > 0.2 ? "#fffbd6" : "#e6b166");
      }
      eaves(side, outer, near, far, top, pitch, lot);
      flowerPot(side + 0.08, rawNear + span * 0.27, lot);
      if (lot % 3 === 1) flowerPot(side + 0.12, rawNear + span * 0.84, lot + 3);
    }

    function treeside(side, depth, index, rock = false) {
      if (depth < -4.1 || depth > 168) return;
      const shape = noise(index * 5.75 + 124);
      const [x, y, scale] = project(side, depth);
      const size = meter * scale * (0.49 + shape * 0.77);
      if (x < -1.35 * size || x > width + 1.35 * size) return;
      if (depth > 71) {
        // Far crowns are two blobs. The full tree takes over when it is a few pixels tall.
        ellipse(x, y - size * 0.62, size * 0.5, size * 0.56, rock ? "#8f8a78" : "#3f6347");
        ellipse(x - size * 0.13, y - size * 0.78, size * 0.3, size * 0.3, rock ? "#b3ab94" : "#6f9259");
        return;
      }
      vegetation(x, y, size, index, rock);
    }

    function brush(x, y, s, seed) {
      ellipse(x, y + s * 0.03, s * 0.85, s * 0.16, "#554c3466");
      for (let tuft = 0; tuft < 5; tuft += 1) {
        const spread = (tuft - 2) * s * 0.235;
        const length = s * (0.36 + noise(seed + tuft) * 0.55);
        ellipse(x + spread, y - length * 0.4, s * 0.19, length * 0.54, tuft % 2 ? "#716d46" : "#8f8753", spread / (s || 1));
      }
    }

    function gallery(depth, variant) {
      if (depth <= -2.65) return;
      const [x, y, scale] = project(-2.78, depth);
      const s = meter * scale / 26;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ellipse(-8, 0, 52, 8, "#6252397d");
      polygon([[-59, 1], [-57, -25], [-44, -47], [-33, -58], [-12, -63], [4, -56], [22, -57], [42, -40], [51, -19], [50, 0]], "#817967");
      polygon([[-59, -18], [-47, -34], [-24, -35], [-25, -50], [-8, -56], [7, -50], [23, -53], [41, -35], [36, -29], [22, -36], [4, -34], [-15, -30], [-42, -26]], "#aa977c");
      polygon([[-55, -20], [-39, -23], [-28, -27], [-18, -20], [-13, -25], [18, -28], [33, -24], [46, -24], [51, -18], [42, -14], [23, -20], [7, -19], [-31, -14], [-51, -13]], "#c1aa89");
      line([[-49, -10], [-32, -11], [-14, -14], [26, -15], [44, -10]], "#665e51", 1.2);
      ctx.fillStyle = "#39372d";
      ctx.beginPath();
      ctx.moveTo(-21, 1);
      ctx.lineTo(-21, -20);
      ctx.quadraticCurveTo(-21, -44, -1, -44);
      ctx.quadraticCurveTo(20, -44, 20, -21);
      ctx.lineTo(20, 1);
      ctx.closePath();
      ctx.fill();
      const voussoirs = [
        [[-29, 0], [-22, 0], [-22, -11], [-30, -11]],
        [[-30, -13], [-22, -13], [-21, -22], [-29, -26]],
        [[-28, -28], [-20, -24], [-15, -33], [-21, -40]],
        [[-19, -42], [-13, -35], [-4, -39], [-5, -48]],
        [[-3, -49], [-2, -40], [7, -39], [10, -48]],
        [[12, -47], [9, -38], [15, -34], [22, -41]],
        [[23, -39], [17, -32], [21, -24], [29, -27]],
        [[30, -25], [22, -22], [23, -13], [30, -13]],
        [[30, -11], [23, -11], [23, 0], [30, 0]],
      ];
      voussoirs.forEach((points, index) => polygon(points, index % 2 ? "#aaa08a" : "#c5b496"));
      for (const beam of [-14, 12]) {
        line([[beam, 0], [beam, -29]], "#785336", 3.5);
        line([[beam - 1, -1], [beam - 1, -28]], "#a17b52", 0.7);
      }
      line([[-15, -29], [13, -29]], "#93704c", 4);
      for (const slat of [-5, 5]) line([[-17, slat - 8], [16, slat - 8]], "#69604e", 1.8);
      const lanternX = variant % 2 ? 34 : -36;
      ellipse(lanternX, -22, 7, 7, "#f3bf6c3f");
      rectangle(lanternX - 3.1, -26.5, 6.2, 8.5, 1, "#534536");
      rectangle(lanternX - 1.9, -24.9, 3.8, 5.5, 0.7, "#eec47c");
      brush(-39, 4, 10, variant);
      brush(42, 3, 8, variant + 6);
      ctx.restore();
    }

    function roadside(distance) {
      const step = 8.7;
      const start = Math.max(-5, Math.floor((distance - 10) / step));
      for (let index = start + 19; index >= start; index -= 1) {
        const at = index * step + 3.6;
        const local = globalThis.TrilhasSim.districtAt(at);
        const depth = at - distance;
        // Back rows fill both margins up to the horizon and stay in place as they approach.
        treeside(5.1 + noise(index * 3.1 + 9) * 2.9, depth + 4.1, index + 131, local === 2 && index % 5 === 1);
        if (index % 2) treeside(8.6 + noise(index * 1.7 + 4) * 3.4, depth + 1.9, index + 207);
        treeside(-5.6 - noise(index * 2.3 + 15) * 3.6, depth + 3.3, index + 311, local === 2 && index % 3 === 0);
        if (index > start + 10) continue;
        if (local === 2) {
          treeside(-2.55 - noise(index + 20) * 0.40, depth + 2.65, index, index % 4 !== 2);
          treeside(-3.31 - noise(index + 61) * 0.50, depth + 0.5, index + 1, true);
          treeside(-2.45 - noise(index + 71) * 0.60, depth + 5.5, index + 4, index % 3 !== 0);
          if (index % 8 === 1) {
            gallery(depth, index);
          } else if (depth > -3.7) {
            const [x, y, scale] = project(-1.88 - noise(index) * 0.34, depth);
            brush(x, y, meter * scale * (0.28 + noise(index + 82) * 0.64), index);
          }
        } else if (index % 6 === 5 && index > 0) {
          treeside(-2.05, depth + 1.23, index);
          const [x, y, scale] = project(-2.32, Math.max(-3.8, depth + 3.1));
          brush(x, y, meter * scale * 0.63, index + 17);
        } else {
          house(at, distance, local);
        }
        if (index % 2 === 0) treeside(3.52 + noise(index + 1.2) * 1.0, depth + 0.72, index + 55, local === 2 && index % 6 === 2);
        if (index % 3 !== 2 && depth > -3.9) {
          const [x, y, scale] = project(3.24 + noise(index - 7) * 0.31, depth);
          brush(x, y, meter * scale * (0.25 + noise(index + 77) * 0.38), index + 7);
        }
      }
    }

    function vergeGrowth(distance, mining) {
      const spacing = 2.14;
      const first = Math.floor((distance - 4.2) / spacing);
      for (let index = first + 23; index >= first; index -= 1) {
        const z = index * spacing - distance + noise(index * 4.67) * 0.92;
        if (z < -4.12 || z > 43) continue;
        for (const side of [-1, 1]) {
          const edge = side < 0 ? -1.82 : 3.14;
          const [x, y, factor] = project(edge + side * noise(index * 11 + side) * 0.38, z);
          const size = meter * factor * (0.29 + noise(index * 5.3 + side) * 0.43);
          ellipse(x, y, size * 0.45, size * 0.13, "#3a30233d");
          for (let leaf = 0; leaf < (z > 22 ? 4 : 8); leaf += 1) {
            const rand = noise(index * 17 + leaf * 9.7 + side);
            const lean = (rand - 0.45) * size * 1.12;
            const bladeHeight = size * (0.24 + noise(index + leaf * 3.1) * (mining ? 0.64 : 0.52));
            const origin = x + (leaf - 3.5) * size * 0.07;
            const tip = origin + lean;
            const leafColor = LEAF_PALETTE[(leaf + Math.abs(index) + (mining ? 2 : 0)) % LEAF_PALETTE.length];
            polygon([[origin - size * 0.034, y], [origin + lean * 0.28, y - bladeHeight * 0.56],
              [tip, y - bladeHeight], [origin + lean * 0.54, y - bladeHeight * 0.46], [origin + size * 0.042, y]], leafColor);
            if (z < 12 && leaf % 2 === 0) line([[origin, y], [tip, y - bladeHeight]], "#e1ce8c76", Math.max(0.24, size * 0.022));
          }
          if (z < 20 && index % 3 === 0) {
            for (let spot = 0; spot < 3; spot += 1) {
              ellipse(x + size * (noise(index + spot * 2.6) - 0.5), y - size * (0.13 + spot * 0.12),
                size * 0.094, size * 0.052, FLOWER_PALETTE[(spot + Math.abs(index)) % FLOWER_PALETTE.length], -0.42);
            }
          }
        }
      }
    }

    function fence(distance) {
      const step = 2.5;
      const front = Math.floor((distance - 3.8) / step);
      for (let index = front + 24; index >= front; index -= 1) {
        const near = Math.max(-3.8, index * step - distance);
        const far = (index + 1) * step - distance;
        if (far <= near) continue;
        sidePanel(1.61, near, far, 0.19, 0.94, "#322f2660");
        sidePanel(1.61, near, far, 0.78, 0.84, "#d1bb8d");
        sidePanel(1.607, near, far, 0.72, 0.785, "#45463a");
        sidePanel(1.61, near, far, 0.27, 0.32, "#424438");
        for (let bar = 1; bar <= 4; bar += 1) {
          const depth = far - step * bar / 5;
          if (depth < near) continue;
          const a = project(1.607, depth, 0.24);
          const b = project(1.607, depth, 0.96);
          line([a, b], "#3b4035", Math.max(0.6, a[2] * width * 0.0048));
        }
        if (index * step - distance < -3.8) continue;
        const a = project(1.61, near);
        const b = project(1.61, near, 1.0);
        const size = Math.max(1, meter * a[2] * 0.215);
        polygon([[a[0] - size * 0.5, a[1]], [a[0] + size * 0.5, a[1]], [b[0] + size * 0.36, b[1]], [b[0] - size * 0.44, b[1]]], "#a9967c");
        polygon([[b[0] - size * 0.55, b[1]], [b[0] - size * 0.32, b[1] - size * 0.31], [b[0] + size * 0.45, b[1] - size * 0.31], [b[0] + size * 0.56, b[1]]], "#d9c4a1");
      }
    }

    // Poles and sagging wires beyond the railway, one every 11.6 m.
    function telegraph(distance) {
      const step = 11.6;
      const side = 3.36;
      const first = Math.floor((distance - 3.6) / step);
      let previous = null;
      for (let index = first + 8; index >= first; index -= 1) {
        const depth = index * step - distance;
        if (depth < -3.6) continue;
        const base = project(side, depth);
        const top = project(side, depth, 4.1);
        const unit = meter * base[2];
        const arm = [top[0], top[1] + unit * 0.34];
        const ends = [arm[0] - unit * 0.46, arm[0] + unit * 0.46];
        if (previous) {
          ctx.strokeStyle = "#2c262194";
          ctx.lineWidth = Math.max(0.5, unit * 0.014);
          for (let wire = 0; wire < 2; wire += 1) {
            const sag = (arm[1] + previous.arm[1]) * 0.5 + unit * 0.3;
            ctx.beginPath();
            ctx.moveTo(previous.ends[wire], previous.arm[1]);
            ctx.quadraticCurveTo((ends[wire] + previous.ends[wire]) * 0.5, sag, ends[wire], arm[1]);
            ctx.stroke();
          }
        }
        previous = { arm, ends };
        if (unit < 1.1) continue;
        line([base, top], "#3d3026", Math.max(0.8, unit * 0.085));
        line([[base[0] - unit * 0.018, base[1]], [top[0] - unit * 0.018, top[1]]], "#8a6f52", Math.max(0.4, unit * 0.026));
        line([[ends[0], arm[1]], [ends[1], arm[1]]], "#3a2e25", Math.max(0.7, unit * 0.06));
        for (const x of ends) ellipse(x, arm[1] - unit * 0.07, unit * 0.035, unit * 0.055, "#cfd9d2");
      }
    }

    // Aerial perspective: distant ground and far fronts take the colour of the air.
    function haze(blend) {
      const top = horizon - meter * 0.62 + cameraTravel * 0.3;
      const base = project(0, 30)[1];
      if (base <= top) return;
      const air = blend > 0.5 ? "205, 208, 214" : "243, 221, 182";
      const veil = ctx.createLinearGradient(0, top, 0, base);
      veil.addColorStop(0, "rgba(" + air + ", 0)");
      veil.addColorStop((horizon + cameraTravel * 0.3 - top) / (base - top), "rgba(" + air + ", 0.4)");
      veil.addColorStop(1, "rgba(" + air + ", 0)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, top, width, base - top);
    }

    function pool(side, depth, reach, color, strength) {
      if (depth < -3.6 || depth > 46) return;
      const [x, y, scale] = project(side, depth);
      const radius = meter * scale * reach;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.36);
      daylight.glow(0, 0, radius, color, strength);
      ctx.restore();
    }

    // Painted after the night veil: the road stays readable and the lamps light the ground.
    function nightLights(distance, blend, reducedMotion) {
      if (night < 0.04) return;
      ctx.save();
      ctx.globalAlpha = night * (0.07 + blend * 0.1);
      strip(-ROAD_EDGE, ROAD_EDGE, -4.4, 70, "#b9c8ea");
      ctx.restore();
      // The engine lights the sleepers ahead of it.
      const train = globalThis.TrilhasTrain;
      if (train) {
        const front = train.position(distance, reducedMotion).separation + 0.9;
        const reachTo = Math.max(-4, front - 13);
        if (front > -3.5 && front < 64) {
          const from = project(train.trackCenter, front);
          const to = project(train.trackCenter, reachTo);
          const beam = ctx.createLinearGradient(0, from[1], 0, to[1]);
          beam.addColorStop(0, "rgba(255, 226, 150, 0.5)");
          beam.addColorStop(1, "rgba(255, 226, 150, 0)");
          ctx.save();
          ctx.globalAlpha = night;
          polygon([project(train.trackCenter - 0.24, front), project(train.trackCenter + 0.24, front),
            project(train.trackCenter + 1.05, reachTo), project(train.trackCenter - 1.25, reachTo)], beam);
          ctx.restore();
        }
      }
      const step = 8.7;
      const start = Math.max(-5, Math.floor((distance - 10) / step));
      for (let index = start + 6; index >= start; index -= 1) {
        const at = index * step + 3.6;
        const depth = at - distance;
        if (globalThis.TrilhasSim.districtAt(at) === 2) {
          if (index % 8 !== 1) continue;
          const lantern = -2.78 + (index % 2 ? 1.31 : -1.38);
          pool(lantern + 0.5, depth - 0.2, 2.5, "#ffc878", night * 0.5);
          const [x, y, scale] = project(lantern, depth, 0.85);
          daylight.glow(x, y, meter * scale * 0.9, "#ffd591", night * 0.85);
        } else if (index % 4 === 1 && !(index % 6 === 5 && index > 0)) {
          const wall = -1.82 - noise(index * 7.1 + 0.5) * 0.22;
          pool(wall + 0.62, depth + 1.2, 2.3, "#ffc365", night * 0.46);
          const [x, y, scale] = project(wall + 0.16, depth + 1.2, 2.52);
          daylight.glow(x, y, meter * scale * 1.05, "#ffd591", night * 0.8);
        }
      }
    }

    // Tudo o que fica atrás dos itens e dos personagens, do céu à cerca.
    function paint(frame) {
      sync();
      const { distance, environment, light, reducedMotion } = frame;
      sun = light;
      const blend = miningBlend(distance);
      landscape(distance, blend);
      skyLife?.(environment);
      daylight.sky(environment, light);
      sceneryFloor(blend);
      if (blend < 0.5 && !panorama?.naturalWidth) church();
      trackBed(distance);
      road(distance);
      vergeGrowth(distance, blend > 0.5);
      sceneryFx?.(environment);
      roadside(distance);
      telegraph(distance);
      haze(blend);
      daylight.street(width, height, light);
      nightLights(distance, blend, reducedMotion);
      globalThis.TrilhasTrain?.draw(ctx, { project, distance, reducedMotion, night });
      fence(distance);
    }

    return { resize, paint };
  }

  globalThis.TrilhasScenes = Object.assign(globalThis.TrilhasScenes ?? {}, { "sao-joao": { create } });
})();
