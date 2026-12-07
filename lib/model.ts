// Token radar model (radar-2): the market calibrates the multiple.
//
// A protocol is pre-token when the snapshot records no token for it (no market
// cap, no CoinGecko id, no symbol). Live-token protocols are never ranked on
// the board; they are the market's own evidence, set aside and shown as is.
//
// The implied value of a pre-token protocol is built only from the snapshot:
//
//   multiple   = the category's median live-token mcap/tvl ratio, clamped to
//                [0.05, 2.0]; categories with fewer than 3 live protocols fall
//                back to the global median live ratio. No name is special-cased.
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) * 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 * 0.4   (unknown age: 365 days)
//   chains     = 1 + min(chains - 1, 4) * 0.03   (multi-chain reach)
//   implied    = max(1, round(tvl_usd * multiple * growthMult * maturity * chains))
//
// The board carries every watchlist slug, then the early pre-token protocols
// below the floor with the most TVL. Ranks are 1..N by implied value, highest
// first. Every row carries a six-step farm plan with a cost and a duration,
// generated from the protocol's own category, chains, TVL and age.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: FarmStep[];
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  multiple: number;
  breakdown: { base: number; growth_mult: number; maturity: number; chains_mult: number };
  early: boolean;
}

export interface RadarData {
  as_of: string;
  floor_usd: number;
  watchlist_size: number;
  early_size: number;
  live_size: number;
  model_version: string;
  multiples: Record<string, number>;
  global_multiple: number;
  rows: BoardRow[];
  live: { slug: string; name: string; mcap_usd: number; tvl_usd: number; category: string | null }[];
}

export const MODEL_VERSION = 'radar-2';
export const EARLY_ROWS = 200;
export const LIVE_ROWS = 24;

const MULT_MIN = 0.05;
const MULT_MAX = 2.0;
const MIN_SAMPLES = 3;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** Median live-token mcap/tvl per category, clamped; global median as fallback. */
export function calibrateMultiples(snapshot: Snapshot): { byCategory: Map<string, number>; global: number } {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd === null || p.tvl_usd <= 0 || p.mcap_usd <= 0) continue;
    const r = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(r)) continue;
    all.push(r);
    const c = p.category ?? 'Unknown';
    const arr = byCat.get(c) ?? [];
    arr.push(r);
    byCat.set(c, arr);
  }
  const global = clamp(median(all), MULT_MIN, MULT_MAX);
  const out = new Map<string, number>();
  for (const [c, xs] of byCat) {
    out.set(c, xs.length >= MIN_SAMPLES ? clamp(median(xs), MULT_MIN, MULT_MAX) : global);
  }
  return { byCategory: out, global };
}

function ageDays(p: SnapshotProtocol, asOf: string): number {
  if (!p.listed_at) return 365;
  const t = Date.parse(p.listed_at);
  const a = Date.parse(asOf);
  if (Number.isNaN(t) || Number.isNaN(a)) return 365;
  return Math.max(0, Math.floor((a - t) / 86_400_000));
}

function fmtUsd(x: number): string {
  if (x >= 1e9) return `$${(x / 1e9).toFixed(1)}B`;
  if (x >= 1e6) return `$${(x / 1e6).toFixed(1)}M`;
  if (x >= 1e3) return `$${(x / 1e3).toFixed(0)}K`;
  return `$${Math.round(x)}`;
}

function fmtDays(d: number): string {
  if (d >= 365) return `${(d / 365).toFixed(1)}y`;
  if (d >= 30) return `${Math.round(d / 30)}mo`;
  return `${d}d`;
}

/** Six concrete farm steps for a protocol, from its own category, chains, TVL and age. */
export function farmSteps(p: SnapshotProtocol, implied: number, asOf: string): FarmStep[] {
  const chain = p.chains[0] ?? 'Ethereum';
  const second = p.chains[1] ?? null;
  const cat = p.category ?? 'protocol';
  const age = ageDays(p, asOf);
  const tvl = fmtUsd(p.tvl_usd);
  const val = fmtUsd(implied);
  const steps: FarmStep[] = [
    {
      text: `Open ${p.name} on ${chain} and connect a fresh wallet. Deposit a small test amount first and confirm the position shows up before sizing up.`,
      cost: '$5-20 gas',
      time: '30 min',
    },
    {
      text: `Use the core ${cat} feature with real volume: the radar's implied value of ${val} is built on ${tvl} of TVL, so activity that adds TVL counts most.`,
      cost: '$100-500 capital',
      time: '1-2 weeks',
    },
    {
      text: `Repeat the core action weekly, not daily: protocols reward sustained use over bursts, and a ${fmtDays(age)}-old protocol has already seen farmers come and go.`,
      cost: '$10-30 gas',
      time: '4 weeks',
    },
    {
      text: `Complete every quest, guild role and feedback form the team publishes; snapshot-based airdrops weight social and governance participation alongside on-chain use.`,
      cost: 'free',
      time: '2-3 hours',
    },
  ];
  if (second) {
    steps.push({
      text: `Bridge a position to ${second} as well: ${p.name} runs on ${p.chains.length} chains, and multi-chain users are the rarest cohort in most airdrop snapshots.`,
      cost: '$10-40 bridge',
      time: '1 hour',
    });
  } else {
    steps.push({
      text: `Watch for a second-chain launch: ${p.name} is single-chain on ${chain} today, and early users of a new chain deployment are usually rewarded first.`,
      cost: 'free to watch',
      time: 'ongoing',
    });
  }
  steps.push({
    text: `Keep a dated log of every transaction hash, amount and date. If ${p.name} launches a token, the claim will ask for proof of activity, and a clean log is the difference between claiming and missing out.`,
    cost: 'free',
    time: '15 min a week',
  });
  return steps;
}

export function parseSnapshot(text: string): Snapshot {
  const doc = JSON.parse(text) as Snapshot;
  if (!Array.isArray(doc.protocols) || !Array.isArray(doc.watchlist)) {
    throw new Error('snapshot: expected protocols[] and watchlist[]');
  }
  return doc;
}

function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

function score(p: SnapshotProtocol, mult: number, asOf: string): { implied: number; growthMult: number; maturity: number; chainsMult: number; base: number } {
  const growth = clamp(p.change_7d ?? 0, -60, 120);
  const growthMult = 1 + (growth / 100) * 0.5;
  const age = ageDays(p, asOf);
  const maturity = 0.6 + (Math.min(age, 1095) / 1095) * 0.4;
  const chainsMult = 1 + Math.min(Math.max(p.chains.length - 1, 0), 4) * 0.03;
  const base = p.tvl_usd * mult;
  const implied = Math.max(1, Math.round(base * growthMult * maturity * chainsMult));
  return { implied, growthMult, maturity, chainsMult, base };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { byCategory, global } = calibrateMultiples(snapshot);
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watch = snapshot.watchlist.map((s) => bySlug.get(s)).filter((p): p is SnapshotProtocol => !!p);
  const pre = snapshot.protocols.filter(isPreToken);
  const watchSet = new Set(snapshot.watchlist);
  const earlyPool = pre.filter((p) => !watchSet.has(p.slug)).sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, EARLY_ROWS);
  const live = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, LIVE_ROWS);

  const rows: BoardRow[] = [];
  for (const p of [...watch, ...earlyPool]) {
    const mult = byCategory.get(p.category ?? 'Unknown') ?? global;
    const s = score(p, mult, snapshot.as_of);
    rows.push({
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: s.implied,
      farm_steps: farmSteps(p, s.implied, snapshot.as_of),
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      multiple: mult,
      breakdown: { base: s.base, growth_mult: s.growthMult, maturity: s.maturity, chains_mult: s.chainsMult },
      early: !watchSet.has(p.slug),
    });
  }
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  rows.forEach((r, i) => (r.rank = i + 1));

  const radar: RadarData = {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    watchlist_size: watch.length,
    early_size: earlyPool.length,
    live_size: live.length,
    model_version: MODEL_VERSION,
    multiples: Object.fromEntries(byCategory),
    global_multiple: global,
    rows,
    live: live.map((p) => ({ slug: p.slug, name: p.name, mcap_usd: p.mcap_usd ?? 0, tvl_usd: p.tvl_usd, category: p.category })),
  };
  return { board: rows, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  for (const s of snapshot.watchlist) {
    if (!slugs.has(s)) return `board: watchlist slug ${s} is missing`;
  }
  const outside = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  if (outside < 60) return `board: only ${outside} rows outside the watchlist, at least 60 required`;
  if (board.length < 100 || board.length > 4000) return `board: ${board.length} rows, must be 100-4000`;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (r.rank !== i + 1) return `board: row ${r.slug} has rank ${r.rank}, expected ${i + 1}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `board: row ${r.slug} has a bad implied value`;
    if (i > 0 && board[i - 1]!.implied_value_usd < r.implied_value_usd) return 'board: implied value rises with rank';
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `board: row ${r.slug} has ${r.farm_steps.length} farm steps, need 3-12`;
    for (const s of r.farm_steps) {
      const t = s.text.trim();
      if (t.length < 20 || t.length > 600) return `board: row ${r.slug} has a farm step of ${t.length} chars, need 20-600`;
    }
  }
  if (new Set(board.map((r) => r.implied_value_usd)).size === 1) return 'board: every implied value is the same';
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
