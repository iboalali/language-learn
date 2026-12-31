(() => {
  const LANG_KEY = 'language';
  const THEME_KEY = 'theme';
  const THEMES = [
    { id: 'auto', icon: '🌓', label: 'themeAuto' },
    { id: 'light', icon: '☀️', label: 'themeLight' },
    { id: 'dark', icon: '🌙', label: 'themeDark' },
  ];
  const LONG_PRESS_MS = 1500;
  const CARD_GAP = 32;
  // A finger that stays down this long is resting, and moves this far (in pixels) before it counts as a swipe.
  const RESTING_MS = 700;
  const RESTING_SHIFT = 40;
  const MAX_PRESS_WOBBLE = 24;
  const enabledLangs = Object.keys(LANGUAGES).filter((code) => LANGUAGES[code].enabled);
  const savedLang = localStorage.getItem(LANG_KEY);
  let lang = enabledLangs.includes(savedLang) ? savedLang : enabledLangs[0];

  const app = document.getElementById('app');
  const notice = document.getElementById('notice');
  const speech = window.speechSynthesis || null;
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  let voices = [];
  let voicesChecked = false;
  let currentAudio = null;
  let speakOnOpen = false;
  let parentMode = false;
  let keyHandler = null;
  let viewCleanup = null;
  let swipeHintShown = false;
  const lastIndex = new Map();
  const colorOf = new Map(CATEGORIES.flatMap((c) => c.items.map((entry) => [entry, c.color])));
  let mixItems = null;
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

  function t(key, ...args) {
    const text = UI[lang][key];
    return typeof text === 'function' ? text(...args) : text;
  }

  function recKey(entry) {
    return `${lang}/${entry.items ? 'category:' : ''}${entry.id}`;
  }

  function stopSpeaking() {
    if (currentAudio) {
      currentAudio.stop();
      currentAudio = null;
    }
    if (speech) speech.cancel();
    document.querySelectorAll('.speaking, .sounding').forEach((el) => el.classList.remove('speaking', 'sounding'));
  }

  function clipUrl(entry) {
    return Recordings.url(recKey(entry)) || entry.audio?.[lang];
  }

  // Plays the parent's recording if there is one, else the bundled clip, else the device voice.
  function say(entry, onEnd = () => {}) {
    stopSpeaking();

    const file = clipUrl(entry);
    if (file) currentAudio = Player.play(file, onEnd, () => speak(entry, onEnd));
    else speak(entry, onEnd);
  }

  function speak(entry, onEnd) {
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
    let message;
    const needsVoice = CATEGORIES.some((c) => [c, ...c.items].some((entry) => !entry.audio?.[lang]));
    if (!needsVoice) {
      message = '';
    } else if (!speech) {
      message = t('noSpeech');
    } else if (voicesChecked && !voiceFor(lang)) {
      message = t('noVoice');
    } else {
      message = '';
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
    // A second finger or a palm is a hand resting on the screen.
    document.addEventListener('pointerdown', cancel, true);
    node.addEventListener('pointerdown', (e) => {
      node.longPressed = false;
      cancel();
      if (!e.isPrimary || Math.max(e.width, e.height) > 70) return;
      timer = setTimeout(() => {
        node.longPressed = true;
        vibrate(30);
        fn();
      }, LONG_PRESS_MS);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => node.addEventListener(type, cancel));
  }

  function vibrate(ms) {
    navigator.vibrate?.(ms);
  }

  function toggleParentMode() {
    parentMode = !parentMode;
    stopSpeaking();
    render();
  }

  function currentTheme() {
    return THEMES.find((t) => t.id === localStorage.getItem(THEME_KEY)) || THEMES[0];
  }

  function applyTheme() {
    const { id } = currentTheme();
    if (id === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = id;
    updateStatusBar();
  }

  // Sets the card color that tints the page, or removes the tint.
  function setPageColor(color) {
    if (color) document.body.style.setProperty('--page', color);
    else document.body.style.removeProperty('--page');
    updateStatusBar();
  }

  // Gives the phone's status bar the color of the page. The mix is computed here because not every browser accepts color-mix() in the meta tag.
  function updateStatusBar() {
    const style = getComputedStyle(document.body);
    const channels = (name) => style.getPropertyValue(name).trim().match(/[\da-f]{2}/gi).map((hex) => parseInt(hex, 16));
    const base = channels('--bg');
    const tint = style.getPropertyValue('--page') ? channels('--page') : base;
    const share = parseFloat(style.getPropertyValue('--page-tint')) / 100;
    const mixed = base.map((value, i) => Math.round(value + (tint[i] - value) * share));
    document.querySelector('meta[name="theme-color"]').content = `rgb(${mixed.join(', ')})`;
  }

  function themeButton() {
    const theme = currentTheme();
    const button = el('button', { className: 'theme-btn', textContent: theme.icon, ariaLabel: t(theme.label), title: t(theme.label) });
    button.addEventListener('click', () => {
      const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
      if (next.id === 'auto') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next.id);
      applyTheme();
      button.replaceWith(themeButton());
    });
    return button;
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
    const done = el('button', { className: 'parent-done', textContent: t('done') });
    done.addEventListener('click', toggleParentMode);
    const text = Recordings.supported() ? message : t('cannotRecord');
    return el('div', { className: 'parent-bar' }, [el('span', { textContent: text }), done]);
  }

  function settingsButton(open) {
    const button = el('button', { className: 'theme-btn', textContent: '⚙️', ariaLabel: t('settings'), title: t('settings') });
    button.addEventListener('click', open);
    return button;
  }

  // Closes the dialog on a press that starts and ends outside it, unless canDismiss says no.
  function dismissOutside(dialog, canDismiss = () => true) {
    const isOutside = (e) => {
      const box = dialog.getBoundingClientRect();
      return e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
    };
    let startedOutside = false;
    dialog.addEventListener('pointerdown', (e) => (startedOutside = isOutside(e)));
    dialog.addEventListener('click', (e) => {
      if (startedOutside && isOutside(e) && canDismiss()) dialog.close();
      startedOutside = false;
    });
  }

  // The server dates the page with the time it was published. The cached copy keeps that date, so this is the version that is running.
  function publishedAt() {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(document.lastModified));
  }

  function pitchSampleUrl() {
    return clipUrl(CATEGORIES.flatMap((c) => c.items).find((entry) => entry.id === 'elephant'));
  }

  function pitchSlider(onRelease) {
    const { min, max } = Parrot.PITCH_RANGE;
    const input = el('input', { type: 'range', min, max, step: 1, value: Parrot.pitch(), ariaLabel: t('parrotPitch') });
    input.addEventListener('input', () => Parrot.setPitch(input.value));
    input.addEventListener('change', onRelease);
    return el('div', { className: 'pitch-slider' }, [
      el('span', { textContent: '🐻', ariaHidden: 'true' }),
      input,
      el('span', { textContent: '🐭', ariaHidden: 'true' }),
    ]);
  }

  // Returns the open dialog.
  function openPitchSettings(onRelease) {
    const closeBtn = el('button', { className: 'rec-btn rec-close', textContent: t('close') });
    const dialog = el('dialog', { className: 'recorder settings' }, [
      el('h2', { className: 'settings-title', textContent: t('parrotPitch') }),
      el('p', { className: 'settings-help', textContent: t('parrotPitchHelp') }),
      el('div', { className: 'settings-actions' }, [pitchSlider(onRelease), closeBtn]),
    ]);
    closeBtn.addEventListener('click', () => dialog.close());
    dismissOutside(dialog);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  // The licenses of the animal sounds ask for the author, the source and the license to be named.
  function soundCredits() {
    const animals = CATEGORIES.find((c) => c.id === 'animals').items;
    const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener' });
    const licenseUrl = (license) => {
      const [, kind, version] = license.match(/^CC (BY(?:-SA)?) ([\d.]+)$/) || [];
      return kind && `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/`;
    };
    const rows = SOUND_CREDITS.map(([id, file, author, license, page]) => {
      const url = licenseUrl(license);
      return el('li', {}, [
        el('span', { className: 'credit-animal', textContent: animals.find((a) => a.id === id).emoji }),
        el('span', { dir: 'ltr' }, [
          link(page || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}`, file.replace(/\.\w+$/, '')),
          author && `, ${author}`,
          ', ',
          url ? link(url, license) : license,
        ].filter(Boolean)),
      ]);
    });
    return el('details', { className: 'sound-credits' }, [
      el('summary', { textContent: t('soundCredits') }),
      el('p', { className: 'settings-help', textContent: t('soundCreditsHelp') }),
      el('ul', {}, rows),
    ]);
  }

  function openSettings() {
    stopSpeaking();
    const status = el('p', { className: 'settings-status', role: 'status' });
    const show = (text) => (status.textContent = text);

    const modeBtn = el('button', { className: 'rec-btn settings-mode', textContent: t(parentMode ? 'recordModeOff' : 'recordModeOn') });
    modeBtn.addEventListener('click', () => {
      parentMode = !parentMode;
      dialog.close();
    });

    const saveBtn = el('button', { className: 'rec-btn', textContent: t('backupSave') });
    saveBtn.addEventListener('click', async () => {
      try {
        const { count, blob } = await Recordings.exportBackup();
        if (!count) return show(t('backupEmpty'));
        const link = el('a', {
          href: URL.createObjectURL(blob),
          download: `first-words-recordings-${new Date().toISOString().slice(0, 10)}.zip`,
        });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        show(t('backupSaved', count));
      } catch (err) {
        show(t('saveFailed') + (err.message || err.name));
      }
    });

    const input = el('input', { type: 'file', accept: '.zip,.json,application/zip,application/json', hidden: true });
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        show(t('backupRestored', await Recordings.importBackup(file)));
      } catch {
        show(t('backupInvalid'));
      }
      input.value = '';
    });
    const restoreBtn = el('button', { className: 'rec-btn', textContent: t('backupRestore') });
    restoreBtn.addEventListener('click', () => input.click());

    const sampleBtn = el('button', { className: 'rec-btn', textContent: t('play') });
    let stopSample = () => {};
    const playSample = () => {
      stopSample();
      stopSample = Parrot.sample(pitchSampleUrl());
    };
    sampleBtn.addEventListener('click', playSample);

    const closeBtn = el('button', { className: 'rec-btn rec-close', textContent: t('close') });
    const dialog = el('dialog', { className: 'recorder settings' }, [
      el('h2', { className: 'settings-title', textContent: t('settings') }),
      el('h3', { className: 'settings-heading', textContent: t('recordModeTitle') }),
      el('p', { className: 'settings-help', textContent: t('recordModeHelp') }),
      el('div', { className: 'settings-actions' }, [modeBtn]),
      el('h3', { className: 'settings-heading', textContent: t('parrotPitch') }),
      el('p', { className: 'settings-help', textContent: t('parrotPitchHelp') }),
      el('div', { className: 'settings-actions' }, [
        pitchSlider(playSample),
        sampleBtn,
      ]),
      el('h3', { className: 'settings-heading', textContent: t('backupTitle') }),
      el('p', { className: 'settings-help', textContent: t('backupHelp') }),
      el('div', { className: 'settings-actions' }, [saveBtn, restoreBtn, input]),
      status,
      closeBtn,
      soundCredits(),
      el('p', { className: 'settings-updated', textContent: t('updated') + publishedAt() }),
    ]);
    closeBtn.addEventListener('click', () => dialog.close());
    dismissOutside(dialog);
    dialog.addEventListener('close', () => {
      stopSample();
      dialog.remove();
      render();
    });
    document.body.append(dialog);
    dialog.showModal();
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
    let starting = false;

    const status = el('p', { className: 'rec-status' });
    const recordBtn = el('button', { className: 'rec-btn rec-record' });
    const playBtn = el('button', { className: 'rec-btn', textContent: t('play') });
    const deleteBtn = el('button', { className: 'rec-btn', textContent: t('delete') });
    const closeBtn = el('button', { className: 'rec-btn rec-close', textContent: t('close') });

    const heading = el('div', { className: 'rec-heading' }, [
      picture(entry),
      el('div', { className: 'rec-word', textContent: entry.name[lang] }),
    ]);
    const confirmBtn = el('button', { className: 'rec-btn rec-danger', textContent: t('delete') });
    const cancelBtn = el('button', { className: 'rec-btn rec-cancel', textContent: t('cancel') });
    const actions = el('div', { className: 'rec-actions' }, [recordBtn, playBtn, deleteBtn, closeBtn]);
    const dialog = el('dialog', { className: 'recorder' }, [heading, status, actions]);
    dialog.style.setProperty('--c', color);

    function refresh(message) {
      const has = Boolean(Recordings.url(key));
      status.textContent = message || t(has ? 'recorded' : 'noRecording');
      recordBtn.textContent = t(session ? 'stop' : has ? 'recordAgain' : 'record');
      recordBtn.classList.toggle('recording', Boolean(session));
      playBtn.disabled = !has || Boolean(session);
      deleteBtn.disabled = !has || Boolean(session);
    }

    async function finish() {
      const current = session;
      session = null;
      refresh(t('saving'));
      try {
        await Recordings.save(key, await current.stop());
        onChange();
        refresh();
        say(entry);
      } catch (err) {
        refresh(t('saveFailed') + (err.message || err.name));
      }
    }

    recordBtn.addEventListener('click', async () => {
      if (session) {
        finish();
        return;
      }
      if (starting) return;
      starting = true;
      stopSpeaking();
      try {
        const captured = await Recordings.capture();
        if (!dialog.open) {
          captured.stop();
          return;
        }
        session = captured;
      } catch (err) {
        refresh(t('micUnavailable') + (err.message || err.name));
        return;
      } finally {
        starting = false;
      }
      const started = session;
      started.done.then(() => {
        if (session === started) finish();
      });
      refresh(t('recording', Recordings.MAX_SECONDS));
    });

    playBtn.addEventListener('click', () => say(entry));

    deleteBtn.addEventListener('click', () => {
      stopSpeaking();
      status.textContent = t('confirmDelete');
      actions.style.minHeight = `${actions.offsetHeight}px`;
      actions.replaceChildren(confirmBtn, cancelBtn);
      cancelBtn.focus();
    });

    function endConfirm() {
      actions.replaceChildren(recordBtn, playBtn, deleteBtn, closeBtn);
      actions.style.minHeight = '';
      refresh();
    }

    cancelBtn.addEventListener('click', () => {
      endConfirm();
      deleteBtn.focus();
    });

    confirmBtn.addEventListener('click', async () => {
      await Recordings.remove(key);
      onChange();
      endConfirm();
      recordBtn.focus();
    });

    closeBtn.addEventListener('click', () => dialog.close());
    // Closing discards a recording in progress, so a stray touch must not do it.
    dismissOutside(dialog, () => !session);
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

  function mount(...nodes) {
    app.replaceChildren(...nodes.filter(Boolean));
  }

  function renderHome() {
    const title = el('h1', { className: 'title', textContent: LANGUAGES[lang].title });
    onLongPress(title, toggleParentMode);

    const header = el('header', { className: 'topbar home-bar' }, [
      title,
      el('div', { className: 'controls' }, [settingsButton(openSettings), themeButton(), languageSwitch()]),
    ]);

    const mixTile = el('button', { className: 'tile mix-tile' }, [
      picture(MIX),
      el('span', { className: 'label', textContent: MIX.name[lang] }),
    ]);
    mixTile.style.setProperty('--c', MIX.color);
    mixTile.addEventListener('click', () => {
      mixItems = null;
      lastIndex.delete(MIX.id);
      speakOnOpen = !parentMode;
      location.hash = '#/' + MIX.id;
    });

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

    const parrotTile = el('button', { className: 'tile' }, [
      picture(PARROT),
      el('span', { className: 'label', textContent: PARROT.name[lang] }),
    ]);
    parrotTile.style.setProperty('--c', PARROT.color);
    parrotTile.addEventListener('click', () => {
      speakOnOpen = true;
      location.hash = '#/' + PARROT.id;
    });
    grid.append(mixTile, parrotTile);

    mount(header, parentBar(t('parentHome')), grid);
    Player.preload([...CATEGORIES, MIX].map(clipUrl));
  }

  function backButton() {
    const back = el('button', {
      className: 'home-btn',
      innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>',
      ariaLabel: t('home'),
      title: t('home'),
    });
    back.addEventListener('click', () => {
      if (history.length > 1 && history.state?.fromHome) history.back();
      else location.hash = '';
    });
    return back;
  }

  function renderParrot() {
    const title = el('h1', { className: 'title', textContent: PARROT.name[lang] });
    const status = el('span', { className: 'label', role: 'status' });
    const card = el('button', { className: 'card big-card parrot-card', ariaLabel: PARROT.name[lang] }, [picture(PARROT), status]);
    const stage = el('div', { className: 'stage' }, el('div', { className: 'card-slot' }, card));
    stage.style.setProperty('--c', PARROT.color);
    let settings = null;

    function show(state) {
      card.dataset.state = state;
      // A press only turns the microphone on.
      card.disabled = !['off', 'unavailable'].includes(state);
      status.textContent = t('parrot' + state[0].toUpperCase() + state.slice(1));
    }

    if (Parrot.supported()) {
      const parrot = Parrot.create({ onState: show, onLevel: (level) => card.style.setProperty('--level', level) });
      let resume = false;
      let dialog = null;
      const onHide = () => {
        if (document.hidden) {
          resume = !['off', 'unavailable'].includes(card.dataset.state);
          parrot.stop();
        } else if (resume) {
          parrot.start();
        }
      };
      document.addEventListener('visibilitychange', onHide);
      viewCleanup = () => {
        document.removeEventListener('visibilitychange', onHide);
        dialog?.close();
        parrot.stop();
      };
      card.addEventListener('click', () => {
        pop(card);
        parrot.start();
      });
      const tryPitch = () => parrot.tryPitch(pitchSampleUrl()).catch(() => {});
      settings = settingsButton(() => (dialog = openPitchSettings(tryPitch)));
      show('off');
      // The browser plays sound only after a press, so opening the page by its address waits for one.
      if (speakOnOpen) parrot.start();
    } else {
      card.dataset.state = 'unavailable';
      status.textContent = t('cannotRecord');
    }

    mount(el('header', { className: 'topbar' }, [backButton(), title, settings].filter(Boolean)), stage);
    app.classList.add('deck-view');
    setPageColor(PARROT.color);
  }

  function renderCategory(cat) {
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

    const header = el('header', { className: 'topbar' }, [backButton(), titleBtn]);
    const deck = cardDeck(cat.items, cat.color, lastIndex.get(cat.id) || 0, (i) => lastIndex.set(cat.id, i));

    mount(
      header,
      parentBar(t('parentDeck')),
      deck
    );
    app.classList.add('deck-view');

    if (speakOnOpen) say(cat);
    else Player.preload([clipUrl(cat)]);
  }

  // One big card at a time. Swipe up (or arrow down, or scroll) for the next card, down for the previous one.
  function cardDeck(items, color, startIndex, onMove) {
    let index = Math.min(startIndex, items.length - 1);
    let card = null;
    let mirror = null;
    let drag = null;
    let scrub = null;
    const fingers = new Map();
    let justDragged = false;
    let lastWheel = 0;
    let running = [];

    const stage = el('div', { className: 'stage' });
    const dots = el('div', { className: 'dots' }, items.map(() => el('span')));
    const hint = swipeHintShown ? null : el('div', { className: 'swipe-hint', textContent: '⌃' });
    dots.style.setProperty('--n', items.length);
    stage.append(dots);
    if (hint) stage.append(hint);
    stage.style.setProperty('--c', color);

    function makeCard(entry) {
      const cardColor = colorOf.get(entry) || color;
      setPageColor(cardColor);
      const pic = picture(entry);
      const node = el('button', { className: 'card big-card' }, [
        pic,
        el('span', { className: 'label', textContent: entry.name[lang] }),
        recordBadge(entry),
      ]);
      node.style.setProperty('--c', cardColor);
      node.addEventListener('click', () => {
        if (parentMode) {
          openRecorder(entry, cardColor, () => node.querySelector('.badge')?.replaceWith(recordBadge(entry)));
          return;
        }
        speakCard(slot, entry);
      });
      const slot = el('div', { className: 'card-slot' }, node);
      if (entry.id === 'mirror' && Mirror.supported()) {
        mirror = Mirror.create({ camera: t('mirrorCamera'), unavailable: t('cameraUnavailable') });
        pic.append(mirror.glass);
        slot.append(mirror.controls);
        slot.classList.add('mirror-slot');
      }
      if (entry.sounds?.length) {
        slot.append(soundButton(entry, node));
        slot.classList.add('sound-slot');
      }
      return slot;
    }

    // The button that plays the animal, apart from the picture, which says the word.
    function soundButton(entry, node) {
      const button = el('button', { className: 'sound-btn', textContent: '🔊', ariaLabel: t('animalSound'), title: t('animalSound') });
      let last = null;
      button.addEventListener('click', () => {
        stopSpeaking();
        const others = entry.sounds.filter((url) => url !== last);
        last = others.length ? others[Math.floor(Math.random() * others.length)] : last;
        const end = () => node.classList.remove('sounding');
        node.classList.remove('pop');
        node.classList.add('sounding');
        currentAudio = Player.play(last, end, end, (level) => {
          node.style.setProperty('--level', level);
          node.style.setProperty('--sway', Math.sin(performance.now() / 90));
        });
      });
      return button;
    }

    function mirrorOff() {
      mirror?.off();
      mirror = null;
    }

    function speakCard(slot, entry) {
      const node = slot.querySelector('.card');
      pop(node);
      say(entry, () => node.classList.remove('speaking'));
      node.classList.add('speaking');
    }

    function preloadNearby() {
      const nearby = [0, 1, -1, 2, -2].map((step) => items[(index + step + items.length * 2) % items.length]);
      Player.preload([...nearby.map(clipUrl), ...(items[index].sounds || [])]);
    }

    function updateDots() {
      [...dots.children].forEach((dot, i) => dot.classList.toggle('active', i === index));
    }

    // Puts another card on the stage and returns the one it replaces, which stays until the caller removes it.
    function replaceCard(newIndex) {
      settle();
      mirrorOff();
      const old = card;
      index = newIndex;
      onMove(index);
      card = makeCard(items[index]);
      stage.prepend(card);
      updateDots();
      if (hint) {
        hint.remove();
        swipeHintShown = true;
      }
      return old;
    }

    // Both cards move with the same timing, one card height plus CARD_GAP apart, so they never overlap.
    // The leaving card fades out and the arriving card fades in.
    function show(step, fromOffset = 0) {
      if (items.length < 2) return snapBack(fromOffset);
      const old = replaceCard((index + step + items.length) % items.length);

      const away = step > 0 ? -1 : 1;
      const pitch = (sign) => `calc(${sign * 100}% + ${sign * CARD_GAP}px)`;
      const timing = { duration: reducedMotion() ? 0 : 320, easing: 'cubic-bezier(.2,.8,.2,1)' };
      const leave = old.animate(
        [
          { transform: `translateY(${fromOffset}px)`, opacity: 1 },
          { transform: `translateY(${pitch(away)})`, opacity: 0 },
        ],
        { ...timing, fill: 'forwards' }
      );
      leave.onfinish = () => old.remove();
      const enter = card.animate(
        [
          { transform: `translateY(calc(${pitch(-away)} + ${fromOffset}px))`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        timing
      );
      running = [leave, enter];

      if (!parentMode) speakCard(card, items[index]);
      preloadNearby();
    }

    // Sliding a finger along the dots flips through the cards. Only the card it stops on is spoken.
    function startScrub(id, y) {
      scrub = { id, from: index, timer: null };
      dots.classList.add('scrubbing');
      items.forEach((entry) => {
        if (entry.img) new Image().src = entry.img;
      });
      scrubTo(y);
    }

    function scrubTo(y) {
      const middle = (dot) => {
        const { top, height } = dot.getBoundingClientRect();
        return top + height / 2;
      };
      const first = middle(dots.firstChild);
      const last = middle(dots.lastChild);
      const position = last > first ? (y - first) / (last - first) : 0;
      const target = Math.round(Math.min(1, Math.max(0, position)) * (items.length - 1));
      if (target === index) return;
      stopSpeaking();
      replaceCard(target).remove();
      vibrate(5);
      clearTimeout(scrub.timer);
      scrub.timer = setTimeout(preloadNearby, 80);
    }

    function endScrub() {
      const { from, timer } = scrub;
      scrub = null;
      clearTimeout(timer);
      dots.classList.remove('scrubbing');
      if (index === from) return;
      if (!parentMode) speakCard(card, items[index]);
      preloadNearby();
    }

    function settle() {
      running.forEach((animation) => animation.finish());
      running = [];
    }

    function snapBack(fromOffset) {
      card.style.transform = '';
      if (fromOffset) {
        card.animate([{ transform: `translateY(${fromOffset}px)` }, { transform: 'none' }], {
          duration: 200,
          easing: 'ease-out',
        });
      }
    }

    // The click at the end of a swipe is not a press.
    stage.addEventListener(
      'click',
      (e) => {
        if (justDragged) e.stopPropagation();
      },
      true
    );

    stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      fingers.set(e.pointerId, { y: e.clientY, t: performance.now(), onDots: dots.contains(e.target) });
      if (!drag && !scrub) settle();
    });

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    const onHide = () => {
      if (document.hidden) mirror?.off();
    };
    document.addEventListener('visibilitychange', onHide);
    viewCleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(scrub?.timer);
      mirrorOff();
    };

    function onPointerMove(e) {
      if (scrub) {
        if (e.pointerId === scrub.id) scrubTo(e.clientY);
        return;
      }
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      const dy = e.clientY - finger.y;
      if (!drag) {
        // The first finger that really moves leads. A hand that has been resting shifts a little without meaning to swipe.
        const resting = performance.now() - finger.t > RESTING_MS;
        if (Math.abs(dy) <= (resting ? RESTING_SHIFT : 10)) return;
        if (finger.onDots) return startScrub(e.pointerId, e.clientY);
        drag = { id: e.pointerId, dy: 0, t: resting ? performance.now() : finger.t };
      }
      if (e.pointerId !== drag.id) return;
      drag.dy = dy;
      card.style.transform = `translateY(${dy * 0.7}px)`;
    }

    function onPointerUp(e) {
      const canceled = e.type === 'pointercancel';
      const finger = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (scrub) {
        if (e.pointerId === scrub.id) {
          endScrub();
          fingers.clear();
        }
        return;
      }
      if (!drag) {
        if (finger?.onDots && !canceled && performance.now() - finger.t < RESTING_MS) {
          startScrub(e.pointerId, e.clientY);
          endScrub();
        }
        return;
      }
      if (e.pointerId !== drag.id) return;
      const { dy, t } = drag;
      drag = null;
      // The other fingers of the hand that swiped must not turn the next card too.
      fingers.clear();
      if (Math.abs(dy) > MAX_PRESS_WOBBLE) {
        justDragged = true;
        setTimeout(() => (justDragged = false), 0);
      }
      // The system takes over a swipe from the edge of the screen, so that one does not turn the card.
      const fast = Math.abs(dy) / (performance.now() - t) > 0.5;
      const offset = dy * 0.7;
      card.style.transform = '';
      if (!canceled && (Math.abs(dy) > 80 || (fast && Math.abs(dy) > 30))) show(dy < 0 ? 1 : -1, offset);
      else snapBack(offset);
    }

    stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const now = performance.now();
        if (Math.abs(e.deltaY) < 20 || now - lastWheel < 450) return;
        lastWheel = now;
        show(e.deltaY > 0 ? 1 : -1);
      },
      { passive: false }
    );

    keyHandler = (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (['ArrowDown', 'PageDown'].includes(e.key)) show(1);
      else if (['ArrowUp', 'PageUp'].includes(e.key)) show(-1);
      else return;
      e.preventDefault();
    };

    card = makeCard(items[index]);
    stage.prepend(card);
    updateDots();
    preloadNearby();
    return stage;
  }

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Leaving the installed app with "back" shows a blank window while Android has the app pinned, so its home screen keeps "back".
  let backGuard = null;
  function guardBack(on) {
    backGuard?.destroy();
    backGuard = null;
    if (!on || !window.CloseWatcher || window.matchMedia('(display-mode: browser)').matches) return;
    backGuard = new CloseWatcher();
    backGuard.onclose = () => guardBack(true);
  }

  function render() {
    stopSpeaking();
    const { dir } = LANGUAGES[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = LANGUAGES[lang].title;
    setPageColor(null);
    document.body.classList.toggle('parent-mode', parentMode);
    app.classList.remove('deck-view');
    keyHandler = null;
    viewCleanup?.();
    viewCleanup = null;

    const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    let cat = CATEGORIES.find((c) => c.id === id);
    if (id === MIX.id) {
      mixItems ||= shuffle(CATEGORIES.flatMap((c) => c.items)).slice(0, MIX.size);
      cat = Object.assign(MIX, { items: mixItems });
    }
    const isParrot = id === PARROT.id;
    if (speakOnOpen && (cat || isParrot)) history.replaceState({ fromHome: true }, '');
    if (isParrot) {
      renderParrot();
    } else if (cat) {
      renderCategory(cat);
    } else {
      renderHome();
    }
    guardBack(!cat && !isParrot);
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

  applyTheme();
  darkQuery.addEventListener('change', applyTheme);

  notice.addEventListener('click', () => {
    dismissedNotices.add(notice.textContent);
    notice.hidden = true;
  });
  // Capture runs before the button's own handler, which may remove the button.
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest?.('button')) vibrate(12);
    },
    true
  );
  // Browsers apply :active late or not at all for touches, so the pressed look is a class.
  let pressed = null;
  const release = () => {
    pressed?.classList.remove('pressed');
    pressed = null;
  };
  document.addEventListener('pointerdown', (e) => {
    Player.wake();
    release();
    // js/touch.js shows which button a finger presses.
    if (e.pointerType === 'touch') return;
    pressed = e.target.closest?.('button');
    pressed?.classList.add('pressed');
  });
  ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, release));
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => keyHandler?.(e));
  window.addEventListener('hashchange', render);
  Recordings.load()
    .catch(() => {})
    .finally(render);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
