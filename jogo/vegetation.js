(() => {
  "use strict";

  // Paint a handful of local cutouts once. Every tree stays planted as the camera moves.
  const crowns = [
    ["#283c2c", "#425337", "#63733b", "#929744", "#e3be59"],
    ["#243c38", "#375340", "#58743f", "#82954c", "#c5b963"],
    ["#303c29", "#554f28", "#8a6429", "#c19138", "#ffd384"],
  ];
  const stone = ["#625543", "#87735b", "#a59273", "#ceb591", "#f0d598"];
  function paint(seed, rock) {
    const surface = document.createElement("canvas");
    surface.width = surface.height = 192;
    const ctx = surface.getContext("2d");
    ctx.translate(96, 173);
    let state = 5123 + seed;
    function random() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    function oval(x, y, rx, ry, color, angle = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      ctx.fill();
    }
    function shape(vertices, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [x, y] of vertices) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
    }
    oval(-9, 1, 74, 12, "#3c2c1b48");
    oval(-4, 0, rock ? 63 : 28, 7, "#201c167f");

    if (rock) {
      const tilt = (random() - 0.5) * 12;
      const levels = 3 + seed % 3;
      for (let i = 0; i < levels; i++) {
        const y = -i * 13, x = (random() - 0.5) * 23;
        const w = 66 - i * 8 + random() * 5;
        ctx.save();
        ctx.translate(x, y);
        const j = w * (random() - 0.52);
        shape([[-w, 1], [-w + 9, -14], [j, -18], [w - 6, tilt - 12], [w, tilt]], stone[0]);
        shape([[-w + 6, -1], [-w + 10, -14], [j, -17], [j - 9, -4]], stone[1]);
        shape([[j - 7, -3], [j + 1, -16], [w - 7, tilt - 11], [w, tilt - 1]], stone[2]);
        shape([[-w + 8, -13], [3 - w * 0.65, -21], [j, -24], [w - 18, tilt - 21],
          [w - 5, tilt - 12], [j, -15]], stone[3]);
        shape([[j, -15], [w - 20, tilt - 18], [w - 5, tilt - 12]], stone[4]);
        for (let k = 0; k < 43; k++) {
          oval((random() - 0.5) * (2 * w - 21), -3 - random() * 12, 0.8 + random() * 4, 0.8,
            k % 2 ? "#4a372c45" : "#fff1bf52", tilt / 70);
        }
        ctx.restore();
      }
    } else {
      const palette = crowns[seed % crowns.length];
      const bend = 17 * (random() - 0.5);
      shape([[-9, 1], [-4, -35], [bend - 3, -92], [bend + 4, -92], [4, -21], [9, 0]], "#463522");
      shape([[1, 0], [bend + 3, -77], [5, -24], [7, -2]], "#a37243");
      for (const sign of [-1, 1]) {
        shape([[0, -24], [sign * 25, -58], [sign * 41, -76], [sign * 20, -60], [0, -34]], "#463522");
      }
      for (let i = 0; i < 18; i++) {
        const angle = random() * Math.PI * 2;
        const r = Math.sqrt(random());
        const x = 49 * Math.cos(angle) * r + bend;
        const y = -91 + 40 * Math.sin(angle) * r;
        const size = 15 + 14 * random();
        const lit = x - y > 90 ? 1 : 0;
        oval(x, y, size, size * 0.92, palette[lit]);
        for (let n = 0; n < 95; n++) {
          const a = random() * Math.PI * 2;
          const d = size * Math.sqrt(random());
          const dx = d * Math.cos(a), dy = d * Math.sin(a);
          const tone = Math.min(4, Math.max(0, Math.floor(lit + 0.65 + (dx - dy) / size + random() * 1.65)));
          const radius = 1.1 + random() * (n < 44 ? 5 : 2.3);
          oval(x + dx, y + dy, radius * 1.24, radius, palette[tone], a);
        }
      }
    }
    for (let i = 0; i < 70; i++) {
      const x = (random() - 0.5) * 136, y = random() * 10 - 3;
      const h = 4 + random() * 17;
      shape([[x - 1, y], [x + random() * 11 - 6, y - h], [x + 2, y]], i % 2 ? "#7e7934" : "#565929");
      if (i % 4 === 0) oval(x, y - h, 1.9, 1.6, "#f4c75b");
    }
    return surface;
  }

  function create(ctx) {
    const cache = new Map();
    return (x, y, size, index, rock) => {
      const seed = Math.abs(index) % 6;
      const key = rock ? seed + 6 : seed;
      if (!cache.has(key)) cache.set(key, paint(seed, rock));
      const scale = size * (rock ? 0.0125 : 0.015);
      ctx.drawImage(cache.get(key), x - 96 * scale, y - 173 * scale, 192 * scale, 192 * scale);
    };
  }

  globalThis.TrilhasVegetation = Object.freeze({ create });
})();
