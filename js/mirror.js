// The mirror card's picture with the front camera inside the glass, and the switch that turns it on.
// The camera picture is only shown, never saved or sent.
const Mirror = (() => {
  const EFFECT_MS = 1100;

  function supported() {
    return Boolean(navigator.mediaDevices?.getUserMedia);
  }

  function div(className, children = []) {
    const node = document.createElement('div');
    node.className = className;
    node.append(...children);
    return node;
  }

  function create(text) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    const shimmer = div('mirror-shimmer');
    const glass = div('mirror-glass', [video, shimmer]);

    const toggle = document.createElement('button');
    toggle.className = 'mirror-switch';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', text.camera);
    toggle.title = text.camera;
    toggle.append(div('mirror-knob', ['📷']));
    const message = div('mirror-message');
    message.setAttribute('role', 'status');
    const controls = div('mirror-controls', [message, toggle]);

    let on = false;
    let stream = null;
    let effect = [];
    let request = 0;

    function setOn(value) {
      on = value;
      toggle.setAttribute('aria-checked', String(on));
    }

    function stop(tracks) {
      tracks?.getTracks().forEach((track) => track.stop());
    }

    // Turns the camera off at once, without the effect.
    function off() {
      request++;
      setOn(false);
      effect.forEach((animation) => animation.cancel());
      effect = [];
      stop(stream);
      stream = null;
      video.srcObject = null;
    }

    function startEffect() {
      const timing = { duration: EFFECT_MS, fill: 'both' };
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      effect = [
        video.animate(
          reduced
            ? { opacity: [0, 1] }
            : { opacity: [0, 0, 1, 1], filter: ['blur(12px)', 'blur(12px)', 'blur(3px)', 'blur(0)'], offset: [0, 0.2, 0.75, 1] },
          timing
        ),
      ];
      if (!reduced) {
        effect.push(
          shimmer.animate({ transform: ['translateX(-55%)', 'translateX(55%)'] }, { ...timing, easing: 'ease-in-out' })
        );
      }
      effect[0].onfinish = () => {
        if (!on) off();
      };
    }

    function playEffect(direction) {
      for (const animation of effect) {
        animation.playbackRate = direction;
        animation.play();
      }
    }

    async function turnOn() {
      setOn(true);
      message.textContent = '';
      if (stream) {
        playEffect(1);
        return;
      }
      const current = ++request;
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (current !== request) {
          stop(opened);
          return;
        }
        stream = opened;
        stream.getVideoTracks()[0].onended = off;
        video.srcObject = stream;
        await video.play();
        if (current === request) startEffect();
      } catch {
        if (current !== request) return;
        off();
        message.textContent = text.unavailable;
      }
    }

    toggle.addEventListener('click', () => {
      if (!on) {
        turnOn();
      } else if (effect.length) {
        setOn(false);
        playEffect(-1);
      } else {
        off();
      }
    });

    setOn(false);
    return { glass, controls, off };
  }

  return { supported, create };
})();
