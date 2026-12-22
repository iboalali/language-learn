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
- [x] Add a randomizer: a list of random cards drawn from all categories.
- [x] Add German language support and a language switcher.
- [ ] Test the German voice on a phone.
- [x] Add a dark theme and a theme switcher (light, dark, follow the system).
- [ ] Add more words from the emoji set. Agree on the list of words first, then add them with their pictures and voice clips. Emoji that come in skin tones use the middle one (🏽).
- [ ] Show the front camera inside the mirror on the mirror card (🪞), so the child sees their own face in it.
  - Off by default. A switch on the mirror card itself turns it on and off.
  - The camera runs only while the mirror card is on screen. The picture stays on the device and is never saved.
  - Without a camera or the permission, the card shows the normal mirror picture.
