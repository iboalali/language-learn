(() => {
  const LANG_KEY = 'language';
  const LONG_PRESS_MS = 1500;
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
  let parentMode = false;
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

  function recKey(entry) {
    return `${lang}/${entry.items ? 'category:' : ''}${entry.id}`;
  }

  function stopSpeaking() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (speech) speech.cancel();
    document.querySelectorAll('.speaking').forEach((el) => el.classList.remove('speaking'));
  }

  // Plays the parent's recording if there is one, then a bundled file, then the device voice.
  function say(entry, onEnd = () => {}) {
    stopSpeaking();

    const file = Recordings.url(recKey(entry)) || (entry.audio && entry.audio[lang]);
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
    notice.hidden = parentMode || !message || dismissedNotices.has(message);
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

  function onLongPress(node, fn) {
    let timer = null;
    const cancel = () => clearTimeout(timer);
    node.addEventListener('pointerdown', () => {
      node.longPressed = false;
      cancel();
      timer = setTimeout(() => {
        node.longPressed = true;
        fn();
      }, LONG_PRESS_MS);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => node.addEventListener(type, cancel));
  }

  function toggleParentMode() {
    parentMode = !parentMode;
    stopSpeaking();
    render();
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

  function parentBar(message) {
    if (!parentMode) return null;
    const done = el('button', { className: 'parent-done', textContent: 'Done' });
    done.addEventListener('click', toggleParentMode);
    const text = Recordings.supported()
      ? message
      : 'This browser cannot record audio. Recording needs a recent browser and an https:// or localhost address.';
    return el('div', { className: 'parent-bar', dir: 'ltr' }, [el('span', { textContent: text }), done]);
  }

  function recordBadge(entry) {
    if (!parentMode) return null;
    const done = Boolean(Recordings.url(recKey(entry)));
    return el('span', { className: 'badge' + (done ? ' done' : ''), textContent: done ? '✓' : '•' });
  }

  function openRecorder(entry, color, onChange = () => {}) {
    stopSpeaking();
    const key = recKey(entry);
    let session = null;

    const status = el('p', { className: 'rec-status' });
    const recordBtn = el('button', { className: 'rec-btn rec-record' });
    const playBtn = el('button', { className: 'rec-btn', textContent: '▶ Play' });
    const deleteBtn = el('button', { className: 'rec-btn', textContent: 'Delete' });
    const closeBtn = el('button', { className: 'rec-btn rec-close', textContent: 'Close' });

    const heading = el('div', { className: 'rec-heading' }, [
      picture(entry),
      el('div', { className: 'rec-word', textContent: entry.name[lang], lang, dir: LANGUAGES[lang].dir }),
    ]);
    const dialog = el('dialog', { className: 'recorder', dir: 'ltr' }, [
      heading,
      status,
      el('div', { className: 'rec-actions' }, [recordBtn, playBtn, deleteBtn, closeBtn]),
    ]);
    dialog.style.setProperty('--c', color);

    function refresh(message) {
      const has = Boolean(Recordings.url(key));
      status.textContent =
        message || (has ? 'Recorded. Tap Play to listen, or record again.' : 'No recording yet.');
      recordBtn.textContent = session ? '■ Stop' : has ? '● Record again' : '● Record';
      recordBtn.classList.toggle('recording', Boolean(session));
      playBtn.disabled = !has || Boolean(session);
      deleteBtn.disabled = !has || Boolean(session);
    }

    async function finish() {
      const current = session;
      session = null;
      refresh('Saving…');
      try {
        await Recordings.save(key, await current.stop());
        onChange();
        refresh();
        say(entry);
      } catch (err) {
        refresh('Saving failed: ' + (err.message || err.name));
      }
    }

    recordBtn.addEventListener('click', async () => {
      if (session) {
        finish();
        return;
      }
      stopSpeaking();
      try {
        session = await Recordings.capture();
      } catch (err) {
        refresh('The microphone is not available: ' + (err.message || err.name));
        return;
      }
      const started = session;
      started.done.then(() => {
        if (session === started) finish();
      });
      refresh(`Recording… Say the word, then tap Stop (at most ${Recordings.MAX_SECONDS} seconds).`);
    });

    playBtn.addEventListener('click', () => say(entry));

    deleteBtn.addEventListener('click', async () => {
      if (!confirm('Delete this recording?')) return;
      await Recordings.remove(key);
      onChange();
      refresh();
    });

    closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (session) {
        const discarded = session;
        session = null;
        discarded.stop();
      }
      stopSpeaking();
      dialog.remove();
    });

    refresh();
    document.body.append(dialog);
    dialog.showModal();
  }

  function renderHome() {
    const title = el('h1', { className: 'title', textContent: LANGUAGES[lang].title });
    onLongPress(title, toggleParentMode);

    const header = el('header', { className: 'topbar' }, [title, languageSwitch()]);

    const grid = el(
      'div',
      { className: 'grid' },
      CATEGORIES.map((cat) => {
        const recorded = cat.items.filter((entry) => Recordings.url(recKey(entry))).length;
        const tile = el('button', { className: 'tile' }, [
          picture(cat),
          el('span', { className: 'label', textContent: cat.name[lang] }),
          parentMode
            ? el('span', {
                className: 'badge' + (recorded === cat.items.length ? ' done' : ''),
                textContent: `${recorded}/${cat.items.length}`,
              })
            : null,
        ]);
        tile.style.setProperty('--c', cat.color);
        tile.addEventListener('click', () => {
          speakOnOpen = !parentMode;
          location.hash = '#/' + cat.id;
        });
        return tile;
      })
    );

    app.replaceChildren(
      header,
      parentBar('Recording mode. Open a category, then tap a picture to record its word.'),
      grid
    );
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
      recordBadge(cat),
    ]);
    titleBtn.addEventListener('click', () => {
      if (titleBtn.longPressed) return;
      if (parentMode) openRecorder(cat, cat.color, render);
      else say(cat);
    });
    onLongPress(titleBtn, toggleParentMode);

    const header = el('header', { className: 'topbar' }, [back, titleBtn]);

    const grid = el(
      'div',
      { className: 'grid' },
      cat.items.map((entry) => {
        const card = el('button', { className: 'card' }, [
          picture(entry),
          el('span', { className: 'label', textContent: entry.name[lang] }),
          recordBadge(entry),
        ]);
        card.style.setProperty('--c', cat.color);
        card.addEventListener('click', () => {
          if (parentMode) {
            openRecorder(entry, cat.color, () => card.querySelector('.badge')?.replaceWith(recordBadge(entry)));
            return;
          }
          pop(card);
          say(entry, () => card.classList.remove('speaking'));
          card.classList.add('speaking');
        });
        return card;
      })
    );

    app.replaceChildren(
      header,
      parentBar('Recording mode. Tap a picture to record its word, or the title to record the category name.'),
      grid
    );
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
    document.body.classList.toggle('parent-mode', parentMode);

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
  Recordings.load()
    .catch(() => {})
    .finally(render);
})();
