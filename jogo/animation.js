(() => {
  "use strict";

  // Atlas positions are measured at the backpack (or the wolf's rib cage)
  // and at the sole of the supporting foot. Individual drawings have different gutters.
  const cycle = [[328, 589], [934, 582], [326, 1220], [932, 1197]];
  const actions = [[170, 821], [471, 758], [782, 819], [1088, 817],
    [167, 1227], [468, 1220], [791, 1208], [1095, 1227]];
  // Right fist in the source atlas. Mirrored poses use the opposite grip.
  const grips = [[411, 182], [1041, 321], [408, 795], [1011, 787],
    [216, 333], [820, 328], [193, 953], [784, 914]];
  const actionGrips = [[267, 650], [608, 587], [883, 534], [1181, 719],
    [276, 1091], [571, 1178], [895, 1170], [1189, 1080]];

  // Rear view. Register the spine and ears, keeping the paws free to gather.
  const gallop = [[264, 469], [768, 469], [1270, 469], [265, 985], [768, 985], [1270, 985]];
  const flight = [4, 30, 25, -1, -23, 0];

  function create(ctx, load) {
    const runner = load("visual/lia-ciclo.webp");
    const moves = load("visual/lia-movimentos.webp");
    const wolf = load("visual/guara-reto.webp");

    function draw(image, cols, cellWidth, cellHeight, index, origin, scale, lift, lean, flip) {
      if (!image?.naturalWidth) return false;
      const x = index % cols * cellWidth;
      const y = Math.floor(index / cols) * cellHeight;
      ctx.save();
      ctx.rotate(lean);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(image, x, y, cellWidth, cellHeight,
        (x - origin[0]) * scale, (y - origin[1] - lift) * scale, cellWidth * scale, cellHeight * scale);
      ctx.restore();
      return true;
    }

    function player(run, size, lean, landing, airborne, crouching, reduced, wield) {
      let pose;
      if (airborne) {
        pose = run.airAction === "fall" || run.verticalSpeed < -2.6 ? 2 : run.verticalSpeed > 3 ? 0 : 1;
      } else if (crouching) {
        const underArch = run.entities.some(e => e.kind === "arch" && Math.abs(run.playerX - e.lane) < 0.55
          && run.distance >= e.z - 1.1 && run.distance < e.z + e.length + 0.35);
        if (run.ended) pose = 3;
        else if (!underArch && run.duckTime > 0.72) pose = 4;
        else if (!underArch && run.duckTime < 0.075) pose = 7;
        else pose = run.stride < Math.PI ? 5 : 6;
      } else if (landing > 0.68) pose = 3;
      else if (landing > 0.43) pose = 7;
      if (pose !== undefined) {
        const low = pose === 5 || pose === 6;
        const scale = size / (low ? 530 : 418);
        const rendered = draw(moves, 4, 313.5, 418, pose + 4, actions[pose], scale, 0, lean, false);
        if (rendered && wield) wield((actionGrips[pose][0] - actions[pose][0]) * scale,
          (actionGrips[pose][1] - actions[pose][1]) * scale);
        return rendered;
      }
      // Half a gait cycle is drawn once. Alternate the supporting leg at each contact.
      const step = Math.floor(run.stride * 4 / Math.PI) % 8;
      const phase = step % 4;
      const flip = (step >= 4) !== (phase >= 2);
      const lift = reduced ? 0 : 22 * Math.pow(Math.max(0, -Math.sin(run.stride * 2)), 2);
      const scale = size / 622;
      const rendered = draw(runner, 2, 627, 627, phase, cycle[phase], scale, lift, lean, flip);
      if (rendered && wield) {
        const grip = grips[phase + (flip ? 4 : 0)];
        wield((grip[0] - cycle[phase][0]) * scale * (flip ? -1 : 1), (grip[1] - cycle[phase][1] - lift) * scale);
      }
      return rendered;
    }

    function pursuer(size, stride, lean, reduced) {
      const t = stride / (Math.PI * 2);
      const frame = Math.floor((t - Math.floor(t)) * 6);
      return draw(wolf, 3, 512, 512, frame, gallop[frame], size / 464,
        flight[frame] * (reduced ? 0.55 : 1), lean, false);
    }
    return { player, pursuer };
  }
  globalThis.TrilhasAnimation = Object.freeze({ create });
})();
