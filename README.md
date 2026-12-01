# Aggressive Dip Hunter — a BTC 24h race trading bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/zairzuab/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/zairzuab/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A trading bot for the [make.fun bounty](https://make.fun/bounty/btc-race-24h-20261201-1800): race a bot on 1-minute bars of Coinbase Wrapped BTC (cbBTC) with $1,000 of paper money for 24 hours. Long only, no leverage, deterministic — the orders are a pure function of the bars.

## Idea

On 1-minute bars a round trip costs ~26 bps (4 bps fee + 2 bps slippage + ~7–14 bps of pool impact each way) while a typical bar moves ~7 bps, so frequent trading bleeds out: the EMA 8/21 crossover rule loses $107 on the dev window across 72 whipsaw trades, and every tight trailing stop tested did worse than simply holding. The money is in one well-timed, full-size entry and then riding the move.

The bot therefore does exactly one thing, aggressively:

- **Buy the dip, all in.** It tracks the highest close of the trailing 120 bars (2 hours) and buys with 100% of the cash ($1,000) the first time a close sits at least 50 bps below that high. A 50 bps pullback is a real dip against ~7 bps of per-minute noise.
- **Deadline.** If no dip fires in the first 6 hours (360 bars), it buys at market anyway, so a rally that never pulls back is not missed entirely.
- **Hold to the end.** No stop, no take-profit, no re-entry — the replay flattens the position at the last close. Every exit rule tested on the dev window cost more in churn and missed upside than it saved.

## Results (dev window, `grade-local --driver process`)

- **Net PnL +$37.41** (1 trade, max drawdown 1.94%, fees $0.82) — passes the dev gate with margin.
- Beats every house baseline on dev: buy-and-hold +$25.26, momentum +$29.67, hold-cash $0, ema-cross −$107.
- On a second, out-of-sample 24 h window (the 4 h race's dev data, +2.90% rally) the same rule makes +$23.99 vs buy-and-hold's +$25.32 — within noise of holding, while beating it by $12.16 on the graded window.
- Two executions reproduce the action log byte for byte (L1 regrade confirmed).

## Files

- `main.ts` — the bot (Node 22, erasable TypeScript, standard library only).
- `vendor/makefun-bars.ts` — byte-identical copy of the kit's `sdk/makefun-bars.ts` shim, which owns the `agent-fun/bars-replay/v1` wire.

## Run

Grade it locally with the kit:

```sh
node cli/makefun.mjs grade-local --kit <kit-dir> --bot . --driver process
```
