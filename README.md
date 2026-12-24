# Sketchy Business

Draw it, guess it, pass it on. Everyone draws and guesses at once on their own phone, then you watch each word go wrong.

Everyone writes a word, then sketchbooks pass around the group: draw what you read, guess what you see. At the end every phone plays each sketchbook back, with optional voting. Drawings are sent as pen strokes, so they stay small and sharp.

The host's phone runs the game and saves it. Other phones connect straight to it using WebRTC. PeerJS's free public server introduces them, so everyone needs internet to load the page and join.

- `index.html`: the page
- `game.js`: the rules and scoring
- `app.js`: this game's screens
- `core.js` and `style.css`: the connections, saved games, common screens and styles shared by Astrobytes games
- `peerjs.min.js` and `qrcode.js`: MIT-licensed libraries, listed in `THIRD-PARTY.txt`

There is no build step. Host these files on any static HTTPS site, such as GitHub Pages.

© 2026 Astrobytes. All rights reserved. An unofficial game, not affiliated with Telestrations.
