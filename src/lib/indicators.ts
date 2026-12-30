// Technical indicator maths. Each function takes the bars oldest-first and
// returns one value per bar, with null where there isn't enough history yet.

type Series = (number | null)[];

export function sma(values: number[], period: number): Series {
  const out: Series = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

export function ema(values: number[], period: number): Series {
  const out: Series = [];
  const k = 2 / (period + 1);
  let prev: number | null = null;
  let seed = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      seed += values[i];
      out.push(null);
    } else if (prev == null) {
      // Seed with a simple average of the first `period` bars.
      prev = (seed + values[i]) / period;
      out.push(prev);
    } else {
      prev = values[i] * k + prev * (1 - k);
      out.push(prev);
    }
  }
  return out;
}

export function bollinger(values: number[], period = 20, width = 2) {
  const mid = sma(values, period);
  const upper: Series = [];
  const lower: Series = [];
  for (let i = 0; i < values.length; i++) {
    const m = mid[i];
    if (m == null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (values[j] - m) ** 2;
    const sd = Math.sqrt(sq / period);
    upper.push(m + width * sd);
    lower.push(m - width * sd);
  }
  return { mid, upper, lower };
}

/** Volume-weighted average price, restarting at each new trading day. */
export function vwap(
  bars: { h: number; l: number; c: number; v: number }[],
  dayOf: (index: number) => number,
): Series {
  const out: Series = [];
  let pv = 0;
  let vol = 0;
  let day = NaN;
  for (let i = 0; i < bars.length; i++) {
    const d = dayOf(i);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    const b = bars[i];
    pv += ((b.h + b.l + b.c) / 3) * b.v;
    vol += b.v;
    out.push(vol > 0 ? pv / vol : null);
  }
  return out;
}

/** Relative Strength Index (Wilder's smoothing). */
export function rsi(values: number[], period = 14): Series {
  const out: Series = [null];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    const up = Math.max(change, 0);
    const down = Math.max(-change, 0);
    if (i <= period) {
      gain += up;
      loss += down;
      if (i < period) {
        out.push(null);
        continue;
      }
      gain /= period;
      loss /= period;
    } else {
      gain = (gain * (period - 1) + up) / period;
      loss = (loss * (period - 1) + down) / period;
    }
    out.push(loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) => (f[i] != null && s[i] != null ? f[i]! - s[i]! : null));
  // The signal line is an EMA of the MACD line, over the bars where it exists.
  const start = line.findIndex((v) => v != null);
  const signal: Series = values.map(() => null);
  if (start >= 0) {
    const sig = ema(line.slice(start) as number[], signalPeriod);
    for (let i = 0; i < sig.length; i++) signal[start + i] = sig[i];
  }
  const hist: Series = values.map((_, i) =>
    line[i] != null && signal[i] != null ? line[i]! - signal[i]! : null,
  );
  return { line, signal, hist };
}
