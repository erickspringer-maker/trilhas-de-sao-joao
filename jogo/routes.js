(() => {
  "use strict";

  // Names, texts, icons and sound of each trail. Data only.
  // Where each district ends and which one has more diamonds is a rule and lives in simulation.js.
  const freeze = (value) => {
    if (value && typeof value === "object") Object.values(value).forEach(freeze);
    return Object.freeze(value);
  };

  const list = freeze([
    {
      id: "sao-joao",
      name: "São João del-Rei",
      choice: "Cidade",
      place: "São João del-Rei · MG",
      emblem: "train",
      districts: [
        { name: "Estação", subtitle: "Ao lado da Maria Fumaça" },
        { name: "Casario histórico", subtitle: "Entre telhados e ladeiras" },
        { name: "Galeria do Lenheiro", subtitle: "Vestígios da mineração de ouro" },
      ],
      stamps: [
        { ticket: "station", icon: "train", label: "Estação" },
        { ticket: "town", icon: "town", label: "Casario" },
        { ticket: "mine", icon: "mine", label: "Mina de ouro" },
      ],
      hints: {
        crate: { preview: "Caixa à frente", action: "Pule a caixa" },
        barrier: { preview: "Faixa bloqueada", action: "Mude de faixa" },
        arch: { preview: "Arco baixo à frente", action: "Abaixe para passar" },
        gap: { preview: "Vala à frente", action: "Pule a vala" },
        platform: { preview: "Plataforma à frente", action: "Pule sobre a plataforma" },
      },
      paths: {
        ramp: "Siga em frente para subir a rampa",
        wagonRoof: "A rampa leva ao teto dos vagões",
        wagonInside: "A rampa leva ao corredor do vagão",
      },
      gift: "Pepitas da Maria Fumaça →",
      guide: {
        route: "Desvie do X. Pule nas setas ↑ e abaixe nas ↓. As rampas levam ao teto ou ao corredor. Os poderes se ativam ao passar por eles.",
        sword: "quebra 3 caixas, arcos ou barreiras. Pule as valas.",
      },
      sound: { train: true, water: false, calm: 0, echo: 2, bells: 1 },
    },
    {
      id: "serra",
      name: "Serra de São José",
      choice: "Serra",
      place: "Serra de São José · MG",
      emblem: "dragonfly",
      districts: [
        { name: "Bom Despacho", subtitle: "Mata fechada ao pé da cachoeira" },
        { name: "Calçada de pedra", subtitle: "Subida antiga entre muros de pedra seca" },
        { name: "Alto da serra", subtitle: "Campo rupestre com o vale lá embaixo" },
        { name: "Chegada a Tiradentes", subtitle: "Quintais e as torres da Matriz ao longe" },
      ],
      stamps: [
        { ticket: "station", icon: "waterfall", label: "Cachoeira" },
        { ticket: "town", icon: "dragonfly", label: "Libélula" },
        { ticket: "mine", icon: "church", label: "Matriz" },
      ],
      hints: {
        crate: { preview: "Tronco à frente", action: "Pule o tronco" },
        barrier: { preview: "Rocha no caminho", action: "Mude de faixa" },
        arch: { preview: "Arco de pedra à frente", action: "Abaixe para passar" },
        gap: { preview: "Fenda à frente", action: "Pule a fenda" },
        platform: { preview: "Lajedo à frente", action: "Pule sobre o lajedo" },
      },
      paths: {
        ramp: "Siga em frente para subir a laje",
        wagonRoof: "A laje leva ao alto da crista",
        wagonInside: "A laje leva à passagem entre os paredões",
      },
      gift: null,
      guide: {
        route: "Desvie do X. Pule nas setas ↑ e abaixe nas ↓. As lajes levam à crista ou à passagem entre paredões. Os poderes se ativam ao passar por eles.",
        sword: "quebra 3 troncos, arcos ou rochas. Pule as fendas.",
      },
      sound: { train: false, water: true, calm: 0.45, echo: null, bells: 3 },
    },
  ]);

  function byId(id) {
    return list.find((route) => route.id === id) ?? list[0];
  }

  globalThis.TrilhasRoutes = Object.freeze({ list, byId });
})();
