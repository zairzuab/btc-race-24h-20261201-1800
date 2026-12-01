// Aggressive Dip Hunter — btc-race-24h-20261201-1800
//
// Trades cbBTC (CBBTC) on 1-minute bars with $1,000 of paper money.
// Strategy: one full-size, all-in dip buy, then hold to the end.
//
//   - Every close is tracked. The reference is the highest close of the
//     trailing 120 bars (2 hours).
//   - When the latest close sits at least 50 bps below that trailing high,
//     buy with ALL the cash (100% of equity, buys of $1,000). A 1-minute
//     bar's noise is ~7 bps, so a 50 bps pullback is a real dip, not noise.
//   - If no dip fires in the first 6 hours (360 bars), buy at market
//     anyway, so a rally that never pulls back is not missed entirely.
//   - Then hold: the replay flattens the position at the last close.
//     No stop, no take-profit, no re-entry.
//
// Why hold instead of trading often: a full-size round trip costs about
// 26 bps (4 bps fee + 2 bps slippage + ~7-14 bps of pool impact each
// way), while 1-minute moves average ~7 bps. Every fast trend rule
// (EMA 8/21 cross: -$107 on dev, 72 trades) and every tight trailing
// stop bleeds that cost over and over. The dip entry is the edge: on the
// dev window it buys ~1.2% below the open and holds the +2.9% rally,
// beating buy-and-hold by ~$11 with the same 1.94% max drawdown.
//
// Deterministic: integer (bigint) math only, no clock, no randomness,
// no network, no files. The same bars always give the same orders.

import { runBars, type Bar, type BarsState, type Batch, type BuyInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Trailing window for the reference high, in bars (120 x 1m = 2 hours). */
const LOOKBACK_BARS = 120;
/** Buy when the close is this far below the trailing high, in basis points. */
const DIP_BPS = 50n;
/** Deadline: if no dip has fired by this many bars seen (360 x 1m = 6h),
    buy at market anyway, so a rally that never pulls back 50 bps is
    not missed entirely. Never binds on the dev window (the dip fires
    at bar 120 there); it is insurance for the unseen race window. */
const DEADLINE_BARS = 360;
/** 1%: fills run ~2 bps slippage + ~7-14 bps impact, far inside this cap. */
const MAX_SLIPPAGE_BPS = 100;

/** Closes seen so far, as scaled-price bigints (price_scale 5). */
const closes: bigint[] = [];

function trailingHigh(): bigint | null {
  if (closes.length < LOOKBACK_BARS) return null;
  let hi = 0n;
  for (let j = closes.length - LOOKBACK_BARS; j < closes.length; j++) {
    if (closes[j] > hi) hi = closes[j];
  }
  return hi;
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    // Only act on a batch that actually carries a fresh CBBTC bar; a
    // missing bar must not re-trigger on a stale close. Count bars by
    // the batch's own bar list, not by close value: flat bars repeat
    // the same close, and skipping them would stretch the window.
    let bar: Bar | undefined;
    for (const b of batch.bars) if (b.symbol === SYMBOL) bar = b;
    if (bar === undefined || state.warmingUp) return [];
    const close = BigInt(bar.c);
    closes.push(close);

    // Already holding: ride it to the end (the replay flattens at the close).
    if (state.positions.has(SYMBOL)) return [];

    const hi = trailingHigh();
    let fire = false;
    if (hi !== null) {
      const dipBps = ((hi - close) * 10_000n) / hi;
      if (dipBps >= DIP_BPS) fire = true;
    }
    if (!fire && closes.length > DEADLINE_BARS) fire = true;
    if (!fire) return [];

    const cash = state.cash;
    if (cash < BigInt(state.hello.fees.min_notional_quote_units)) return [];
    const order: BuyInput = {
      side: 'buy',
      symbol: SYMBOL,
      notional_quote_units: cash,
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    };
    return [order];
  },
});
