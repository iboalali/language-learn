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
- [x] Add more words from the emoji set, with their pictures and voice clips. Emoji that come in skin tones use the middle one (🏽).
- [x] Show the front camera inside the mirror on the mirror card (🪞), so the child sees their own face in it.
  - Off by default. A switch on the mirror card itself turns it on and off.
  - The mirror comes alive with an effect when it turns on: a shimmer sweeps across the glass and the camera picture fades in behind it. Turning it off plays the effect backward. With reduced motion set on the device, it only fades.
  - The camera runs only while the mirror card is on screen. The picture stays on the device and is never saved.
  - Without a camera or the permission, the card shows the normal mirror picture.
- [x] Make the cat bigger in the app icon. In the maskable icons it must stay inside the safe zone (the middle 80%), because Android cuts off the edges.
- [ ] Add Jordanian Arabic, with its accent and its everyday words (بَنْدورة instead of طَماطِم).
  - It is a modifier of Arabic, next to the standard one: the language switch keeps one Arabic button, and a small فُصْحى / أُرْدُنّي switch appears while Arabic is chosen. The choice is remembered.
  - Only words that differ need a Jordanian text. All others keep the standard text.
  - Every word gets its own Jordanian clip, and the parent's recordings are kept apart from the standard ones.
  - Agree on the list of Jordanian words first. The draft is below, under [Jordanian words](#jordanian-words-draft).
  - The voice needs a sample of a Jordanian speaker to copy, or recordings of the words.

## Jordanian words (draft)

A first draft, not checked by a Jordanian speaker. Words that are not listed keep the standard text and only get the Jordanian accent. Edit the Jordanian column directly, and delete a row to keep the standard word.

### A different word

| Card | Standard | Jordanian |
|---|---|---|
| tomato | طَماطِم | بَنْدورة |
| peach | خَوْخة | دُرّاقة |
| cat | قِطّة | بِسّة |
| bed | سَرير | تَخْت |
| window | نافِذة | شُبّاك |
| tv | تِلْفاز | تِلِفِزْيون |
| mirror | مِرْآة | مْراية |
| bathtub | حَوْض اسْتِحْمام | بانْيو |
| cap | قُبَّعة | طاقِيّة |
| gloves | قُفّازات | كْفوف |
| backpack | حَقيبة | شَنْطة |
| umbrella | مِظَلّة | شَمْسِيّة |
| flower | زَهْرة | وَرْدة |
| bus | حافِلة | باص |
| bicycle | دَرّاجة | بِسِكْليت |
| airplane | طائِرة | طَيّارة |
| tractor | جَرّار | تْراكْتور |
| helicopter | مِرْوَحِيّة | هِلِيكُبْتَر |
| ball | كُرة | طابة |
| kite | طائِرة وَرَقيّة | طَيّارة وَرَق |
| puzzle | أُحْجِية | بازِل |
| rice | أَرُزّ | رُزّ |
| water | مَاء | مَيّ |
| icecream | آيس كْريم | بوظة |
| cake | كَعْكة | كيكة |
| soup | حَساء | شوربة |
| food (category) | طَعام | أَكِل |
| clothes (category) | مَلابِس | أَواعي |
| outside (category) | في الخارِج | بَرّا |

### The same word, said differently

| Card | Standard | Jordanian |
|---|---|---|
| eggplant | باذِنْجان | بيتِنْجان |
| garlic | ثَوْم | ثوم |
| sheep | خَروف | خاروف |
| chicken | دَجاجة | جاجة |
| bird | عُصْفور | عَصْفور |
| mouse | فَأْر | فار |
| hand | يَد | إيد |
| sofa | كَنَبة | كَنَباية |
| spoon | مِلْعَقة | مَعْلَقة |
| plate | صَحْن | صَحِن |
| toothbrush | فُرْشاة أَسْنان | فُرْشاية سْنان |
| book | كِتاب | كْتاب |
| snow | ثَلْج | ثَلِج |
| teddy | دُبْدوب | دَبْدوب |
| drum | طَبْل | طَبْلة |
| bubbles | فُقاعات | فَقاقيع |
| bread | خُبْز | خُبِز |
| cheese | جُبْنة | جِبْنة |
| egg | بَيْضة | بيضة |
| cookie | بَسْكويت | بَسْكوت |
| body (category) | الجِسْم | الجِسِم |

### To decide

The suggestion comes first. The other column has alternatives.

| Card | Standard | Suggestion | Or |
|---|---|---|---|
| pear | إِجّاصة | نْجاصة | إِجّاصة |
| orange | بُرْتُقالة | بُرْتُقانة | بُرْتُقالة |
| pepper | فُلْفُل | فِلْفِل | فْليفْلة |
| mushroom | فُطْر | فِطِر | مَشْروم |
| monkey | قِرْد | سَعْدان | قِرْد |
| ear | أُذُن | ذان | إِذِن |
| nose | أَنْف | مُنْخار | خُشُم, أَنْف |
| mouth | فَم | ثِمّ | تِمّ |
| leg | سَاق | إِجِر | رِجِل |
| foot | قَدَم | قَدَم | إِجِر (then the leg needs another word) |
| lamp | مِصْباح | لَمْبة | ضَوّ |
| phone | هاتِف | تِلِفون | خَلَوي, موبايل |
| socks | جَوارِب | جْرابات | جَرابين, كَلْسات |
| shoe | حِذاء | بوت | كُنْدَرة |
| coat | مِعْطَف | جاكيت | كَبّوت |
| scarf | وِشاح | لَفْحة | شال |
| rain | مَطَر | شِتا | مَطَر |
| house | بَيْت | دار | بَيْت |
| train | قِطار | قِطار | تْرين |
| firetruck | سَيّارة إِطْفاء | سَيّارة إِطْفائِيّة | إِطْفائِيّة |
| ambulance | سَيّارة إِسْعاف | سَيّارة إِسْعاف | إِسْعاف |
| truck | شاحِنة | تْرَك | شاحِنة |
| motorcycle | دَرّاجة نارِيّة | ماتور | موتورسِيكِل |
| slide | زُحْلوقة | سَحْسيلة | زُحْليقة |
| doll | دُمْية | لُعْبة | عَروسة |
| trumpet | بُوق | زَمّور | بوق |
| vegetables (category) | خُضار | خُضْرة | خُضار |
