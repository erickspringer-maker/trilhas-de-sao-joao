(() => {
  "use strict";

  // The narrow gauge is expressed in the same lateral coordinates as the track.
  // All other geometry uses metres along the rails and above the sleepers.
  const trackCenter = 2.45;
  const halfGauge = 0.40;
  const tau = Math.PI * 2;

  function draw(ctx, { project, distance }) {
    const separation = 9.4 + 2.7 * Math.sin(0.85 + distance / 93);
    const trainTravel = distance + separation;
    const engine = separation + 4.1;
    const tender = separation + 0.22;
    const wagon = separation - 5.6;

    function point(side, height, depth) {
      return project(trackCenter + side, depth, height);
    }

    function shape(vertices, color) {
      const start = point(...vertices[0]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(start[0], start[1]);
      for (const vertex of vertices.slice(1)) {
        const next = point(...vertex);
        ctx.lineTo(next[0], next[1]);
      }
      ctx.closePath();
      ctx.fill();
    }

    function stroke(vertices, color, size = 1) {
      const start = point(...vertices[0]);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(0.33, Math.hypot(point(0, 2, vertices[0][2])[1] - point(0, 1, vertices[0][2])[1], 0) * size);
      ctx.beginPath();
      ctx.moveTo(start[0], start[1]);
      for (const vertex of vertices.slice(1)) {
        const next = point(...vertex);
        ctx.lineTo(next[0], next[1]);
      }
      ctx.stroke();
    }

    function box(left, right, bottom, top, near, far, palette) {
      shape([[left, bottom, near], [left, bottom, far], [left, top, far], [left, top, near]], palette.side);
      shape([[left, bottom, near], [right, bottom, near], [right, top, near], [left, top, near]], palette.rear);
      shape([[left, top, near], [left, top, far], [right, top, far], [right, top, near]], palette.top);
    }

    function panel(side, bottom, top, near, far, color) {
      shape([[side, bottom, near], [side, bottom, far], [side, top, far], [side, top, near]], color);
    }

    function disc(section, centerY, radiusY, centerZ, radiusZ, color) {
      const vertices = Array.from({ length: 18 }, (_, index) => {
        const angle = index * tau / 18;
        return [section, centerY + Math.sin(angle) * radiusY, centerZ + Math.cos(angle) * radiusZ];
      });
      shape(vertices, color);
    }

    function wheel(side, depth, radius, phase, passenger) {
      const axle = radius + 0.038;
      disc(side + 0.057, axle, radius, depth, radius, "#322c26");
      disc(side, axle, radius, depth, radius, "#272925");
      disc(side - 0.003, axle, radius * 0.84, depth, radius * 0.84, "#6e6c60");
      disc(side - 0.006, axle, radius * 0.72, depth, radius * 0.72, passenger ? "#3e3f35" : "#40302a");
      for (let index = 0; index < 9; index += 1) {
        const angle = phase + index * tau / 9;
        stroke([
          [side - 0.009, axle, depth],
          [side - 0.009, axle + Math.sin(angle) * radius * 0.69, depth + Math.cos(angle) * radius * 0.69],
        ], passenger ? "#888269" : "#aa6042", radius * 0.14);
      }
      disc(side - 0.012, axle, radius * 0.22, depth, radius * 0.22, "#a6a18e");
      disc(side - 0.015, axle, radius * 0.11, depth, radius * 0.11, "#56564d");
    }

    function wheelset(depths, radius, passenger) {
      const phase = -trainTravel / radius;
      for (const position of depths) wheel(halfGauge, position, radius, phase, passenger);
      for (const position of depths) wheel(-halfGauge, position, radius, phase, passenger);
    }

    function rod(depths, radius) {
      const phase = -trainTravel / radius;
      const axle = radius + 0.038;
      const side = -halfGauge - 0.029;
      const cy = axle + Math.sin(phase) * radius * 0.38;
      const cz = Math.cos(phase) * radius * 0.38;
      const near = depths[depths.length - 1] + cz - 0.11;
      const far = depths[0] + cz + 0.11;

      stroke([[side, cy, near], [side, cy, far]], "#3a3831", 0.115);
      stroke([[side - 0.013, cy + 0.022, near], [side - 0.013, cy + 0.022, far]], "#b7ac8b", 0.055);
      stroke([[side - 0.016, cy + 0.025, far - 0.16], [side - 0.016, axle + 0.17, far + 1.42]], "#9f9379", 0.070);
      for (const depth of depths) {
        disc(side - 0.021, cy + 0.005, 0.092, depth + cz, 0.092, "#d5bd9e");
      }
    }

    function ovalXZ(side, y, depth, radiusX, radiusZ, color) {
      const vertices = Array.from({ length: 18 }, (_, index) => {
        const angle = index * tau / 18;
        return [side + Math.sin(angle) * radiusX, y, depth + Math.cos(angle) * radiusZ];
      });
      shape(vertices, color);
    }

    function verticalBand(depth, lower, upper, radius, topRadius, palette, depthRatio = 1.78) {
      function corner(angle, y, width) {
        return [Math.sin(angle) * width, y, depth + Math.cos(angle) * width * depthRatio];
      }
      for (let index = 0; index < palette.length; index += 1) {
        const a = Math.PI * (0.63 + index / palette.length);
        const b = Math.PI * (0.63 + (index + 1) / palette.length);
        shape([corner(a, lower, radius), corner(b, lower, radius), corner(b, upper, topRadius), corner(a, upper, topRadius)], palette[index]);
      }
    }

    function boilerBand(near, far, centerY, radiusX, radiusY, palette) {
      function corner(angle, depth) {
        return [Math.sin(angle) * radiusX, centerY + Math.cos(angle) * radiusY, depth];
      }
      for (let index = 0; index < palette.length; index += 1) {
        const a = Math.PI * (-0.695 + index / palette.length);
        const b = Math.PI * (-0.695 + (index + 1) / palette.length);
        shape([corner(a, near), corner(b, near), corner(b, far), corner(a, far)], palette[index]);
      }
    }

    function archRoof(near, far, halfWidth, base, rise, palette) {
      function pointOnRoof(fraction, end) {
        return [halfWidth * fraction, base + rise * (1 - fraction * fraction), end];
      }
      for (let index = 0; index < palette.length; index += 1) {
        const a = 2 * index / palette.length - 1;
        const b = 2 * (index + 1) / palette.length - 1;
        shape([pointOnRoof(a, near), pointOnRoof(b, near), pointOnRoof(b, far), pointOnRoof(a, far)], palette[index]);
        stroke([pointOnRoof(a, near), pointOnRoof(b, near)], "#42352b", 0.052);
      }
      stroke([pointOnRoof(-1, near), pointOnRoof(-1, far)], "#a38b69", 0.034);
    }

    function underTrain() {
      shape([
        [-0.56, 0.015, wagon - 0.53], [0.64, 0.015, wagon - 0.53],
        [0.62, 0.015, engine + 8.35], [-0.51, 0.015, engine + 8.22],
      ], "#32271e55");
      box(-0.11, 0.11, 0.48, 0.59, wagon + 5.58, tender + 0.65,
        { side: "#262d29", rear: "#3f342d", top: "#817663" });
      box(-0.11, 0.11, 0.52, 0.65, tender + 3.57, engine + 0.48,
        { side: "#39342e", rear: "#44392f", top: "#8d7861" });
    }

    function smoke() {
      const emission = trainTravel / 2.16;
      const chimney = engine + 6.69;
      for (let puff = 6; puff >= 0; puff -= 1) {
        const age = (emission % 1 + puff) / 7;
        const variation = Math.sin((Math.floor(emission) - puff) * 2.835);
        const side = 0.02 + age * 0.25 + variation * age * 0.17;
        const h = 3.18 + 2.42 * age + Math.sin(age * 7) * 0.17;
        const depth = chimney - age * 4.82;
        const [x, y] = point(side, h, depth);
        const radius = 0.095 + age * 0.4;
        const rx = Math.max(0.1, Math.abs(point(side + radius, h, depth)[0] - x));
        const ry = Math.max(0.1, Math.abs(point(side, h + radius * 1.8, depth)[1] - y));
        const opacity = (1 - age) * 0.65;
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.translate(x, y);
        ctx.rotate(-0.21 + variation * 0.19);
        ctx.scale(rx, ry);
        for (let lobe = 0; lobe < 3; lobe += 1) {
          const lx = (lobe - 1) * 0.48;
          const ly = Math.sin(lobe * 2.2 + variation) * 0.25;
          const gradient = ctx.createRadialGradient(lx - 0.12, ly - 0.1, 0.02, lx, ly, 1);
          gradient.addColorStop(0, "#fff4deb8");
          gradient.addColorStop(0.53, "#f8e5c1a3");
          gradient.addColorStop(1, "#f5e4c700");
          ctx.fillStyle = gradient;
          ctx.fillRect(lx - 1, ly - 1, 2, 2);
        }
        ctx.restore();
      }
    }

    function locomotive() {
      const z = engine;
      const charcoal = ["#3d382f", "#4b4134", "#685346", "#706052", "#555149", "#3b3d35", "#31352f", "#292d28"];
      const brass = ["#775438", "#977144", "#bc9355", "#d2ac69", "#a17d4c", "#745d3c", "#614b34", "#51402e"];
      const black = ["#34322b", "#403a31", "#585043", "#635744", "#4b4b41", "#30362f", "#292e28", "#242823"];
      const drivingWheels = [z + 5.36, z + 4.16, z + 2.96];

      wheelset([z + 7.08], 0.33, false);
      wheelset(drivingWheels, 0.53, false);
      wheelset([z + 0.8], 0.32, true);

      box(-0.56, 0.56, 0.53, 0.88, z - 0.18, z + 7.48, { side: "#743d2e", rear: "#612c25", top: "#875541" });
      stroke([[-0.566, 0.67, z - 0.15], [-0.566, 0.67, z + 7.45]], "#92795b", 0.05);
      stroke([[-0.57, 0.885, z - 0.13], [-0.57, 0.885, z + 7.45]], "#bd7950", 0.034);
      panel(-0.46, 0.77, 1.19, z + 5.75, z + 6.15, "#413f34");
      shape([
        [-0.55, 0.78, z + 7.37], [-0.62, 0.11, z + 8.26],
        [0.52, 0.11, z + 8.26], [0.52, 0.78, z + 7.37],
      ], "#8e4a34");
      for (let index = 0; index <= 7; index += 1) {
        const x = -0.52 + index * 0.146;
        stroke([[x, 0.67, z + 7.47], [x * 1.1, 0.15, z + 8.21]], "#c08052", 0.035);
      }

      box(-0.45, 0.45, 0.80, 1.77, z + 1.6, z + 3.42,
        { side: "#3b3931", rear: "#37352d", top: "#575144" });
      boilerBand(z + 1.85, z + 6.63, 1.68, 0.435, 0.55, charcoal);
      boilerBand(z + 6.6, z + 7.31, 1.68, 0.433, 0.54, black);
      for (const offset of [2.55, 4.07, 5.37, 6.57]) {
        boilerBand(z + offset, z + offset + 0.092, 1.68, 0.452, 0.566, brass);
      }
      boilerBand(z + 7.24, z + 7.38, 1.68, 0.454, 0.568, black);
      stroke([[-0.432, 1.56, z + 2.42], [-0.455, 1.58, z + 5.76], [-0.432, 1.68, z + 6.52]], "#b79968", 0.04);
      stroke([[-0.405, 1.91, z + 2.10], [-0.405, 1.91, z + 6.81]], "#d9c6a285", 0.024);
      for (const offset of [3.05, 5.16, 6.49]) {
        stroke([[-0.432, 1.59, z + offset], [-0.377, 1.76, z + offset]], "#89714f", 0.045);
      }

      const stack = z + 6.69;
      verticalBand(stack, 2.11, 2.42, 0.18, 0.107, black);
      verticalBand(stack, 2.41, 2.85, 0.109, 0.127, charcoal);
      verticalBand(stack, 2.84, 3.12, 0.124, 0.223, black);
      verticalBand(stack, 3.105, 3.18, 0.224, 0.227, brass);
      ovalXZ(0, 3.183, stack, 0.229, 0.404, "#a58d69");
      ovalXZ(0, 3.188, stack, 0.18, 0.323, "#29251e");

      for (const [offset, radius, height] of [[3.45, 0.22, 0.33], [5.03, 0.15, 0.23]]) {
        const d = z + offset;
        verticalBand(d, 2.12, 2.22, radius * 1.15, radius, charcoal);
        verticalBand(d, 2.21, 2.19 + height, radius, radius * 0.79, brass);
        verticalBand(d, 2.19 + height, 2.25 + height, radius * 0.82, radius * 0.62, brass);
        ovalXZ(0, 2.25 + height, d, radius * 0.63, radius * 1.09, "#bd985e");
      }
      box(-0.13, 0.13, 1.91, 2.21, z + 7.13, z + 7.55,
        { side: "#a8814d", rear: "#64492f", top: "#dbb674" });
      panel(-0.136, 1.98, 2.147, z + 7.38, z + 7.50, "#e1bd77");

      box(-0.6, 0.6, 0.89, 2.65, z + 0.1, z + 2.16, { side: "#44443a", rear: "#2f3028", top: "#6a5b48" });
      panel(-0.603, 1.03, 1.12, z + 0.13, z + 2.11, "#9a6045");
      panel(-0.606, 1.12, 1.16, z + 0.13, z + 2.11, "#bd955e");
      panel(-0.606, 1.62, 2.47, z + 0.49, z + 1.82, "#a88a60");
      panel(-0.611, 1.69, 2.40, z + 0.55, z + 1.75, "#222923");
      panel(-0.616, 1.72, 2.37, z + 0.6, z + 0.87, "#88775a");
      shape([
        [-0.617, 2.36, z + 0.9], [-0.617, 2.36, z + 1.39],
        [-0.617, 1.75, z + 1.61], [-0.617, 1.75, z + 1.45],
      ], "#c9aa7861");
      panel(-0.619, 1.68, 2.42, z + 1.13, z + 1.195, "#91764f");
      shape([
        [-0.33, 1.59, z + 0.091], [0.33, 1.59, z + 0.091],
        [0.33, 2.49, z + 0.091], [-0.33, 2.49, z + 0.091],
      ], "#a28055");
      shape([
        [-0.265, 1.66, z + 0.086], [0.265, 1.66, z + 0.086],
        [0.265, 2.42, z + 0.086], [-0.265, 2.42, z + 0.086],
      ], "#232923");
      stroke([[0.012, 1.67, z + 0.078], [0.012, 2.44, z + 0.078]], "#856e4b", 0.06);
      stroke([[-0.505, 1.11, z + 0.076], [-0.505, 1.91, z + 0.076]], "#c0a67e", 0.05);
      stroke([[0.5, 1.11, z + 0.074], [0.50, 1.91, z + 0.074]], "#a48a65", 0.05);
      for (const step of [0.40, 0.62, 0.86]) {
        box(-0.72, -0.42, step, step + 0.074, z + 0.23, z + 0.68,
          { side: "#403c31", rear: "#5c4a38", top: "#a58660" });
      }
      archRoof(z - 0.02, z + 2.32, 0.69, 2.68, 0.22,
        ["#50403a", "#735447", "#795a4a", "#695145", "#565048", "#4b453c"]);
      rod(drivingWheels, 0.53);
    }


    function fuelCar() {
      const z = tender;
      wheelset([z + 2.68, z + 0.98], 0.32, true);
      box(-0.55, 0.55, 0.48, 0.76, z - 0.08, z + 3.32, { side: "#604637", rear: "#4e3f32", top: "#8d6c50" });
      box(-0.55, 0.55, 0.68, 1.66, z + 0.14, z + 3.19, { side: "#404239", rear: "#363930", top: "#786956" });
      const coalColors = ["#3e3c31", "#514a3e", "#595045", "#33342b", "#6c5847"];
      shape([[-0.486, 1.67, z + 0.22], [-0.486, 1.67, z + 3.12], [0.486, 1.67, z + 3.12], [0.486, 1.67, z + 0.22]], "#302f29");
      for (let row = 0; row < 5; row += 1) {
        for (let column = 0; column < 5; column += 1) {
          const x = -0.401 + column * 0.191 + (row % 2) * 0.043;
          const d = z + 2.91 - row * 0.57;
          const y = 1.71 + 0.095 * Math.sin((row * 1.8 + column) * 2.29) + (column > 0 && column < 4 ? 0.10 : 0);
          shape([[x - 0.06, y - 0.02, d], [x - 0.026, y + 0.09, d + 0.21],
            [x + 0.105, y + 0.067, d + 0.171], [x + 0.11, y - 0.02, d - 0.061]], coalColors[(row + column * 3) % coalColors.length]);
        }
      }
      for (const edge of [-0.556, 0.553]) {
        stroke([[edge, 1.669, z + 0.13], [edge, 1.669, z + 3.19]], "#a0835d", 0.052);
        stroke([[edge, 0.75, z + 0.13], [edge, 0.75, z + 3.19]], "#a66d4b", 0.053);
      }
      for (const along of [0.34, 1.0, 1.66, 2.32, 2.99]) {
        panel(-0.553, 0.76, 1.66, z + along - 0.025, z + along + 0.025, "#6e624f");
      }
      shape([[-0.31, 0.84, z + 0.133], [0.34, 0.84, z + 0.133], [0.34, 0.89, z + 0.129], [-0.31, 0.89, z + 0.129]], "#a87750");
    }

    function passengerCar() {
      const z = wagon;
      wheelset([z + 4.78, z + 4.13, z + 1.50, z + 0.83], 0.31, true);
      box(-0.59, 0.59, 0.47, 0.72, z - 0.15, z + 5.35, { side: "#654936", rear: "#493528", top: "#95704f" });
      box(-0.56, 0.56, 0.72, 2.48, z + 0.42, z + 5.22, { side: "#595748", rear: "#43453a", top: "#74634d" });
      panel(-0.563, 1.27, 2.31, z + 0.45, z + 5.19, "#b98d5f");
      panel(-0.568, 1.23, 1.29, z + 0.45, z + 5.19, "#d5a971");
      panel(-0.568, 2.28, 2.34, z + 0.45, z + 5.19, "#926945");
      panel(-0.569, 0.79, 0.84, z + 0.45, z + 5.19, "#80664c");
      for (const offset of [0.70, 1.63, 2.56, 3.49, 4.42]) {
        const near = z + offset;
        const far = near + 0.57;
        panel(-0.574, 1.40, 2.20, near - 0.043, far + 0.047, "#75543a");
        panel(-0.579, 1.46, 2.14, near, far, "#4c544a");
        shape([[-0.584, 2.095, near + 0.06], [-0.584, 2.095, near + 0.24],
          [-0.584, 1.49, far - 0.06], [-0.584, 1.49, far - 0.17]], "#c2ae808e");
        panel(-0.587, 1.44, 2.15, near + 0.257, near + 0.305, "#bf9569");
        panel(-0.59, 1.688, 1.716, near, far, "#bea278");
      }
      const endPlane = z + 0.412;
      shape([[-0.25, 0.76, endPlane], [0.25, 0.76, endPlane], [0.25, 2.35, endPlane], [-0.25, 2.35, endPlane]], "#8b6c49");
      shape([[-0.201, 0.79, endPlane - 0.01], [0.201, 0.79, endPlane - 0.01], [0.201, 2.29, endPlane - 0.01], [-0.201, 2.29, endPlane - 0.01]], "#595648");
      shape([[-0.144, 1.39, endPlane - 0.02], [0.144, 1.39, endPlane - 0.02], [0.144, 2.24, endPlane - 0.02], [-0.144, 2.24, endPlane - 0.02]], "#242d2c");
      stroke([[-0.14, 1.78, endPlane - 0.025], [0.14, 1.78, endPlane - 0.025]], "#a8885d", 0.045);
      for (const side of [-0.48, 0.48]) {
        box(side - 0.055, side + 0.055, 1.45, 1.57, z + 0.326, z + 0.44,
          { side: "#9a7851", rear: "#b16c49", top: "#dfb880" });
        stroke([[side, 0.73, z - 0.12], [side, 1.24, z - 0.12], [side, 1.24, z + 0.39]], "#ab8960", 0.054);
        stroke([[side, 0.73, z + 0.09], [side, 1.24, z + 0.09]], "#584c39", 0.045);
      }
      stroke([[-0.48, 0.92, z - 0.135], [0.48, 0.92, z - 0.135]], "#6d533c", 0.050);
      archRoof(z - 0.04, z + 5.34, 0.64, 2.47, 0.28,
        ["#534638", "#675748", "#867059", "#7c6b58", "#726351", "#65584a"]);
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    underTrain();
    smoke();
    locomotive();
    fuelCar();
    passengerCar();
    ctx.restore();
  }

  globalThis.TrilhasTrain = Object.freeze({ draw, trackCenter });
})();
