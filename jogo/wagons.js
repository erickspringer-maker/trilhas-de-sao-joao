(() => {
  "use strict";

  const NEAR = -3.65;
  const HALF = 0.455;
  const WALKWAY = 0.388;
  const DEFAULT_HEADROOM = 1.8;
  const MATERIALS = { side: [0, 0], roof: [1, 0], floor: [0, 1], interior: [1, 1] };

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const mix = (first, second, fraction) => first + (second - first) * fraction;

  function create(ctx, project, repaint) {
    let atlas;
    let viewWidth = Infinity;
    let viewHeight = Infinity;
    if (typeof Image === "function") {
      atlas = new Image();
      if (typeof repaint === "function") atlas.addEventListener("load", repaint, { once: true });
      atlas.src = "visual/vagoes-materiais.webp";
    }

    function polygon(points, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
      ctx.closePath();
      ctx.fill();
    }

    function line(points, color, size) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
      ctx.stroke();
    }

    function clippedPatch(points, map, source, strength) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha *= strength;
      ctx.transform(...map);
      ctx.drawImage(atlas, ...source, 0, 0, 1, 1);
      ctx.restore();
    }

    function mapPatch([a, b, c, d], material, u0, u1, v0, v1, strength) {
      const [column, row] = MATERIALS[material];
      const tileWidth = atlas.naturalWidth * 0.5;
      const tileHeight = atlas.naturalHeight * 0.5;
      const source = [
        column * tileWidth + 2 + u0 * (tileWidth - 4),
        row * tileHeight + 2 + v0 * (tileHeight - 4),
        (u1 - u0) * (tileWidth - 4),
        (v1 - v0) * (tileHeight - 4),
      ];
      if (!(source[2] > 0 && source[3] > 0)) return;
      const mismatch = Math.abs(b[0] + d[0] - a[0] - c[0]) + Math.abs(b[1] + d[1] - a[1] - c[1]);
      if (mismatch < 1.35) {
        clippedPatch([a, b, c, d],
          [b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]], source, strength);
        return;
      }
      clippedPatch([a, b, c], [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1], a[0], a[1]], source, strength);
      clippedPatch([a, c, d], [c[0] - d[0], c[1] - d[1], d[0] - a[0], d[1] - a[1], a[0], a[1]], source, strength);
    }

    // Corners are [lateral offset, altitude] at each end of the face.
    // Subdivide in depth so the texture follows perspective as it passes the camera.
    function face(lane, from, to, first, second, color, texture) {
      const visibleStart = Math.max(from, NEAR);
      if (!(to > visibleStart)) return;

      function edge(depth) {
        const fraction = (depth - from) / (to - from);
        return [first, second].map(([start, end]) =>
          project(lane + mix(start[0], end[0], fraction), depth, mix(start[1], end[1], fraction)));
      }

      const [a, d] = edge(visibleStart);
      const [b, c] = edge(to);
      if (Math.max(a[0], b[0], c[0], d[0]) < 0 || Math.min(a[0], b[0], c[0], d[0]) > viewWidth ||
          Math.max(a[1], b[1], c[1], d[1]) < 0 || Math.min(a[1], b[1], c[1], d[1]) > viewHeight) return;
      polygon([a, b, c, d], color);
      if (!texture || !atlas?.complete || !atlas.naturalWidth || Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) return;

      const strips = clamp(Math.ceil(Math.log2(a[2] / b[2]) * 1.75), 1, 5);
      const { name, opacity = 1, v0 = 0, v1 = 1 } = texture;
      let start = visibleStart;
      let leading = [a, d];
      for (let index = 1; index <= strips; index += 1) {
        const end = mix(visibleStart, to, index / strips);
        const trailing = edge(end);
        mapPatch([leading[0], trailing[0], trailing[1], leading[1]], name,
          (start - from) / (to - from), (end - from) / (to - from), v0, v1, opacity);
        leading = trailing;
        start = end;
      }
    }

    function strip(lane, from, to, left, right, low, high, color, texture) {
      face(lane, from, to, [[left, low], [left, high]], [[right, low], [right, high]], color, texture);
    }

    function wall(lane, from, to, side, bottom, top, color, texture) {
      face(lane, from, to, [[side, top], [side, top]], [[side, bottom], [side, bottom]], color, texture);
    }

    function panels(lane, from, to, side, bottom, top, color, texture) {
      const count = Math.max(1, Math.round((to - from) / 5.3));
      for (let index = count - 1; index >= 0; index -= 1) {
        const start = mix(from, to, index / count);
        const end = mix(from, to, (index + 1) / count);
        wall(lane, start, end, side, bottom, top, color, texture);
      }
    }

    function endPanel(lane, depth, left, right, bottom, top, fill) {
      if (depth < NEAR) return;
      polygon([
        project(lane + left, depth, top),
        project(lane + right, depth, top),
        project(lane + right, depth, bottom),
        project(lane + left, depth, bottom),
      ], fill);
    }

    function beam(lane, depth, left, right, altitude, color, width = 1) {
      if (depth < NEAR) return;
      const a = project(lane + left, depth, altitude);
      const b = project(lane + right, depth, altitude);
      line([a, b], color, Math.max(0.3, width * a[2]));
    }

    function rail(lane, from, to, side, low, high, color, width = 1) {
      if (!(to > Math.max(from, NEAR))) return;
      const start = Math.max(NEAR, from);
      const a = project(lane + side, start, mix(low, high, (start - from) / (to - from)));
      const b = project(lane + side, to, high);
      line([a, b], color, Math.max(0.45, width * a[2]));
    }

    function lamp(lane, side, depth, altitude, intensity = 1) {
      if (depth < NEAR) return;
      const [x, y] = project(lane + side, depth, altitude);
      const unit = Math.max(0.45, Math.abs(project(lane + side, depth, altitude - 0.10)[1] - y));
      if (unit < 0.7) return;
      ctx.save();
      ctx.globalAlpha *= intensity;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, unit * 3.3);
      halo.addColorStop(0, "#ffd477be");
      halo.addColorStop(1, "#ef934800");
      ctx.fillStyle = halo;
      ctx.fillRect(x - unit * 3.3, y - unit * 3.3, unit * 6.6, unit * 6.6);
      ctx.fillStyle = "#513428";
      ctx.fillRect(x - unit * 0.48, y - unit * 0.78, unit * 0.96, unit * 1.46);
      ctx.fillStyle = "#ffb855";
      ctx.fillRect(x - unit * 0.29, y - unit * 0.57, unit * 0.58, unit * 1.05);
      ctx.fillStyle = "#fff1b2";
      ctx.fillRect(x - unit * 0.14, y - unit * 0.44, unit * 0.26, unit * 0.66);
      ctx.restore();
    }

    function chevron(lane, depth, y, color) {
      if (depth - 0.37 < NEAR) return;
      const points = [[-0.235, -0.23], [0, 0.42], [0.235, -0.23], [0.13, -0.23], [0, 0.13], [-0.13, -0.23]];
      polygon(points.map(([side, offset]) => project(lane + side, depth + offset, y)), color);
    }

    function foundation(lane, from, to) {
      strip(lane, from - 0.4, to + 0.4, -0.54, 0.59, 0.015, 0.015, "#281f1b4c");
      strip(lane, from, to, -0.37, 0.37, 0.022, 0.022, "#5d4c3ab9");
      for (let depth = Math.min(to - 0.35, 58); depth > Math.max(from, NEAR); depth -= 1.26) {
        beam(lane, depth, -0.338, 0.338, 0.042, "#57402f", 3.4);
        beam(lane, depth + 0.11, -0.34, 0.34, 0.064, "#9f7a54", 0.82);
      }
      for (const side of [-0.232, 0.232]) {
        rail(lane, from, to, side, 0.078, 0.078, "#292725", 3.3);
        rail(lane, from, to, side - 0.008, 0.084, 0.084, "#a89577", 0.95);
      }
    }

    function ramp(lane, from, to, base, crown, descending, aisle = false) {
      if (to <= NEAR || to <= from) return;
      const slope = (depth) => mix(base, crown, (depth - from) / (to - from));
      for (const side of [-WALKWAY, WALKWAY]) {
        face(lane, from, to, [[side, base], [side, crown]], [[side, 0.04], [side, 0.04]],
          side === -WALKWAY ? "#8c5235" : "#574038");
        rail(lane, from, to, side, base + 0.085, crown + 0.085, "#cbdcaa", 2.3);
        rail(lane, from, to, side, base + 0.051, crown + 0.051, "#563a2a", 2.8);
      }
      strip(lane, from, to, -WALKWAY, WALKWAY, base + 0.028, crown + 0.028,
        descending ? "#a98151" : "#bb925c", { name: "floor", opacity: 0.86 });
      for (let depth = to - 0.27; depth > Math.max(from + 0.15, NEAR); depth -= 0.61) {
        beam(lane, depth, -WALKWAY + 0.012, WALKWAY - 0.012, slope(depth) + 0.043, "#37261d8c", 1.1);
        beam(lane, depth + 0.08, -WALKWAY + 0.014, WALKWAY - 0.014, slope(depth + 0.08) + 0.051, "#ffe4a679", 0.7);
      }
      if (aisle) {
        // Warm paired lamps mark the open doorway, arrows are reserved for the roof.
        for (const side of [-0.34, 0.34]) {
          rail(lane, from, to, side, base + 0.045, crown + 0.045, "#ffce70", 2);
          lamp(lane, side, to, crown + 0.28);
        }
      } else for (const fraction of [0.29, 0.62]) {
        const depth = mix(from, to, fraction);
        chevron(lane, depth, slope(depth + 0.13) + 0.064, descending ? "#ffdd9bde" : "#b8eed1f2");
      }
      if (Math.abs(base - crown) > 0.8) {
        for (const fraction of [0.27, 0.56, 0.82]) {
          const depth = mix(from, to, fraction);
          if (depth < NEAR) continue;
          for (const side of [-0.402, 0.402]) {
            const [x0, y0] = project(lane + side, depth, 0.10);
            const [x1, y1, scale] = project(lane + side, depth, slope(depth) + 0.085);
            line([[x0, y0], [x1, y1]], side < 0 ? "#76543a" : "#5b4333", Math.max(0.5, 3.0 * scale));
          }
        }
      }
    }

    function wheels(lane, from, to, total) {
      strip(lane, from, to, -HALF + 0.012, HALF - 0.012, total, total, "#352d26");
      for (const ratio of [0.19, 0.24, 0.76, 0.81]) {
        const depth = mix(from, to, ratio);
        if (depth - 0.28 < NEAR) continue;
        for (const side of [0.34, -0.34]) {
          const points = Array.from({ length: 14 }, (_, index) => {
            const angle = index * Math.PI * 2 / 14;
            return project(lane + side, depth + Math.sin(angle) * 0.35, 0.24 + Math.cos(angle) * 0.18);
          });
          polygon(points, "#2f2c28");
          const [x, y, scale] = project(lane + side, depth, 0.24);
          ctx.fillStyle = "#ad8863";
          ctx.beginPath();
          ctx.ellipse(x, y, 2.2 * scale, 3.8 * scale, 0.1, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }

    function windows(lane, from, to, side, ground, top, through) {
      const length = to - from;
      const count = clamp(Math.round(length / 2.0), 3, 7);
      for (let index = count - 1; index >= 0; index -= 1) {
        const start = mix(from, to, (index + 0.24) / count);
        const end = mix(from, to, (index + 0.80) / count);
        const bottom = mix(ground, top, 0.39);
        const head = mix(ground, top, 0.81);
        wall(lane, start - 0.038, end + 0.038, side, bottom - 0.025, head + 0.041, through ? "#cba879" : "#7a6245");
        wall(lane, start, end, side, bottom, head, through ? "#a6c9bf" : "#18384b");
        wall(lane, start + 0.03, end - 0.03, side, mix(bottom, head, 0.66), head - 0.03,
          through ? "#e3f0d78a" : "#8ebdc58f");
        wall(lane, mix(start, end, 0.51), mix(start, end, 0.59), side, bottom, head,
          through ? "#785738" : "#7c8065");
      }
    }

    function endFrame(lane, depth, floor, ceiling, interior, near, cutRoof = false) {
      if (depth < NEAR) return;
      const fill = near ? "#23696a" : "#164b56";
      const cap = ceiling - 0.10;
      const jamb = interior ? 0.273 : 0.34;
      endPanel(lane, depth, -HALF, -jamb, floor, cap, fill);
      endPanel(lane, depth, jamb, HALF, floor, cap, fill);
      if (!interior) {
        endPanel(lane, depth, -jamb, jamb, floor, cap, "#153c4a");
        endPanel(lane, depth - 0.008, -0.159, 0.159, floor + 0.11, cap - 0.12, "#2a7d79");
        endPanel(lane, depth - 0.014, -0.129, 0.129, cap - 0.80, cap - 0.37, "#18394d");
        endPanel(lane, depth - 0.017, -0.121, 0.121, cap - 0.51, cap - 0.392, "#97a69c4a");
        endPanel(lane, depth - 0.019, 0.096, 0.141, floor + 0.49, floor + 0.55, "#d2aa72");
        for (const side of [-0.249, 0.249]) {
          endPanel(lane, depth - 0.012, side - 0.013, side + 0.013, floor + 0.10, cap - 0.07, "#29383074");
        }
      }
      if (!cutRoof) {
        endPanel(lane, depth, -HALF, HALF, cap, ceiling + 0.053, "#35545c");
        beam(lane, depth - 0.018, -HALF + 0.018, HALF - 0.018, ceiling + 0.017,
          "#c8a576", 1.7);
      }
      const threshold = interior ? floor + 0.022 : floor + 0.055;
      beam(lane, depth, -HALF + 0.03, HALF - 0.03, threshold, "#bc9970", 2.1);
      if (near) {
        lamp(lane, -0.344, depth - 0.027, cap - 0.13, interior ? 0.91 : 0.56);
        lamp(lane, 0.344, depth - 0.027, cap - 0.13, interior ? 0.91 : 0.56);
      }
    }

    function roof(lane, from, to, summit, interior) {
      const rim = summit - 0.135;
      const shoulder = summit - 0.055;
      const tiles = [
        [-HALF - 0.028, -0.34, rim, shoulder, "#3e5962", 0, 0.13],
        [-0.34, -0.21, shoulder, summit, "#597d8a", 0.13, 0.29],
        [-0.21, 0.21, summit, summit, "#749198", 0.29, 0.71],
        [0.21, 0.34, summit, shoulder, "#4e697b", 0.71, 0.87],
        [0.34, HALF + 0.028, shoulder, rim, "#304953", 0.87, 1],
      ];
      for (const [left, right, a, b, color, v0, v1] of tiles) {
        face(lane, from, to, [[left, a], [left, a]], [[right, b], [right, b]], color,
          { name: "roof", opacity: 0.67, v0, v1 });
      }
      const length = to - from;
      for (let index = 1; index < 7; index += 1) {
        const depth = from + length * index / 7;
        beam(lane, depth, -0.215, 0.215, summit + 0.01, "#38332c50", 1.25);
        beam(lane, depth + 0.08, -0.215, 0.215, summit + 0.016, "#eacda78f", 0.68);
      }
      if (interior) return;
      strip(lane, from, to, -0.218, 0.218, summit + 0.024, summit + 0.024, "#a47a4f", { name: "floor", opacity: 0.86 });
      for (const side of [-0.236, 0.236]) {
        rail(lane, from, to, side, summit + 0.028, summit + 0.028, "#f1ce92c2", 1.45);
        rail(lane, from, to, side * 1.83, rim, rim, "#272725b3", 2.48);
      }
      chevron(lane, from + 1.3, summit + 0.035, "#f9e3a998");
    }

    function exterior(lane, from, to, floor, summit, roofOpacity, interior) {
      const top = summit - 0.134;
      if (roofOpacity > 0.035) {
        ctx.save();
        ctx.globalAlpha *= roofOpacity;
        const side = lane < -0.1 ? HALF : -HALF;
        const lit = side < 0 ? "#2f8380" : "#17505b";
        panels(lane, from, to, side, floor, top, lit, { name: "side", opacity: 0.65 });
        if (!atlas?.naturalWidth) windows(lane, from, to, side, floor, top, false);
        rail(lane, from, to, side, floor + 0.115, floor + 0.115, "#d98058e0", 1.65);
        rail(lane, from, to, side, top - 0.04, top - 0.04, "#f2c16dea", 1.55);
        endFrame(lane, to, floor, top, interior, false);
        endFrame(lane, from, floor, top, interior, true);
        roof(lane, from - 0.11, to + 0.085, summit, interior);
        ctx.restore();
      }
    }

    function seat(lane, from, to, side, floor) {
      if (to <= NEAR) return;
      const inner = side * 0.229;
      const outer = side * 0.425;
      const left = Math.min(inner, outer);
      const right = Math.max(inner, outer);
      wall(lane, from, to, inner, floor + 0.16, floor + 0.35, "#664536");
      endPanel(lane, from, left, right, floor + 0.153, floor + 0.35, "#6f4634");
      wall(lane, from + 0.03, to - 0.03, outer, floor + 0.35, floor + 0.71, "#825940");
      const fabric = side < 0 ? "#a04d48" : "#32776a";
      strip(lane, from + 0.022, to - 0.022, left, right, floor + 0.376, floor + 0.376, fabric);
      wall(lane, from + 0.034, to - 0.034, outer * 0.972, floor + 0.38, floor + 0.678, side < 0 ? "#873b42" : "#286257");
      rail(lane, from + 0.019, to - 0.019, outer, floor + 0.699, floor + 0.699, "#c49568", 1.10);
      rail(lane, from + 0.024, to - 0.024, inner, floor + 0.379, floor + 0.379, "#e1aa78", 1.05);
    }

    function cabin(lane, from, to, floor, summit, reveal) {
      const ceiling = summit - 0.13;
      strip(lane, from, to, -HALF, HALF, floor + 0.015, floor + 0.015, "#9e7751", { name: "floor", opacity: 0.93 });
      strip(lane, from, to, -0.214, 0.214, floor + 0.024, floor + 0.024, "#ead29831");
      for (const side of [-0.214, 0.214]) {
        rail(lane, from, to, side, floor + 0.031, floor + 0.031, "#ecc39180", 1);
      }

      // Show the complete far wall and cut back the near wall to keep the central aisle visible.
      const farSide = lane <= 0 ? -HALF : HALF;
      for (const side of [farSide, -farSide]) {
        const high = side === farSide;
        const finish = high ? ceiling : mix(ceiling, floor + 0.82, reveal);
        const trim = high ? "#e5b276" : "#a56850";
        const wallTop = high ? finish : Math.max(finish, floor + 0.72);
        panels(lane, from, to, side, floor, wallTop, trim,
          { name: "interior", opacity: high ? 0.86 : 0.73, v0: high ? 0 : 0.44 });
        if (high && !atlas?.naturalWidth) windows(lane, from, to, side, floor, finish, true);
        rail(lane, from, to, side, wallTop + 0.005, wallTop + 0.005, "#ffd18edb", 2.1);
        rail(lane, from, to, side, floor + 0.065, floor + 0.065, "#553034", 2.3);

        const seatCount = clamp(Math.floor((to - from) / 1.78), 3, 7);
        for (let index = seatCount - 1; index >= 0; index -= 1) {
          const start = mix(from, to, (index + 0.24) / seatCount);
          const end = mix(from, to, (index + 0.67) / seatCount);
          seat(lane, start, end, Math.sign(side), floor);
        }
        if (high) {
          for (const part of [0.12, 0.51, 0.89]) {
            lamp(lane, side * 0.89, mix(from, to, part), ceiling - 0.18, 0.88);
          }
        }
      }
      ctx.save();
      ctx.globalAlpha *= mix(0.63, 0.9, 1 - reveal);
      endFrame(lane, to - 0.007, floor, ceiling, true, false);
      endFrame(lane, from + 0.001, floor, floor + mix(1.05, 1.78, 1 - reveal), true, true, reveal > 0.54);
      ctx.restore();
    }

    function connection(lane, from, to, altitude, inside) {
      if (to < NEAR) return;
      if (inside) {
        wall(lane, from, to, -0.31, altitude + 0.013, altitude + 0.67, "#675149");
        wall(lane, from, to, 0.31, altitude + 0.013, altitude + 0.67, "#755749");
      }
      strip(lane, from, to, -0.31, 0.31, altitude + 0.026, altitude + 0.026, "#7a694f",
        { name: "floor", opacity: 0.72 });
      for (const offset of [0.21, 0.48, 0.75]) {
        beam(lane, mix(from, to, offset), -0.30, 0.30, altitude + 0.039, "#e7c788a0", 1.55);
      }
    }

    function parts(item, run) {
      const from = item.z - run.distance;
      const to = from + item.length;
      return { lane: item.lane, from, to, first: from + item.ascent, last: to - item.descent };
    }

    function openingReveal(item, run, first, last) {
      const horizontal = 1 - clamp((Math.abs(run.playerX - item.lane) - 0.29) / 0.43, 0, 1);
      const coming = 1 - clamp((first - 2) / 11, 0, 1);
      const leaving = clamp((last + 5) / 5, 0, 1);
      return horizontal * coming * leaving;
    }

    function draw(item, run) {
      const { lane, from, to, first, last } = parts(item, run);
      if (!(to > NEAR && last > first)) return 0;
      if (ctx.canvas && typeof ctx.getTransform === "function") {
        const { a, d } = ctx.getTransform();
        viewWidth = ctx.canvas.width / Math.abs(a || 1);
        viewHeight = ctx.canvas.height / Math.abs(d || 1);
      }
      const inside = item.kind === "wagonInside";
      const floor = inside ? item.height : 0.46;
      const summit = inside ? floor + (item.headroom ?? DEFAULT_HEADROOM) + 0.11 : item.height;
      const reveal = inside ? openingReveal(item, run, first, last) : 0;
      const unit = (last - first) / item.cars;

      foundation(lane, first - 0.28, last + 0.28);
      ramp(lane, last, to, item.height, 0, true);
      for (let index = item.cars - 1; index >= 0; index -= 1) {
        const start = first + index * unit + (index ? 0.36 : 0);
        const end = first + (index + 1) * unit - (index === item.cars - 1 ? 0 : 0.36);
        if (end <= NEAR) continue;
        wheels(lane, start, end, floor + 0.005);
        if (inside && reveal > 0.003) {
          ctx.save();
          ctx.globalAlpha *= Math.min(1, reveal * 1.55);
          cabin(lane, start, end, floor, summit, reveal);
          ctx.restore();
        }
        exterior(lane, start, end, floor, summit, 1 - reveal, inside);
        if (index) connection(lane, start - 0.73, start + 0.025, item.height, inside);
      }
      ramp(lane, from, first, 0, item.height, false, inside);
      // Expose interior pickups only once the carriage roof is cut away.
      return inside ? clamp((reveal - 0.65) / 0.35, 0, 1) : 1;
    }

    function drawOverlay(item, run) {
      if (item.kind !== "wagonInside" || run.wagonMode !== "inside") return;
      const { lane, first, last } = parts(item, run);
      if (first > 0 || last < 0 || Math.abs(run.playerX - lane) > 0.48) return;
      // Low glints on the exposed carriage edge frame the aisle without blocking Lia.
      const edge = lane <= 0 ? HALF : -HALF;
      const near = Math.max(NEAR, first);
      const far = Math.min(5.4, last);
      if (far <= near) return;
      rail(lane, near, far, edge, item.height + 0.83, item.height + 0.83, "#f6c2848a", 2.0);
    }

    return { draw, drawOverlay };
  }

  globalThis.TrilhasWagons = { create };
})();
