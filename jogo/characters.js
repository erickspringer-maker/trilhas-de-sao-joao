(() => {
  "use strict";

  // Presentation only. Height, collisions, speed and score never depend on the runner.
  //
  // `atlas` holds the painted sheets. Positions are measured at the backpack and at
  // the sole of the supporting foot, because each drawing has a different gutter.
  // `grips` is the right fist in the source sheet. Mirrored poses use the opposite one.
  // A runner without an atlas is drawn by figure.js until the painted sheets exist.
  const lia = {
    id: "lia",
    name: "Lia",
    atlas: {
      run: "visual/lia-ciclo.webp",
      moves: "visual/lia-movimentos.webp",
      cycle: [[328, 589], [934, 582], [326, 1220], [932, 1197]],
      actions: [[170, 821], [471, 758], [782, 819], [1088, 817],
        [167, 1227], [468, 1220], [791, 1208], [1095, 1227]],
      grips: [[411, 182], [1041, 321], [408, 795], [1011, 787],
        [216, 333], [820, 328], [193, 953], [784, 914]],
      actionGrips: [[267, 650], [608, 587], [883, 534], [1181, 719],
        [276, 1091], [571, 1178], [895, 1170], [1189, 1080]],
    },
    figure: {
      hair: "puffs",
      hairBase: "#362b24", hairMid: "#3a2d25", hairCurl: "#594033", hairTie: "#ae704f",
      skin: "#c98754", skinShade: "#ae6942", head: "#b67a50", neck: "#b9784d",
      top: ["#d6895a", "#bd6948", "#914531"], topLight: "#e6a47589", topHem: "#d1835a",
      sleeve: "#b45f43", sleeveShade: "#914936",
      shorts: "#686549", thigh: "#626348", thighShade: "#535339", shortsLine: "#91845b",
      strap: "#5f5540", strapShade: "#443e2c",
      pack: ["#8a8d5b", "#6b704b", "#4a4d35"], packEdge: "#3d422e", packPanel: "#6e724e",
      packTrim: "#a4a571ab", packBelt: "#a79664", patch: "#bd9958", patchCenter: "#e8bc72",
      shoe: "#dfc6a1", sole: "#f3dfbc", shoeLine: "#ab896c",
    },
  };

  const zeca = {
    id: "zeca",
    name: "Zeca",
    atlas: null,
    figure: {
      hair: "short",
      hairBase: "#2b231f", hairMid: "#33291f", hairCurl: "#4d392c", hairTie: "#2b231f",
      skin: "#bf7e4d", skinShade: "#a4633e", head: "#b27349", neck: "#b47549",
      top: ["#4f9aa3", "#2f747f", "#1f4f5c"], topLight: "#8fd0cf80", topHem: "#3f8791",
      sleeve: "#2c6c78", sleeveShade: "#215560",
      shorts: "#a08d62", thigh: "#99865c", thighShade: "#83714d", shortsLine: "#c9b88a",
      strap: "#70402e", strapShade: "#58301f",
      pack: ["#c9764e", "#a9573b", "#7f3d2b"], packEdge: "#5c2c20", packPanel: "#b0603f",
      packTrim: "#e2a078ab", packBelt: "#d7b074", patch: "#bd9958", patchCenter: "#e8bc72",
      shoe: "#dfc6a1", sole: "#f3dfbc", shoeLine: "#ab896c",
    },
  };

  const list = Object.freeze([lia, zeca].map(deepFreeze));

  function deepFreeze(value) {
    if (value && typeof value === "object") Object.values(value).forEach(deepFreeze);
    return Object.freeze(value);
  }

  // An unknown or missing choice falls back to the first runner.
  function byId(id) {
    return list.find(character => character.id === id) ?? list[0];
  }

  globalThis.TrilhasCharacters = Object.freeze({ list, byId });
})();
