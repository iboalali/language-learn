// Presses for small hands. The browser only reports a tap when a single finger touches the screen, holds still and lifts quickly.
// Here every finger counts on its own, so a tap works while a palm or the hand that holds the phone rests on the screen.
(() => {
  const MAX_WOBBLE = 24;
  const MAX_PRESS_MS = 1500;
  const PALM_SIZE = 70;
  const SAME_HAND_MS = 120;
  const SCROLL_STOP_MS = 120;
  const REACH = 28;
  const fingers = new Map();
  let lastScroll = -Infinity;

  const sizeOf = (touch) => 2 * Math.max(touch.radiusX || 0, touch.radiusY || 0);

  // The button under the finger, or the picture right next to it when the finger just missed.
  function buttonFor(touch) {
    const target = touch.target;
    const button = target.closest?.('button');
    if (button) return button;
    if (target.closest?.('.dots, .pitch-slider, .topbar, .parent-bar, .notice, dialog') || document.querySelector('dialog[open]')) return null;
    let nearest = null;
    let least = REACH;
    for (const candidate of document.querySelectorAll('.tile, .big-card')) {
      const box = candidate.getBoundingClientRect();
      const dx = Math.max(box.left - touch.clientX, 0, touch.clientX - box.right);
      const dy = Math.max(box.top - touch.clientY, 0, touch.clientY - box.bottom);
      const distance = Math.hypot(dx, dy);
      if (distance <= least) {
        least = distance;
        nearest = candidate;
      }
    }
    return nearest;
  }

  const isPalm = (finger) => finger.hadCompany && finger.size > PALM_SIZE;

  function showPressed(button) {
    const held = [...fingers.values()].some((finger) => finger.button === button && !finger.ignored && !isPalm(finger));
    button?.classList.toggle('pressed', held);
  }

  function ignore(finger) {
    finger.ignored = true;
    showPressed(finger.button);
  }

  function forget(id) {
    const finger = fingers.get(id);
    fingers.delete(id);
    showPressed(finger?.button);
    return finger;
  }

  document.addEventListener(
    'touchstart',
    (e) => {
      // A finger whose picture was taken off the page lifts without an event.
      const down = new Set([...e.touches].map((touch) => touch.identifier));
      [...fingers.keys()].filter((id) => !down.has(id)).forEach(forget);

      for (const touch of e.changedTouches) {
        const finger = {
          button: buttonFor(touch),
          x: touch.clientX,
          y: touch.clientY,
          start: e.timeStamp,
          size: sizeOf(touch),
          ignored: e.timeStamp - lastScroll < SCROLL_STOP_MS,
          hadCompany: false,
        };
        fingers.set(touch.identifier, finger);
        // A finger that stays down longer is only resting.
        setTimeout(ignore, MAX_PRESS_MS, finger);
      }
      if (e.touches.length > 1) fingers.forEach((finger) => (finger.hadCompany = true));
      fingers.forEach((finger) => showPressed(finger.button));
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      for (const touch of e.changedTouches) {
        const finger = fingers.get(touch.identifier);
        if (!finger) continue;
        finger.size = Math.max(finger.size, sizeOf(touch));
        if (Math.hypot(touch.clientX - finger.x, touch.clientY - finger.y) > MAX_WOBBLE) ignore(finger);
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'touchend',
    (e) => {
      for (const touch of e.changedTouches) {
        const finger = forget(touch.identifier);
        if (!finger?.button) continue;
        // Keeps the browser from reporting the same press again.
        if (e.cancelable) e.preventDefault();
        if (finger.ignored || isPalm(finger) || !finger.button.isConnected) continue;
        // Fingers that land together are one hand, which presses one thing.
        fingers.forEach((other) => {
          if (Math.abs(other.start - finger.start) < SAME_HAND_MS) ignore(other);
        });
        finger.button.click();
      }
    },
    { passive: false }
  );

  document.addEventListener('touchcancel', (e) => [...e.changedTouches].forEach((touch) => forget(touch.identifier)));
  window.addEventListener('scroll', (e) => (lastScroll = e.timeStamp), { passive: true });

  // Safari ignores the viewport tag's zoom limits, and a trackpad pinch arrives as a wheel event with Ctrl.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });
})();
