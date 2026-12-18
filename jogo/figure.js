(() => {
  "use strict";

  // Hand-drawn runner seen from behind. It stands in while a painted atlas loads,
  // and it is the whole drawing of a runner that has no atlas yet.
  // Units: 118 per `size`, origin at the middle of the back, soles near y = 56.
  function create(ctx) {
    function polygon(points, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
      ctx.closePath();
      ctx.fill();
    }

    function line(points, color, size = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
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

    function leg(look, x, swing, behind, airborne, crouching) {
      const stride = crouching ? 3.4 : 5.5;
      const heelX = x + swing * stride + (airborne ? (behind ? -6 : 7) : 0);
      // Only the trailing foot lifts, so one sole stays on the ground at every phase.
      const heelY = crouching ? 53 - Math.max(0, swing) * 3
        : (behind ? 50 : 52) - Math.max(0, swing) * 10 - (airborne ? (behind ? 7 : 12) : 0);
      const kneeX = x + swing * 3 + (airborne ? 2 : 0) + (crouching ? (behind ? -4 : 8) : 0);
      const kneeY = crouching ? 39 : 29;
      line([[x, 17], [kneeX, kneeY]], behind ? look.thighShade : look.thigh, 12);
      line([[kneeX, kneeY + 1], [heelX, heelY - 2]], behind ? look.skinShade : look.skin, 8.3);
      ctx.save();
      ctx.translate(heelX, heelY);
      ctx.rotate(swing * 0.36 + (behind ? -0.15 : 0.1));
      rectangle(-4.9, -4.4, 10, 10.1, 3.4, look.shoe);
      rectangle(-4.9, 1.0, 10.3, 4.65, 1.8, look.sole);
      line([[-3.4, 3.2], [3.3, 3.2]], look.shoeLine, 0.7);
      ctx.restore();
    }

    // Elbow and fist. The sword is anchored at the right fist.
    function reach(side, swing, crouching, airborne) {
      if (airborne) return [[side * 21, -3 + swing], [side * (27 + swing), 4 + swing * 2]];
      const elbow = [side * ((crouching ? 14 : 19) + Math.abs(swing) * 2), 4 + swing * 4];
      const hand = crouching ? [side * (12 + swing * 2), 19 + swing * 5] : [side * (20 + swing * 4), 12 + swing * 10];
      return [elbow, hand];
    }

    function arm(look, side, swing, dark, crouching, airborne) {
      const [elbow, hand] = reach(side, swing, crouching, airborne);
      line([[side * 10, -10], elbow], dark ? look.sleeveShade : look.sleeve, 9);
      line([[elbow[0], elbow[1] - 1], hand], dark ? look.skinShade : look.skin, 6.05);
      ellipse(hand[0], hand[1] + 0.9, 3.65, 4.05, dark ? look.skinShade : look.skin, side * 0.18);
    }

    function puff(look, x, y) {
      ellipse(x, y, 8.8, 7.5, look.hairBase, x < 0 ? -0.27 : 0.27);
      for (let i = 0; i < 5; i += 1) {
        const angle = i * 1.25 + x * 0.2;
        ellipse(x + Math.sin(angle) * 4.1, y + Math.cos(angle) * 3.7, 3.35, 2.9, i % 2 ? look.hairMid : look.hairCurl, angle);
      }
      ellipse(x * 0.67, y - 2.1, 1.6, 3.3, look.hairTie, x < 0 ? -0.5 : 0.5);
    }

    function head(look) {
      rectangle(-4.4, -25, 8.8, 12.6, 2.8, look.neck);
      ellipse(-0.3, -31, 13.1, 13.5, look.head);
      if (look.hair === "short") {
        ellipse(-0.4, -33.4, 13.7, 12.7, look.hairBase, -0.035);
        ellipse(-0.6, -29.4, 12.7, 9.5, look.hairMid, 0.04);
        polygon([[-10, -23.6], [9.6, -23.6], [5.6, -18.9], [0, -17.6], [-6, -19]], look.hairMid);
        for (let i = 0; i < 11; i += 1) {
          const angle = i * 2.4;
          const ring = 3.2 + (i % 4) * 2.6;
          ellipse(-0.4 + Math.sin(angle) * ring, -33 + Math.cos(angle) * ring * 0.86, 2.9, 2.3,
            i % 2 ? look.hairCurl : look.hairBase, angle);
        }
        ellipse(-13.5, -28.6, 2.5, 3.8, look.skinShade, -0.12);
        ellipse(13.3, -28.4, 2.5, 3.8, look.skin, 0.12);
        return;
      }
      ellipse(-12.5, -29.5, 3.3, 4.25, look.skinShade);
      ellipse(12.3, -29.2, 3.1, 4.2, look.skin);
      ellipse(-0.5, -34.4, 14.2, 12.3, look.hairBase, -0.035);
      ellipse(-1.75, -29, 11.8, 8.8, look.hairMid, 0.04);
      puff(look, -13, -25.6);
      puff(look, 13, -25.3);
      for (const [hx, hy, angle] of [[-6.2, -40, -0.7], [-2.1, -42, -0.45], [2.7, -41.2, 0.34], [6, -37.9, 0.65], [0, -36.7, 0.26]]) {
        ellipse(hx, hy, 3.5, 1.35, look.hairCurl, angle);
      }
    }

    // Draws at the current origin, which is the ground under the runner.
    // Returns the right fist from that origin, in pixels, for the sword.
    function draw(look, pose) {
      const { size, swing = 0, airborne = false, crouching = false, lean = 0, bob = 0 } = pose;
      const s = size / 118;
      const squash = crouching ? 0.61 : 1;
      const sx = s * (crouching ? 1.17 : 1);
      const sy = s * squash;
      const turn = lean + (crouching ? 0.10 : 0);
      const rise = (56 * squash + bob) * s;
      ctx.save();
      ctx.translate(0, -rise);
      ctx.scale(sx, sy);
      ctx.rotate(turn);
      leg(look, -7, swing, true, airborne, crouching);
      leg(look, 7, -swing, false, airborne, crouching);
      arm(look, -1, -swing, true, crouching, airborne);
      arm(look, 1, swing, false, crouching, airborne);

      polygon([[-13, 11], [13, 11], [14, 26], [4, 29], [0, 25], [-3, 29], [-14, 26]], look.shorts);
      line([[-10, 24], [-3, 25]], look.shortsLine, 0.95);
      line([[6, 25], [12, 23]], look.shortsLine, 0.95);
      const top = ctx.createLinearGradient(-14, -9, 16, 15);
      top.addColorStop(0, look.top[0]);
      top.addColorStop(0.34, look.top[1]);
      top.addColorStop(1, look.top[2]);
      polygon([[-9, -15], [9, -15], [15, -8], [15.5, 13], [10, 19], [-10, 18], [-15, 13], [-15, -8]], top);
      line([[-11, -11], [-13, -4], [-12, 8], [-9, 13]], look.topLight, 0.82);
      line([[-13, 14], [-7, 15], [-2, 17], [8, 17]], look.topHem, 1);
      line([[-9, -12], [-12, 12]], look.strap, 2.65);
      line([[9, -12], [12, 12]], look.strapShade, 2.65);
      const pack = ctx.createLinearGradient(-10, -7, 10, 17);
      pack.addColorStop(0, look.pack[0]);
      pack.addColorStop(0.55, look.pack[1]);
      pack.addColorStop(1, look.pack[2]);
      rectangle(-11.7, -8, 23.2, 26.1, 4.7, look.packEdge);
      rectangle(-10.5, -7.3, 20.1, 23.4, 3.65, pack);
      rectangle(-9.1, -5.75, 18.5, 15.2, 2.75, look.packPanel);
      line([[-7.6, -5.6], [5.2, -5.7], [7.2, -5.2]], look.packTrim, 0.92);
      line([[-8, 6], [6, 8], [8.5, 6.6]], look.packBelt, 1.04);
      rectangle(-3.1, 2.8, 6.5, 5.9, 2.65, look.patch);
      ellipse(0.2, 5.5, 1.35, 1.21, look.patchCenter);
      line([[6.7, 11.7], [7.8, 13.5], [7.5, 15.1]], look.packEdge, 0.88);
      head(look);
      ctx.restore();

      const [, fist] = reach(1, swing, crouching, airborne);
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      return [(fist[0] * cos - fist[1] * sin) * sx, (fist[0] * sin + fist[1] * cos) * sy - rise];
    }

    return { draw };
  }

  globalThis.TrilhasFigure = Object.freeze({ create });
})();
