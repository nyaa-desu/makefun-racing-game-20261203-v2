# Cinder Quay Grand Prix — Final Lap

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/nyaa-desu/makefun-racing-game-20261203-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/nyaa-desu/makefun-racing-game-20261203-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**CINDER QUAY GRAND PRIX — FINAL LAP: drift the neon harbour at dusk through rain and fog — 3 tracks, 6 rivals, 3 weather conditions, 3 laps, 8 nitro pads, 16 feats, drift scoring, photo finishes**

A fast arcade racer set on a neon harbour at dusk. You are the Quay Kid in the
ember-orange Comet GT, car #7, starting last on a seven-car grid. Drift the
hairpins, fire nitro on the straights, and take the championship across three
tracks — each in its own weather: Harbour Loop in clear dusk, Lantern Straight
in night rain, Ember Hairpin in fog and ember glow.

## What is new in v2

- **Weather per track** — night rain on Lantern Straight (slick asphalt, spray,
  rain streaks), drifting fog on Ember Hairpin, golden-hour dusk on Harbour Loop.
  Rain cuts grip to 0.92, fog to 0.96; the rain loop and wind are synthesized.
- **Drift scoring** — sliding builds pending points, the multiplier climbs to x5,
  and the bank pays out at the line each lap.
- **Sector splits** — S1/S2/S3 per lap, the night's best sector goes purple.
- **Rival taunts** — a rival who passes you says so in the race log.
- **Photo finishes** — a win inside half a second is called out with the margin,
  plus fireworks and confetti over the line.
- **Named corners** — Crane Sweep, Lighthouse Hairpin, Market Hairpin, Ember
  Switchback — labelled on the road and called out with the distance to go.
- **Feel** — speed lines at the frame edges, screen shake on bumps, a sweeping
  lighthouse beam, a speedometer arc, and a live gap tower (GAP +0.4s).
- **16 feats** (was 12): Rain Dancer, Drift Bank, Sector King and Slipstream join.

## The field

- **Vex Marlowe** — dives inside at every hairpin, brakes last
- **Kira Solano** — never drifts, never misses an apex
- **Bram Okafor** — saves nitro for the long straight, then vanishes
- **Juno Park** — bumps first, apologises never
- **Dax Rinaldi** — steady in the wet, quick when it counts
- **Mira Castellan** — rookie, erratic, faster than she should be

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
http://localhost:8080). No network, no build step, no install.

- **↑ / W** accelerate · **↓ / S** brake · **← → / A D** steer
- **Shift** drift · **Space** nitro · **P** pause
- **1 / 2 / 3** pick a track on the title screen, **Enter** to race
- Click a track card to select it; click again (or press Enter) to race it
- The mouse steers too — hold and point where the car should go

Three laps, live standings with gaps, lap times and best lap, sector splits,
drift banking, nitro pads on the road, a race log with rival taunts, sixteen
feats, and a 25-18-15-12-10-8-6 championship across the three tracks.

## Layout

- `game/` — the playable game as static files (`index.html` + `src/*.js`)
- `screenshots/` — four real renders of the game (cover: the photo-finish duel)
- `main.ts` — the entry program (Node 22): copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit

## Screenshots

The four screenshots are real renders of the game running in a desktop browser,
staged with `?shot=` (`title`, `race`, `climax`, `end`) from a fixed seed:

1. `1-climax.jpg` — the cover: final corner, P2, a car-length behind the leader,
   nitro firing, confetti over the line, "FINAL CORNER — 0.4s TO GLORY"
2. `2-title.jpg` — the title screen with weather badges on the track cards,
   rivals and championship
3. `3-race.jpg` — mid-race on Lantern Straight in the night rain, lap 2 of 3
4. `4-end.jpg` — the results screen: photo finish 0.32s, lap times, sectors,
   feats, championship

## License

MIT — see [LICENSE](LICENSE).
