(() => {
  'use strict';

  const scriptUrl = document.currentScript?.src;
  if (!scriptUrl || !window.isSecureContext || !['http:', 'https:'].includes(location.protocol)) return;

  const button = document.getElementById('install-app');
  const hint = document.getElementById('install-hint');
  const status = document.getElementById('offline-status');
  const standaloneModes = ['standalone', 'fullscreen', 'minimal-ui']
    .map((mode) => window.matchMedia('(display-mode: ' + mode + ')'));
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosHint = 'No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Ative Abrir como App da Web se aparecer.';
  let installPrompt = null;
  let installedHere = false;

  function renderInstall() {
    const installed = installedHere || navigator.standalone === true
      || standaloneModes.some((mode) => mode.matches);

    if (button) button.hidden = installed || !installPrompt;
    if (hint) {
      hint.hidden = installed || Boolean(installPrompt) || !ios;
      hint.textContent = hint.hidden ? '' : iosHint;
    }
  }

  if (button) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
      renderInstall();
    });

    button.addEventListener('click', async () => {
      const prompt = installPrompt;
      if (!prompt) return;
      installPrompt = null;
      button.disabled = true;
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        installedHere = choice?.outcome === 'accepted';
      } catch {
        // The browser may withdraw the prompt when installability changes.
      } finally {
        button.disabled = false;
        renderInstall();
      }
    });
  }

  window.addEventListener('appinstalled', () => {
    installedHere = true;
    installPrompt = null;
    renderInstall();
  });

  for (const mode of standaloneModes) mode.addEventListener?.('change', renderInstall);
  renderInstall();

  if (!('serviceWorker' in navigator)) return;

  const workers = navigator.serviceWorker;
  const siteRoot = new URL('../', scriptUrl);
  const workerUrl = new URL('sw.js', siteRoot);
  let generation = 0;

  function checkOfflineStatus() {
    const controller = workers.controller;
    const current = ++generation;
    if (!status) return;
    status.hidden = true;
    if (controller?.scriptURL !== workerUrl.href) return;

    const channel = new MessageChannel();
    const timeout = setTimeout(() => channel.port1.close(), 4000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (current !== generation || controller !== workers.controller || data?.type !== 'OFFLINE_STATUS') return;
      status.textContent = data.ready ? 'Disponível offline' : '';
      status.hidden = !data.ready;
    };

    try {
      controller.postMessage({ type: 'CHECK_OFFLINE' }, [channel.port2]);
    } catch {
      clearTimeout(timeout);
      channel.port1.close();
    }
  }

  workers.addEventListener('controllerchange', checkOfflineStatus);
  window.addEventListener('pageshow', checkOfflineStatus);
  workers.register(workerUrl, { scope: siteRoot.href, updateViaCache: 'none' })
    .then(() => workers.ready)
    .then(checkOfflineStatus)
    .catch(() => {}); // A blocked installation leaves the browser game available.
  checkOfflineStatus();
})();
