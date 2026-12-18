(() => {
  "use strict";

  function smooth(t) {
    const v = Math.min(1, Math.max(0, t));
    return v * v * (3 - 2 * v);
  }

  // The first lap of the three districts, 470 m, is in full daylight.
  // Dusk from 600 m, night from 980 m to 1,480 m, morning until 1,840 m.
  const CYCLE = 2400;

  // Distance is frozen by pause. The end and start of the loop share full daylight.
  function phase(distance) {
    const at = Math.max(distance, 0) % CYCLE;
    const dusk = smooth((at - 600) / 380);
    const dawn = smooth((at - 1480) / 360);
    return {
      night: dusk - dawn,
      evening: 4 * dusk * (1 - dusk),
      morning: 4 * dawn * (1 - dawn),
      arc: Math.max(0, Math.min(1, (at - 600) / 1240)),
    };
  }

  function create(ctx) {
    const stars = Array.from({length: 92}, (_, i) => [
      ((i * 79 + 33) % 113) / 113,
      ((i * i * 37 + i * 11 + 7) % 101) / 101, i % 8 ? 0.67 : 1.22,
    ]);

    function veil(width, height, color, alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
    }

    function glow(x, y, r, color, alpha) {
      if (alpha < 0.01 || r < 0.2) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const lamp = ctx.createRadialGradient(x, y, 0, x, y, r);
      lamp.addColorStop(0, color);
      lamp.addColorStop(1, color + "00");
      ctx.fillStyle = lamp;
      ctx.fillRect(x-r, y-r, 2*r, 2*r);
      ctx.restore();
    }

    function sky({width, height, reducedMotion}, light) {
      const {night, evening, morning, arc} = light;
      if (!night && !evening && !morning) return;
      ctx.save();
      const wash = ctx.createLinearGradient(0, 0, 0, height * 0.38);
      wash.addColorStop(0, "#061330");
      wash.addColorStop(0.32, "#1a3060e8");
      wash.addColorStop(0.63, "#18254eac");
      wash.addColorStop(1, "#16214300");
      veil(width, height, wash, night);
      const warm = Math.max(evening, morning);
      if (warm) {
        const skyTint = ctx.createLinearGradient(0, 0, 0, height * 0.33);
        skyTint.addColorStop(0, evening > morning ? "#5a346a" : "#6495ca");
        skyTint.addColorStop(0.36, evening > morning ? "#f56a55" : "#ffa9a5");
        skyTint.addColorStop(0.61, "#ffd392");
        skyTint.addColorStop(1, "#ffc58500");
        veil(width, height, skyTint, warm * 0.50);
        glow(width * (morning > evening ? 0.32 : 0.72), height * 0.145, width * 0.29, "#fff1b2", warm * 0.74);
      }
      if (night > 0.03) {
        ctx.fillStyle = "#ffe9cb";
        for (const [x, y, size] of stars) {
          ctx.globalAlpha = night * night * (1 - y * y);
          ctx.beginPath();
          ctx.arc(width * x, height * y * 0.15, size, 0, 2 * Math.PI);
          ctx.fill();
        }
        const x = width * (reducedMotion ? 0.50 : 0.64 - 0.28 * arc);
        const y = height * (reducedMotion ? 0.09 : 0.112 - Math.sin(arc * Math.PI) * 0.037);
        const r = Math.min(width * 0.042, height * 0.024);
        glow(x, y, r * 3.8, "#b6dfff", 0.39 * night);
        ctx.globalAlpha = night;
        ctx.fillStyle = "#fff4cb";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d9c99b66";
        for (const [dx,dy,s] of [[-0.38,-0.24,0.23],[-0.16,0.53,0.14],[0.58,0.16,0.16]]) {
          ctx.beginPath();
          ctx.arc(x+dx*r, y+dy*r, s*r, 0, Math.PI*2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // This pass deliberately precedes every hazard, pickup, character and sign.
    function street(width, height, light) {
      const {night, morning, evening} = light;
      ctx.save();
      if (night) {
        const tint = ctx.createLinearGradient(0, 0, 0, height);
        tint.addColorStop(0, "#07143200");
        tint.addColorStop(0.13, "#07143216");
        tint.addColorStop(0.26, "#08184096");
        tint.addColorStop(0.5, "#06163c85");
        tint.addColorStop(0.78, "#11245358");
        tint.addColorStop(1, "#0e193e9c");
        veil(width, height, tint, night);
      }
      if (morning || evening) veil(width, height, "#ff9e53", 0.065 * (morning + evening));
      ctx.restore();
    }
    return { sky, street, glow };
  }

  globalThis.TrilhasDaylight = Object.freeze({ phase, create });
})();
