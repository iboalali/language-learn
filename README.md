# My First Words

A picture-word app for toddlers. Tap a picture and a voice says its name. Arabic first, German later.

Plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser, or serve the folder with any static server (`python3 -m http.server`).

## Content

All words live in `js/data.js`:

- `LANGUAGES` lists the languages. Set `enabled: true` on a language to show the language switch.
- `CATEGORIES` holds the categories and their items. Each item has an emoji and a name per language.
- An item can take `img` (a picture file shown instead of the emoji) and `audio` (`{ ar: 'audio/ar/apple.mp3' }`, a recording played instead of the device voice).

## Voice

Without a recording, the app uses the browser's text-to-speech (Web Speech API). That needs an Arabic or German voice on the device. Android with Google text-to-speech and iOS/macOS have both. Desktop Linux usually has none, and the app shows a warning then.
