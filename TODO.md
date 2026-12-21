# TODO

- [x] Record your own audio for each card (objects and categories), save it locally, and play it back when the card is pressed.
  - Record in the browser with the microphone (`MediaRecorder`).
  - Save each recording on the device in IndexedDB, keyed by language and item id (e.g. `ar/apple`), so it survives reloads and works offline.
  - On press, play the saved recording. Fall back to a bundled `audio` file, then to the device voice.
  - Recording, re-recording and deleting happen in a parent mode that a toddler can't open by accident, for example by long-pressing a corner.
  - Show which cards already have a recording, so it's clear what is left to record.
- [x] Show one big card at a time inside a category, filling the screen, instead of the grid.
  - Swipe up goes to the next card, swipe down to the previous one.
- [x] Add a frog to the animals (🐸, ضِفْدَع, der Frosch).
- [ ] Add a randomizer: a list of random cards drawn from all categories.
- [ ] Add German language support and a language switcher.
  - The German words are already in `js/data.js`, and the switch already exists in `js/app.js`. Setting `enabled: true` on `de` in `LANGUAGES` turns both on.
  - Still to do: check the German words and their articles, and test the German voice on a phone.
- [ ] Add a dark theme and a theme switcher (light, dark, follow the system).
