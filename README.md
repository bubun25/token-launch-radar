# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bubun25/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bubun25/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for the [make.fun bounty](https://make.fun/bounty/token-radar-01): every pre-token protocol in the DefiLlama snapshot, ranked by the implied value its token would carry.

## The model (radar-2)

The multiple is calibrated from the market, not guessed: for each category, the median live-token market-cap/TVL ratio in the snapshot (clamped 0.05–2.0, global median 0.214 when a category has too few live tokens). Then:

implied = TVL × category multiple × growth × maturity × chains

- **Growth**: 7-day TVL change clamped to −60…+120%.
- **Maturity**: rises with age to 1.0 at 3 years (unknown age: 1 year).
- **Chains**: multi-chain reach adds up to 12%.

The board carries all 40 watchlist protocols plus the 200 early pre-token protocols below the floor with the most TVL (240 rows). Live-token protocols are set aside and shown as the market's own values. Every row carries a six-step farm plan with a cost and a duration.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22, standard library only. Reads `/input/snapshot.json`, writes `/output/board.json`, `/output/data.js`, the dashboard and screenshots, and `/output/dossier.json`.
