(() => {
  "use strict";

  // The two wooden obstacles use 34 drawing units per metre at the player.
  // The arch is projected in world space so its passage has real depth.
  const timber = {
    edge: "#39251f", grain: "#733e2e", light: "#f7c581", rivet: "#e4b366",
    shadow: "#271b22a1", umbra: "#1e1522b8", sign: "#203b3e", arrow: "#fff1bf",
  };

  function create(ctx, {
    project, polygon, line, rectangle, ellipse, trackFace, sidePanel,
    panel, laneLimits, stonePier, meter,
  }) {
    function footShadow(halfWidth) {
      ellipse(-2, 0.6, halfWidth + 3.2, 4.1, timber.shadow, -0.035);
      ellipse(0, 0.1, halfWidth, 1.8, timber.umbra);
    }

    function bolt(x, y) {
      ellipse(x, y, 1.13, 1.13, timber.edge);
      ellipse(x + 0.14, y - 0.16, 0.70, 0.70, timber.rivet);
    }

    function crate() {
      footShadow(23);
      // A dark rim separates the fruit from the cobbles, even at a distance.
      polygon([[-23, -17], [-19, -21], [19, -21], [23, -17], [22, 0], [-22, 0]], timber.edge);
      polygon([[-21.4, -16.8], [-18.5, -20], [18.5, -20], [21.4, -16.8]], timber.light);
      polygon([[-19, -16.5], [-16, -19], [16, -19], [19, -16.5]], "#653624");
      for (const [x, y, fruit] of [
        [-13, -18.2, "#e97a33"], [-5, -19.1, "#edaa38"],
        [4.8, -18.7, "#cb4927"], [13.1, -18.3, "#f58c30"],
      ]) {
        ellipse(x, y, 5, 4, timber.edge);
        ellipse(x, y, 4.2, 3.2, fruit);
        ellipse(x + 1, y - 1.6, 1.6, 0.8, "#ffda7a", 0.31);
      }
      rectangle(-22.5, -17.8, 45, 17.8, 0.7, timber.edge);
      for (const [y, fill] of [[-16.6, "#cc793c"], [-11.3, "#b35e32"], [-6, "#964126"]]) {
        rectangle(-21, y, 42, 4.6, 0.35, fill);
        line([[-20.8, y + 0.45], [20.8, y + 0.45]], timber.light, 0.82);
      }
      for (const x of [-17.7, 17.7]) {
        rectangle(x - 3.2, -18, 6.4, 18.1, 0.6, timber.grain);
        rectangle(x - 2.3, -17.7, 4.6, 17, 0.48, "#e6a350");
        bolt(x, -15);
        bolt(x, -3.5);
      }
      rectangle(-10.8, -16.4, 21.6, 14.8, 2, timber.sign);
      line([[-6.6, -6.7], [0, -12.1], [6.6, -6.7]], timber.arrow, 3.3);
    }

    function lateralArrow(x, direction, span) {
      const y = -46;
      const tail = x - direction * span;
      const tip = x + direction * span;
      const shoulder = tip - direction * 7.7;
      polygon([
        [tail, y - 2.4], [shoulder, y - 2.4], [shoulder, y - 7.2],
        [tip, y], [shoulder, y + 7.2], [shoulder, y + 2.4], [tail, y + 2.4],
      ], timber.arrow);
    }

    function barrier(item) {
      // A solid timber gate extends above the jump apex. No opening at its foot.
      footShadow(26);
      rectangle(-24.5, -80, 49, 80, 1.2, timber.edge);
      for (let i = 0; i < 5; i += 1) {
        const x = -19 + i * 7.6;
        rectangle(x, -77, 7, 75, 0.3, i % 2 ? "#863729" : "#a6462c");
        line([[x + 6.4, -75], [x + 6.4, -2]], "#dc845454", 0.85);
      }
      for (const y of [-71, -12]) {
        rectangle(-20, y, 40, 7.4, 0.42, timber.edge);
        rectangle(-20, y + 0.9, 40, 5.3, 0.32, "#edb451");
        for (let x = -20; x < 16; x += 9.6) {
          polygon([[x, y + 6.2], [x + 3.6, y + 0.9], [x + 8.5, y + 0.9], [x + 4.9, y + 6.2]], "#683327");
        }
      }
      for (const x of [-21.3, 21.3]) {
        rectangle(x - 3.8, -81.4, 7.6, 81.4, 0.88, timber.edge);
        rectangle(x - 2.65, -80.3, 5.3, 78.8, 0.55, "#a96036");
        line([[x + 1.9, -79], [x + 1.9, -2]], "#efac64", 0.98);
        for (const y of [-74, -24, -7.8]) bolt(x, y);
        rectangle(x - 4.4, -4.4, 8.8, 4.4, 0.6, "#402b29");
      }
      rectangle(-26.2, -83, 52.4, 6.2, 1, timber.edge);
      rectangle(-25, -81.9, 50, 3.9, 0.6, "#ba6837");
      line([[-24.6, -81.4], [24.5, -81.4]], timber.light, 1.25);
      rectangle(-24, -58, 48, 24, 1.85, timber.edge);
      rectangle(-22.7, -56.7, 45.4, 21.4, 1.42, "#efb050");
      rectangle(-21.4, -55.4, 42.8, 18.8, 1, "#692719");
      if (item?.lane === -1 || item?.lane === 1) {
        lateralArrow(0, -item.lane, 12.8);
      } else {
        lateralArrow(-10, -1, 7.8);
        lateralArrow(10, 1, 7.8);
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
        ], timber.edge);
        panel(left, right, near, clear + 0.045, crown - 0.025, "#9c5e3d");
        panel(left, right, near, crown - 0.065, crown, timber.light);
        panel(item.lane - 0.31, item.lane + 0.31, near, clear + 0.066, crown - 0.076, timber.sign);
        for (const dx of [-0.245, 0.245]) {
          line([
            [x + unit * (dx - 0.153), y - unit * 0.082],
            [x + unit * dx, y + unit * 0.086],
            [x + unit * (dx + 0.153), y - unit * 0.082],
          ], timber.arrow, unit * 0.095);
        }
      }
      ctx.restore();
    }

    return { crate, barrier, arch };
  }

  globalThis.TrilhasObstacles = Object.freeze({ create });
})();
