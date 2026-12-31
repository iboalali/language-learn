# My First Words

A picture-word app for toddlers. Tap a picture and a voice says its name, in Arabic, German or English. The switch on the home screen picks the language, and the choice is remembered.

Plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser, or serve the folder with any static server (`python3 -m http.server`).

## Install and offline use

The app is a progressive web app (PWA). On a phone or tablet, use the browser's "Add to Home screen" or "Install app" menu item to get it as an app with its own icon and no browser bars. On Android the installed app runs in full screen, without the status bar and navigation bar. Swipe from the top or bottom edge of the screen to bring them back. On its home screen the back gesture does nothing, so a child cannot leave the app that way. Swipe up to leave. After the first visit it also opens without a network connection.

The app is made for small hands (`js/touch.js`). Every finger counts on its own, so a tap or swipe works while a palm or the hand that holds the phone rests on the screen. A tap may wobble, last up to 1.5 seconds or land just beside a picture. A whole hand that lands on the screen presses one thing. Zooming is turned off.

`sw.js` is the service worker. It serves every file from its cache and refreshes the cache in the background, so a change shows up on the visit after the one that downloaded it. Add new files to its `FILES` list, and bump `VERSION` when files are added or removed. The icons in `icons/` show the 🐱 picture on the mix tile's gradient. In the maskable ones the cat stays inside the middle 80%, because Android cuts off the edges.

## Content

All words live in `js/data.js`:

- `LANGUAGES` lists the languages. Set `enabled: true` on a language to show the language switch.
- `CATEGORIES` holds the categories and their items. Each item has an emoji and a name per language.
- Each item's picture is the SVG for its emoji in `images/emoji/`, chosen by `emojiImage()`. A new emoji needs its file from Noto Emoji's [`2D/svg`](https://github.com/googlefonts/noto-emoji/tree/main/2D/svg) folder; the file name is `emoji_u` plus the emoji's code points in hex, without `fe0f`. Passing `{ img: 'path/to/picture.svg' }` as the item's last argument shows another picture instead.
- `js/voices.js` lists the words that have a voice clip in `audio/<language>/<id>.mp3` (`category-<id>.mp3` for a category name). A word that is not listed uses the device voice.
- `js/player.js` plays the clips. It decodes the clips of nearby cards ahead of time and skips the silence at the start of a file, so the voice starts together with the card's animation.
- `js/sounds.js` lists how many sounds each animal has in `audio/animals/<id>-<number>.mp3`, and where they come from. An animal that is not listed gets no 🔊 button.

## Credits

The pictures are [Noto Emoji](https://github.com/googlefonts/noto-emoji) SVGs by Google, under the Apache License 2.0 (`images/emoji/LICENSE`). Emoji fonts store their pictures as small bitmaps, so the SVGs keep the cards sharp at any size.

The animal sounds come from [Wikimedia Commons](https://commons.wikimedia.org/), [BigSoundBank](https://bigsoundbank.com/), [OpenGameArt](https://opengameart.org/) and [NOAA Fisheries](https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals), cut and adjusted in loudness. Four of the dolphin sounds play at half speed, because real whistles are too high for a phone speaker. Some are in the public domain, the others are under a Creative Commons license, which the cut versions keep. `SOUND_CREDITS` in `js/sounds.js` names the recording, author and license of each one, and the settings show the same list.

## Using it

The home screen shows the categories. A category shows one big card at a time: tap it to hear the word, swipe up for the next card and down for the previous one. The list wraps around at both ends. On a computer, the arrow keys and the mouse wheel do the same. Slide along the dots at the side to flip through the cards quickly, or tap a dot to jump to its card. Each new card says its word as it appears.

Many animals have a round 🔊 button under their picture. The picture says the word, and the button plays the animal, a different recording each time if there are several.

The 🎲 tile (مُنَوَّعات) opens 20 random cards from all categories, each in its category's color. It reshuffles every time it is opened. `MIX` in `js/data.js` sets its name, color and size.

The round button next to the language switch picks the theme: 🌓 follows the system's light or dark setting, ☀️ is always light and 🌙 always dark. The choice is remembered.

## Camera in the mirror

The mirror card has a 📷 switch that shows the front camera inside the mirror, so the child sees their own face. It is off every time the card appears. The browser asks for permission the first time. The camera runs only while the mirror card is on screen, and its picture is never saved or sent. Like the microphone, it needs `https://` or `localhost`.

## The parrot

The 🦜 tile opens a parrot that repeats what it hears in a higher voice (`js/parrot.js`). A slider behind the ⚙️ button, on the parrot's page and on the home screen, makes the voice higher or deeper, and the choice is remembered. It listens by itself, waits until nobody has spoken for half a second (`SILENCE_SECONDS`), answers, and listens again. One phrase lasts at most 10 seconds. A tap on the parrot does nothing while it listens or talks. It only turns the microphone on when it is off.

The parrot cleans up what it hears before it repeats it. `js/rnnoise.wasm` ([RNNoise](https://github.com/xiph/rnnoise), license in `js/rnnoise-license.txt`) removes steady noise such as a fan while listening, and the pauses between words are turned down, so music or people further away are heard less. It cannot separate two voices that speak at the same time. All of it runs on the device.

The microphone runs only while the parrot is open and on screen. What it hears stays in the page's memory until the parrot is closed, and it is never saved or sent. `PITCH_RANGE` sets the slider's limits and the standard pitch in semitones; the speed always stays the same. Like the mirror's camera, it needs `https://` or `localhost`.

## Recording your own voice

Open Settings (⚙️ on the home screen) and tap "Turn on recording mode", or long-press the title (about 1.5 seconds). Tap a picture to record its word, or, inside a category, the title to record the category name. Swiping moves to the next card without speaking. Badges show what is recorded. Tap Done, or long-press the title again, to leave.

Recordings stay on the device, in the browser's IndexedDB, one per language and item. Silence at the start and end is trimmed. A card plays its recording first, then the bundled voice clip, then the device voice. Recording needs the microphone, so the page must be served over `https://` or from `localhost`.

Recordings live only in the browser they were made in. To keep them safe or move them to another device, open Settings (the ⚙️ button on the home screen). "Save backup" downloads every recording, in all languages, as one `first-words-recordings-<date>.zip` file with a playable audio file per word, such as `ar/apple.wav` or `ar/category-fruits.wav`. "Restore backup" reads such a file (or a JSON backup) and adds its recordings, replacing recordings of the same word in the same language; other recordings stay.

## Voice

Every word has a voice clip in `audio/`, generated with [Chatterbox Multilingual v3](https://huggingface.co/ResembleAI/chatterbox) by Resemble AI (MIT license) and its built-in voice. Whisper transcribed every take, and the closest match per word is included.

A word without a clip, or one whose clip cannot be loaded, uses the browser's text-to-speech (Web Speech API). That needs a voice for the chosen language on the device. Android with Google text-to-speech and iOS/macOS have Arabic, German and English. Desktop Linux usually has none, and the app shows a warning then.
