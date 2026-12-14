# Ember Banner Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ksjdm9kvp4-dev/ember-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ksjdm9kvp4-dev/ember-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser, built for the
[make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Lead five heroes of the Ember Banner across a 12×9 grid against the ash
raiders: every unit acts once per round in speed order, terrain changes the
plan (ashwood cover, cinder hills, healing forts, a bridge to hold), and
every attack shows its damage, hit chance and counterattack before you commit.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network, no build step.

- **Turn order** — fastest unit first; the strip above the map shows who acts next.
- **Move** — blue tiles, with a dotted path preview. **Attack** — red tiles; hover
  an enemy for the combat forecast, click to strike. Flanking from behind deals +25%.
- **Abilities** — Knight Cleave, Archer Volley, Mage Ember Nova, Cleric Mend,
  Scout Shadowstep, each on its own cooldown.
- **Campaign** — two maps: rout the raiders at Ember Ford, then defeat the
  Ash Warden at his gate. Lose the whole banner and the ford falls.
- **Keys** — arrows/WASD move the cursor, Enter confirms, Esc undoes a move,
  Space waits, Q triggers the ability.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` split by job:
  `data.js` maps and classes, `engine.js` movement and combat maths,
  `ai.js` enemy planning, `render.js` canvas art, `audio.js` WebAudio sfx,
  `main.js` flow and input)
- `screenshots/` — four real renders of the game
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed. Original names, art and maps.
