(() => {
  "use strict";

  // Wood in town, stone slabs on the trail. Same shapes and the same warning marks.
  const DECKS = {
    wood: {
      ramp: [
        { side: "#80654a", shade: "#563d30", top: "#b18055" },
        { side: "#805637", shade: "#593d2d", top: "#c49a68" },
        { side: "#705239", shade: "#503b30", top: "#956c49" },
      ],
      marker: "#442918", seam: "#60453290", gleam: "#e9bd886e", light: "#e9b478", dark: "#4e372d",
      platform: { side: "#65493a", shade: "#3f352a", top: "#a98260" },
      plank: ["#604433", "#d8ac79"],
      front: ["#593c2d", "#976441", "#574132", "#bb8d5e", "#d7a77c"],
      edge: "#dfb68c",
    },
    stone: {
      ramp: [
        { side: "#8d837b", shade: "#5f5753", top: "#b9aea3" },
        { side: "#8a8078", shade: "#5d5551", top: "#cbbfb3" },
        { side: "#7d746d", shade: "#565050", top: "#a59b92" },
      ],
      marker: "#3f3936", seam: "#5a524e90", gleam: "#efe6da6e", light: "#e9ded0", dark: "#4c4643",
      platform: { side: "#6f6660", shade: "#4a4441", top: "#b5aa9f" },
      plank: ["#5c5450", "#ddd2c5"],
      front: ["#5a524d", "#928880", "#514a46", "#b7aca1", "#d6cabd"],
      edge: "#e4d9cc",
    },
  };
  const REACH = 8.6;
  const CAMERA_FOLLOW = 0.28;
  const CAMERA_LEAN = 0.022;
  const CAMERA_OPENING = 0.07;
  const TICKET_INK = { station: "#724527", town: "#94422e", mine: "#495238" };

  function noise(number) {
    const seed = Math.sin(number * 127.1 + 37.4) * 43758.5453;
    return seed - Math.floor(seed);
  }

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
    let shade;
    let lastRun;
    let lastPresentation;
    let cameraTravel = 0;
    let openingClose = 0;
    let openingPan = 0;
    // Sideways camera travel, in lanes. Near things slide more than far ones.
    let cameraSide = 0;
    // Lean of the picture while the runner crosses to another lane, in px of x per px of height.
    let cameraLean = 0;
    // Perspective reach. It shortens a little at full speed, which opens the view.
    let reach = REACH;
    // Measures shared with the scene module. publish() refreshes them.
    const view = {};
    let scene;
    const scenes = {};
    let sceneKit;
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

    const materialAtlas = loadPanorama("visual/pedras-e-materiais.webp");
    const animation = globalThis.TrilhasAnimation.create(ctx, loadPanorama);
    const figure = globalThis.TrilhasFigure.create(ctx);
    const relics = globalThis.TrilhasRelics.create(ctx, { polygon, line, ellipse, rectangle });
    const powers = globalThis.TrilhasPowers.create(ctx, { polygon, line, ellipse, rectangle, project });
    const daylight = globalThis.TrilhasDaylight.create(ctx);
    let night = 0;
    // Stamp drawings of every trail, by route and by the ticket id the rules use.
    const stampSets = {};
    for (const route of globalThis.TrilhasRoutes.list) {
      stampSets[route.id] = {};
      for (const { ticket: kind, icon } of route.stamps) {
        const d = document.querySelector("#ic-" + icon + " path").getAttribute("d");
        stampSets[route.id][kind] = new Path2D(d);
      }
    }
    let symbols = stampSets[globalThis.TrilhasSim.DEFAULT_ROUTE];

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
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      horizon = height * 0.293;
      foot = height * 0.78;
      center = width * 0.51;
      lane = width * 0.284;
      meter = Math.min(width * 0.151, height * 0.088);

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.imageSmoothingQuality = "low";
      shade = ctx.createRadialGradient(width * 0.49, height * 0.5, height * 0.24, width * 0.5, height * 0.49, height * 0.62);
      shade.addColorStop(0, "#21191100");
      shade.addColorStop(0.58, "#21191100");
      shade.addColorStop(1, "#18233847");
      publish();
      for (const made of Object.values(scenes)) made.resize();
    }

    function publish() {
      view.width = width;
      view.height = height;
      view.ratio = ratio;
      view.horizon = horizon;
      view.foot = foot;
      view.center = center;
      view.lane = lane;
      view.meter = meter;
      view.cameraTravel = cameraTravel;
      view.openingPan = openingPan;
      view.openingClose = openingClose;
      view.night = night;
      view.cameraSide = cameraSide;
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
      const scale = reach / (reach + depth);
      const cameraWeight = 0.27 + 0.73 * Math.min(1.25, scale);
      const y = horizon + (foot - horizon - altitude * meter) * scale + cameraTravel * cameraWeight;
      const x = center + (side - cameraSide) * lane * scale * (1 + openingClose * 0.18) + openingPan * cameraWeight
        + (foot - y) * cameraLean;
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


    function panel(left, right, depth, altitude, top, color) {
      polygon([
        project(left, depth, altitude), project(right, depth, altitude),
        project(right, depth, top), project(left, depth, top),
      ], color);
    }

    function sidePanel(side, near, far, bottom, top, color) {
      polygon([project(side, far, bottom), project(side, near, bottom), project(side, near, top), project(side, far, top)], color);
    }

    const obstacleKit = {
      project, polygon, line, rectangle, ellipse, trackFace, sidePanel, panel, laneLimits, stonePier,
      meter: () => meter,
    };
    const obstacleLooks = {
      city: globalThis.TrilhasObstacles.create(ctx, obstacleKit),
      trail: globalThis.TrilhasObstacles.create(ctx, obstacleKit, "trail"),
    };
    // Looks chosen by the scene of the current route. Sizes and positions never change.
    let obstacles = obstacleLooks.city;
    let variants = null;
    let routeId = globalThis.TrilhasSim.DEFAULT_ROUTE;
    let deck = DECKS.wood;
    let cars = wagons;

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
      ctx.save();
      ctx.scale(0.63, 0.63);
      ctx.translate(-12, -12);
      ctx.strokeStyle = TICKET_INK[type];
      ctx.lineWidth = 2.65;
      ctx.stroke(symbols[type]);
      ctx.restore();
    }

    function isWagon(item) {
      return item.kind === "wagonRoof" || item.kind === "wagonInside";
    }

    function collectible(item) {
      return item.kind === "shield" || item.kind === "sword" || item.kind === "magnet" || item.kind === "giant"
        || item.kind === "ticket" || item.kind === "nugget" || item.kind === "diamond";
    }

    function diamond(phase, reducedMotion) {
      ellipse(0, 1.3, 7.9, 2.75, "#231d2166");
      ctx.translate(0, -20 + (reducedMotion ? 0 : Math.sin(phase) * 1.9));
        polygon([[-15, -4], [-9, -12], [9, -12], [15, -4], [0, 13]], "#182d49");
        polygon([[-12.8, -4.2], [-8.1, -10.3], [8.2, -10.3], [12.9, -4.2], [0, 10.6]], "#3086b6");
        polygon([[-12.8, -4.2], [-3.5, -2.7], [0, 10.6]], "#64c5ee");
        polygon([[-3.5, -2.7], [4.3, -2.7], [0, 10.6]], "#b8f8f4");
        polygon([[4.3, -2.7], [12.9, -4.2], [0, 10.6]], "#436acc");
        polygon([[-12.8, -4.2], [-8.1, -10.3], [-3.9, -10.3], [-3.5, -2.7]], "#88e1f6");
        polygon([[-3.9, -10.3], [4.8, -10.3], [4.3, -2.7], [-3.5, -2.7]], "#e0fff4");
        polygon([[4.8, -10.3], [8.2, -10.3], [12.9, -4.2], [4.3, -2.7]], "#64cee7");
        line([[-8, -10.4], [4.4, -10.4]], "#f1ffff", 0.85);
      const gleam = Math.max(0, 1 - Math.abs(Math.sin(phase * 0.51)) * 10);
      if (!reducedMotion && gleam > 0.15) {
        ctx.globalAlpha *= gleam * 0.82;
        const x = 7.5;
        const y = -10.2;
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
        [start, start + item.ascent, 0, item.height, deck.ramp[0]],
        [start + item.ascent, plateau, item.height, item.height, deck.ramp[1]],
        [plateau, start + item.length, item.height, 0, deck.ramp[2]],
      ];
      // Edge markers identify the sides that do not accept a late lane change.
      for (const side of [left, right - 0.024]) {
        if (start + item.ascent > -3.9)
          trackFace(side, side + 0.024, Math.max(start, -3.9), start + item.ascent, 0, item.height, deck.marker);
      }
      const clipping = -4.38;
      for (let index = sections.length - 1; index >= 0; index -= 1) {
        const [entry, far, h1, h2, palette] = sections[index];
        const near = Math.max(clipping, entry);
        if (far <= near) continue;
        const heightAt = (depth) => h1 + (h2 - h1) * (depth - entry) / (far - entry);
        deckPiece(left, right, near, far, heightAt(near), h2, palette);
        for (let depth = far - 0.09; depth > near; depth -= 0.61) {
          const floor = heightAt(depth);
          line([project(left + 0.012, depth, floor + 0.026), project(right - 0.012, depth, floor + 0.026)], deck.seam, 0.9);
          const seam = Math.min(far, depth + 0.05);
          line([project(left + 0.018, seam, heightAt(seam) + 0.026),
            project(right - 0.018, seam, heightAt(seam) + 0.026)], deck.gleam, 0.83);
        }
        line([project(left + 0.009, near, heightAt(near) + 0.045),
          project(left + 0.009, far, h2 + 0.045)], deck.light, 1.45);
        line([project(right - 0.009, near, heightAt(near) + 0.045),
          project(right - 0.009, far, h2 + 0.045)], deck.dark, 1.42);
        const middle = (entry + far) * 0.5;
        if (index === 0) {
          for (const edge of [left, right - 0.038]) {
            trackFace(edge, edge + 0.038, near, far, h1 + 0.025, h2 + 0.025, "#ffe3a0");
            for (let z = far - 0.41; z > near; z -= 0.86) {
              trackFace(edge, edge + 0.038, z, z + 0.36, heightAt(z) + 0.03, heightAt(z + 0.36) + 0.03, "#603323");
            }
          }
        }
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
      deckPiece(left, right, near, far, top, top, deck.platform);
      for (let depth = far - 0.12; depth > near; depth -= 0.59) {
        line([project(left + 0.012, depth, top + 0.025), project(right - 0.012, depth, top + 0.025)], deck.plank[0], 1.04);
        line([project(left + 0.028, depth + 0.045, top + 0.031), project(right - 0.023, depth + 0.045, top + 0.031)], deck.plank[1], 0.9);
      }
      if (entry >= -4.38) {
        panel(left, right, near, 0, top, deck.front[0]);
        panel(left + 0.046, right - 0.047, near - 0.003, 0.08, top - 0.055, deck.front[1]);
        for (const fraction of [0.36, 0.67]) {
          const height = top * fraction;
          line([project(left, near, height), project(right, near, height)], deck.front[2], 1.3);
        }
        for (const edge of [left, right - 0.078]) {
          panel(edge, edge + 0.078, near - 0.008, 0.02, top, deck.front[3]);
        }
        panel(left, right, near - 0.013, Math.max(0.058, top - 0.13), top + 0.042, deck.front[4]);
      }
      line([project(left, near, top + 0.025), project(left, far, top + 0.025)], deck.edge, 1.43);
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

    // What this obstacle looks like in its district, if the trail gives it a look of its own.
    function variantOf(item) {
      const places = variants?.[item.kind];
      return places ? places[globalThis.TrilhasSim.districtAt(item.z, routeId)] : null;
    }

    // Drawing only: an obstacle that rolls towards the runner is seen further away than
    // it stands, and reaches her exactly where the rules have always kept it.
    function seenAt(item, distance, reducedMotion) {
      const ahead = item.z - distance;
      if (ahead <= 0 || reducedMotion) return item.z;
      const approach = variantOf(item)?.approach;
      return approach ? item.z + ahead * approach : item.z;
    }

    function entity(item, run, seconds, reducedMotion) {
      const distance = run.distance;
      const variant = variantOf(item)?.look;
      if (item.kind === "arch") {
        obstacles.arch(item, distance, run, variant);
        return;
      }
      const depth = seenAt(item, distance, reducedMotion) - distance;
      // Drawing only: the nuggets left by the train drop into place as they come near.
      const drop = item.bonus && !reducedMotion ? Math.max(0, depth - 14) * 0.11 : 0;
      const [x, y, factor] = project(item.lane, depth, (item.elevation ?? 0) + drop);
      const s = meter * factor / 34;
      ctx.save();
      ctx.translate(x, y);
      // Fill the same share of a lane in portrait and on shorter screens.
      const solid = item.kind === "crate" || item.kind === "barrier";
      ctx.scale(solid ? lane * factor / 64 : s, s);
      if (item.kind === "ticket") {
        ticket(item.ticket, (reducedMotion ? 0 : distance * 0.6) + item.z * 0.25);
      } else if (item.kind === "nugget") {
        // At night each nugget carries its own small light.
        if (night > 0.05) daylight.glow(0, -16, 27, "#ffdf80", night * 0.42);
        relics.gold(seconds * 4.1 + item.z * 0.47, reducedMotion);
      } else if (item.kind === "diamond") {
        diamond(seconds * 4.1 + item.z * 0.47, reducedMotion);
      } else if (item.kind === "shield") {
        relics.shield(seconds * 3.2, reducedMotion);
      } else if (item.kind === "sword" || item.kind === "magnet" || item.kind === "giant") {
        powers.pickup(item.kind, seconds, reducedMotion);
      } else if (item.kind === "crate") {
        obstacles.crate(variant);
      } else {
        obstacles.barrier(item, run, variant);
      }
      ctx.restore();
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
      const power = run.airAction === "jump" ? Math.min(1, run.jumpHeight / 1.22) : 0;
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

    function wolf(run, catchProgress, reducedMotion) {
      const catching = catchProgress !== null;
      const settle = catching ? smoothStep(catchProgress / 0.77) : 0;
      const lag = Number.isFinite(run.wolfLag) ? run.wolfLag : 1.7;
      const nearLimit = height * 0.906 - cameraTravel * 1.26;
      const screenLimit = reach * (1 - (foot - horizon) / (nearLimit - horizon));
      // Keep the same visible gap between the runners on an elevated deck.
      // Perspective would otherwise hide the animal behind Lia's legs.
      const base = Math.max(0.54, Math.min(lag, screenLimit));
      const rise = (run.wolfElevation ?? 0) * meter;
      const distanceBehind = base * (foot - horizon) / (foot - horizon - rise * (1 - base / reach));
      const depth = -distanceBehind * (1 - settle) - 0.05 * settle;
      const naturalX = Number.isFinite(run.wolfX) ? run.wolfX : run.playerX;
      const inside = run.wagonMode === "inside";
      const flank = run.playerX < -0.6 ? 1 : -1;
      const sideByLia = run.playerX + flank * (inside ? 0.24 : 0.34);
      const lateral = naturalX + (sideByLia - naturalX) * settle;
      const naturalElevation = run.wolfElevation ?? 0;
      const elevation = naturalElevation + ((run.elevation ?? 0) - naturalElevation) * settle;
      const [worldX, y, factor] = project(lateral, depth, elevation);
      const stride = (run.wolfStride ?? run.distance * 1.54) + (catching ? Math.min(catchProgress, 0.77) * 13.5 : 0);
      const size = Math.min(width * 0.268, height * 0.117) * (0.98 + (factor - 1) * 0.29);
      const margin = size * 0.22;
      const x = Math.max(margin, Math.min(width - margin, worldX));
      ellipse(x, y + 1, size * 0.18, size * 0.058, "#21212b8a");
      if (elevation < 0.15 && (!run.ended || settle < 0.91)) motionDust(x, y, size * 0.4, stride, true);
      ctx.save();
      ctx.translate(x, y);
      const turn = Math.atan2(1.65 * (run.wolfVelocity || 0), run.speed);
      const approach = catching ? (sideByLia - naturalX) * Math.sin(Math.PI * settle) * 0.43 : 0;
      const lean = (turn * 0.74 * (1 - settle) + approach) * (reducedMotion ? 0.35 : 1);
      if (!animation.pursuer(size, stride, lean, reducedMotion)) fallbackGuara(size, stride);
      ctx.restore();
    }

    function growth(run, reduced) {
      if (!run.giantTime) return 0;
      if (reduced) return 1;
      const age = globalThis.TrilhasSim.GIANT_SECONDS - run.giantTime;
      return smoothStep(Math.min(age, run.giantTime) / .25);
    }

    // Off-screen layer for the drawn figure, made on first use. Same pixels as the canvas.
    let figureLayer = null;

    // Paints the drawn figure alone, with no glow, and returns the box it covers in canvas pixels.
    function paintFigure(x, y, look, pose) {
      if (!figureLayer) {
        const layer = document.createElement("canvas");
        const layerCtx = layer.getContext("2d");
        figureLayer = { canvas: layer, ctx: layerCtx, figure: globalThis.TrilhasFigure.create(layerCtx) };
      }
      const { canvas: layer, ctx: layerCtx } = figureLayer;
      if (layer.width !== canvas.width || layer.height !== canvas.height) {
        layer.width = canvas.width;
        layer.height = canvas.height;
      }
      const size = pose.size;
      const left = Math.max(0, Math.floor((x - size * 0.8) * ratio));
      const top = Math.max(0, Math.floor((y - size * 1.25) * ratio));
      const right = Math.min(canvas.width, Math.ceil((x + size * 0.8) * ratio));
      const bottom = Math.min(canvas.height, Math.ceil((y + size * 0.2) * ratio));
      if (right <= left || bottom <= top) return null;
      layerCtx.setTransform(1, 0, 0, 1, 0, 0);
      layerCtx.clearRect(left, top, right - left, bottom - top);
      layerCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      layerCtx.translate(x, y);
      figureLayer.figure.draw(look, pose);
      layerCtx.setTransform(1, 0, 0, 1, 0, 0);
      return { x: left, y: top, w: right - left, h: bottom - top };
    }

    function player(run, landing, catchProgress, reducedMotion, seconds, character) {
      const elevation = run.elevation ?? 0;
      const stumble = catchProgress === null ? 0 : smoothStep(catchProgress / 0.38);
      // Elevation and clearance can change abruptly at an edge. Their sum stays continuous.
      const lift = run.jumpHeight * (1 - stumble);
      const [x, y] = project(run.playerX, 0, elevation + lift);
      const [, floor] = project(run.playerX, 0, elevation);
      const jumpHeight = floor - y;
      const phase = run.stride;
      const swing = Math.sin(phase) * (1 - stumble);
      const airborne = jumpHeight > 2;
      const crouching = (run.ducking || stumble > 0.3) && !airborne;
      const growing = growth(run, reducedMotion);
      const size = Math.min(width * 0.469, height * 0.232) * (1 + openingClose * 0.26) * (1 + 2 * growing);
      const s = size / 118;
      ellipse(x, floor + 1, 19 * s + jumpHeight * 0.07, 4.9 * s,
        airborne ? "#24273755" : "#2024338f");
      if (!airborne && !run.ended) motionDust(x, floor, 24 * s, phase, elevation > 0.1);
      const flank = run.playerX < -0.6 ? 1 : -1;
      const lean = run.lean * (reducedMotion ? 0.043 : 0.103) * (1 - stumble) + swing * 0.018 - flank * stumble * 0.17;
      // The drawn figure reads the same moments the painted sheets do.
      const pose = {
        size, swing, airborne, crouching, lean, landing,
        stride: phase,
        verticalSpeed: run.verticalSpeed,
        falling: run.airAction === "fall" || !!run.diving,
        duckTime: run.ducking ? run.duckTime : 1,
        reduced: reducedMotion,
      };
      // The drawn figure is made of many shapes. Under the giant glow each would get its own
      // halo, so it is painted once on a layer and the glow goes around the whole silhouette.
      let painted;
      if (growing > 0) {
        // The giant is solid with a bright outline. Only over the track ahead she turns
        // to glass, so tickets and hazards stay readable for the whole power.
        const lanes = [project(-1.56, 0.4), project(1.56, 0.4), project(1.56, 150), project(-1.56, 150)];
        const trace = () => {
          ctx.moveTo(lanes[0][0], lanes[0][1]);
          for (const [px, py] of lanes.slice(1)) ctx.lineTo(px, py);
          ctx.closePath();
        };
        for (const glass of [false, true]) {
          ctx.save();
          ctx.beginPath();
          if (!glass) ctx.rect(0, 0, width, height);
          trace();
          ctx.clip("evenodd");
          if (glass) ctx.globalAlpha *= 1 - 0.62 * growing;
          ctx.shadowColor = "#fff1b8";
          ctx.shadowBlur = size * 0.035 * growing;
          body();
          ctx.restore();
        }
      } else body();
      if (run.magnetPulse) powers.pull(run, x, y - size * (crouching ? .34 : .58), reducedMotion);

      function body() {
        ctx.save();
        ctx.translate(x, y);
        if (run.giantTime) powers.giantFeet(size, seconds, reducedMotion);
        else if (run.shieldCharges > 0) relics.aura(size, crouching, seconds, reducedMotion);
        const armed = !run.giantTime && !run.ended && (run.swordCharges > 0 || run.impact?.effect === "slash");
        const hand = armed ? (dx, dy) => {
          ctx.save();
          ctx.rotate(lean);
          ctx.translate(dx, dy);
          powers.wield(run, size, reducedMotion, run.playerX > .54);
          ctx.restore();
        } : null;
        const rendered = animation.player(run, size, lean, landing, airborne, crouching, reducedMotion, hand, character);
        if (!rendered && growing > 0) {
          // The giant never holds the sword. Both passes copy the same painted layer.
          if (painted === undefined) painted = paintFigure(x, y, character.figure, pose);
          if (painted) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(figureLayer.canvas, painted.x, painted.y, painted.w, painted.h,
              painted.x, painted.y, painted.w, painted.h);
            ctx.restore();
          }
        } else if (!rendered) {
          // No painted sheet yet, or it is still loading.
          const grip = figure.draw(character.figure, pose);
          if (hand) {
            ctx.save();
            ctx.translate(grip[0], grip[1]);
            powers.wield(run, size, reducedMotion, run.playerX > .54);
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    const FLOAT_TONES = { gold: "#ffd66b", gem: "#9fe9f7", ticket: "#fff0c9", card: "#ffb45e" };

    // Feedback for a pickup: the points rise from the runner and fly to the score.
    // The game keeps the list short. With reduced motion they only fade in place.
    function floaters(list, seconds, target, reducedMotion) {
      if (!list?.length) return;
      const life = reducedMotion ? 0.6 : 0.85;
      const size = Math.max(14, Math.min(width * 0.052, 23));
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const item of list) {
        const age = (seconds - item.born) / life;
        if (!(age >= 0 && age < 1)) continue;
        const [startX, startY] = project(item.side, 0, item.lift + 1.6);
        const rise = smoothStep(age / 0.32);
        const travel = reducedMotion || !target ? 0 : smoothStep((age - 0.36) / 0.64);
        const fromX = startX + (item.slot - 1) * size * 1.15;
        const fromY = startY - rise * size * 1.5;
        const x = fromX + ((target?.[0] ?? fromX) - fromX) * travel;
        const y = fromY + ((target?.[1] ?? fromY) - fromY) * travel;
        const grow = (item.tone === "card" ? 1.3 : item.tone === "gold" ? 1 : 1.15) * (1 - travel * 0.38);
        ctx.globalAlpha = Math.min(1, age / 0.08) * (1 - smoothStep((age - 0.82) / 0.18));
        ctx.font = "850 " + (size * grow).toFixed(1) + "px system-ui, sans-serif";
        ctx.lineWidth = size * grow * 0.24;
        ctx.strokeStyle = "#16292e";
        ctx.strokeText(item.text, x, y);
        ctx.fillStyle = FLOAT_TONES[item.tone] ?? FLOAT_TONES.gold;
        ctx.fillText(item.text, x, y);
        if (travel > 0 && travel < 1) {
          // One spark trails each number on its way up: at most one per floater.
          ellipse(x - (target[0] - fromX) * 0.05, y - (target[1] - fromY) * 0.05, size * 0.13, size * 0.13, ctx.fillStyle);
        }
      }
      ctx.restore();
    }

    function draw(run, presentation = {}) {
      const { distance } = run;
      const { catchProgress = null, introProgress = null, landing = 0, reducedMotion = false, seconds = 0 } = presentation;
      // The runner changes the drawing only. Rules never read this choice.
      const character = globalThis.TrilhasCharacters.byId(presentation.character);
      openingClose = introProgress === null || reducedMotion ? 0 : 1 - smoothStep(introProgress);
      openingPan = width * openingClose * (0.09 - 0.12 * smoothStep((introProgress ?? 0) / 0.74));
      // Drawing only: the camera follows part of the lane change. Rules never read it.
      cameraSide = reducedMotion ? 0 : run.playerX * CAMERA_FOLLOW;
      cameraLean = reducedMotion ? 0 : (run.lane - run.playerX) * CAMERA_LEAN;
      const pace = Math.max(0, Math.min(1, (run.speed - 13) / 14));
      reach = REACH * (reducedMotion ? 1 : 1 - pace * CAMERA_OPENING);
      const jumpTravel = catchProgress === null && run.airAction === "jump"
        ? smoothStep(run.jumpHeight / 1.36) : 0;
      const landingPulse = Math.sin(landing * Math.PI) * landing;
      const bump = catchProgress === null ? 0 : Math.sin(catchProgress * 20) * Math.max(0, 0.62 - catchProgress * 2.7);
      cameraTravel = reducedMotion ? 0 : (-jumpTravel * 0.46 + landingPulse * 0.30 + bump * 0.52) * Math.min(20, height * 0.027)
        - height * openingClose * 0.064;
      // Follow the larger silhouette on a roof or in a jump without cropping her head.
      cameraTravel += growth(run, reducedMotion) * (run.elevation + run.jumpHeight) * meter * .86;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      lastRun = run;
      lastPresentation = presentation;
      // The trail picks the scene and the look of the hazards. It never changes their sizes.
      const route = globalThis.TrilhasScenes[run.route] ? run.route : globalThis.TrilhasSim.DEFAULT_ROUTE;
      scene = sceneFor(route);
      const skin = scene.skin ?? {};
      obstacles = obstacleLooks[skin.obstacles] ?? obstacleLooks.city;
      routeId = route;
      variants = globalThis.TrilhasRoutes?.byId(route).variants ?? null;
      deck = DECKS[skin.deck] ?? DECKS.wood;
      cars = skin.wagon ?? wagons;
      symbols = stampSets[route] ?? stampSets[globalThis.TrilhasSim.DEFAULT_ROUTE];
      const environment = {
        width, height, horizon, seconds, distance, reducedMotion,
        cameraShift: cameraTravel,
        district: globalThis.TrilhasSim.districtAt(distance, route),
      };
      const light = globalThis.TrilhasDaylight.phase(distance);
      night = light.night;
      publish();
      scene.paint({ distance, environment, light, reducedMotion, seconds });
      jumpEffects(run, landing, catchProgress, reducedMotion);

      const visible = run.entities
        .filter((item) => item.z + (item.length ?? 0) > distance - 3.9 && item.z < distance + (isWagon(item) ? 124 : globalThis.TrilhasSim.PICKUP_RANGE))
        .map((item) => [seenAt(item, distance, reducedMotion), item])
        .sort((a, b) => b[0] - a[0])
        .map((pair) => pair[1]);
      for (const item of visible) {
        if (item.kind === "gap") obstacles.gap(item, distance);
        if (item.kind === "ramp") ramp(item, distance);
        if (item.kind === "platform") platform(item, distance);
      }
      const raised = visible.filter(isWagon);
      const wagonCollectibles = new Map();
      for (const item of visible) {
        if (!collectible(item) || !(item.elevation > 0)) continue;
        const car = raised.find((candidate) => candidate.lane === item.lane && item.z > candidate.z && item.z < candidate.z + candidate.length);
        if (car) wagonCollectibles.set(item, car);
      }
      for (const item of visible) {
        if (isWagon(item)) {
          const exposure = cars.draw(item, run);
          if (exposure <= 0) continue;
          ctx.save();
          ctx.globalAlpha *= exposure;
          for (const [pickup, car] of wagonCollectibles) {
            if (car === item && pickup.z >= distance - 3.25) entity(pickup, run, seconds, reducedMotion);
          }
          ctx.restore();
        } else if (!walkable(item) && !wagonCollectibles.has(item) && item.z >= distance) {
          entity(item, run, seconds, reducedMotion);
        }
      }
      wolf(run, catchProgress, reducedMotion);
      player(run, landing, catchProgress, reducedMotion, seconds, character);
      if (run.impact) {
        const [x, y] = project(run.impact.x, 0, run.elevation);
        ctx.save();
        ctx.translate(x, y);
        const baseSize = Math.min(width * 0.469, height * 0.232);
        if (run.impact.effect !== "smash") powers.wave(baseSize, run.impact.age, reducedMotion, run.impact.effect);
        if (run.impact.effect !== "stomp" || globalThis.TrilhasSim.isBreakable(run.impact.kind)) {
          relics.burst(baseSize, run.impact.age / 0.48, reducedMotion, run.impact.kind);
        }
        ctx.restore();
      }
      for (const item of visible) {
        if (!walkable(item) && !wagonCollectibles.has(item) && item.z < distance && item.z > distance - 3.45) {
          entity(item, run, seconds, reducedMotion);
        }
        if (isWagon(item) && item.id === run.wagonId && run.wagonMode === "inside") cars?.drawOverlay?.(item, run);
      }
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
      if (openingClose > 0) {
        ctx.save();
        ctx.globalAlpha *= openingClose * 0.78;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
      if (catchProgress === null) floaters(presentation.floaters, seconds, presentation.scoreAt, reducedMotion);
    }

    // Each scene paints everything behind the items and the runners. It is built on first use.
    sceneKit = {
      ctx, view, project, polygon, line, ellipse, rectangle, strip, panel, sidePanel, trackFace,
      materialPanel, materialTile, texturedGround, materialAtlas, daylight, skyLife, sceneryFx,
      deckPiece, stonePier, laneLimits, climbingArrow,
      loadImage: loadPanorama,
    };

    function sceneFor(route) {
      if (!scenes[route]) {
        scenes[route] = globalThis.TrilhasScenes[route].create(sceneKit);
        scenes[route].resize();
      }
      return scenes[route];
    }

    // Measures first: a scene builds its gradients from them.
    resize();
    scene = sceneFor(globalThis.TrilhasSim.DEFAULT_ROUTE);
    // project is exposed for the tests of the camera. The game only calls resize and draw.
    return { resize, draw, project };
  }

  globalThis.TrilhasRender = { createRenderer };
})();
