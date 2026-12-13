(() => {
  "use strict";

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
  const TICKET_INK = { station: "#724527", town: "#94422e", mine: "#495238" };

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

  function createRenderer(canvas) {
    const ctx = canvas.getContext("2d", { alpha: false });
    let width = 1;
    let height = 1;
    let ratio = 1;
    let horizon = 0;
    let foot = 0;
    let center = 0;
    let lane = 0;
    let meter = 0;
    let sky;
    let stone;
    let stoneLight;
    let terrainPlate;
    let ground;
    let mineGround;
    let warmLight;
    let shade;
    let lastRun;
    let lastPresentation;
    let cameraTravel = 0;
    let openingClose = 0;
    let openingPan = 0;
    const skyLife = globalThis.TrilhasSky?.create(ctx);
    const sceneryFx = globalThis.TrilhasSceneryFx?.create(ctx, project);

    function loadPanorama(file) {
      if (typeof Image !== "function") return null;
      const image = new Image();
      image.addEventListener("load", () => {
        if (lastRun) draw(lastRun, lastPresentation);
      });
      image.src = file;
      return image;
    }

    const panorama = loadPanorama("visual/campo-das-vertentes.webp");
    const miningPanorama = loadPanorama("visual/serra-do-lenheiro.webp");
    const materialAtlas = loadPanorama("visual/pedras-e-materiais.webp");
    const liaSprites = loadPanorama("visual/lia-correndo.png");
    const liaActions = loadPanorama("visual/lia-acoes.png");
    const wolfSprites = loadPanorama("visual/guara-correndo.png");

    function materialTile(index) {
      if (!materialAtlas?.naturalWidth) return null;
      const halfWidth = Math.floor(materialAtlas.naturalWidth / 2);
      const halfHeight = Math.floor(materialAtlas.naturalHeight / 2);
      const inset = 2;
      return [index % 2 * halfWidth + inset, Math.floor(index / 2) * halfHeight + inset, halfWidth - 2 * inset, halfHeight - 2 * inset];
    }

    const wagons = globalThis.TrilhasWagons?.create(ctx, project, () => {
      if (lastRun) draw(lastRun, lastPresentation);
    });

    function resize() {
      const box = canvas.getBoundingClientRect();
      width = Math.max(1, box.width);
      height = Math.max(1, box.height);
      const pixelBudget = width <= 460 ? 540000 : 790000;
      ratio = Math.min(globalThis.devicePixelRatio || 1, 1.56, Math.sqrt(pixelBudget / (width * height)));
      terrainPlate = null;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      horizon = height * 0.293;
      foot = height * 0.78;
      center = width * 0.51;
      lane = width * 0.284;
      meter = Math.min(width * 0.151, height * 0.088);

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.imageSmoothingQuality = "low";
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
      shade = ctx.createRadialGradient(width * 0.49, height * 0.5, height * 0.24, width * 0.5, height * 0.49, height * 0.62);
      shade.addColorStop(0, "#21191100");
      shade.addColorStop(0.58, "#21191100");
      shade.addColorStop(1, "#18233847");
    }

    function polygon(points, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.closePath();
      ctx.fill();
    }

    function line(points, color, size = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.stroke();
    }

    function ellipse(x, y, rx, ry, fill, angle = 0) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), angle, 0, Math.PI * 2);
      ctx.fill();
    }

    function rectangle(x, y, w, h, r, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fill();
    }

    function project(side, depth, altitude = 0) {
      const scale = 8.6 / (8.6 + depth);
      const cameraWeight = 0.27 + 0.73 * Math.min(1.25, scale);
      const x = center + side * lane * scale * (1 + openingClose * 0.18) + openingPan * cameraWeight;
      const y = horizon + (foot - horizon - altitude * meter) * scale + cameraTravel * cameraWeight;
      return [x, y, scale];
    }

    function strip(left, right, near, far, fill) {
      polygon([project(left, far), project(right, far), project(right, near), project(left, near)], fill);
    }


    function polygonPath(points) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
    }

    function drawTextureTriangle(source, triangle, origin, dx, dy) {
      ctx.save();
      polygonPath(triangle);
      ctx.clip();
      ctx.transform(dx[0], dx[1], dy[0], dy[1], origin[0], origin[1]);
      ctx.drawImage(materialAtlas, ...source, 0, 0, 1, 1);
      ctx.restore();
    }

    function materialPanel(index, points, opacity = 1) {
      const source = materialTile(index);
      if (!source || !opacity) return;
      const [a, b, c, d] = points;
      ctx.save();
      ctx.globalAlpha *= opacity;
      const dx = [b[0] - a[0], b[1] - a[1]];
      const dy = [d[0] - a[0], d[1] - a[1]];
      if (Math.hypot(a[0] + dx[0] + dy[0] - c[0], a[1] + dx[1] + dy[1] - c[1]) < 0.55) {
        drawTextureTriangle(source, points, a, dx, dy);
      } else {
        drawTextureTriangle(source, [a, b, d], a, dx, dy);
        drawTextureTriangle(source, [b, c, d], [b[0] + d[0] - c[0], b[1] + d[1] - c[1]],
          [c[0] - d[0], c[1] - d[1]], [c[0] - b[0], c[1] - b[1]]);
      }
      ctx.restore();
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

    function texturedGround(index, left, right, near, far, distance, span, opacity = 1) {
      const source = materialTile(index);
      if (!source) return false;
      const [sx, sy, sw, sh] = source;
      const bounds = [project(left, far), project(right, far), project(right, near), project(left, near)];
      ctx.save();
      polygonPath(bounds);
      ctx.clip();
      ctx.globalAlpha *= opacity;

      for (let depth = near; depth < far - 0.002;) {
        const world = distance + depth;
        const nextTile = Math.floor(world / span + 0.000001) + 1;
        const start = (world - (nextTile - 1) * span) / span;
        const step = (index === 0 ? 0.44 : 0.89) + Math.max(0, depth) * 0.15;
        const limit = Math.min(far, depth + step, nextTile * span - distance);
        const portion = (limit - depth) / span;
        const [x, yNear] = project(left, depth);
        const [end] = project(right, depth);
        const [, yFar] = project(left, limit);
        if (portion > 0.0001 && yNear > yFar) {
          ctx.drawImage(materialAtlas, sx, sy + sh * Math.max(0, 1 - start - portion),
            sw, sh * portion, x - 0.3, yFar - 0.24, end - x + 0.6, yNear - yFar + 0.45);
        }
        depth = limit;
      }
      ctx.restore();
      return true;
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
      const drift = Math.sin(distance * 0.004) * (imageWidth - width) * 0.055 + openingPan * 0.12;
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
      if (texturedGround(0, -ROAD_EDGE, ROAD_EDGE, -4.4, 138, distance, 6.4)) {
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

    function panel(left, right, depth, altitude, top, color) {
      polygon([
        project(left, depth, altitude), project(right, depth, altitude),
        project(right, depth, top), project(left, depth, top),
      ], color);
    }

    function sidePanel(side, near, far, bottom, top, color) {
      polygon([project(side, far, bottom), project(side, near, bottom), project(side, near, top), project(side, far, top)], color);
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
      line([project(ridge, farEdge, top + pitch), project(ridge, nearEdge, top + pitch)], "#dda27e", 1.25);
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
        const edge = twoFloors ? -0.93 : -1.19 - noise(lot + 6) * 0.24;
        polygon([project(side, near), project(side, far), project(edge, far + 2.16), project(edge + 0.13, near + 1.85)],
          "#48392e29");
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
        panel(outer, side, near - 0.005, 0, top, "#404b6a32");
        panel(outer, side, near - 0.005, 0.018, 0.36, "#796d57");
        panel(outer, side, near - 0.006, 0.36, 0.425, "#b49a77");
        panel(outer, side, near - 0.006, top - 0.18, top - 0.105, trim);
        if (near < 28) {
          for (const fraction of [0.27, 0.68]) {
            const x = outer + (side - outer) * fraction;
            windowFront(x - 0.087, x + 0.087, near - 0.015, 0.78, 1.87, accent);
            if (twoFloors) windowFront(x - 0.095, x + 0.095, near - 0.015, 3.18, 4.38, accent);
          }
        }
      }
      sidePanel(side + 0.003, near, far, top - 0.34, top, "#77534229");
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
        ellipse(x, y, s * 0.030, s * 0.046, "#e6b166");
      }
      eaves(side, outer, near, far, top, pitch, lot);
      flowerPot(side + 0.08, rawNear + span * 0.27, lot);
      if (lot % 3 === 1) flowerPot(side + 0.12, rawNear + span * 0.84, lot + 3);
    }

    function treeside(side, depth, index, rock = false) {
      if (depth < -4.1 || depth > 71) return;
      const shape = noise(index * 5.75 + 124);
      const [x, y, scale] = project(side, depth);
      const size = meter * scale * (0.49 + shape * 0.77);
      if (rock) {
        const outer = [
          [x - size * 0.88, y], [x - size * 0.75, y - size * 0.62],
          [x - size * 0.45, y - size * 0.91], [x + size * 0.19, y - size * 0.86],
          [x + size * 0.56, y - size * 0.63], [x + size * 0.74, y - size * 0.15], [x + size * 0.61, y],
        ];
        polygon(outer, "#776e5c");
        polygon([outer[1], outer[2], outer[3], outer[4], [x + size * 0.15, y - size * 0.52],
          [x - size * 0.29, y - size * 0.56]], "#b8a387");
        polygon([outer[0], outer[1], [x - size * 0.32, y - size * 0.51], [x - size * 0.06, y - size * 0.22],
          [x + size * 0.09, y]], "#918772");
        line([[x - size * 0.65, y - size * 0.36], [x, y - size * 0.42], [x + size * 0.47, y - size * 0.32]],
          "#554c42", Math.max(0.42, size * 0.029));
        return;
      }
      ellipse(x + size * 0.30, y, size * 0.67, size * 0.13, "#382a2053", 0.17);
      const trunk = Math.max(0.75, size * 0.086);
      const bend = (shape - 0.5) * size * 0.68;
      line([[x, y], [x - bend * 0.83, y - size * 0.64], [x - bend, y - size * 0.93]], "#51412e", trunk);

      for (let leaf = 0; leaf < 13; leaf += 1) {
        const hash = index * 3.1 + leaf * 6.2;
        const offset = -0.66 + noise(hash) * 1.32;
        const level = 0.69 + noise(hash + 6) * 0.89;
        const w = 0.16 + noise(hash + 5.6) * 0.35;
        ellipse(x + (offset * size) - bend, y - level * size, size * w, size * (0.115 + w * 0.54),
          LEAF_PALETTE[(leaf + index) % LEAF_PALETTE.length], offset * 0.35);
      }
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
      for (let index = start + 10; index >= start; index -= 1) {
        const at = index * step + 3.6;
        const local = globalThis.TrilhasSim.districtAt(at);
        const depth = at - distance;
        if (local === 2) {
          treeside(-2.55 - noise(index + 20) * 0.40, depth + 2.65, index, index % 4 !== 2);
          treeside(-3.31 - noise(index + 61) * 0.50, depth + 0.5, index + 1, true);
          if (index % 4 === 1) {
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

    function crate() {
      ellipse(2, 0, 20, 4.5, "#4c342a5f");
      polygon([[-20, -17], [15, -17], [19, -12], [18, -1], [-18, -1]], "#855036");
      polygon([[-20, -17], [-14, -22], [18, -22], [21, -17]], "#c28a54");
      polygon([[-16, -18], [-12, -21], [16, -21], [18, -18]], "#774a31");
      for (const fruit of [[-10, "#dc8f43"], [-3, "#dcb96b"], [5, "#af5938"], [11, "#c57442"]]) {
        ellipse(fruit[0], -21.2, 5.1, 4, fruit[1]);
        ellipse(fruit[0] - 1.2, -22.5, 1.4, 1, "#fff1ac82");
      }
      for (const y of [-17, -11, -5]) {
        rectangle(-19, y, 38, 4.7, 0.6, "#ae7045");
        line([[-16, y + 0.8], [16, y + 0.8]], "#d6985d", 0.65);
      }
      for (const x of [-17.5, 13.4]) {
        rectangle(x, -18.5, 4.6, 19, 0.65, "#c18957");
        ellipse(x + 2.3, -14.2, 0.7, 0.7, "#61432e");
        ellipse(x + 2.3, -3.4, 0.7, 0.7, "#61432e");
      }
    }

    function barrier() {
      ellipse(0, 0, 21, 4.7, "#4c342a61");
      for (const x of [-17, 13]) {
        rectangle(x - 2.4, -1.6, 9, 2.7, 0.6, "#654734");
        rectangle(x, -44, 5, 44, 0.9, "#804d36");
        line([[x + 0.8, -43], [x + 0.8, -1]], "#c08a58", 0.86);
      }
      rectangle(-21, -42, 42, 16, 1.8, "#573e30");
      rectangle(-20, -41, 40, 13, 1.5, "#a5543e");
      for (let stripe = -15; stripe < 19; stripe += 11) {
        polygon([[stripe, -40], [stripe + 6, -40], [stripe, -29], [stripe - 6, -29]], "#e9bc7d");
      }
      rectangle(-18, -22, 36, 4.2, 0.8, "#a06c46");
      line([[-14, -19], [15, -27]], "#754b37", 1.45);
      ellipse(-16.2, -35, 0.85, 0.85, "#684332");
      ellipse(16.4, -35, 0.85, 0.85, "#684332");
    }

    function ticket(type, phase) {
      ellipse(0, 1, 12, 3.6, "#5b402b65");
      ctx.translate(0, -22 + Math.sin(phase) * 2.7);
      ctx.rotate(Math.cos(phase) * 0.115 - 0.09);
      ellipse(0, 1, 21, 15, "#f6d58437");
      const silhouette = [[-16, -8], [-13, -10], [13, -10], [16, -8], [16, -3], [13, 0], [16, 3], [16, 8], [13, 10], [-13, 10], [-16, 8], [-16, 3], [-13, 0], [-16, -3]];
      polygon(silhouette.map(([x, y]) => [x + 0.7, y + 1.2]), "#79502d");
      polygon(silhouette, "#edbd68");
      rectangle(-11.3, -7.5, 22.6, 15, 2.6, "#d3984f");
      rectangle(-10.5, -6.7, 21, 13.4, 2.8, "#edc87b");
      line([[-10.6, -6], [10.6, -6]], "#ffe5a2", 0.73);
      const ink = TICKET_INK[type];
      if (type === "station") {
        rectangle(-5.1, -4.15, 10.2, 7.6, 1.55, ink);
        rectangle(-3.3, -2.9, 6.6, 3.05, 0.67, "#edc87b");
        line([[-4.3, 5], [-2.4, 2.55]], ink, 1.05);
        line([[4.3, 5], [2.4, 2.55]], ink, 1.05);
      } else if (type === "town") {
        polygon([[-6.3, -0.4], [0, -5.6], [6.3, -0.4], [4.9, -0.4], [4.9, 4.95], [-4.9, 4.95], [-4.9, -0.4]], ink);
        rectangle(-1.15, 0.25, 2.3, 4.6, 0.6, "#edc87b");
      } else {
        line([[-4.7, 4.45], [3.7, -4.35]], ink, 2.15);
        line([[-0.8, -4.8], [3.7, -4.2], [5.6, -0.15]], ink, 1.45);
        ellipse(-4.9, -0.6, 1.01, 1.01, ink);
      }
    }

    function isWagon(item) {
      return item.kind === "wagonRoof" || item.kind === "wagonInside";
    }

    function collectible(item) {
      return item.kind === "ticket" || item.kind === "nugget" || item.kind === "diamond";
    }

    function treasure(kind, phase, reducedMotion) {
      const diamond = kind === "diamond";
      ellipse(0, 1.3, diamond ? 7.9 : 8.8, 2.75, "#231d2166");
      const hover = reducedMotion ? 0 : Math.sin(phase) * 1.9;
      ctx.translate(0, (diamond ? -20 : -15) + hover);
      if (diamond) {
        polygon([[-15, -4], [-9, -12], [9, -12], [15, -4], [0, 13]], "#182d49");
        polygon([[-12.8, -4.2], [-8.1, -10.3], [8.2, -10.3], [12.9, -4.2], [0, 10.6]], "#3086b6");
        polygon([[-12.8, -4.2], [-3.5, -2.7], [0, 10.6]], "#64c5ee");
        polygon([[-3.5, -2.7], [4.3, -2.7], [0, 10.6]], "#b8f8f4");
        polygon([[4.3, -2.7], [12.9, -4.2], [0, 10.6]], "#436acc");
        polygon([[-12.8, -4.2], [-8.1, -10.3], [-3.9, -10.3], [-3.5, -2.7]], "#88e1f6");
        polygon([[-3.9, -10.3], [4.8, -10.3], [4.3, -2.7], [-3.5, -2.7]], "#e0fff4");
        polygon([[4.8, -10.3], [8.2, -10.3], [12.9, -4.2], [4.3, -2.7]], "#64cee7");
        line([[-8, -10.4], [4.4, -10.4]], "#f1ffff", 0.85);
      } else {
        ctx.rotate(reducedMotion ? -0.08 : -0.08 + Math.cos(phase) * 0.11);
        polygon([[-13, -1], [-8.2, -8.5], [-2, -9.8], [1.8, -12], [8.8, -9.2], [11.7, -4],
          [12.9, 1.8], [7.8, 6.4], [-1.6, 8], [-11.4, 4.8]], "#58311e");
        polygon([[-11.4, -1], [-7.3, -7.4], [2.1, -10.2], [7.6, -8.2], [10.3, -3.6],
          [11, 1.5], [6.7, 4.7], [-1.5, 6.4], [-10, 3.9]], "#c1792b");
        polygon([[-11.4, -1], [-7.3, -7.4], [-2, -8.7], [-3.4, -1.9], [-7.2, 1.2]], "#f6bc55");
        polygon([[-3.4, -1.9], [-2, -8.7], [2.1, -10.2], [7.6, -8.2], [5.7, -4.1], [0.5, -1.3]], "#ffe088");
        polygon([[-7.2, 1.2], [-3.4, -1.9], [0.5, -1.3], [5.7, -4.1], [6.9, 0.5], [2.6, 3.5], [-1.8, 4.2]], "#e79b30");
        polygon([[6.9, 0.5], [10.3, -3.6], [11, 1.5], [6.7, 4.7], [2.6, 3.5]], "#a85322");
        line([[-5.6, -6.8], [-2.9, -7.5], [0.3, -7.9]], "#fff4be", 1.05);
      }
      const gleam = Math.max(0, 1 - Math.abs(Math.sin(phase * 0.51)) * 10);
      if (!reducedMotion && gleam > 0.15) {
        ctx.globalAlpha *= gleam * 0.82;
        const x = diamond ? 7.5 : -3.7;
        const y = diamond ? -10.2 : -8;
        const span = 2.3 + 2.1 * gleam;
        polygon([[x - span, y], [x - 0.8, y - 0.7], [x, y - span], [x + 0.8, y - 0.7],
          [x + span, y], [x + 0.8, y + 0.7], [x, y + span], [x - 0.8, y + 0.7]], "#fffdf0");
      }
    }

    function walkable(item) {
      return item.kind === "gap" || item.kind === "ramp" || item.kind === "platform" || isWagon(item);
    }

    function trackFace(left, right, near, far, low, high, material) {
      polygon([
        project(left, far, high), project(right, far, high),
        project(right, near, low), project(left, near, low),
      ], material);
    }

    function laneLimits(item, inset) {
      return [item.lane - 0.5 + inset, item.lane + 0.5 - inset];
    }

    function gap(item, distance) {
      const entry = item.z - distance;
      const near = Math.max(-4.39, entry);
      const far = entry + item.length;
      if (far <= near) return;
      const [left, right] = laneLimits(item, 0.026);
      const pit = -item.height;
      const rim = [project(left, near), project(right, near), project(right, far), project(left, far)];
      polygon(rim, "#342c24");

      // Keep every face of the excavation inside the footprint of the missing stones.
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(...rim[0].slice(0, 2));
      for (const [x, y] of rim.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.clip();
      trackFace(left, right, near, far, pit, pit, "#4b4234");
      polygon([project(left, near), project(left, far), project(left, far, pit), project(left, near, pit)], "#6e5842");
      polygon([project(right, near), project(right, far), project(right, far, pit), project(right, near, pit)], "#413629");
      panel(left, right, far, pit, 0, "#644f3e");
      for (const stratum of [0.25, 0.48, 0.74]) {
        const altitude = pit * stratum;
        line([
          project(left, far, altitude),
          project(left + 0.27, far, altitude + stratum * 0.04),
          project(right - 0.31, far, altitude - stratum * 0.06),
          project(right, far, altitude + stratum * 0.02),
        ], stratum > 0.5 ? "#b48e6469" : "#211e1a84", 1);
      }
      for (let index = 0; index < 5; index += 1) {
        const salt = item.z * 0.13 + index * 37.6;
        const point = left + 0.10 + (right - left - 0.20) * noise(salt);
        const depth = Math.max(near, entry + item.length * (0.17 + noise(salt + 2) * 0.68));
        const [x, y, scale] = project(point, depth, pit + 0.03);
        ellipse(x, y, meter * scale * 0.12, meter * scale * 0.031, index % 2 ? "#7a6251" : "#2b2721", 0.15);
      }
      if (entry >= -4.39) {
        trackFace(left, right, near, Math.min(far, near + item.length * 0.40), 0, pit * 0.35, "#201a155e");
      }
      ctx.restore();

      line([project(left, near), project(left, far), project(right, far), project(right, near)], "#d9a878", 1.40);
      if (entry >= -4.37) {
        trackFace(left, right, Math.max(-4.39, entry - 0.31), entry, 0.017, 0.017, "#766351");
        line([project(left, entry, 0.02), project(right, entry, 0.02)], "#f0b96d", 1.5);
      }
      trackFace(left, right, far, far + 0.29, 0.016, 0.016, "#9f805e");
      line([project(left, far, 0.025), project(right, far, 0.025)], "#efd4a2", 1.15);
    }

    function deckPiece(left, right, near, far, h1, h2, colors) {
      polygon([project(left, near), project(left, far), project(left, far, h2), project(left, near, h1)], colors.side);
      polygon([project(right, near), project(right, far), project(right, far, h2), project(right, near, h1)], colors.shade);
      trackFace(left, right, near, far, h1, h2, colors.top);
    }

    function climbingArrow(lane, depth, height, ascent) {
      const [x, y, scale] = project(lane, depth, height + 0.019);
      const size = meter * scale;
      const sign = ascent ? -1 : 1;
      polygon([
        [x - size * 0.30, y + sign * size * 0.035], [x, y + sign * size * 0.13],
        [x + size * 0.30, y + sign * size * 0.035], [x + size * 0.26, y - sign * size * 0.03],
        [x, y + sign * size * 0.035], [x - size * 0.26, y - sign * size * 0.03],
      ], "#f6d88f");
    }

    function ramp(item, distance) {
      const start = item.z - distance;
      const [left, right] = laneLimits(item, 0.042);
      const plateau = start + item.length - item.descent;
      const sections = [
        [start, start + item.ascent, 0, item.height, { side: "#80654a", shade: "#563d30", top: "#b18055" }],
        [start + item.ascent, plateau, item.height, item.height, { side: "#805637", shade: "#593d2d", top: "#c49a68" }],
        [plateau, start + item.length, item.height, 0, { side: "#705239", shade: "#503b30", top: "#956c49" }],
      ];
      const clipping = -4.38;
      for (let index = sections.length - 1; index >= 0; index -= 1) {
        const [entry, far, h1, h2, palette] = sections[index];
        const near = Math.max(clipping, entry);
        if (far <= near) continue;
        const heightAt = (depth) => h1 + (h2 - h1) * (depth - entry) / (far - entry);
        deckPiece(left, right, near, far, heightAt(near), h2, palette);
        for (let depth = far - 0.09; depth > near; depth -= 0.61) {
          const floor = heightAt(depth);
          line([project(left + 0.012, depth, floor + 0.026), project(right - 0.012, depth, floor + 0.026)], "#60453290", 0.9);
          const seam = Math.min(far, depth + 0.05);
          line([project(left + 0.018, seam, heightAt(seam) + 0.026),
            project(right - 0.018, seam, heightAt(seam) + 0.026)], "#e9bd886e", 0.83);
        }
        line([project(left + 0.009, near, heightAt(near) + 0.045),
          project(left + 0.009, far, h2 + 0.045)], "#e9b478", 1.45);
        line([project(right - 0.009, near, heightAt(near) + 0.045),
          project(right - 0.009, far, h2 + 0.045)], "#4e372d", 1.42);
        const middle = (entry + far) * 0.5;
        if (index !== 1 && middle > near) climbingArrow(item.lane, middle, heightAt(middle), index === 0);
      }
    }

    function platform(item, distance) {
      const entry = item.z - distance;
      const near = Math.max(-4.38, entry);
      const far = entry + item.length;
      if (far <= near) return;
      const [left, right] = laneLimits(item, 0.049);
      const top = item.height;
      deckPiece(left, right, near, far, top, top, { side: "#65493a", shade: "#3f352a", top: "#a98260" });
      for (let depth = far - 0.12; depth > near; depth -= 0.59) {
        line([project(left + 0.012, depth, top + 0.025), project(right - 0.012, depth, top + 0.025)], "#604433", 1.04);
        line([project(left + 0.028, depth + 0.045, top + 0.031), project(right - 0.023, depth + 0.045, top + 0.031)], "#d8ac79", 0.9);
      }
      if (entry >= -4.38) {
        panel(left, right, near, 0, top, "#593c2d");
        panel(left + 0.046, right - 0.047, near - 0.003, 0.08, top - 0.055, "#976441");
        for (const fraction of [0.36, 0.67]) {
          const height = top * fraction;
          line([project(left, near, height), project(right, near, height)], "#574132", 1.3);
        }
        for (const edge of [left, right - 0.078]) {
          panel(edge, edge + 0.078, near - 0.008, 0.02, top, "#bb8d5e");
        }
        panel(left, right, near - 0.013, Math.max(0.058, top - 0.13), top + 0.042, "#d7a77c");
      }
      line([project(left, near, top + 0.025), project(left, far, top + 0.025)], "#dfb68c", 1.43);
      const middle = (entry + far) * 0.5;
      if (middle > near) climbingArrow(item.lane, middle, top, true);
    }

    function stonePier(left, right, near, far, height) {
      const thickness = 0.11;
      const [base, upper] = [Math.max(0.22, height * 0.36), height * 0.75];
      sidePanel(left, near, far, 0, height, "#9c8169");
      sidePanel(right, near, far, 0, height, "#5b4a40");
      panel(left, right, near, 0, height, "#c7a789");
      panel(left - 0.026, right + 0.027, near, 0, thickness, "#9e7b62");
      panel(left - 0.022, right + 0.022, near, height - thickness, height, "#d1b795");
      for (const cut of [base, upper]) {
        line([project(left, near, cut), project(right, near, cut)], "#7c6553", 1.0);
      }
    }

    function arch(item, distance) {
      const entry = item.z - distance;
      const near = Math.max(-4.38, entry);
      const far = entry + item.length;
      if (far <= near) return;
      const [left, right] = laneLimits(item, 0.027);
      const clear = item.height;
      const crown = clear + 0.39;
      const thickness = 0.087;
      const inset = Math.min(far, near + 0.43);
      const end = Math.max(near, far - 0.40);
      trackFace(left + thickness * 0.75, right - thickness * 0.55, near, far, 0.006, 0.006, "#2c201875");
      stonePier(left, left + thickness, end, far, crown);
      stonePier(right - thickness, right, end, far, crown);
      sidePanel(left, near, far, clear, crown, "#aa856a");
      sidePanel(right, near, far, clear, crown, "#5c493b");
      trackFace(left, right, near, far, crown, crown, "#ba997a");
      for (let seam = far - 0.25; seam > near + 0.025; seam -= 0.48) {
        line([project(left, seam, crown + 0.03), project(right, seam, crown + 0.03)], "#e7c69f8c", 0.83);
      }
      if (entry < -4.38) return;
      stonePier(left, left + thickness, near, inset, crown);
      stonePier(right - thickness, right, near, inset, crown);
      const bevel = (right - left) * 0.19;
      polygon([
        project(left, near, crown), project(right, near, crown),
        project(right, near, clear - 0.07), project(right - bevel, near, clear + 0.044),
        project(left + bevel, near, clear + 0.044), project(left, near, clear - 0.07),
      ], "#cfab86");
      panel(left - 0.018, right + 0.018, near - 0.007, crown - 0.076, crown + 0.023, "#e4be96");
      panel(item.lane - 0.22, item.lane + 0.22, near - 0.01, clear + 0.08, crown - 0.08, "#81382a");
      const [px, py, scale] = project(item.lane, near - 0.02, clear + 0.24);
      const size = Math.max(1, meter * scale);
      for (const dx of [-0.18, 0.18]) {
        line([[px + size * (dx - 0.122), py - size * 0.061],
          [px + size * dx, py + size * 0.050], [px + size * (dx + 0.122), py - size * 0.061]], "#ffe0a0", Math.max(0.6, size * 0.06));
      }
    }


    function entity(item, distance, seconds, reducedMotion) {
      if (item.kind === "arch") {
        arch(item, distance);
        return;
      }
      const depth = item.z - distance;
      const [x, y, factor] = project(item.lane, depth, item.elevation ?? 0);
      const s = meter * factor / 34;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      if (item.kind === "ticket") {
        ticket(item.ticket, (reducedMotion ? 0 : distance * 0.6) + item.z * 0.25);
      } else if (item.kind === "nugget" || item.kind === "diamond") {
        treasure(item.kind, seconds * 4.1 + item.z * 0.47, reducedMotion);
      } else if (item.kind === "crate") {
        crate();
      } else {
        barrier();
      }
      ctx.restore();
    }

    function leg(x, swing, behind, airborne, crouching) {
      const stride = crouching ? 3.4 : 5.5;
      const heelX = x + swing * stride + (airborne ? (behind ? -6 : 7) : 0);
      const heelY = crouching ? 53 - Math.abs(swing) * 3 : (behind ? 48 : 52) - Math.abs(swing) * 9 - (airborne ? (behind ? 7 : 12) : 0);
      const kneeX = x + swing * 3 + (airborne ? 2 : 0) + (crouching ? (behind ? -4 : 8) : 0);
      const kneeY = crouching ? 39 : 29;
      const upper = behind ? "#535339" : "#626348";
      const skin = behind ? "#ae6942" : "#c98754";
      ctx.lineCap = "round";
      line([[x, 17], [kneeX, kneeY]], upper, 12);
      line([[kneeX, kneeY + 1], [heelX, heelY - 2]], skin, 8.3);
      ctx.save();
      ctx.translate(heelX, heelY);
      ctx.rotate(swing * 0.36 + (behind ? -0.15 : 0.1));
      rectangle(-4.9, -4.4, 10, 10.1, 3.4, "#dfc6a1");
      rectangle(-4.9, 1.0, 10.3, 4.65, 1.8, "#f3dfbc");
      line([[-3.4, 3.2], [3.3, 3.2]], "#ab896c", 0.7);
      ctx.restore();
    }

    function arm(side, swing, dark, crouching) {
      const elbow = [side * ((crouching ? 14 : 19) + Math.abs(swing) * 2), 4 + swing * 4];
      const hand = crouching ? [side * (12 + swing * 2), 19 + swing * 5] : [side * (20 + swing * 4), 12 + swing * 10];
      ctx.lineCap = "round";
      line([[side * 10, -10], elbow], dark ? "#914936" : "#b45f43", 9);
      line([[elbow[0], elbow[1] - 1], hand], dark ? "#aa6641" : "#c58252", 6.05);
      ellipse(hand[0], hand[1] + 0.9, 3.65, 4.05, dark ? "#ad6b45" : "#c78454", side * 0.18);
    }

    function hairPuff(x, y) {
      ellipse(x, y, 8.8, 7.5, "#342b25", x < 0 ? -0.27 : 0.27);
      for (let i = 0; i < 5; i += 1) {
        const angle = i * 1.25 + x * 0.2;
        ellipse(x + Math.sin(angle) * 4.1, y + Math.cos(angle) * 3.7, 3.35, 2.9, i % 2 ? "#443027" : "#4a3429", angle);
      }
      ellipse(x * 0.67, y - 2.1, 1.6, 3.3, "#ae704f", x < 0 ? -0.5 : 0.5);
    }


    function spriteFrame(image, count, frame, height, lean = 0, horizontalScale = 1) {
      if (!image?.naturalWidth || !image.naturalHeight) return false;
      const frameWidth = image.naturalWidth / count;
      const frameHeight = image.naturalHeight;
      const scale = height / frameHeight;
      const displayWidth = frameWidth * scale * horizontalScale;
      ctx.rotate(lean);
      ctx.drawImage(image, frameWidth * frame, 0, frameWidth, frameHeight,
        -displayWidth * 0.5, -height * 0.98, displayWidth, height);
      return true;
    }

    function gaitPhase(angle, count) {
      const cycle = (angle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      return Math.min(count - 1, Math.floor(cycle * count / (Math.PI * 2)));
    }

    function motionDust(x, y, size, phase, soft) {
      const lift = (Math.sin(phase * 2) + 1) * 0.5;
      for (let index = 0; index < 4; index += 1) {
        const edge = (index - 1.5) * (0.22 + lift * 0.14);
        const fill = soft ? "#ccb99036" : "#ddbf8b3b";
        ellipse(x + size * edge, y - size * lift * index * 0.034,
          size * (0.035 + lift * 0.043), size * (0.017 + lift * 0.018), fill);
      }
    }

    function fallbackGuara(size, stride) {
      ctx.scale(size / 80, size / 80);
      const lift = Math.sin(stride) * 4.5;
      const red = ctx.createLinearGradient(-20, -55, 21, -26);
      red.addColorStop(0, "#e9a761");
      red.addColorStop(0.42, "#bd5c2d");
      red.addColorStop(1, "#753f2c");
      const hindLegs = [[-12, -31, -14, -4 + lift], [13, -31, 16, -5 - lift]];
      const foreLegs = [[-6, -52, -8, -19 - lift], [7, -54, 11, -19 + lift]];
      for (const [index, [x, y, pawX, pawY]] of [...foreLegs, ...hindLegs].entries()) {
        const kneecap = [x + Math.sin(index * 2 + stride) * 3.4, (y + pawY) * 0.51];
        line([[x, y], kneecap, [pawX, pawY]], index % 2 ? "#292722" : "#3d352d", index > 1 ? 5.7 : 4.9);
        line([[x, y], kneecap], index % 2 ? "#9c4a2e" : "#cc703c", index > 1 ? 6.1 : 5.2);
        ellipse(pawX, pawY + 0.8, 3.2, 1.9, "#272925", -0.25);
      }
      polygon([[-6, -61], [8, -61], [16, -43], [17, -31], [8, -23], [-9, -23], [-17, -32], [-16, -43]], red);
      polygon([[-5, -61], [4, -63], [6, -50], [4, -37], [-1, -32], [-4, -45]], "#423029");
      ellipse(-0.5, -63, 9.3, 7.8, "#a95631");
      polygon([[-8, -62], [-16, -80], [-7, -76], [-3, -66]], "#a65b35");
      polygon([[4, -65], [11, -79], [14, -80], [10, -63]], "#8f4b32");
      polygon([[-9, -67], [-13, -76], [-8, -73], [-5, -65]], "#dec19b");
      polygon([[6, -65], [11, -75], [12, -76], [9, -66]], "#c39a76");
      const tailX = Math.sin(stride * 0.68) * 8.9 + 7;
      line([[2, -29], [tailX * 0.6, -21], [tailX, -8]], "#9b5c3c", 7.5);
      line([[tailX * 0.84, -13], [tailX, -8]], "#e0d3b5", 5.7);
    }

    function smoothStep(value) {
      const t = Math.max(0, Math.min(1, value));
      return t * t * (3 - 2 * t);
    }

    function jumpEffects(run, landing, catchProgress, reducedMotion) {
      if (reducedMotion) return;
      const power = Math.min(1, run.jumpHeight / 1.22);
      if (catchProgress === null && power > 0.14) {
        ctx.save();
        ctx.globalAlpha = power * 0.52;
        for (let index = 0; index < 8; index += 1) {
          const side = index % 2 === 0 ? -1 : 1;
          const drift = (run.distance * 0.21 + index * 0.381) % 1;
          const depth = 16 - drift * 19;
          const edge = side * (1.20 + noise(index * 2.8) * 0.29);
          const first = project(edge, depth + 0.90 + power * 1.1);
          const second = project(edge, depth);
          line([first, second], index % 3 === 1 ? "#98d3d4" : "#ffe4a0", Math.max(0.7, second[2] * 1.24));
        }
        ctx.restore();
      }

      const catchDust = catchProgress === null ? 0 : Math.max(0, 1 - catchProgress * 2.75);
      const intensity = Math.max(landing, catchDust * 0.85);
      if (intensity < 0.02) return;
      const [x, floor] = project(run.playerX, 0, run.elevation ?? 0);
      const travel = 1 - intensity;
      ctx.save();
      ctx.globalAlpha = intensity * 0.65;
      for (let i = 0; i < 9; i += 1) {
        const offset = i - 4;
        const spread = width * (0.008 + travel * 0.016);
        const radius = width * (0.004 + noise(i * 9.8) * 0.007);
        ellipse(x + offset * spread, floor - Math.sin(i * 1.44) * travel * radius * 2.4,
          radius, radius * 0.49, i % 3 ? "#eac492" : "#fff1c5", offset * 0.23);
      }
      ctx.restore();
    }

    function wolf(run, catchProgress) {
      const catching = catchProgress !== null;
      const settle = catching ? smoothStep(catchProgress / 0.77) : 0;
      const lag = Number.isFinite(run.wolfLag) ? run.wolfLag : 1.7;
      const nearLimit = height * 0.869 - cameraTravel * 1.26;
      const screenLimit = Math.min(1.79, 8.6 * (1 - (foot - horizon) / (nearLimit - horizon)));
      const distanceBehind = Math.max(0.54, Math.min(lag, screenLimit));
      const depth = -distanceBehind * (1 - settle) - 0.05 * settle;
      const naturalX = Number.isFinite(run.wolfX) ? run.wolfX : run.playerX;
      const inside = run.wagonMode === "inside";
      const trailX = naturalX + (inside ? 0.14 : 0.37 + openingClose * 0.13);
      const flank = run.playerX < -0.6 ? 1 : -1;
      const sideByLia = run.playerX + flank * (inside ? 0.24 : 0.34);
      const lateral = trailX + (sideByLia - trailX) * settle;
      const naturalElevation = run.wolfElevation ?? 0;
      const elevation = naturalElevation + ((run.elevation ?? 0) - naturalElevation) * settle;
      const [worldX, y, factor] = project(lateral, depth, elevation);
      const stride = (run.wolfStride ?? run.distance * 1.54) + (catching ? Math.min(catchProgress, 0.77) * 13.5 : 0);
      const size = Math.min(width * 0.286, height * 0.137) * (0.97 + (factor - 1) * 0.49 + openingClose * 0.23);
      const margin = size * 0.44;
      const x = Math.max(margin, Math.min(width - margin, worldX));
      const stepBob = Math.abs(Math.sin(stride)) * 1.55 * (1 - settle);
      ellipse(x, y + 1, size * 0.29, size * 0.089, "#21212b8a");
      if (elevation < 0.15 && (!run.ended || settle < 0.91)) motionDust(x, y, size * 0.4, stride, true);
      ctx.save();
      ctx.translate(x, y - stepBob);
      if (catching && flank > 0 && catchProgress > 0.45) ctx.scale(-1, 1);
      const lean = (run.playerX - naturalX) * 0.085 * (1 - settle);
      if (!spriteFrame(wolfSprites, 4, gaitPhase(stride, 4), size, lean)) fallbackGuara(size, stride);
      ctx.restore();
    }

    function player(run, landing, catchProgress, reducedMotion) {
      const elevation = run.elevation ?? 0;
      const stumble = catchProgress === null ? 0 : smoothStep(catchProgress / 0.38);
      const lift = run.jumpHeight * (reducedMotion ? 1 : 1.48) * (1 - stumble);
      const [x, y] = project(run.playerX, 0, elevation + lift);
      const [, floor] = project(run.playerX, 0, elevation);
      const jumpHeight = floor - y;
      const phase = run.stride;
      const swing = Math.sin(phase) * (1 - stumble);
      const airborne = jumpHeight > 2;
      const crouching = (run.ducking || stumble > 0.3) && !airborne;
      const heightFactor = crouching ? 0.61 : 1;
      const bob = airborne ? 0 : Math.abs(swing) * 1.4;
      const size = Math.min(width * 0.469, height * 0.232) * (1 + openingClose * 0.26);
      const s = size / 118;
      ellipse(x, floor + 1, 19 * s + jumpHeight * 0.07, 4.9 * s,
        airborne ? "#24273755" : "#2024338f");
      if (!airborne && !run.ended) motionDust(x, floor, 24 * s, phase, elevation > 0.1);
      const flank = run.playerX < -0.6 ? 1 : -1;
      const lean = (run.lane - run.playerX) * 0.097 * (1 - stumble) + swing * 0.018 - flank * stumble * 0.17;
      const squash = reducedMotion ? 0 : landing * 0.10;
      const spriteHeight = size * (1 - squash) * (1 - stumble * 0.065);
      ctx.save();
      ctx.translate(x, y - bob * s * 0.67);
      const rendered = (airborne || crouching)
        ? spriteFrame(liaActions, 2, crouching ? 1 : 0, spriteHeight * (crouching ? 0.67 : 0.96), lean, crouching ? 1.28 : 1)
        : spriteFrame(liaSprites, 4, gaitPhase(phase, 4), spriteHeight, lean, 1 + squash * 0.82);
      ctx.restore();
      if (rendered) return;
      ctx.save();
      ctx.translate(x, y - (56 * heightFactor + bob) * s);
      ctx.scale(s * (crouching ? 1.17 : 1), s * heightFactor);
      ctx.rotate(lean + (crouching ? 0.10 : 0));
      leg(-7, swing, true, airborne, crouching);
      leg(7, -swing, false, airborne, crouching);
      arm(-1, -swing, true, crouching);
      arm(1, swing, false, crouching);

      polygon([[-13, 11], [13, 11], [14, 26], [4, 29], [0, 25], [-3, 29], [-14, 26]], "#686549");
      line([[-10, 24], [-3, 25]], "#91845b", 0.95);
      line([[6, 25], [12, 23]], "#8a7b56", 0.95);
      const jacket = ctx.createLinearGradient(-14, -9, 16, 15);
      jacket.addColorStop(0, "#d6895a");
      jacket.addColorStop(0.34, "#bd6948");
      jacket.addColorStop(1, "#914531");
      polygon([[-9, -15], [9, -15], [15, -8], [15.5, 13], [10, 19], [-10, 18], [-15, 13], [-15, -8]], jacket);
      line([[-11, -11], [-13, -4], [-12, 8], [-9, 13]], "#e6a47589", 0.82);
      line([[-13, 14], [-7, 15], [-2, 17], [8, 17]], "#d1835a", 1);
      line([[-9, -12], [-12, 12]], "#5f5540", 2.65);
      line([[9, -12], [12, 12]], "#443e2c", 2.65);
      const backpack = ctx.createLinearGradient(-10, -7, 10, 17);
      backpack.addColorStop(0, "#8a8d5b");
      backpack.addColorStop(0.55, "#6b704b");
      backpack.addColorStop(1, "#4a4d35");
      rectangle(-11.7, -8, 23.2, 26.1, 4.7, "#3d422e");
      rectangle(-10.5, -7.3, 20.1, 23.4, 3.65, backpack);
      rectangle(-9.1, -5.75, 18.5, 15.2, 2.75, "#6e724e");
      line([[-7.6, -5.6], [5.2, -5.7], [7.2, -5.2]], "#a4a571ab", 0.92);
      line([[-8, 6], [6, 8], [8.5, 6.6]], "#a79664", 1.04);
      rectangle(-3.1, 2.8, 6.5, 5.9, 2.65, "#bd9958");
      ellipse(0.2, 5.5, 1.35, 1.21, "#e8bc72");
      line([[-7.8, 12], [-3.4, 12.4]], "#807956", 0.78);
      line([[6.7, 11.7], [7.8, 13.5], [7.5, 15.1]], "#343d2c", 0.88);

      rectangle(-4.4, -25, 8.8, 12.6, 2.8, "#b9784d");
      ellipse(-0.3, -31, 13.1, 13.5, "#b67a50");
      ellipse(-12.5, -29.5, 3.3, 4.25, "#b5734a");
      ellipse(12.3, -29.2, 3.1, 4.2, "#c38252");
      ellipse(-0.5, -34.4, 14.2, 12.3, "#362b24", -0.035);
      ellipse(-1.75, -29, 11.8, 8.8, "#3a2d25", 0.04);
      hairPuff(-13, -25.6);
      hairPuff(13, -25.3);
      for (const [hx, hy, angle] of [[-6.2, -40, -0.7], [-2.1, -42, -0.45], [2.7, -41.2, 0.34], [6, -37.9, 0.65], [0, -36.7, 0.26]]) {
        ellipse(hx, hy, 3.5, 1.35, "#594033", angle);
      }
      ctx.restore();
    }


    function draw(run, presentation = {}) {
      const { distance } = run;
      const { catchProgress = null, introProgress = null, landing = 0, reducedMotion = false, seconds = 0 } = presentation;
      openingClose = introProgress === null || reducedMotion ? 0 : 1 - smoothStep(introProgress);
      openingPan = width * openingClose * (0.09 - 0.12 * smoothStep((introProgress ?? 0) / 0.74));
      const jumpTravel = catchProgress === null ? Math.min(1, run.jumpHeight / 1.23) : 0;
      const bump = catchProgress === null ? 0 : Math.sin(catchProgress * 20) * Math.max(0, 0.62 - catchProgress * 2.7);
      cameraTravel = reducedMotion ? 0 : (jumpTravel - landing * 0.59 + bump * 0.52) * Math.min(25, height * 0.035)
        - height * openingClose * 0.064;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      lastRun = run;
      lastPresentation = presentation;
      const blend = miningBlend(distance);
      const environment = {
        width, height, horizon, seconds, distance, reducedMotion,
        cameraShift: cameraTravel,
        district: globalThis.TrilhasSim.districtAt(distance),
      };
      landscape(distance, blend);
      skyLife?.(environment);
      sceneryFloor(blend);
      if (blend < 0.5 && !panorama?.naturalWidth) church();
      trackBed(distance);
      road(distance);
      vergeGrowth(distance, blend > 0.5);
      sceneryFx?.(environment);
      roadside(distance);
      globalThis.TrilhasTrain?.draw(ctx, { project, distance });
      fence(distance);
      jumpEffects(run, landing, catchProgress, reducedMotion);

      const visible = run.entities
        .filter((item) => item.z + (item.length ?? 0) > distance - 3.9 && item.z < distance + (isWagon(item) ? 124 : 72))
        .sort((a, b) => b.z - a.z);
      for (const item of visible) {
        if (item.kind === "gap") gap(item, distance);
        if (item.kind === "ramp") ramp(item, distance);
        if (item.kind === "platform") platform(item, distance);
      }
      const cars = visible.filter(isWagon);
      const wagonCollectibles = new Map();
      for (const item of visible) {
        if (!collectible(item) || !(item.elevation > 0)) continue;
        const car = cars.find((candidate) => candidate.lane === item.lane && item.z > candidate.z && item.z < candidate.z + candidate.length);
        if (car) wagonCollectibles.set(item, car);
      }
      for (const item of visible) {
        if (isWagon(item)) {
          wagons?.draw(item, run);
          for (const [pickup, car] of wagonCollectibles) {
            if (car === item && pickup.z >= distance - 3.25) entity(pickup, distance, seconds, reducedMotion);
          }
        } else if (!walkable(item) && !wagonCollectibles.has(item) && item.z >= distance) {
          entity(item, distance, seconds, reducedMotion);
        }
      }
      wolf(run, catchProgress);
      player(run, landing, catchProgress, reducedMotion);
      for (const item of visible) {
        if (!walkable(item) && !wagonCollectibles.has(item) && item.z < distance && item.z > distance - 3.45) {
          entity(item, distance, seconds, reducedMotion);
        }
        if (isWagon(item) && item.id === run.wagonId && run.wagonMode === "inside") wagons?.drawOverlay?.(item, run);
      }
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
      if (openingClose > 0) {
        ctx.save();
        ctx.globalAlpha *= openingClose * 0.78;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    resize();
    return { resize, draw };
  }

  globalThis.TrilhasRender = { createRenderer };
})();
