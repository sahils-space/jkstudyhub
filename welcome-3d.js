/* =========================================================
   JK STUDY HUB — 3D WELCOME CONTROLLER
   Session-aware first-visit intro + smooth 3D parallax
   ========================================================= */

(function initJkWelcome3D() {
  const SESSION_KEY = 'jk_welcome_seen_v1';

  function getOverlay() {
    return document.getElementById('jkWelcomeOverlay');
  }

  function showJkWelcome() {
    const overlay = getOverlay();
    if (!overlay) return;
    overlay.classList.remove('exiting');
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function dismissJkWelcome() {
    const overlay = getOverlay();
    if (!overlay) return;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch (e) {}
    overlay.classList.add('exiting');
    document.body.style.overflow = '';
    setTimeout(() => {
      overlay.classList.remove('active', 'exiting');
      overlay.setAttribute('aria-hidden', 'true');
    }, 450);
  }

  window.dismissJkWelcome = dismissJkWelcome;
  window.replayJkWelcome = function replayJkWelcome() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    showJkWelcome();
  };

  document.addEventListener('DOMContentLoaded', () => {
    const overlay = getOverlay();
    if (!overlay) return;

    // Skip welcome if user opened a direct product/checkout link or already saw it this session
    const params = new URLSearchParams(window.location.search);
    const hasDirectRoute = params.has('product') || params.get('checkout') === '1';
    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (e) {}

    if (!hasDirectRoute && !alreadySeen) {
      showJkWelcome();
    }

    // Subtle 3D mouse-tilt parallax on desktop
    const world = document.getElementById('jk3dWorld');
    if (world && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      overlay.addEventListener('mousemove', (e) => {
        if (!overlay.classList.contains('active')) return;
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        world.style.transform = `rotateY(${(nx * 10).toFixed(2)}deg) rotateX(${(-ny * 8).toFixed(2)}deg)`;
      });
      overlay.addEventListener('mouseleave', () => {
        world.style.transform = 'rotateY(0deg) rotateX(0deg)';
      });
    }
  });
})();
