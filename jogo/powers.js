(() => {
  "use strict";
  const palettes = {
    sword: ["#62edff", "#1954aa", "#092349"],
    magnet: ["#ff9fed", "#a62bba", "#3a125a"],
    giant: ["#ffdd74", "#e8621c", "#832208"],
  };
  const sparks = { nugget: "#ffdd55", diamond: "#73efff", ticket: "#ffe5a1", shield: "#62fbbc" };
  const turn = 2 * Math.PI;
  const clamp = x => Math.max(0, Math.min(1, x));

  function create(ctx, { polygon, line, ellipse, rectangle, project }) {
    // Scale the same detailed enamel emblems with the tracks and the incoming pickup.
    const paints = {};
    for (const [kind, [light, medium, dark]] of Object.entries(palettes)) {
      const enamel = ctx.createLinearGradient(-8, -16, 8, 16);
      enamel.addColorStop(0, medium);
      enamel.addColorStop(1, dark);
      const halo = ctx.createRadialGradient(0, 0, 11, 0, 0, 38);
      halo.addColorStop(0, light);
      halo.addColorStop(0.47, light + "7e");
      halo.addColorStop(1, light + "00");
      paints[kind] = { enamel, halo };
    }

    function shine(x, y, r, color = "#fffef6") {
      polygon([[x, y-r], [x+r*.24, y-r*.2], [x+r*.84, y], [x+r*.24, y+r*.2],
        [x, y+r], [x-r*.24, y+r*.2], [x-r*.84, y], [x-r*.24, y-r*.2]], color);
    }

    // Anchor at the grip so the crossguard and the blade follow Lia's hand.
    function blade() {
      polygon([[0,-41], [4.3,-32], [3,-6], [-3,-6], [-4.3,-32]], "#0b395c");
      polygon([[0,-39.5], [3.4,-31.7], [2.3,-6], [-2.3,-6], [-3.4,-31.7]], "#57c7ff");
      polygon([[0,-39.5], [0,-7], [-2.3,-7], [-3.4,-31.7]], "#f8ffff");
      line([[.1,-36], [0,-7]], "#ccfbff", .9);
      line([[-2.8,-30], [2.9,-34]], "#fdffff", 1.25);
      rectangle(-1.9, -6, 3.8, 12, 1.3, "#3d2140");
      for (let i = -2; i <= 4; i += 2) line([[-1.4,i], [1.4,i-1]], "#bd6637", .8);
      polygon([[-10,-9], [-5,-6], [0,-8], [5,-6], [10,-9], [8,-3.5],
        [0,-2.7], [-8,-3.5]], "#733913");
      polygon([[-10,-9], [0,-6], [10,-9], [8,-5], [-8,-5]], "#ffcf51");
      line([[-9,-8.6], [0,-6], [9,-8.6]], "#fff9c5", 1);
      ellipse(0,-5.5,3.2,3.2,"#efa33e");
      ellipse(0,-5.5,2.1,2.1,"#214e98");
      ellipse(-.6,-6,.85,.8,"#dbffff");
      ellipse(0,5.5,2.6,2.3,"#ffc456");
    }

    function magnet() {
      ctx.lineCap = "butt";
      for (const [width, color] of [[9.8, "#3e0e4c"], [7.5, "#ff4360"], [3.1, "#ff91a9"]]) {
        ctx.beginPath();
        ctx.moveTo(-9, -11);
        ctx.lineTo(-9, 1);
        ctx.arc(0, 1, 9, Math.PI, 0, true);
        ctx.lineTo(9,-11);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      for (const x of [-9,9]) {
        rectangle(x-4,-13,8,7.4,1,"#c2ecff");
        rectangle(x-3.6,-12.5,4.6,6.2,.7,"#ffffff");
      }
      polygon([[.5,-16], [-4,-7], [-.8,-7], [-2,1], [4,-9], [.7,-9], [3.7,-16]], "#ffef6a");
    }

    function growthMark() {
      polygon([[-13,-6], [0,-16], [13,-6], [7,-6], [0,-11], [-7,-6]], "#fff8a3");
      ctx.fillStyle = "#fffde9";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "1000 18px system-ui";
      ctx.fillText("3×", 0, 3);
    }

    function pickup(kind, seconds, reduced) {
      const pulse = reduced ? 0 : Math.sin(seconds * 4.2);
      const [light,, dark] = palettes[kind];
      ctx.save();
      ellipse(0, 0, 15, 3.2, "#1a122183");
      ctx.translate(0, -26 + 2 * pulse);
      ellipse(0, 0, 38, 38, paints[kind].halo);
      ellipse(0, 0, 21, 21, "#241e2c");
      ellipse(0, 0, 19.5, 19.5, light);
      ellipse(0, 0, 17.6, 17.6, dark);
      ellipse(0, 0, 16.3, 16.3, paints[kind].enamel);
      if (kind === "sword") {
        ctx.rotate(.77);
        ctx.scale(.79, .79);
        ctx.translate(0, 16);
        blade();
      } else if (kind === "magnet") {
        ctx.rotate(.26);
        magnet();
      } else growthMark();
      ctx.restore();
      shine(-13,-40 + 2*pulse, 4.8 + pulse);
      shine(18,-20 + 2*pulse, 3, light);
    }

    function wield(run, size, reduced, nearEdge) {
      const cut = run.impact?.effect === "slash" ? run.impact.age : 1;
      if (!run.swordCharges && cut > .23) return;
      const sweep = reduced ? 0 : Math.sin(Math.PI * clamp(cut / .25));
      const tilt = nearEdge ? .19 : .51;
      ctx.save();
      ctx.rotate(tilt + .076 * Math.sin(run.stride) - 1.67 * sweep);
      const scale = size / 79;
      ctx.scale(scale, scale);
      if (!run.swordCharges) ctx.globalAlpha *= clamp((.23 - cut) * 9);
      blade();
      shine(-2.7, -30, 2.8);
      ctx.restore();
    }

    function wave(size, age, reduced, type) {
      const t = clamp(age / .44);
      const slash = type === "slash";
      ctx.save();
      ctx.scale(size / 100, size / 100);
      ctx.globalAlpha *= 1 - t;
      const color = slash ? palettes.sword[0] : palettes.giant[0];
      if (slash) {
        ctx.translate(0,-43);
        ctx.rotate(reduced ? 0 : -.38 + t * .68);
        ctx.beginPath();
        ctx.moveTo(-51, 12);
        ctx.quadraticCurveTo(-12, -46, 57, -8);
        ctx.quadraticCurveTo(-10, -27, -51, 12);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-51,12);
        ctx.quadraticCurveTo(-12,-42,57,-8);
        ctx.strokeStyle = "white";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const radius = reduced ? 39 : 19 + 64 * Math.sqrt(t);
        ellipse(0,-2,radius,radius * .27,"#ffc44446");
        ctx.strokeStyle = color;
        ctx.lineWidth = 3 - 2*t;
        ctx.stroke();
      }
      if (!reduced) for (let i=0; i<9; i++) {
        const side = i%2 ? 1 : -1;
        shine(side * (16 + t * (34 + 8 * (i%4))), -(15 + 12 * (i%5)) * t + 13 * t*t, 3.5, color);
      }
      ctx.restore();
    }

    function giantFeet(size, seconds, reduced) {
      ctx.save();
      ctx.scale(size / 100, size / 100);
      const pulse = reduced ? 0 : Math.cos(seconds * 8);
      ellipse(0, -2, 21 + pulse, 4, "#ffb12e48");
      ctx.lineWidth = .9;
      ctx.strokeStyle = "#ffd577";
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const t = reduced ? .45 : (seconds * .75 + i * .337) % 1;
        ctx.globalAlpha = .85 * Math.sin(Math.PI*t);
        shine((i%2 ? -1 : 1) * (15 + i * 1.45), -7 - t * 69, 1.35, "#ffe083");
      }
      ctx.restore();
    }

    // The simulation has credited every pickup already. The arcs are visual only.
    function pull(run, targetX, targetY, reduced) {
      const pulse = run.magnetPulse;
      if (!pulse || pulse.age > .76 || reduced) return;
      const origin = run.distance - run.speed * pulse.age;
      ctx.save();
      ctx.lineCap = "round";
      for (const [i, item] of pulse.items.entries()) {
        const t = clamp((pulse.age - (i % 7) * .023) / .54);
        if (t >= 1) continue;
        const [fromX, fromY] = project(item.lane, Math.max(0, item.z - origin), (item.elevation || 0) + .6);
        const side = item.lane || (i % 2 ? 1 : -1);
        const u = t * t;
        const arch = Math.sin(t * Math.PI);
        const x = fromX + (targetX - fromX) * u + side * (15 + (i%4)*11) * arch;
        const y = fromY + (targetY - fromY) * u - 12 * arch;
        const color = sparks[item.kind] || palettes[item.kind]?.[0] || "#fff";
        const r = 2.6 + 2.4 * arch;
        ctx.globalAlpha = .55 * arch;
        line([[x - (targetX - fromX) * .07 * t, y - (targetY - fromY) * .09 * t], [x,y]], color, r * 1.08);
        ctx.globalAlpha = clamp((1 - t) * 6);
        ellipse(x, y, r + .8, r + .8, "#733866");
        ellipse(x, y, r, r, color);
        shine(x - r*.21, y - r*.3, r*.78);
      }
      ctx.restore();
    }

    return { pickup, wield, wave, giantFeet, pull };
  }

  globalThis.TrilhasPowers = Object.freeze({ create });
})();
