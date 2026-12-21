(() => {
  const LANG_KEY = 'language';
  const enabledLangs = Object.keys(LANGUAGES).filter((code) => LANGUAGES[code].enabled);
  const savedLang = localStorage.getItem(LANG_KEY);
  let lang = enabledLangs.includes(savedLang) ? savedLang : enabledLangs[0];

  const app = document.getElementById('app');
  const notice = document.getElementById('notice');
  const speech = window.speechSynthesis || null;

  let voices = [];
  let voicesChecked = false;
  let currentAudio = null;
  let speakOnOpen = false;
  const dismissedNotices = new Set();


  function loadVoices(final = false) {
    voices = speech ? speech.getVoices() : [];
    if (voices.length || final) voicesChecked = true;
    updateNotice();
  }

  function voiceFor(code) {
    const target = LANGUAGES[code].speechLang.toLowerCase();
    const prefix = target.split('-')[0];
    const norm = (v) => v.lang.replace('_', '-').toLowerCase();
    return (
      voices.find((v) => norm(v) === target) ||
      voices.find((v) => norm(v).startsWith(prefix)) ||
      null
    );
  }

  function stopSpeaking() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (speech) speech.cancel();
    document.querySelectorAll('.speaking').forEach((el) => el.classList.remove('speaking'));
  }

  function say(entry, onEnd = () => {}) {
    stopSpeaking();

    const file = entry.audio && entry.audio[lang];
    if (file) {
      const audio = new Audio(file);
      currentAudio = audio;
      audio.onended = onEnd;
      audio.onerror = onEnd;
      audio.play().catch(onEnd);
      return;
    }

    if (!speech) {
      onEnd();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(entry.name[lang]);
    utterance.lang = LANGUAGES[lang].speechLang;
    const voice = voiceFor(lang);
    if (voice) utterance.voice = voice;
    utterance.rate = 0.8;
    utterance.pitch = 1.1;
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
    speech.speak(utterance);
  }

  function updateNotice() {
    let message = '';
    if (!speech) {
      message = 'This browser cannot speak. Try Chrome, Edge or Safari.';
    } else if (voicesChecked && !voiceFor(lang)) {
      message = `No ${LANGUAGES[lang].englishName} voice found on this device. Add one in the system text-to-speech settings. Tap to hide.`;
    }
    notice.textContent = message;
    notice.hidden = !message || dismissedNotices.has(message);
  }


  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of [].concat(children)) {
      if (child) node.append(child);
    }
    return node;
  }

  function picture(entry) {
    if (entry.img) {
      return el('span', { className: 'pic' }, el('img', { src: entry.img, alt: '' }));
    }
    return el('span', { className: 'pic', textContent: entry.emoji });
  }

  function pop(node) {
    node.classList.remove('pop');
    void node.offsetWidth;
    node.classList.add('pop');
  }

  function languageSwitch() {
    if (enabledLangs.length < 2) return null;
    return el(
      'div',
      { className: 'lang-switch' },
      enabledLangs.map((code) => {
        const button = el('button', {
          className: 'lang-btn' + (code === lang ? ' active' : ''),
          textContent: LANGUAGES[code].label,
          lang: code,
        });
        button.addEventListener('click', () => {
          lang = code;
          localStorage.setItem(LANG_KEY, code);
          render();
        });
        return button;
      })
    );
  }

  function renderHome() {
    const header = el('header', { className: 'topbar' }, [
      el('h1', { className: 'title', textContent: LANGUAGES[lang].title }),
      languageSwitch(),
    ]);

    const grid = el(
      'div',
      { className: 'grid' },
      CATEGORIES.map((cat) => {
        const tile = el('button', { className: 'tile' }, [
          picture(cat),
          el('span', { className: 'label', textContent: cat.name[lang] }),
        ]);
        tile.style.setProperty('--c', cat.color);
        tile.addEventListener('click', () => {
          speakOnOpen = true;
          location.hash = '#/' + cat.id;
        });
        return tile;
      })
    );

    app.replaceChildren(header, grid);
  }

  function renderCategory(cat) {
    const back = el('button', { className: 'home-btn', textContent: '🏠', ariaLabel: 'Home' });
    back.addEventListener('click', () => {
      if (history.length > 1 && history.state?.fromHome) history.back();
      else location.hash = '';
    });

    const titleBtn = el('button', { className: 'title title-btn' }, [
      el('span', { className: 'title-emoji', textContent: cat.emoji }),
      el('span', { textContent: cat.name[lang] }),
    ]);
    titleBtn.addEventListener('click', () => say(cat));

    const header = el('header', { className: 'topbar' }, [back, titleBtn]);

    const grid = el(
      'div',
      { className: 'grid' },
      cat.items.map((entry) => {
        const card = el('button', { className: 'card' }, [
          picture(entry),
          el('span', { className: 'label', textContent: entry.name[lang] }),
        ]);
        card.style.setProperty('--c', cat.color);
        card.addEventListener('click', () => {
          pop(card);
          say(entry, () => card.classList.remove('speaking'));
          card.classList.add('speaking');
        });
        return card;
      })
    );

    app.replaceChildren(header, grid);
    document.body.style.setProperty('--page', cat.color);

    if (speakOnOpen) say(cat);
  }

  function render() {
    stopSpeaking();
    const { dir } = LANGUAGES[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = LANGUAGES[lang].title;
    document.body.style.removeProperty('--page');

    const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const cat = CATEGORIES.find((c) => c.id === id);
    if (cat) {
      if (speakOnOpen) history.replaceState({ fromHome: true }, '');
      renderCategory(cat);
    } else {
      renderHome();
    }
    speakOnOpen = false;
    window.scrollTo(0, 0);
    updateNotice();
  }


  if (speech) {
    loadVoices();
    speech.addEventListener?.('voiceschanged', () => loadVoices());
    // Some browsers fill the voice list late and never fire voiceschanged.
    setTimeout(() => loadVoices(true), 1500);
  }

  notice.addEventListener('click', () => {
    dismissedNotices.add(notice.textContent);
    notice.hidden = true;
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('hashchange', render);
  render();
})();
