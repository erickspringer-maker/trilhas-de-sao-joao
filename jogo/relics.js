(() => {
  "use strict";

  const turn = 2 * Math.PI;
  const mint = "#91ffdb";
  const ivory = "#fffef1";
  const shadow = "#24151b73";

  function create(ctx, { polygon, line, ellipse, rectangle }) {
    // Paint in local units so the highlights scale with the projected lane.
    function halo(radius, color) {
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      light.addColorStop(0, color + "bd");
      light.addColorStop(0.54, color + "53");
      light.addColorStop(1, color + "00");
      return light;
    }

    const sunlight = halo(22, "#ffdc37");
    const emerald = halo(31, "#54ffb6");
    const rim = ctx.createLinearGradient(7, -17, -6, 18);
    rim.addColorStop(0, "#fff9b1");
    rim.addColorStop(0.44, "#ffce39");
    rim.addColorStop(0.72, "#c97d13");
    rim.addColorStop(1, "#ffe074");
    const enamel = ctx.createLinearGradient(7, -13, -5, 13);
    enamel.addColorStop(0, "#17dc95");
    enamel.addColorStop(0.48, "#009763");
    enamel.addColorStop(1, "#004941");
    const glass = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glass.addColorStop(0, "#03654d00");
    glass.addColorStop(0.73, "#10d28a0f");
    glass.addColorStop(0.95, "#0aee9763");
    glass.addColorStop(1, "#ceffefaa");

    function glint(x, y, r) {
      const k = 0.22 * r;
      polygon([[x, y - r], [x + k, y - k], [x + r * 0.83, y], [x + k, y + k],
        [x, y + r], [x - k, y + k], [x - r * 0.83, y], [x - k, y - k]], ivory);
    }

    function gold(phase, reducedMotion) {
      ctx.save();
      ellipse(-0.8, 1, 9.7, 2.7, shadow);
      ctx.translate(0, -16 + (reducedMotion ? 0 : Math.sin(phase) * 1.45));
      ctx.rotate(-0.08 + (reducedMotion ? 0 : Math.cos(phase) * 0.09));
      ellipse(0, 0, 22, 22, sunlight);
      // An irregular, flat-bottomed nugget, distinct from the pointed blue gem.
      polygon([[-14, -1], [-9, -9], [-3, -10], [1, -13], [10, -10], [14, -2],
        [13, 4], [6, 9], [-4, 9], [-12, 6]], "#562707");
      polygon([[-12, -1], [-8, -7.5], [-2, -8.5], [1.5, -11], [8.7, -8.4],
        [12, -1.5], [11.2, 3], [5.4, 7], [-3.6, 7], [-10.5, 4.7]], "#df7b00");
      polygon([[-12, -1], [-8, -7.5], [-2, -8.5], [-4, -2], [-8, 2]], "#ffbf0e");
      polygon([[-4, -2], [-2, -8.5], [1.5, -11], [8.7, -8.4], [5, -3]], "#fff68b");
      polygon([[-4, -2], [5, -3], [8, 1], [1, 5], [-8, 2]], "#ffdc14");
      polygon([[5, -3], [8.7, -8.4], [12, -1.5], [8, 1]], "#ffad00");
      polygon([[8, 1], [12, -1.5], [11.2, 3], [5.4, 7], [1, 5]], "#ad4d00");
      line([[-7.7, -7], [-2, -8], [1.6, -10.4], [7.8, -8.2]], ivory, 1.15);
      const shine = reducedMotion ? 0.4 : Math.max(0, Math.cos(phase * 0.75)) ** 6;
      glint(6.8, -8.5, 2.1 + 3.3 * shine);
      ctx.restore();
    }

    function crest(scale, fill) {
      ctx.save();
      ctx.scale(scale, scale);
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.quadraticCurveTo(8, -14, 17, -13);
      ctx.bezierCurveTo(17, 3, 15, 13, 0, 20);
      ctx.bezierCurveTo(-15, 13, -17, 3, -17, -13);
      ctx.quadraticCurveTo(-8, -14, 0, -19);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }

    function shield(phase, reducedMotion) {
      ctx.save();
      ellipse(0, 1, 13.5, 3.6, shadow);
      ctx.translate(0, -25 + (reducedMotion ? 0 : 1.6 * Math.sin(phase * 0.7)));
      ellipse(0, 0, 31, 31, emerald);
      crest(1.06, "#10342e");
      crest(0.97, rim);
      crest(0.81, "#004335");
      crest(0.74, enamel);
      line([[-11, -8.6], [0, -12.7], [10.8, -8.6]], mint, 1);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      line([[-7, 0], [-2, 5.2], [7.9, -5.6]], "#005a49", 5.8);
      line([[-7, -1], [-2, 4.2], [7.9, -6.6]], ivory, 4.2);
      glint(12.5, -13, reducedMotion ? 3.3 : 3.5 + Math.sin(phase) * 1.2);
      ctx.restore();
    }

    function arc(rx, ry, start, end, color, width) {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, start, end);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }

    // Both effects use a 100-unit standing height with the origin at Lia's feet.
    function aura(size, ducking, seconds, reducedMotion) {
      const breath = reducedMotion ? 0 : Math.sin(seconds * 3.1);
      const rx = (ducking ? 30 : 33) + breath * 0.6;
      const ry = (ducking ? 32 : 52) + breath * 0.45;
      ctx.save();
      ctx.scale(size / 100, size / 100);
      ctx.translate(0, 3 - ry);
      ctx.save();
      ctx.scale(rx, ry);
      ellipse(0, 0, 1, 1, glass);
      ctx.restore();
      ctx.lineCap = "round";
      arc(rx, ry, 0, turn, "#005c458c", 2.6);
      arc(rx, ry, 0, turn, "#5bffbe", 1.3);
      arc(rx - 2.2, ry - 2.5, 4.95, 5.95, "#edfff5db", 1.45);
      arc(rx - 2, ry - 2, 2.45, 3.46, "#baffdebb", 0.9);
      glint(rx * 0.82, -ry * 0.57, 2.5 + 0.7 * breath);
      ctx.restore();
    }

    function burst(size, progress, reducedMotion, kind) {
      if (progress < 0 || progress >= 1) return;
      const t = progress;
      const rail = kind === "barrier" || kind === "crate" || kind === "arch";
      const height = kind === "gap" ? 9 : kind === "arch" ? 61 : kind === "barrier" ? 43 : 22;
      ctx.save();
      ctx.scale(size / 100, size / 100);
      ctx.translate(0, -height);
      ctx.globalAlpha *= (1 - t) * (reducedMotion ? 0.65 : 1);
      const radius = reducedMotion ? 27 : 13 + 41 * (1 - (1 - t) ** 3);
      arc(radius, radius * 0.74, 0, turn, mint, 2.7 - 1.9 * t);
      if (!reducedMotion) {
        // Paired ballistic fragments use fixed trajectories, including on redraw.
        for (let i = 0; i < 10; i++) {
          const side = i % 2 ? 1 : -1;
          const x = side * (8 + (29 + (i * 17) % 33) * t);
          const y = -(15 + (i * 29) % 68) * t + 64 * t * t;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(side * (i * 0.63 + 5 * t));
          if (rail && i % 3 !== 0) {
            rectangle(-5, -2.5, 10, 5, 0.6, "#742334");
            rectangle(-5, -2.5, 10, 3.8, 0.6, "#fa4236");
            polygon([[-3, 1.3], [-0.6, -2.5], [2.8, -2.5], [0.4, 1.3]], ivory);
          } else {
            polygon([[-2.6, 0], [0, -6], [2.5, 0], [0.5, 4]], mint);
            line([[0, -5], [0.5, 2]], ivory, 1.2);
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }

    return { gold, shield, aura, burst };
  }

  globalThis.TrilhasRelics = Object.freeze({ create });
})();
