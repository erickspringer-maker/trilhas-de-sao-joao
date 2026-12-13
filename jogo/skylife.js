(() => {
  "use strict";

  const TAU = 2 * Math.PI;
  const CLOUDS = [
    { sprite: 0, x: 0.18, y: 0.18, span: 0.25, drift: 0.023, opacity: 0.57 },
    { sprite: 1, x: 0.52, y: 0.41, span: 0.34, drift: 0.032, opacity: 0.78 },
    { sprite: 0, x: 0.93, y: 0.56, span: 0.24, drift: 0.021, opacity: 0.55 },
  ];
  const BANKS = [
    [
      [0.16, 0.57, 0.14, 0.15],
      [0.28, 0.51, 0.17, 0.22],
      [0.42, 0.38, 0.13, 0.23],
      [0.51, 0.49, 0.18, 0.27],
      [0.65, 0.57, 0.17, 0.19],
      [0.78, 0.57, 0.17, 0.11],
    ],
    [
      [0.15, 0.58, 0.14, 0.14],
      [0.30, 0.48, 0.18, 0.23],
      [0.40, 0.43, 0.17, 0.30],
      [0.52, 0.34, 0.15, 0.22],
      [0.62, 0.49, 0.19, 0.29],
      [0.75, 0.57, 0.15, 0.16],
      [0.87, 0.57, 0.11, 0.10],
    ],
  ];
  const FORMATION = [
    [0, 0, 1.0],
    [-13, 4, 0.82],
    [-25, 9, 0.72],
    [-37, 9, 0.64],
    [-15, -7, 0.86],
    [-29, -12, 0.72],
    [-46, -12, 0.60],
  ];

  let cloudSprites;
  const clamp = (number) => Math.min(1, Math.max(0, number));
  const lerp = (from, to, factor) => from + (to - from) * factor;
  const repeat = (number, period) => ((number % period) + period) % period;

  function smoothing(value) {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  }

  function lattice(x, y, seed) {
    const bits = Math.imul(x + seed, 374761393) + Math.imul(y - seed, 668265263);
    const mixed = Math.imul(bits ^ (bits >>> 13), 1274126177);
    return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
  }

  function noise(x, y, seed) {
    const floorX = Math.floor(x);
    const floorY = Math.floor(y);
    const weightX = smoothing(x - floorX);
    const weightY = smoothing(y - floorY);
    return lerp(
      lerp(lattice(floorX, floorY, seed), lattice(floorX + 1, floorY, seed), weightX),
      lerp(lattice(floorX, floorY + 1, seed), lattice(floorX + 1, floorY + 1, seed), weightX),
      weightY,
    );
  }

  function makeCloud(bank, seed) {
    const sprite = document.createElement("canvas");
    sprite.width = 216;
    sprite.height = 72;
    const brush = sprite.getContext("2d");
    const { width, height } = sprite;
    const density = new Float32Array(width * height);
    const image = brush.createImageData(width, height);

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const u = x / width;
        const v = y / height;
        let silhouette = -1;
        for (const [cx, cy, rx, ry] of bank) {
          const dx = (u - cx) / rx;
          const dy = (v - cy) / ry;
          silhouette = Math.max(silhouette, 1 - dx * dx - dy * dy);
        }
        if (silhouette < -0.50) continue;
        const curls = (noise(u * 13.0, v * 7.5, seed) - 0.5) * 0.65;
        const wisps = (noise(u * 29.0, v * 18.5, seed + 67) - 0.5) * 0.22;
        density[y * width + x] = Math.max(0, silhouette + curls + wisps + 0.13);
      }
    }

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = y * width + x;
        const volume = density[index];
        if (!volume) continue;
        const texel = index * 4;
        const leftToRight = density[index - 1] - density[index + 1];
        const groundToSky = density[index + width] - density[index - width];
        const heightLight = (0.63 - y / height) * 1.40;
        const light = clamp(0.52 + heightLight + leftToRight * 2.0 + groundToSky * 1.7);
        image.data[texel] = lerp(197, 255, light);
        image.data[texel + 1] = lerp(172, 244, light);
        image.data[texel + 2] = lerp(155, 221, light);
        image.data[texel + 3] = smoothing(volume / 0.69) * 242;
      }
    }
    brush.putImageData(image, 0, 0);
    return sprite;
  }

  function create(ctx) {
    function paintClouds(width, skyDepth, seconds, cameraShift, district) {
      if (!cloudSprites) cloudSprites = BANKS.map((bank, index) => makeCloud(bank, 109 + index * 23));
      for (const cloud of CLOUDS) {
        const span = width * cloud.span;
        const y = skyDepth * cloud.y + cameraShift * 0.18;
        const center = (repeat(cloud.x + 0.29 + seconds * cloud.drift, 1.58) - 0.29) * width;
        const alt = Math.min(span * 0.29, skyDepth * 0.28);
        if (center + span * 0.5 < 0 || center - span * 0.5 > width) continue;
        ctx.globalAlpha = cloud.opacity * (district === 2 ? 0.78 : 1);
        ctx.drawImage(cloudSprites[cloud.sprite], center - span * 0.5, y - alt * 0.5, span, alt);
      }
      ctx.globalAlpha = 1;
    }

    function paintBird(x, y, size, wing, direction) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(direction * size, size);
      ctx.fillStyle = "#403c33";
      ctx.beginPath();
      ctx.moveTo(-0.78, 0.12);
      ctx.quadraticCurveTo(-0.53, -0.23, -0.08, -0.16);
      ctx.quadraticCurveTo(0.23, -0.08, 0.56, -0.72 * wing - 0.09);
      ctx.quadraticCurveTo(1.05, -0.65 * wing - 0.17, 1.66, -0.75 * wing - 0.05);
      ctx.quadraticCurveTo(1.27, -0.19 * wing + 0.14, 0.69, 0.05);
      ctx.quadraticCurveTo(0.43, 0.09, 0.23, 0.12);
      ctx.quadraticCurveTo(0.51, 0.19, 0.77, 0.28);
      ctx.quadraticCurveTo(0.44, 0.38, -0.23, 0.33);
      ctx.quadraticCurveTo(-0.55, 0.29, -0.82, 0.19);
      ctx.lineTo(-1.03, 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#564435";
      ctx.beginPath();
      ctx.moveTo(-0.36, 0.02);
      ctx.quadraticCurveTo(-0.80, -0.08 - wing * 0.15, -1.14, -0.56 * wing);
      ctx.quadraticCurveTo(-1.57, -0.31 * wing, -1.80, 0.06 - wing * 0.29);
      ctx.quadraticCurveTo(-1.28, 0.04, -0.95, 0.21);
      ctx.lineTo(0.22, 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function flock(width, skyDepth, seconds, cameraShift, reducedMotion) {
      const time = reducedMotion ? 1.25 : seconds;
      const lap = Math.floor(time / 19);
      const local = repeat(time, 19);
      const direction = lap % 2 ? -1 : 1;
      const progress = local + (lap === 0 ? 4.05 : 0);
      const travel = -0.15 + progress * 0.110;
      if (travel > 1.19) return;
      const center = (direction > 0 ? travel : 1 - travel) * width;
      const y = skyDepth * (0.74 - Math.sin(travel * 2.3) * 0.12) + cameraShift * 0.16;
      const scale = Math.max(0.76, Math.min(1.28, width / 372));
      ctx.globalAlpha = reducedMotion ? 0.64 : 0.86;
      for (const [index, [spread, rise, size]] of FORMATION.entries()) {
        const flap = reducedMotion ? 0.76 : Math.sin(TAU * (time * (2.05 + 0.07 * index) + index * 0.121));
        const breathing = reducedMotion ? 0 : Math.sin(time * 2.5 + index * 0.81);
        const birdX = center + spread * scale * direction + breathing * 1.45;
        const birdY = y + rise * scale * 0.63 + breathing * 1.1;
        if (birdX >= -7 && birdX <= width + 7) paintBird(birdX, birdY, size * scale * 3.12, flap, direction);
      }
      ctx.globalAlpha = 1;
    }

    function aircraft(width, skyDepth, seconds, cameraShift) {
      const lap = Math.floor(seconds / 31);
      const pass = repeat(seconds, 31) + (lap === 0 ? 1.3 : 0);
      const position = 1.12 - pass * 0.147;
      if (position < -0.15 || position > 1.13) return;
      const direction = lap % 2 ? 1 : -1;
      const x = (direction < 0 ? position : 1 - position) * width;
      const y = skyDepth * (0.31 + Math.sin(pass * 0.42) * 0.072) + cameraShift * 0.16;
      const scale = Math.max(0.77, Math.min(1.18, width / 375));

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(direction * scale, scale);
      ctx.rotate(Math.cos(pass * 0.43) * 0.045);

      const wake = ctx.createLinearGradient(-45, 0, -12, 0);
      wake.addColorStop(0, "#ffeece00");
      wake.addColorStop(1, "#f7e4b84d");
      ctx.strokeStyle = wake;
      ctx.lineWidth = 1.15;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-45, 0.95);
      ctx.quadraticCurveTo(-30, -0.2, -12, 0.1);
      ctx.stroke();

      // The near wing and raised tail remain readable at small phone sizes.
      ctx.fillStyle = "#52473d";
      ctx.beginPath();
      ctx.moveTo(9.8, -0.88);
      ctx.quadraticCurveTo(13.7, -0.59, 13.9, 0.58);
      ctx.quadraticCurveTo(13.8, 1.70, 10.1, 2.02);
      ctx.lineTo(-9.98, 1.71);
      ctx.quadraticCurveTo(-12.65, 1.35, -13.0, 0.55);
      ctx.lineTo(-10.2, 0.06);
      ctx.lineTo(-12.0, -4.84);
      ctx.lineTo(-9.3, -4.68);
      ctx.lineTo(-5.9, -0.48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#696054";
      ctx.beginPath();
      ctx.moveTo(3.94, 0.11);
      ctx.lineTo(-5.2, -6.88);
      ctx.lineTo(-8.0, -6.55);
      ctx.lineTo(-1.52, 0.50);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#393a35";
      ctx.beginPath();
      ctx.moveTo(4.7, 0.89);
      ctx.lineTo(-3.83, 8.2);
      ctx.lineTo(-7.43, 8.0);
      ctx.lineTo(-1.1, 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f1d7af";
      ctx.lineWidth = 0.56;
      ctx.beginPath();
      ctx.moveTo(-5.55, -0.39);
      ctx.lineTo(9.6, -0.53);
      ctx.stroke();
      ctx.fillStyle = "#ecbb7c";
      ctx.fillRect(8.4, 0.06, 2.1, 0.58);
      ctx.restore();
    }

    return ({ width, height, horizon, cameraShift = 0, seconds = 0, district = 0, reducedMotion = false }) => {
      if (width < 1 || height < 1) return;
      const skyDepth = Math.min(height * 0.198, horizon * 0.76);
      const time = Math.max(0, seconds);
      ctx.save();
      paintClouds(width, skyDepth, reducedMotion ? 0 : time, cameraShift, district);
      flock(width, skyDepth, time, cameraShift, reducedMotion);
      if (!reducedMotion) aircraft(width, skyDepth, time, cameraShift);
      ctx.restore();
    };
  }

  globalThis.TrilhasSky = Object.freeze({ create });
})();
