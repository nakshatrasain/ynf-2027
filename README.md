# The last minutes of 2026

A New Year wish you can fly, from [Your Next Filter](https://www.yournextfilter.com).

It is 11:47 PM on 31 December 2026. Steer a glowing paper kite through twelve Jaipur gates, one for each month, then cross midnight through the 0 of a giant golden 2027. Every gate you light sends another kite to fly with you. On the other side your name is written in the sky, you let a wish go, and a thirteenth gate opens onto the YNF website.

## Personal links

| Link ends with | What they get |
| --- | --- |
| `#Rahul` | Their name on the welcome, the kite and the sky |
| `#Priya & Arjun` | Both names |
| `#to=Rahul&from=Nakshatra&note=...` | Their name, your signature and your own note |

You never have to write these by hand. Open **`make.html`**, paste a list of names, and send each one on WhatsApp. English and Hindi names both work. Everything after the `#` stays out of server logs, but anyone who has a link can read the name and note in it.

## Change the words

`js/config.js` holds the website address, the line about the new website, the default wish, the signature and the twelve month lines.

## Put it online

In the repository: Settings, Pages, Deploy from a branch, `main`, `/ (root)`. There is no build step. If the address is not `nakshatrasain.github.io/ynf-2027`, update `publicUrl` in `js/config.js` and the `og:image` line in `index.html`.

To run it on a computer: `python3 -m http.server` in this folder, then open `http://localhost:8000/#Rahul`.

## How it is drawn

`js/paint.js` draws everything on an ordinary 2D canvas with real perspective, using pictures in `art/` that were rendered from 3D models. There is deliberately no WebGL: in-app browsers and some computers drop it mid-game. The 3D models and the earlier WebGL version are in the git history (commit `8115e33`).

## Made with

[three.js](https://threejs.org) for the maths (MIT), Rozha One and Mukta (Open Font License), all bundled here. The music is generated live in Raag Bhupali and follows how you fly.
