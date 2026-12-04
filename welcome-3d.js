/* =========================================================
   JK STUDY HUB — WELCOME SCREEN CONTROLLER
   Session-aware first-visit intro + minimal menu toggle
   ========================================================= */

(function initJkWelcomeScreen() {
  const SESSION_KEY = 'jk_welcome_seen_v1';

  function getOverlay() {
    return document.getElementById('jkWelcomeOverlay');
  }

  function showJkWelcome() {
    const overlay = getOverlay();
    if (!overlay) return;
    if (typeof syncInstallAppButtonsVisibility === 'function') {
      syncInstallAppButtonsVisibility();
    }
    overlay.classList.remove('exiting');
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function dismissJkWelcome() {
    const overlay = getOverlay();
    if (!overlay) return;
    const menu = document.getElementById('jkWelcomeMenuDropdown');
    if (menu) menu.classList.remove('open');
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch (e) {}
    overlay.classList.add('exiting');
    document.body.style.overflow = '';
    setTimeout(() => {
      overlay.classList.remove('active', 'exiting');
      overlay.setAttribute('aria-hidden', 'true');
    }, 400);
  }

  window.dismissJkWelcome = dismissJkWelcome;
  window.replayJkWelcome = function replayJkWelcome() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    showJkWelcome();
  };

  window.toggleJkWelcomeMenu = function toggleJkWelcomeMenu(evt) {
    if (evt) evt.stopPropagation();
    const menu = document.getElementById('jkWelcomeMenuDropdown');
    if (menu) menu.classList.toggle('open');
  };

  document.addEventListener('DOMContentLoaded', () => {
    const overlay = getOverlay();
    if (!overlay) return;

    const params = new URLSearchParams(window.location.search);
    const hasDirectRoute = params.has('product') || params.get('checkout') === '1';
    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (e) {}

    if (!hasDirectRoute && !alreadySeen) {
      showJkWelcome();
    }

    overlay.addEventListener('click', (e) => {
      const menu = document.getElementById('jkWelcomeMenuDropdown');
      const wrap = document.querySelector('.jk-welcome-menu-wrap');
      if (menu && menu.classList.contains('open') && wrap && !wrap.contains(e.target)) {
        menu.classList.remove('open');
      }
    });
  });
})();
