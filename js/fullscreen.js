// Chrome on Android can leave an empty strip beside the camera cutout when the installed app starts or comes back from the background.
// Asking for the whole screen again, by changing the viewport tag and changing it back, makes the page fill it.
(() => {
  const CHECK_AFTER_MS = 300;
  const MAX_TRIES = 6;
  const FORGET_AFTER_MS = 5000;
  const viewport = document.querySelector('meta[name="viewport"]');
  const content = viewport.content;
  const fullscreen = window.matchMedia('(display-mode: fullscreen)');
  let timer = null;
  let tries = 0;
  let lastTry = 0;

  function hasStrip() {
    return window.innerHeight < screen.height - 8 || window.innerWidth < screen.width - 8;
  }

  // The strip can appear a while after the app is back, so the checks get further apart and also follow every change of size.
  function schedule() {
    clearTimeout(timer);
    viewport.content = content;
    if (performance.now() - lastTry > FORGET_AFTER_MS) tries = 0;
    timer = setTimeout(check, CHECK_AFTER_MS * 1.6 ** tries);
  }

  function check() {
    if (document.hidden || !fullscreen.matches || !hasStrip() || tries >= MAX_TRIES) return;
    tries++;
    lastTry = performance.now();
    viewport.content = content.replace('viewport-fit=cover', 'viewport-fit=auto');
    timer = setTimeout(schedule, 100);
  }

  function restart() {
    tries = 0;
    schedule();
  }

  document.addEventListener('visibilitychange', restart);
  window.addEventListener('focus', restart);
  window.addEventListener('resize', schedule);
  screen.orientation?.addEventListener?.('change', restart);
  restart();
})();
