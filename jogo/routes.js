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
        {
          name: "Estação", subtitle: "Ao lado da Maria Fumaça",
          postcard: "A estação de São João del-Rei foi inaugurada em 1881. De lá a Maria Fumaça ainda parte para Tiradentes.",
        },
        {
          name: "Casario histórico", subtitle: "Entre telhados e ladeiras",
          postcard: "Entre os casarões antigos, os sinos das igrejas ainda dão notícias. Cada toque tem um significado.",
        },
        {
          name: "Galeria do Lenheiro", subtitle: "Vestígios da mineração de ouro",
          postcard: "O ouro achado perto do Córrego do Lenheiro, no começo dos anos 1700, deu origem à cidade.",
        },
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
      // What an obstacle looks like in each district, in the order of districts.
      // Looks and texts only: size, position and collision are those of the kind.
      // approach makes it seem to roll towards the runner, meeting her where it always stood.
      variants: {
        crate: [{ look: "trolley", preview: "Carrinho de bagagem à frente", action: "Pule o carrinho" }, null, null],
        barrier: [
          null,
          { look: "stall", preview: "Banca à frente", action: "Mude de faixa" },
          { look: "cart", approach: 0.6, preview: "Vagonete vindo!", action: "Saia da frente" },
        ],
        arch: [null, { look: "bridge", preview: "Ponte de pedra à frente", action: "Abaixe sob a ponte" }, null],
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
        {
          name: "Bom Despacho", subtitle: "Mata fechada ao pé da cachoeira",
          postcard: "A cachoeira do Bom Despacho fica ao pé da Serra de São José, no caminho entre São João del-Rei e Tiradentes.",
        },
        {
          name: "Calçada de pedra", subtitle: "Subida antiga entre muros de pedra seca",
          postcard: "A calçada de pedra que sobe a serra foi assentada no século XVIII pelas mãos de pessoas escravizadas.",
        },
        {
          name: "Alto da serra", subtitle: "Campo rupestre com o vale lá embaixo",
          postcard: "No alto da serra, os paredões de quartzito guardam um refúgio de vida silvestre famoso pelas libélulas.",
        },
        {
          name: "Chegada a Tiradentes", subtitle: "Quintais e as torres da Matriz ao longe",
          postcard: "A fachada da Matriz de Santo Antônio, em Tiradentes, é atribuída ao mestre Aleijadinho.",
        },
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
