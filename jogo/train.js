(() => {
  "use strict";

  // The narrow gauge is expressed in the same lateral coordinates as the track.
  // All other geometry uses metres along the rails and above the sleepers.
  const trackCenter = 2.45;
  const halfGauge = 0.40;
  const tau = Math.PI * 2;

  let vapour;
  function steamTexture() {
    if (vapour) return vapour;
    vapour = document.createElement("canvas");
    vapour.width = vapour.height = 96;
    const c = vapour.getContext("2d");
    const gradient = c.createRadialGradient(45, 44, 1, 48, 48, 48);
    gradient.addColorStop(0, "#fff8e7cc");
    gradient.addColorStop(0.53, "#fff0d581");
    gradient.addColorStop(1, "#f9dec900");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 96, 96);
    return vapour;
  }

  // Front approaches the runner. The side rail is fixed in the same world as
  // the sleepers, so relative travel includes BOTH the runner and the engine.
  function position(distance, reducedMotion = false) {
    const travel = distance * (reducedMotion ? 0.12 : 0.42);
    const separation = 67 - ((distance + travel + 43) % 111 + 111) % 111;
    return { separation, travel };
  }

  function draw(ctx, { project, distance, reducedMotion, night = 0 }) {
    const { separation, travel } = position(distance, reducedMotion);
    if (separation < -24) return;
    const trainTravel = -travel;
    const engine = 0;
    const tender = -3.88;
    const wagon = -9.70;

    function point(side, height, depth) {
      // Points past the camera are already beyond the right edge of the canvas.
      return project(trackCenter + side, Math.max(-4.2, separation + 8.3 - depth), height);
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
      shape([[left, bottom, far], [right, bottom, far], [right, top, far], [left, top, far]], palette.rear);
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
      const phase = trainTravel / radius;
      for (const position of depths) wheel(halfGauge, position, radius, phase, passenger);
      for (const position of depths) wheel(-halfGauge, position, radius, phase, passenger);
    }

    function rod(depths, radius) {
      const phase = trainTravel / radius;
      const axle = radius + 0.038;
      const side = -0.593;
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
      const emission = reducedMotion ? 1.5 : travel / 1.45 + 45;
      const chimney = engine + 6.69;
      for (let puff = 6; puff >= 0; puff -= 1) {
        const age = (emission % 1 + puff) / 7;
        const variation = Math.sin((Math.floor(emission) - puff) * 2.835);
        const side = 0.02 + age * 0.25 + variation * age * 0.17;
        const h = 3.18 + 2.42 * age + Math.sin(age * 7) * 0.17;
        const depth = chimney - age * 5.3;
        const [x, y] = point(side, h, depth);
        const radius = 0.095 + age * 0.4;
        const rx = Math.max(0.1, Math.abs(point(side + radius, h, depth)[0] - x));
        const ry = Math.max(0.1, Math.abs(point(side, h + radius * 1.8, depth)[1] - y));
        const opacity = (1 - age) * 0.65;
        ctx.save();
        ctx.globalAlpha *= opacity;
        ctx.translate(x, y);
        ctx.rotate(-0.21 + variation * 0.19);
        ctx.scale(rx, ry);
        for (let lobe = 0; lobe < 3; lobe += 1) {
          const lx = (lobe - 1) * 0.48;
          const ly = Math.sin(lobe * 2.2 + variation) * 0.25;
          ctx.drawImage(steamTexture(), lx - 1, ly - 1, 2, 2);
        }
        ctx.restore();
      }
    }

    function locomotive() {
      const z = engine;
      const charcoal = ["#1d2020", "#303334", "#535047", "#a18a63", "#514f48", "#343b39", "#242d30", "#192325"];
      const brass = ["#96613b", "#c18a42", "#e5ad58", "#f7ce7b", "#bd8c48", "#8f653a", "#765234", "#5c3e2c"];
      const black = ["#242f37", "#303c46", "#475867", "#526676", "#364a56", "#273b45", "#202e38", "#192730"];
      const drivingWheels = [z + 5.36, z + 4.16, z + 2.96];

      wheelset([z + 7.08], 0.33, false);
      for (const depth of drivingWheels) wheel(halfGauge, depth, 0.53, trainTravel / 0.53, false);
      wheelset([z + 0.8], 0.32, true);

      box(-0.56, 0.56, 0.53, 0.88, z - 0.18, z + 7.48, { side: "#a44737", rear: "#70302c", top: "#c96950" });
      stroke([[-0.566, 0.67, z - 0.15], [-0.566, 0.67, z + 7.45]], "#92795b", 0.05);
      stroke([[-0.57, 0.885, z - 0.13], [-0.57, 0.885, z + 7.45]], "#e48958", 0.034);
      panel(-0.46, 0.77, 1.19, z + 5.75, z + 6.15, "#413f34");
      shape([
        [-0.55, 0.78, z + 7.37], [-0.62, 0.11, z + 8.26],
        [0.52, 0.11, z + 8.26], [0.52, 0.78, z + 7.37],
      ], "#a94330");
      for (let index = 0; index <= 7; index += 1) {
        const x = -0.52 + index * 0.146;
        stroke([[x, 0.67, z + 7.47], [x * 1.1, 0.15, z + 8.21]], "#e3a163", 0.035);
      }

      box(-0.6, 0.6, 0.89, 2.65, z + 0.1, z + 2.16, { side: "#23665f", rear: "#154347", top: "#548274" });
      panel(-0.603, 1.03, 1.12, z + 0.13, z + 2.11, "#ca6f44");
      panel(-0.606, 1.12, 1.16, z + 0.13, z + 2.11, "#edbd67");
      panel(-0.606, 1.62, 2.47, z + 0.49, z + 1.82, "#a88a60");
      panel(-0.611, 1.69, 2.40, z + 0.55, z + 1.75, "#152d35");
      panel(-0.616, 1.72, 2.37, z + 0.6, z + 0.87, "#88775a");
      shape([
        [-0.617, 2.36, z + 0.9], [-0.617, 2.36, z + 1.39],
        [-0.617, 1.75, z + 1.61], [-0.617, 1.75, z + 1.45],
      ], "#c9aa7861");
      panel(-0.619, 1.68, 2.42, z + 1.13, z + 1.195, "#91764f");
      for (const x of [-0.54, 0.25]) {
        shape([[x, 1.76, z + 2.17], [x + 0.29, 1.76, z + 2.17],
          [x + 0.29, 2.49, z + 2.17], [x, 2.49, z + 2.17]], "#c4a46c");
        shape([[x + 0.03, 1.82, z + 2.18], [x + 0.26, 1.82, z + 2.18],
          [x + 0.26, 2.44, z + 2.18], [x + 0.03, 2.44, z + 2.18]], "#152d35");
      }
      for (const step of [0.40, 0.62, 0.86]) {
        box(-0.72, -0.42, step, step + 0.074, z + 0.23, z + 0.68,
          { side: "#403c31", rear: "#5c4a38", top: "#a58660" });
      }
      archRoof(z - 0.02, z + 2.32, 0.69, 2.68, 0.22,
        ["#663437", "#935047", "#aa6251", "#84453d", "#61383c", "#4d3038"]);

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

      // The driving wheels and connecting rod sit outside the near frame.
      for (let i = drivingWheels.length - 1; i >= 0; --i) {
        wheel(-0.564, drivingWheels[i], 0.53, trainTravel / 0.53, false);
      }
      rod(drivingWheels, 0.53);
      const [cx, cy] = point(0, 1.67, z + 7.40);
      const radius = Math.abs(point(0.43, 1.67, z + 7.4)[0] - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(radius, radius * 0.86);
      function ring(x, y, r, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, tau);
        ctx.fill();
      }
      ring(0, 0, 1.02, "#181c1b");
      ring(0, 0, 0.94, "#d7a353");
      ring(0, 0, 0.88, "#423729");
      const door = ctx.createLinearGradient(-0.45, -0.85, 0, 0.7);
      door.addColorStop(0, "#827456");
      door.addColorStop(0.4, "#3c4341");
      door.addColorStop(1, "#181d1c");
      ring(0, 0, 0.81, door);
      for (let i = 0; i < 12; i++) ring(Math.cos(i * tau / 12) * 0.72, Math.sin(i * tau / 12) * 0.72, 0.038, "#cca568");
      ring(0, 0, 0.32, "#211d18");
      ring(0, 0, 0.255, "#d49c45");
      ring(0, 0, 0.15, "#803c25");
      ring(0, -1.07, 0.29, "#312922");
      ring(0, -1.07, 0.225, "#f3b152");
      ring(0, -1.07, 0.16, "#fff6bf");
      if (night > 0.01) {
        const glow = ctx.createRadialGradient(0, -1.07, 0.1, 0, -1.07, 1.6);
        glow.addColorStop(0, "#fff7d4");
        glow.addColorStop(0.35, "#ffbe5c87");
        glow.addColorStop(1, "#ffb74b00");
        ctx.globalAlpha *= night;
        ring(0, -1.07, 1.6, glow);
      }
      ctx.restore();
    }


    function fuelCar() {
      const z = tender;
      wheelset([z + 2.68, z + 0.98], 0.32, true);
      box(-0.55, 0.55, 0.48, 0.76, z - 0.08, z + 3.32, { side: "#604637", rear: "#4e3f32", top: "#8d6c50" });
      box(-0.55, 0.55, 0.68, 1.66, z + 0.14, z + 3.19, { side: "#2b6556", rear: "#214c48", top: "#52786a" });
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
        panel(-0.553, 0.76, 1.66, z + along - 0.025, z + along + 0.025, "#598777");
      }
      shape([[-0.31, 0.84, z + 0.133], [0.34, 0.84, z + 0.133], [0.34, 0.89, z + 0.129], [-0.31, 0.89, z + 0.129]], "#a87750");
    }

    function passengerCar() {
      const z = wagon;
      wheelset([z + 4.78, z + 4.13, z + 1.50, z + 0.83], 0.31, true);
      box(-0.59, 0.59, 0.47, 0.72, z - 0.15, z + 5.35, { side: "#654936", rear: "#493528", top: "#95704f" });
      box(-0.56, 0.56, 0.72, 2.48, z + 0.42, z + 5.22, { side: "#246c6a", rear: "#19464f", top: "#59847b" });
      panel(-0.563, 1.27, 2.31, z + 0.45, z + 5.19, "#e0b979");
      panel(-0.568, 1.23, 1.29, z + 0.45, z + 5.19, "#ffd488");
      panel(-0.568, 2.28, 2.34, z + 0.45, z + 5.19, "#b16141");
      panel(-0.569, 0.79, 0.84, z + 0.45, z + 5.19, "#a3543a");
      for (const offset of [0.70, 1.63, 2.56, 3.49, 4.42]) {
        const near = z + offset;
        const far = near + 0.57;
        panel(-0.574, 1.40, 2.20, near - 0.043, far + 0.047, "#86513a");
        panel(-0.579, 1.46, 2.14, near, far, "#244d62");
        if (night > 0.01) {
          ctx.save();
          ctx.globalAlpha *= night;
          panel(-0.579, 1.46, 2.14, near, far, "#ffcf72");
          ctx.restore();
        }
        shape([[-0.584, 2.095, near + 0.06], [-0.584, 2.095, near + 0.24],
          [-0.584, 1.49, far - 0.06], [-0.584, 1.49, far - 0.17]], "#aadad9a0");
        panel(-0.587, 1.44, 2.15, near + 0.257, near + 0.305, "#bf9569");
        panel(-0.59, 1.688, 1.716, near, far, "#bea278");
      }
      const endPlane = z + 0.412;
      shape([[-0.25, 0.76, endPlane], [0.25, 0.76, endPlane], [0.25, 2.35, endPlane], [-0.25, 2.35, endPlane]], "#d0a061");
      shape([[-0.201, 0.79, endPlane - 0.01], [0.201, 0.79, endPlane - 0.01], [0.201, 2.29, endPlane - 0.01], [-0.201, 2.29, endPlane - 0.01]], "#247075");
      shape([[-0.144, 1.39, endPlane - 0.02], [0.144, 1.39, endPlane - 0.02], [0.144, 2.24, endPlane - 0.02], [-0.144, 2.24, endPlane - 0.02]], "#193446");
      stroke([[-0.14, 1.78, endPlane - 0.025], [0.14, 1.78, endPlane - 0.025]], "#a8885d", 0.045);
      for (const side of [-0.48, 0.48]) {
        box(side - 0.055, side + 0.055, 1.45, 1.57, z + 0.326, z + 0.44,
          { side: "#9a7851", rear: "#b16c49", top: "#dfb880" });
        stroke([[side, 0.73, z - 0.12], [side, 1.24, z - 0.12], [side, 1.24, z + 0.39]], "#ab8960", 0.054);
        stroke([[side, 0.73, z + 0.09], [side, 1.24, z + 0.09]], "#584c39", 0.045);
      }
      stroke([[-0.48, 0.92, z - 0.135], [0.48, 0.92, z - 0.135]], "#6d533c", 0.050);
      archRoof(z - 0.04, z + 5.34, 0.64, 2.47, 0.28,
        ["#27404d", "#395466", "#6c8391", "#536b7a", "#425967", "#314854"]);
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha *= Math.min(1, (67 - separation) / 15);
    underTrain();
    passengerCar();
    fuelCar();
    locomotive();
    smoke();
    ctx.restore();
  }

  globalThis.TrilhasTrain = Object.freeze({ draw, trackCenter, position });
})();
