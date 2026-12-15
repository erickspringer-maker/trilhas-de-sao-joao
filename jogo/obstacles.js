(() => {
  "use strict";

  // Width is measured in 64ths of the projected lane. Only the red wall
  // carries an X. Direction markers and the striped rails never float or spin.
  const signal = {
    edge: "#141a24", iron: "#34404c", glint: "#89939a", white: "#fffdf4",
    red: "#df1827", darkRed: "#900d23", scarlet: "#ff4939", rim: "#ffd5be",
    shadow: "#24161c99", umbra: "#160e15cc", wood: "#955138", sun: "#efb882",
  };

  function create(ctx, {
    project, polygon, line, rectangle, ellipse, trackFace, sidePanel,
    panel, laneLimits, stonePier, meter,
  }) {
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

    function crate() {
      footShadow(28);
      // Keep the jumpable silhouette low. The lid is solid, with no loose fruit.
      polygon([[-29, -19], [-25, -26], [25, -26], [29, -19], [29, 0], [-29, 0]], signal.edge);
      polygon([[-26.5, -19], [-24, -24.5], [24, -24.5], [26.5, -19]], signal.wood);
      line([[-24, -24.5], [24, -24.5]], signal.sun, 1.3);
      rectangle(-27, -19, 54, 18, 0.5, signal.wood);
      line([[-27, -3.5], [27, -3.5]], signal.edge, 1.4);
      rail(-20.5, 16);
      verticalSign(-13, -1);
    }

    function lateralArrow(x, direction, span) {
      const y = -29;
      const tip = x + direction * span;
      const tail = x - direction * span;
      const shoulder = tip - direction * 8;
      polygon([[tail, y - 2.6], [shoulder, y - 2.6], [shoulder, y - 7.5],
        [tip, y], [shoulder, y + 7.5], [shoulder, y + 2.6], [tail, y + 2.6]], signal.white);
    }

    function barrier(item, run) {
      footShadow(30);
      rectangle(-29, -103, 58, 103, 2, signal.edge);
      rectangle(-26, -90, 52, 73, 1, signal.darkRed);
      rectangle(-23, -87, 46, 48, 1, signal.red);
      polygon([[-23, -87], [23, -87], [23, -83], [-23, -54]], "#ff593d60");
      for (const x of [-26, 26]) {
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
      rail(-101, 15);
      rail(-18, 14);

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

    function arch(item, distance, run) {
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
      sidePanel(left, near, far, clear, crown, "#ab7650");
      sidePanel(right, near, far, clear, crown, "#68432f");
      // The central roof and lintel cut away progressively as Lia arrives.
      // Keep the two stone jambs and the shoulder of each beam for depth.
      for (const offset of [left, right - pier]) {
        trackFace(offset, offset + pier, near, far, crown, crown, "#dfae72");
        stonePier(offset, offset + pier, near, near + depth, crown);
        panel(offset - 0.012, offset + pier + 0.012, near, clear, crown, "#79452f");
        panel(offset - 0.016, offset + pier + 0.016, near, crown - 0.075, crown, "#efbe85");
      }
      if (cut < 1) {
        ctx.globalAlpha = opacity * (1 - cut);
        trackFace(left + pier, right - pier, near, far, crown, crown, "#bc8758");
        const [x, y, scale] = project(item.lane, near, clear + 0.28);
        const unit = meter() * scale;
        for (let seam = far - 0.3; seam > near; seam -= 0.56) {
          line([project(left + pier, seam, crown), project(right - pier, seam, crown)], "#6a422ea1", unit * 0.019);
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

    return { crate, barrier, arch };
  }

  globalThis.TrilhasObstacles = Object.freeze({ create });
})();
