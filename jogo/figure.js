(() => {
  "use strict";

  // Hand-drawn runner seen from behind. It stands in while a painted atlas loads,
  // and it is the whole drawing of a runner that has no atlas yet.
  // Units: 118 per `size`, origin at the middle of the back, soles on y = 56.
  // Depth z grows toward the camera, which follows from behind and a little above:
  // what comes closer is drawn lower and a little larger.
  const GROUND = 56;
  const ANKLE = 50.5;
  const HIP = 17;
  const WAIST = 15;
  const THIGH = 16;
  const SHIN = 17.5;
  const UPPER_ARM = 12;
  const FOREARM = 11;
  // Lia's painted stride rises 22 px of 622 in flight and settles a little on the planted foot.
  const FLIGHT = 118 * 22 / 622;
  const SETTLE = 1.3;
  const OUTLINE = "#22150ec2";
  const GLOSS = "#fff3dc33";

  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const view = ([x, y, z]) => [x * (1 + z * 0.006), y + z * 0.3];

  // Ankle of one leg along a whole stride, relative to the body: [phase, height, depth].
  // Planted from 0 to 0.25: it lands ahead, rolls under the hip and pushes off behind.
  // Then the heel kicks up, the knee comes forward and the foot reaches for the ground.
  const PATH = [[0, 0, -5], [0.125, 0, 1], [0.25, 0.6, 7], [0.4, 12, 11], [0.55, 16, 3], [0.7, 11, -7], [0.85, 4, -9]];

  function along(phase) {
    const p = phase - Math.floor(phase);
    const n = PATH.length;
    let i = n - 1;
    while (PATH[i][0] > p) i -= 1;
    const at = k => PATH[(k + n) % n];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t = (p - b[0]) / ((i + 1 >= n ? 1 : c[0]) - b[0]);
    const curve = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
      + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [p < 0.2 ? 0 : Math.max(0, curve(1)), curve(2)];
  }

  // A posture is the body offsets plus, for each side (left, right), where the ankle goes
  // and how the arm swings. `swing` is the upper arm angle, positive toward the camera.
  // `flex` bends the elbow, `out` raises the arm sideways and `raise` lifts the forearm further.
  const posture = (drop, pitch, legs, arms) => ({ drop, pitch, lift: 0, sway: 0,
    legs: legs.map(([h, z, spread]) => ({ h, z, spread })),
    arms: arms.map(([swing, flex, out, raise = 0]) => ({ swing, flex, out, raise })) });
  const RISE = posture(-1, 0, [[3, 8, 1], [15, -6, 1.1]], [[-0.5, 1.2, 0.8, 0.5], [-0.5, 1.2, 0.8, 0.5]]);
  const APEX = posture(2, 0.1, [[13, 9, 1.25], [15, 5, 1.25]], [[0.15, 0.7, 0.95, 0.35], [0.15, 0.7, 0.95, 0.35]]);
  const FALL = posture(0, 0, [[7, 4, 1.1], [3, -3, 1.05]], [[-0.25, 0.8, 0.85, 1], [-0.25, 0.8, 0.85, 1]]);
  const LAND = posture(9, 0.4, [[0, 2, 1.55], [0, -1, 1.55]], [[-0.3, 1, 0.8], [-0.3, 1, 0.8]]);

  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const out = {};
    for (const key of ["drop", "pitch", "lift", "sway"]) out[key] = mix(a[key], b[key], t);
    out.legs = a.legs.map((leg, i) => ({ h: mix(leg.h, b.legs[i].h, t), z: mix(leg.z, b.legs[i].z, t),
      spread: mix(leg.spread, b.legs[i].spread, t) }));
    out.arms = a.arms.map((arm, i) => ({ swing: mix(arm.swing, b.arms[i].swing, t),
      flex: mix(arm.flex, b.arms[i].flex, t), out: mix(arm.out, b.arms[i].out, t),
      raise: mix(arm.raise, b.arms[i].raise, t) }));
    return out;
  }

  // Each arm swings against the leg of its side. Each leg is half a stride from the other.
  function running(stride, reduced) {
    const right = stride / (Math.PI * 2);
    const wave = Math.sin(stride * 2);
    return {
      drop: reduced ? 0 : SETTLE * Math.max(0, wave) ** 2,
      pitch: 0.06,
      lift: reduced ? 0 : FLIGHT * Math.max(0, -wave) ** 2,
      sway: Math.cos(stride) * 0.7,
      legs: [right + 0.5, right].map(phase => {
        const [h, z] = along(phase);
        return { h, z, spread: 1 };
      }),
      arms: [right + 0.5, right].map(phase => {
        const swing = 0.75 * Math.cos(phase * Math.PI * 2 - 0.25);
        return { swing, flex: 1.45 + Math.max(0, -swing) * 0.55, out: 0.3 + Math.max(0, swing) * 0.2, raise: 0 };
      }),
    };
  }

  // Low steps with the knees apart and the back bent over them.
  function ducking(stride, duckTime) {
    const depth = 0.6 + 0.4 * smooth(duckTime / 0.09);
    const right = stride / (Math.PI * 2);
    return {
      drop: 13 * depth,
      pitch: depth,
      lift: 0,
      sway: Math.cos(stride) * 0.5,
      legs: [right + 0.5, right].map(phase => {
        const [h, z] = along(phase);
        return { h: h * 0.4, z: z * 0.55, spread: 1.8 };
      }),
      arms: [right + 0.5, right].map(phase => ({
        swing: -0.35 + 0.22 * Math.cos(phase * Math.PI * 2), flex: 1.2, out: 0.65, raise: 0,
      })),
    };
  }

  // Three moments in the air, read from the vertical speed as the painted sheets do.
  function flying(pose) {
    const t = pose.falling ? 1 : clamp(0.5 - (pose.verticalSpeed ?? 0) / 7);
    return t < 0.5 ? blend(RISE, APEX, smooth(t * 2)) : blend(APEX, FALL, smooth(t * 2 - 1));
  }

  function choose(pose) {
    const stride = pose.stride ?? Math.asin(clamp(pose.swing ?? 0, -1, 1));
    if (pose.airborne) return flying(pose);
    if (pose.crouching) return ducking(stride, pose.duckTime ?? 1);
    // The landing pose fades back into the stride.
    return blend(running(stride, !!pose.reduced), LAND, smooth(((pose.landing ?? 0) - 0.25) / 0.45));
  }

  function create(ctx) {
    function trace(points) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
    }

    function polygon(points, fill, edge = true) {
      ctx.fillStyle = fill;
      trace(points);
      ctx.closePath();
      ctx.fill();
      if (edge) stroke(OUTLINE, 1.3);
    }

    function stroke(color, size) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    function line(points, color, size = 1) {
      trace(points);
      stroke(color, size);
    }

    function ellipse(x, y, rx, ry, fill, angle = 0, edge = false) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), angle, 0, Math.PI * 2);
      ctx.fill();
      if (edge) stroke(OUTLINE, 1.2);
    }

    function rectangle(x, y, w, h, r, fill, edge = false) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fill();
      if (edge) stroke(OUTLINE, 1.2);
    }

    function shade(light, dark, x0, y0, x1, y1) {
      const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
      gradient.addColorStop(0, light);
      gradient.addColorStop(1, dark);
      return gradient;
    }

    // Two segments with one outline, so the knee or the elbow shows no seam.
    // A thin gloss on the side of the light, which comes from the upper right.
    function limb(a, b, c, upper, lower, upperSize, lowerSize) {
      line([a, b], OUTLINE, upperSize + 2.2);
      line([b, c], OUTLINE, lowerSize + 2.2);
      line([a, b], upper, upperSize);
      line([b, c], lower, lowerSize);
      const shift = lowerSize * 0.24;
      line([[b[0] + shift, b[1] - shift * 0.4], [c[0] + shift, c[1] - shift * 0.4]], GLOSS, lowerSize * 0.32);
    }

    // Leg from the hip to the ankle, in depth. The knee bends forward, away from the camera.
    function leg(side, step, hipY, sway) {
      const dy = ANKLE - step.h - hipY;
      const dz = step.z;
      const length = Math.hypot(dy, dz) || 1;
      const uy = dy / length;
      const uz = dz / length;
      const reach = clamp(length, Math.abs(THIGH - SHIN) + 1, THIGH + SHIN - 0.01);
      const bend = Math.acos(clamp((THIGH * THIGH + reach * reach - SHIN * SHIN) / (2 * THIGH * reach), -1, 1));
      const kneeY = hipY + THIGH * (uy * Math.cos(bend) + uz * Math.sin(bend));
      const kneeZ = THIGH * (uz * Math.cos(bend) - uy * Math.sin(bend));
      const ankleY = hipY + uy * reach;
      const ankleZ = uz * reach;
      const forward = Math.max(0, -kneeZ);
      const shin = Math.atan2(ankleZ - kneeZ, ankleY - kneeY);
      return {
        side,
        hip: [side * 6.5 + sway * 0.7, hipY, 0],
        knee: [side * (6.5 + forward * 0.25) * step.spread + sway * 0.5, kneeY, kneeZ],
        ankle: [side * 4.8 * step.spread + sway * 0.2, ankleY, ankleZ],
        // How much of the sole faces the camera: the heel kicked up behind.
        kick: clamp((shin - 0.35) / 1.1),
        depth: kneeZ + ankleZ,
      };
    }

    function shoe(look, x, y, kick, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      rectangle(-5, -3.6, 10, 9.1, 3.4, look.shoe, true);
      const sole = 1.9 + kick * 4.4;
      rectangle(-5, 5.5 - sole, 10, sole, 1.8, look.sole);
      line([[-3.4, 5.5 - sole * 0.55], [3.4, 5.5 - sole * 0.55]], look.shoeLine, 0.7);
      ctx.restore();
    }

    function drawLeg(look, joints) {
      const dark = joints.side < 0;
      const [hip, knee, ankle] = [joints.hip, joints.knee, joints.ankle].map(view);
      limb(hip, knee, ankle, dark ? look.thighShade : look.thigh, dark ? look.skinShade : look.skin, 12, 8.3);
      shoe(look, ankle[0], ankle[1], joints.kick, 1 + joints.ankle[2] * 0.006);
    }

    // Shoulder, elbow and fist, in depth. `out` turns the arm away from the body.
    function arm(side, swing, shoulderY, sway) {
      const shoulder = [side * 10.5 + sway, shoulderY, 0];
      const upperTurn = swing.out * 1.35;
      const lowerTurn = swing.out * 1.6 + swing.raise;
      const upperY = UPPER_ARM * Math.cos(swing.swing);
      const elbow = [shoulder[0] + side * (upperY * Math.sin(upperTurn) + 1.5 + 2 * Math.max(0, swing.swing)),
        shoulderY + upperY * Math.cos(upperTurn), UPPER_ARM * Math.sin(swing.swing)];
      const fore = swing.swing - swing.flex;
      const lowerY = FOREARM * Math.cos(fore);
      const hand = [elbow[0] + side * lowerY * Math.sin(lowerTurn), elbow[1] + lowerY * Math.cos(lowerTurn),
        elbow[2] + FOREARM * Math.sin(fore)];
      return { side, shoulder, elbow, hand };
    }

    function drawArm(look, joints) {
      const dark = joints.side < 0;
      const [shoulder, elbow, hand] = [joints.shoulder, joints.elbow, joints.hand].map(view);
      limb(shoulder, elbow, hand, dark ? look.sleeveShade : look.sleeve, dark ? look.skinShade : look.skin, 9, 6.05);
      ellipse(hand[0], hand[1] + 0.9, 3.65, 4.05, dark ? look.skinShade : look.skin, joints.side * 0.18, true);
    }

    function puff(look, x, y) {
      ellipse(x, y, 8.8, 7.5, look.hairBase, x < 0 ? -0.27 : 0.27, true);
      for (let i = 0; i < 5; i += 1) {
        const angle = i * 1.25 + x * 0.2;
        ellipse(x + Math.sin(angle) * 4.1, y + Math.cos(angle) * 3.7, 3.35, 2.9, i % 2 ? look.hairMid : look.hairCurl, angle);
      }
      ellipse(x * 0.67, y - 2.1, 1.6, 3.3, look.hairTie, x < 0 ? -0.5 : 0.5);
    }

    // Short curls: small bumps that make the outline of the cap curly, and a few
    // lighter ones only where the light falls, at the upper right. Never dark spots.
    function curls(look) {
      for (let i = 0; i < 13; i += 1) {
        const angle = -2.75 + i * 0.46;
        ellipse(-0.4 + Math.cos(angle) * 12.6, -33.6 + Math.sin(angle) * 11.6, 3, 2.6, look.hairMid, angle);
      }
      for (const [x, y, angle] of [[4, -41.5, 0.4], [8.3, -38, 0.9], [1.2, -37.6, 0.2], [6.2, -34, 0.7], [-3.2, -40.6, -0.3]]) {
        ellipse(x, y, 2.2, 1.5, look.hairCurl, angle);
      }
    }

    function head(look) {
      rectangle(-4.4, -25, 8.8, 12.6, 2.8, look.neck, true);
      if (look.hair === "short") {
        ellipse(-13.2, -28.6, 2.4, 3.5, look.skinShade, -0.12, true);
        ellipse(13, -28.4, 2.4, 3.5, look.skin, 0.12, true);
        ellipse(-0.3, -31, 13.1, 13.5, shade(look.skin, look.head, 8, -40, -8, -20), 0, true);
        ellipse(-0.4, -33.4, 13.7, 12.7, shade(look.hairCurl, look.hairBase, 9, -46, -6, -24), -0.035, true);
        polygon([[-10, -23.6], [9.6, -23.6], [5.6, -18.9], [0, -17.6], [-6, -19]], look.hairBase);
        curls(look);
        return;
      }
      ellipse(-12.5, -29.5, 3.3, 4.25, look.skinShade, 0, true);
      ellipse(12.3, -29.2, 3.1, 4.2, look.skin, 0, true);
      ellipse(-0.5, -34.4, 14.2, 12.3, look.hairBase, -0.035, true);
      ellipse(-1.75, -29, 11.8, 8.8, look.hairMid, 0.04);
      puff(look, -13, -25.6);
      puff(look, 13, -25.3);
      for (const [hx, hy, angle] of [[-6.2, -40, -0.7], [-2.1, -42, -0.45], [2.7, -41.2, 0.34], [6, -37.9, 0.65], [0, -36.7, 0.26]]) {
        ellipse(hx, hy, 3.5, 1.35, look.hairCurl, angle);
      }
    }

    function torso(look) {
      const top = ctx.createLinearGradient(-14, -9, 16, 15);
      top.addColorStop(0, look.top[0]);
      top.addColorStop(0.34, look.top[1]);
      top.addColorStop(1, look.top[2]);
      polygon([[-9, -15], [9, -15], [15, -8], [15.5, 13], [10, 19], [-10, 18], [-15, 13], [-15, -8]], top);
      line([[-11, -11], [-13, -4], [-12, 8], [-9, 13]], look.topLight, 0.82);
      line([[-13, 14], [-7, 15], [-2, 17], [8, 17]], look.topHem, 1);
    }

    function pack(look) {
      line([[-9, -12], [-12, 12]], look.strap, 2.65);
      line([[9, -12], [12, 12]], look.strapShade, 2.65);
      const fill = ctx.createLinearGradient(-10, -7, 10, 17);
      fill.addColorStop(0, look.pack[0]);
      fill.addColorStop(0.55, look.pack[1]);
      fill.addColorStop(1, look.pack[2]);
      rectangle(-11.7, -8, 23.2, 26.1, 4.7, look.packEdge, true);
      rectangle(-10.5, -7.3, 20.1, 23.4, 3.65, fill);
      rectangle(-9.1, -5.75, 18.5, 15.2, 2.75, look.packPanel);
      line([[-7.6, -5.6], [5.2, -5.7], [7.2, -5.2]], look.packTrim, 0.92);
      line([[-8, 6], [6, 8], [8.5, 6.6]], look.packBelt, 1.04);
      rectangle(-3.1, 2.8, 6.5, 5.9, 2.65, look.patch);
      ellipse(0.2, 5.5, 1.35, 1.21, look.patchCenter);
      line([[6.7, 11.7], [7.8, 13.5], [7.5, 15.1]], look.packEdge, 0.88);
    }

    // Draws at the current origin, which is the ground under the runner.
    // Returns the right fist from that origin, in pixels, for the sword.
    function draw(look, pose) {
      const { size, lean = 0 } = pose;
      const body = choose(pose);
      const s = size / 118;
      const rise = (GROUND + body.lift) * s;
      // Bending forward shortens the back as seen from behind and drops the head behind the pack.
      const fold = 1 - 0.25 * body.pitch;
      const upper = y => body.drop + WAIST + (y - WAIST) * fold;
      const hipY = HIP + body.drop;
      const legs = [-1, 1].map((side, i) => leg(side, body.legs[i], hipY, body.sway));
      const arms = [-1, 1].map((side, i) => arm(side, body.arms[i], upper(-10), body.sway));
      const upperBody = (paint) => {
        ctx.save();
        ctx.translate(body.sway, body.drop + WAIST);
        ctx.scale(1, fold);
        ctx.translate(0, -WAIST);
        paint();
        ctx.restore();
      };

      ctx.save();
      ctx.translate(0, -rise);
      ctx.scale(s, s);
      ctx.rotate(lean);
      for (const joints of legs.slice().sort((a, b) => a.depth - b.depth)) drawLeg(look, joints);
      for (const joints of arms) if (joints.elbow[2] < 0) drawArm(look, joints);
      ctx.save();
      ctx.translate(body.sway * 0.7, body.drop);
      polygon([[-13, 11], [13, 11], [14, 26], [4, 29], [0, 25], [-3, 29], [-14, 26]], look.shorts);
      line([[-10, 24], [-3, 25]], look.shortsLine, 0.95);
      line([[6, 25], [12, 23]], look.shortsLine, 0.95);
      ctx.restore();
      upperBody(() => {
        ctx.save();
        ctx.translate(0, 9 * body.pitch / fold);
        head(look);
        ctx.restore();
        torso(look);
      });
      for (const joints of arms) if (joints.elbow[2] >= 0) drawArm(look, joints);
      upperBody(() => {
        const grow = 1 + 0.12 * body.pitch;
        ctx.translate(0, 5);
        ctx.scale(grow, grow);
        ctx.translate(0, -5);
        pack(look);
      });
      ctx.restore();

      const [fx, fy] = view(arms[1].hand);
      const cos = Math.cos(lean);
      const sin = Math.sin(lean);
      return [(fx * cos - fy * sin) * s, (fx * sin + fy * cos) * s - rise];
    }

    return { draw };
  }

  globalThis.TrilhasFigure = Object.freeze({ create });
})();
