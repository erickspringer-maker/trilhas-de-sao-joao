(() => {
  "use strict";

  const FLAG_COLORS = [
    ["#b35337", "#e28758"],
    ["#1b736c", "#4ca991"],
    ["#c49a3d", "#e6ba59"],
    ["#603f69", "#965a85"],
  ];
  const FLOWERS = [
    ["#676143", "#ac9f59", "#cc7052", "#efab75"],
    ["#386749", "#89a660", "#ac4264", "#de8192"],
    ["#5a6653", "#9a9871", "#a56991", "#d9b3bc"],
  ];

  function variation(value) {
    const hash = Math.sin(value * 91.345 + 8.716) * 43758.219;
    return hash - Math.floor(hash);
  }

  function create(ctx, project) {
    function polygon(points, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let point = 1; point < points.length; point += 1) ctx.lineTo(points[point][0], points[point][1]);
      ctx.closePath();
      ctx.fill();
    }

    function stroke(points, color, weight) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let point = 1; point < points.length; point += 1) ctx.lineTo(points[point][0], points[point][1]);
      ctx.stroke();
    }

    function ellipse(x, y, radius, flatness, fill, rotation = 0) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * flatness, rotation, 0, Math.PI * 2);
      ctx.fill();
    }

    function streetFlags(depth, index, width, time) {
      const span = 5.35;
      const side = -1.74;
      const start = Math.max(0, (-3.9 - depth) / span);
      if (start >= 1) return;

      function cord(fraction) {
        const sag = Math.sin(Math.PI * fraction) * 0.21;
        return project(side - 0.095 * fraction, depth + span * fraction, 2.37 - sag);
      }

      for (const fraction of [0, 1]) {
        if (fraction < start) continue;
        const foot = project(side - 0.095 * fraction, depth + span * fraction);
        const top = cord(fraction);
        const weight = Math.max(0.55, width * foot[2] * 0.0048);
        stroke([foot, top], "#513e30", weight);
        stroke([[foot[0] - weight * 0.27, foot[1]], [top[0] - weight * 0.27, top[1]]],
          "#bc926b", weight * 0.42);
        ellipse(top[0], top[1], Math.max(0.62, weight * 0.64), 0.69, "#bb925c");
      }

      const cordPoints = [];
      for (let section = 0; section <= 6; section += 1) cordPoints.push(cord(start + (1 - start) * section / 6));
      stroke(cordPoints, "#5b4b39b8", Math.max(0.42, width * cordPoints[0][2] * 0.0016));

      for (let flag = 0; flag < 5; flag += 1) {
        const fraction = 0.14 + flag * 0.165;
        const tail = fraction + 0.103;
        if (fraction < start) continue;
        const left = cord(fraction);
        const right = cord(tail);
        const center = (fraction + tail) * 0.5;
        const flap = time === null ? 0 : Math.sin(time * 4.0 + index * 1.3 + flag * 0.92);
        const depthAtTip = depth + span * center + flap * 0.12;
        const down = 1.95 - Math.sin(Math.PI * center) * 0.20 + flap * 0.055;
        const tip = project(side - 0.12 + flap * 0.09, depthAtTip, down);
        const crease = [(left[0] + right[0]) * 0.5, (left[1] + right[1]) * 0.5 + 0.13];
        const [shade, light] = FLAG_COLORS[(index + flag) % FLAG_COLORS.length];
        polygon([left, right, tip], shade);
        polygon([left, crease, tip], light);
      }
    }

    function flowers(x, y, size, index, district, time) {
      const [stalk, face, bloom, high] = FLOWERS[district] || FLOWERS[0];
      ellipse(x, y, size * 0.70, 0.19, "#3c342a38");
      const phase = time === null ? 0 : Math.sin(time * 2.05 + index * 0.82);
      for (let blade = 0; blade < 5; blade += 1) {
        const sample = variation(index * 9 + blade * 6.6);
        const spread = (blade - 2) * size * 0.36;
        const tipX = x + spread + phase * size * 0.11;
        const tipY = y - size * (0.57 + sample * 0.53);
        polygon([[x - size * 0.08, y], [x + spread * 0.25, y - size * 0.58],
          [tipX, tipY], [x + spread * 0.67, y - size * 0.38], [x + size * 0.09, y]],
        blade % 2 ? face : stalk);
      }

      if (size < 2.85) return;
      for (let stem = 0; stem < 3; stem += 1) {
        const lean = (stem - 1) * size * 0.4 + phase * size * 0.12;
        const highest = size * (1.02 + variation(index * 2.1 + stem) * 0.53);
        const stemEnd = [x + lean, y - highest];
        const stemStart = [x + (stem - 1) * size * 0.07, y];
        stroke([stemStart, [x + lean * 0.32, y - highest * 0.62], stemEnd],
          stalk, Math.max(0.53, size * 0.057));
        const radius = size * (0.125 + variation(index + stem * 4) * 0.10);
        ellipse(stemEnd[0], stemEnd[1], radius, 0.66, bloom, -0.3);
        ellipse(stemEnd[0] - radius * 0.15, stemEnd[1] - radius * 0.29, radius * 0.64, 0.46, high, -0.34);
        if (size > 7) ellipse(stemEnd[0] + radius * 0.16, stemEnd[1] + radius * 0.1,
          radius * 0.35, 0.68, "#eedab7");
      }
    }

    function airborneSeed(side, depth, width, time, key, district) {
      const phase = time * 0.62 + key * 0.63;
      const height = 0.40 + variation(key + 1.9) * 0.77 + Math.sin(phase * 1.47) * 0.16;
      const [x, y, scale] = project(side + Math.sin(phase) * 0.17, depth + Math.sin(phase * 1.25) * 0.45, height);
      if (x < -7 || x > width + 7) return;
      const radius = Math.max(0.42, width * scale * (district === 2 ? 0.0027 : 0.0035));
      const tilt = Math.sin(phase * 2.1) * 1.3;
      ellipse(x, y, radius, 0.42, district === 2 ? "#e1c6ad57" : "#f6dc9e7e", tilt);
      if (district !== 2 && radius > 1) ellipse(x - radius * 0.12, y - radius * 0.18, radius * 0.57, 0.31, "#fbeac7a6", tilt);
    }

    return function draw({ width, seconds = 0, distance = 0, district = 0, reducedMotion = false }) {
      const time = reducedMotion ? null : seconds;
      const flowerSpacing = 7.45;
      const first = Math.max(0, Math.floor((distance - 6) / flowerSpacing));
      for (let index = first + 6; index >= first; index -= 1) {
        const at = index * flowerSpacing + 2.04 + variation(index * 4.79) * 3.17;
        const depth = at - distance;
        if (depth < -3.9 || depth > 41) continue;
        const local = globalThis.TrilhasSim?.districtAt(at) ?? district;
        for (const side of [-1, 1]) {
          const sample = variation(index * 41.9 + side);
          const lateral = side < 0 ? -1.71 - sample * 0.13 : 3.18 + sample * 0.34;
          const [x, y, scale] = project(lateral, depth);
          if (x < -16 || x > width + 16) continue;
          const size = width * scale * (0.019 + sample * 0.017);
          if (size > 0.9) flowers(x, y, size, index + side * 83, local, time);
          if (time !== null && depth >= -2.8 && depth < 30) {
            const driftingLateral = side < 0 ? -1.78 - sample * 0.24 : 3.24 + sample * 0.41;
            airborneSeed(driftingLateral, depth + 0.63, width, time, index + side * 63, local);
          }
        }
      }

      const flagsSpacing = 19.6;
      const flagsFirst = Math.max(0, Math.floor((distance - 9) / flagsSpacing));
      for (let index = flagsFirst + 2; index >= flagsFirst; index -= 1) {
        const at = index * flagsSpacing + 3.05;
        const depth = at - distance;
        if (depth < -8.3 || depth > 35) continue;
        const local = globalThis.TrilhasSim?.districtAt(at) ?? district;
        if (local !== 2) streetFlags(depth, index, width, time);
      }
    };
  }

  globalThis.TrilhasSceneryFx = Object.freeze({ create });
})();
