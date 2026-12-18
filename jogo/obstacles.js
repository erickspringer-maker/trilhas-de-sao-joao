(() => {
  "use strict";

  // Width is measured in 64ths of the projected lane. Only the red wall
  // carries an X. Direction markers and the striped rails never float or spin.
  const signal = {
    edge: "#141a24", iron: "#34404c", glint: "#89939a", white: "#fffdf4",
    red: "#df1827", darkRed: "#900d23", scarlet: "#ff4939", rim: "#ffd5be",
    shadow: "#24161c99", umbra: "#160e15cc", pit: "#060915", slate: "#212b41",
  };

  // Bodies change with the look. Signs, sizes and positions are the same in both.
  const looks = {
    city: {
      lintel: ["#ab7650", "#68432f", "#dfae72", "#79452f", "#efbe85", "#bc8758", "#6a422ea1"],
      pit: [signal.slate, signal.edge, signal.iron, signal.slate, signal.edge, signal.pit],
    },
    // The stone footbridge of the old town, in the warm grey of its masonry.
    bridge: {
      lintel: ["#b6a892", "#7a6d5d", "#e0d3bd", "#877a69", "#efe4cf", "#c2b59f", "#5a4f45a1"],
    },
    trail: {
      lintel: ["#a59a90", "#6f6661", "#d5cabd", "#7b716b", "#e6dccf", "#b3a89d", "#5d5450a1"],
      pit: ["#6a574a", "#43362e", "#57483e", "#4d4037", "#3a2f29", "#2a7890"],
    },
  };

  function create(ctx, {
    project, polygon, line, rectangle, ellipse, trackFace, sidePanel,
    panel, laneLimits, stonePier, meter,
  }, look = "city") {
    const trail = look === "trail";
    const tones = looks[trail ? "trail" : "city"];

    function footShadow(halfWidth) {
      ellipse(-1, 0.6, halfWidth + 2, 4.1, signal.shadow, -0.035);
      ellipse(0, 0.1, halfWidth, 1.8, signal.umbra);
    }

    function bolt(x, y) {
      ellipse(x, y, 1.25, 1.25, signal.edge);
      ellipse(x, y - 0.25, 0.85, 0.85, signal.glint);
    }

    // Broad reflective slashes remain legible when the rail is only 20 px wide.
    function rail(y, height) {
      rectangle(-30, y, 60, height, 1.3, signal.edge);
      const top = y + 1.5;
      const bottom = y + height - 1.5;
      rectangle(-28.5, top, 57, bottom - top, 0.45, signal.red);
      for (let i = -28; i < 28; i += 14) {
        polygon([[i, bottom], [i + 6.7, top], [i + 13.8, top], [i + 7.1, bottom]], signal.white);
      }
      line([[-28, top], [28, top]], signal.rim, 0.85);
    }

    function verticalSign(y, direction) {
      rectangle(-14, y - 10.5, 28, 21, 2, signal.edge);
      rectangle(-12.5, y - 9, 25, 18, 1.3, signal.iron);
      rectangle(-12, y - 8, 24, 16.5, 1, signal.edge);
      const tip = y + direction * 7;
      polygon([[-10, y], [0, tip], [10, y], [7, y - direction * 3.6],
        [2.8, y - direction * 0.6], [2.8, y - direction * 6.8],
        [-2.8, y - direction * 6.8], [-2.8, y - direction * 0.6],
        [-7, y - direction * 3.6]], signal.white);
    }

    // A fallen log of the same width and height as the barricade, with the same jump arrow.
    function log() {
      footShadow(29);
      rectangle(-30, -24.5, 60, 24, 9, "#33241b");
      rectangle(-29, -23.5, 58, 21.5, 8, "#7b5637");
      rectangle(-27, -22.6, 54, 6.5, 3, "#a57a4d");
      rectangle(-27, -7.5, 54, 4.6, 2.2, "#5a3d29");
      for (const x of [-21, -17.5, 17, 21.5]) line([[x, -20.5], [x + 1.4, -4.5]], "#4a3323", 1.1);
      ellipse(-27.4, -12.5, 4.6, 10.4, "#d0a36a");
      ellipse(-27.4, -12.5, 2.9, 6.6, "#9a7347");
      ellipse(-27.4, -12.5, 1.1, 2.6, "#5c4029");
      ellipse(27.6, -12.5, 3.2, 10, "#3e2b1f");
      line([[20, -23], [25, -31], [28, -33]], "#3f2c20", 3.4);
      line([[20.4, -23], [25, -30.4]], "#7b5637", 1.6);
      ellipse(-19, -23.4, 6.5, 2, "#86ad55");
      ellipse(19.5, -22.9, 4.6, 1.6, "#6f9a4a");
      ctx.save();
      ctx.translate(0, -17);
      ctx.scale(1.05, 1.53);
      verticalSign(0, -1);
      ctx.restore();
    }

    function wheel(x, y, radius, rim, hub) {
      ellipse(x, y, radius, radius, signal.edge);
      ellipse(x, y, radius - 1.6, radius - 1.6, rim);
      line([[x - radius + 2, y], [x + radius - 2, y]], signal.edge, 0.9);
      line([[x, y - radius + 2], [x, y + radius - 2]], signal.edge, 0.9);
      ellipse(x, y, radius * 0.3, radius * 0.3, hub);
    }

    // The station's luggage trolley: trunks on a low bed, as wide and as tall as
    // the barricade, with the same jump arrow.
    function trolley() {
      footShadow(29);
      for (const x of [-21, 21]) wheel(x, -6.4, 6.4, "#7b5237", signal.glint);
      rectangle(-29.5, -15, 59, 5.4, 1, signal.edge);
      rectangle(-28.4, -14.1, 56.8, 3.4, 0.6, "#a4744a");
      // A leather trunk, a canvas suitcase and a hat box on top.
      rectangle(-28, -32, 27, 17.6, 1.8, signal.edge);
      rectangle(-26.7, -30.7, 24.4, 15.2, 1.1, "#7b4a2f");
      rectangle(-26.7, -30.7, 24.4, 4, 1.1, "#94603d");
      for (const x of [-21, -8]) line([[x, -30.7], [x, -15.6]], "#c79a4f", 1.5);
      rectangle(-16.6, -25.4, 4.2, 3.4, 0.6, "#ecd07a");
      rectangle(1, -29, 27, 14.6, 1.8, signal.edge);
      rectangle(2.3, -27.7, 24.4, 12.2, 1.1, "#2f7376");
      rectangle(2.3, -27.7, 24.4, 3.4, 1.1, "#44908f");
      for (const x of [8.5, 20.5]) line([[x, -27.7], [x, -15.6]], "#ead8a8", 1.5);
      ellipse(14, -33.4, 8.6, 4.8, signal.edge);
      ellipse(14, -33.9, 7.4, 3.8, "#c9794a");
      line([[7.2, -33.6], [20.8, -33.6]], "#f0dcae", 1);
      ctx.save();
      ctx.translate(0, -17);
      ctx.scale(1.05, 1.53);
      verticalSign(0, -1);
      ctx.restore();
    }

    function crate(variant) {
      if (trail) {
        log();
        return;
      }
      if (variant === "trolley") {
        trolley();
        return;
      }
      // A low, solid barricade, with its jump arrow bolted to the striped beam.
      footShadow(29);
      for (const x of [-25, 25]) {
        rectangle(x - 4.5, -31, 9, 30, 1.2, signal.edge);
        rectangle(x - 3, -29.5, 6, 26, 0.7, signal.iron);
        rectangle(x - 2.8, -29.5, 5.6, 4.5, 0.6, signal.scarlet);
        line([[x - 1.8, -28.4], [x + 1.8, -28.4]], signal.white, 1);
        rectangle(x - 5.4, -4, 10.8, 4, 0.65, signal.edge);
      }
      rectangle(-26, -11, 52, 9, 0.8, signal.darkRed);
      rail(-26, 21);
      ctx.save();
      ctx.translate(0, -17);
      ctx.scale(1.05, 1.53);
      verticalSign(0, -1);
      ctx.restore();
      for (const x of [-26.5, 26.5]) bolt(x, -15);
    }

    // Both lips follow the track perspective. The warning paint sits outside
    // the opening so the departure and landing edges stay at their true depths.
    function gapLip(left, right, near, far) {
      const stripe = (right - left) / 4;
      trackFace(left, right, near, far, 0, 0, signal.red);
      for (let i = 0; i < 4; i++) {
        const x = left + i * stripe;
        polygon([project(x, near), project(x + stripe * 0.45, far),
          project(x + stripe, far), project(x + stripe * 0.55, near)], signal.white);
      }
      const size = Math.max(0.6, meter() * project(left, near)[2] * 0.035);
      line([project(left, near), project(right, near)], signal.edge, size);
      line([project(left, far), project(right, far)], signal.edge, size);
    }

    function gap(item, distance) {
      const entry = item.z - distance;
      const far = entry + item.length;
      const near = Math.max(-4.39, entry);
      if (far <= near) return;
      const [left, right] = laneLimits(item, 0.026);
      const pit = -item.height;
      const rim = [project(left, near), project(right, near), project(right, far), project(left, far)];
      const width = rim[1][0] - rim[0][0];
      polygon(rim, signal.pit);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(rim[0][0], rim[0][1]);
      for (let i = 1; i < rim.length; i++) ctx.lineTo(rim[i][0], rim[i][1]);
      ctx.closePath();
      ctx.clip();
      // Cold, stepped rock and a dark floor break the warm cobblestone pattern.
      sidePanel(left, near, far, pit, 0, tones.pit[0]);
      sidePanel(right, near, far, pit, 0, tones.pit[1]);
      panel(left, right, far, pit, 0, tones.pit[2]);
      panel(left, right, far, pit, pit * 0.43, tones.pit[3]);
      panel(left, right, far, pit, pit * 0.77, tones.pit[4]);
      for (const offset of [0.18, 0.52, 0.79]) {
        const side = left + (right - left) * offset;
        line([project(side, far), project(side - 0.025, far, pit * 0.43)], signal.edge, width * 0.018);
      }
      trackFace(left, right, near, far, pit, pit, tones.pit[5]);
      if (trail) {
        // A stream runs along the bottom of the crevice.
        const span = right - left;
        trackFace(left + span * 0.08, right - span * 0.3, near, far, pit, pit, "#3f9ab0");
        for (const [offset, reach] of [[0.22, 0.34], [0.55, 0.2], [0.34, 0.5]]) {
          const depth = entry + item.length * (0.2 + reach);
          if (depth <= near) continue;
          line([project(left + span * offset, depth, pit), project(left + span * (offset + 0.24), depth + 0.05, pit)],
            "#d4f3f4c7", Math.max(0.6, width * 0.02));
        }
      }
      ctx.restore();

      // Side curbs connect both striped lips and keep the void visible from afar.
      for (const side of [left, right - 0.055]) {
        trackFace(side, side + 0.055, near, far, 0, 0, signal.red);
        for (let i = 0; i < 4; i++) {
          const from = entry + i * item.length / 4;
          const to = from + item.length / 8;
          if (to > near) trackFace(side, side + 0.055, Math.max(near, from), to, 0, 0, signal.white);
        }
      }
      gapLip(left, right, far, far + 0.54);
      if (entry < -3.45) return;
      gapLip(left, right, entry - 0.52, entry);
      // Paint the arrow on the approach, never floating over the pit like a pickup.
      if (entry < -1.9) return;
      const mark = (dx, dz) => project(item.lane + dx, entry - dz);
      polygon([mark(-0.31, 0.52), mark(0.31, 0.52), mark(0.31, 1.83),
        mark(0.23, 2.02), mark(-0.23, 2.02), mark(-0.31, 1.83)], signal.edge);
      polygon([mark(0, 0.64), mark(0.24, 1.25), mark(0.17, 1.48), mark(0.07, 1.25),
        mark(0.07, 1.85), mark(-0.07, 1.85), mark(-0.07, 1.25),
        mark(-0.17, 1.48), mark(-0.24, 1.25)], signal.white);
    }

    function lateralArrow(x, direction, span) {
      const y = -29;
      const tip = x + direction * span;
      const tail = x - direction * span;
      const shoulder = tip - direction * 8;
      polygon([[tail, y - 2.6], [shoulder, y - 2.6], [shoulder, y - 7.5],
        [tip, y], [shoulder, y + 7.5], [shoulder, y + 2.6], [tail, y + 2.6]], signal.white);
    }

    // A market stall of the old town behind the same closed face: striped awning,
    // wooden posts and a counter with oranges.
    function stall() {
      rectangle(-29, -96, 58, 96, 2, "#2e211c");
      for (const x of [-28, 28]) {
        rectangle(x - 3.4, -99, 6.8, 99, 1, signal.edge);
        rectangle(x - 2.2, -98, 4.4, 96, 0.6, "#8a5c3c");
        line([[x - 1.2, -96], [x - 1.2, -4]], "#b98556", 0.9);
      }
      rectangle(-31.5, -109, 63, 15, 2.4, signal.edge);
      for (let i = 0; i < 6; i += 1) {
        const x = -30 + i * 10;
        rectangle(x, -107.6, 10, 12.2, 0.4, i % 2 ? "#fff3d6" : "#f0bd4a");
        ellipse(x + 5, -94.6, 5, 3.4, signal.edge);
        ellipse(x + 5, -95.4, 4, 2.6, i % 2 ? "#fff3d6" : "#f0bd4a");
      }
      line([[-30, -107], [30, -107]], "#fffbe9", 0.9);
      rectangle(-30.5, -19, 61, 19, 1.4, signal.edge);
      rectangle(-29.2, -17.8, 58.4, 16.4, 0.8, "#9a6a43");
      for (const x of [-19.5, 0, 19.5]) {
        rectangle(x - 8.6, -15.4, 17.2, 11.6, 1, "#5f3f2b");
        for (const [dx, dy] of [[-4.4, -11.4], [0, -12], [4.4, -11.4], [-2.2, -7.6], [2.2, -7.6]]) {
          ellipse(x + dx, dy, 2.5, 2.5, "#f08c26");
          ellipse(x + dx - 0.7, dy - 0.8, 0.9, 0.9, "#ffd08a");
        }
      }
    }

    // An ore cart from the gold mine. It carries the same closed face on its front.
    function oreCart() {
      // The heap above the rim, with gold in the rock.
      polygon([[-30, -88], [-22, -100], [-9, -107], [5, -110], [18, -102], [30, -88]], signal.edge);
      polygon([[-28, -88], [-21, -98], [-9, -105], [5, -108], [17, -100], [28, -88]], "#5d4c40");
      polygon([[-21, -98], [-9, -105], [5, -108], [0, -99], [-12, -95]], "#7a6656");
      for (const [x, y, size] of [[-14, -98, 2.6], [3, -103, 3], [14, -96, 2.4], [-3, -94, 2], [22, -91, 1.8]]) {
        ellipse(x, y, size, size * 0.8, "#f1c545");
        ellipse(x - size * 0.3, y - size * 0.3, size * 0.4, size * 0.3, "#fff2b8");
      }
      // The iron tub, wider at the rim than the face it carries.
      polygon([[-32, -91], [32, -91], [27, -12], [-27, -12]], signal.edge);
      polygon([[-30.4, -89.4], [30.4, -89.4], [25.6, -13.6], [-25.6, -13.6]], "#46525d");
      rectangle(-32.5, -93, 65, 5.4, 1.2, signal.edge);
      rectangle(-31.2, -92, 62.4, 3.2, 0.7, "#75838d");
      for (const x of [-29, 29]) for (const y of [-78, -56, -34]) bolt(x * (1 - (y + 90) * 0.002), y);
      // Axle, wheels and the buffer under the tub.
      rectangle(-26, -12.5, 52, 5, 1, signal.edge);
      rectangle(-5.5, -10.5, 11, 7, 1.2, signal.edge);
      rectangle(-4.2, -9.4, 8.4, 4.6, 0.7, "#8d98a0");
      for (const x of [-21, 21]) wheel(x, -8.2, 8.2, "#5b6670", "#c5ced4");
    }

    function barrier(item, run, variant) {
      footShadow(30);
      if (variant === "stall") {
        stall();
      } else if (variant === "cart") {
        oreCart();
      } else if (trail) {
        // A quartzite boulder as wide and as tall as the wall. The X and the arrows are the same.
        polygon([[-30, 0], [-32, -38], [-28, -79], [-17, -101], [3, -107], [21, -98], [31, -66], [30, 0]], "#3e3734");
        polygon([[-28, -1], [-30, -38], [-26, -78], [-16, -99], [3, -105], [20, -96], [29, -65], [28, -1]], "#b3a79d");
        polygon([[-26, -78], [-16, -99], [3, -105], [20, -96], [8, -91], [-12, -88]], "#e3d7c9");
        polygon([[20, -96], [29, -65], [28, -1], [22, -1], [23, -60], [8, -91]], "#80756f");
        polygon([[-28, -1], [-30, -38], [-26, -78], [-22, -60], [-24, -1]], "#cfc3b6");
        line([[-21, -93], [-14, -84], [-17, -72]], "#6d635e", 1.1);
        line([[16, -92], [12, -80]], "#6d635e", 1);
        ellipse(-22, -12, 3.6, 2.2, "#8fa35c");
        ellipse(24, -30, 2.6, 3.4, "#a7b56a");
        rectangle(-26, -90, 52, 73, 3, signal.edge);
      } else {
        rectangle(-29, -103, 58, 103, 2, signal.edge);
      }
      rectangle(-26, -90, 52, 73, 1, signal.darkRed);
      rectangle(-23, -87, 46, 48, 1, signal.red);
      polygon([[-23, -87], [23, -87], [23, -83], [-23, -54]], "#ff593d60");
      const framed = !trail && !variant;
      for (const x of framed ? [-26, 26] : []) {
        rectangle(x - 3.5, -102, 7, 101, 1, signal.edge);
        rectangle(x - 2, -100, 4, 96, 0.5, signal.iron);
        line([[x - 1.5, -99], [x - 1.5, -4]], signal.glint, 0.9);
        rectangle(x - 4.6, -6, 9.2, 6, 0.7, signal.edge);
        for (const y of [-82, -44, -24]) bolt(x, y);
        // Painted red marker caps, with a steady highlight even in reduced motion.
        rectangle(x - 4, -107, 8, 8, 2, signal.edge);
        rectangle(x - 2.7, -105.6, 5.4, 5.6, 1.4, signal.scarlet);
        line([[x - 1.6, -104.2], [x + 1.6, -104.2]], signal.white, 1);
      }
      if (framed) {
        rail(-101, 15);
        rail(-18, 14);
      }

      // A closed face and the full white cross identify the no-jump obstacle.
      ctx.save();
      ctx.lineCap = "square";
      for (const [dy, stroke, width] of [[1, signal.darkRed, 11], [0, signal.white, 8.5]]) {
        line([[-12.6, -75.6 + dy], [12.6, -50.4 + dy]], stroke, width);
        line([[12.6, -75.6 + dy], [-12.6, -50.4 + dy]], stroke, width);
      }
      ctx.restore();
      rectangle(-24, -40, 48, 22, 0.7, signal.edge);
      // A double arrow means two lane changes. At the centre, avoid pointing
      // towards another obstacle in this row. An adjacent ramp is a valid exit.
      const other = run.entities.find(e => e.z === item.z && e.lane !== item.lane
        && (e.kind === "barrier" || e.kind === "crate" || e.kind === "arch"
          || e.kind === "gap" || e.kind === "platform"));
      if (item.lane === 0 && !other) {
        lateralArrow(-10.5, -1, 8.5);
        lateralArrow(10.5, 1, 8.5);
      } else if (other?.lane === 0) {
        lateralArrow(-10.5, -item.lane, 8.5);
        lateralArrow(10.5, -item.lane, 8.5);
      } else {
        lateralArrow(0, -(item.lane || other.lane), 14);
      }
    }

    function smooth(value) {
      const t = Math.min(1, Math.max(0, value));
      return t * t * (3 - 2 * t);
    }

    function arch(item, distance, run, variant) {
      const lintel = (looks[variant] ?? tones).lintel;
      const near = item.z - distance;
      const far = near + item.length;
      if (near <= -3.45) return;
      const [left, right] = laneLimits(item, 0.032);
      const pier = 0.088;
      // Lia's painted crouch is taller than the collision box. Keep headroom
      // for that silhouette without changing any of the simulation thresholds.
      const clear = item.height + 0.52;
      const crown = clear + 0.57;
      const overlap = 1 - smooth((Math.abs(run.playerX - item.lane) - 0.46) / 0.4);
      const cut = overlap * smooth((1.65 - near) / 1.65);
      const depth = Math.min(0.38, item.length * 0.4);
      ctx.save();
      ctx.globalAlpha *= smooth((near + 3.45) / 0.85);
      const opacity = ctx.globalAlpha;

      // Behind the runner this shadow is on the ground. In the foreground
      // pass it must never be composited over her or the pursuer.
      if (near > 0) {
        ctx.globalAlpha = opacity * smooth(near / 0.95);
        trackFace(left, right, near, far, 0.006, 0.006, "#23192680");
        ctx.globalAlpha = opacity;
      }
      for (const offset of [left, right - pier]) {
        stonePier(offset, offset + pier, far - depth, far, crown);
      }
      sidePanel(left, near, far, clear, crown, lintel[0]);
      sidePanel(right, near, far, clear, crown, lintel[1]);
      // The central roof and lintel cut away progressively as Lia arrives.
      // Keep the two stone jambs and the shoulder of each beam for depth.
      for (const offset of [left, right - pier]) {
        trackFace(offset, offset + pier, near, far, crown, crown, lintel[2]);
        stonePier(offset, offset + pier, near, near + depth, crown);
        panel(offset - 0.012, offset + pier + 0.012, near, clear, crown, lintel[3]);
        panel(offset - 0.016, offset + pier + 0.016, near, crown - 0.075, crown, lintel[4]);
      }
      if (cut < 1) {
        ctx.globalAlpha = opacity * (1 - cut);
        trackFace(left + pier, right - pier, near, far, crown, crown, lintel[5]);
        const [x, y, scale] = project(item.lane, near, clear + 0.28);
        const unit = meter() * scale;
        for (let seam = far - 0.3; seam > near; seam -= 0.56) {
          line([project(left + pier, seam, crown), project(right - pier, seam, crown)], lintel[6], unit * 0.019);
        }
        const inset = pier + 0.082;
        polygon([
          project(left, near, crown), project(right, near, crown),
          project(right, near, clear - 0.14), project(right - inset, near, clear),
          project(left + inset, near, clear), project(left, near, clear - 0.14),
        ], signal.edge);
        const beamWidth = project(right, near)[0] - project(left, near)[0];
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(beamWidth / 60, unit / 34);
        rail(-10, 20);
        verticalSign(0, 1);
        ctx.restore();
      }
      ctx.restore();
    }

    return { crate, barrier, arch, gap };
  }

  globalThis.TrilhasObstacles = Object.freeze({ create });
})();
