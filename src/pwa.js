// ============================================================================
// INSTALLATION PWA EN 1 CLIC (ANDROID / CHROME / EDGE) + GUIDE iOS SAFARI
// ============================================================================

export function initPwaInstall() {
  if (typeof window === 'undefined') return { promptInstall: () => {} };

  const isStandalone = () =>
    Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        window.matchMedia?.('(display-mode: fullscreen)').matches ||
        window.navigator?.standalone === true
    );

  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');

  // Enregistrement du Service Worker (uniquement en http/https)
  if (
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  let deferredPrompt = null;
  const installBtns = () => Array.from(document.querySelectorAll('[data-install-app], #btn-install-app'));
  const guideBackdrop = document.getElementById('install-guide-backdrop');
  const guideClose = document.getElementById('btn-install-guide-close');
  const guideBody = document.getElementById('install-guide-body');

  const syncButtons = () => {
    const installed = isStandalone();
    installBtns().forEach((btn) => {
      btn.classList.toggle('hidden', installed);
    });
  };

  const openGuide = (mode) => {
    if (!guideBackdrop || !guideBody) return;
    if (mode === 'ios') {
      guideBody.innerHTML = `
        <ol class="install-steps">
          <li>Dans <strong>Safari</strong>, appuyez sur le bouton <strong>Partager</strong> <span class="install-key">□↑</span> en bas de l’écran.</li>
          <li>Faites défiler et choisissez <strong>« Sur l’écran d’accueil »</strong>.</li>
          <li>Appuyez sur <strong>Ajouter</strong> : l’icône <strong>Compagnie</strong> apparaît sur votre téléphone en plein écran !</li>
        </ol>
      `;
    } else {
      guideBody.innerHTML = `
        <ol class="install-steps">
          <li>Ouvrez le menu de votre navigateur (<strong>⋮</strong> sur Chrome Android ou Edge).</li>
          <li>Choisissez <strong>« Installer l’application »</strong> ou <strong>« Ajouter à l’écran d’accueil »</strong>.</li>
          <li>Validez : le jeu se lancera comme une vraie application, sur le même serveur PC &amp; mobile !</li>
        </ol>
      `;
    }
    guideBackdrop.classList.remove('hidden');
  };

  const promptInstall = async () => {
    if (isStandalone()) return;
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredPrompt = null;
          syncButtons();
        }
      } catch {
        openGuide(isIos() ? 'ios' : 'generic');
      }
      return;
    }
    openGuide(isIos() ? 'ios' : 'generic');
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtns().forEach((btn) => {
      btn.classList.remove('hidden');
      if (btn.id === 'btn-install-app') btn.textContent = '📲 Installer l’application (1 clic)';
    });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    syncButtons();
  });

  guideClose?.addEventListener('click', () => guideBackdrop?.classList.add('hidden'));
  guideBackdrop?.addEventListener('click', (e) => {
    if (e.target === guideBackdrop) guideBackdrop.classList.add('hidden');
  });

  document.addEventListener('click', (e) => {
    const target = e.target.closest?.('[data-install-app], #btn-install-app');
    if (!target) return;
    e.preventDefault();
    promptInstall();
  });

  syncButtons();
  return { promptInstall, isStandalone };
}
