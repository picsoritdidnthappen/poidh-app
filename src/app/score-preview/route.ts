import prisma from 'prisma/prisma';
import { scoreETH, scoreDegen } from '@/trpc/routers/accounts';
import { getVotingWeight } from '@/trpc/claimVoteWeight';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Public leaderboard visibility never determines score eligibility.
type Funding = {
  id: number;
  chainId: number;
  amount: string;
  issuer: string;
  participations: { userAddress: string; amount: string }[];
};

// Inclusive public bounty IDs, matching src/poidhAnalytics.ts.
// The first V3 bounty itself belongs in the preview.
const firstArbitrumV3 = 180;
const firstBaseV3 = 986;
const chains = { 1: 'mainnet', 42161: 'arbitrum', 8453: 'base' } as const;
type Chain = keyof typeof chains;
type Credit = { chainId: Chain; id: number; wei: bigint; backers: number };
type Creator = { wei: bigint; credits: Credit[] };
const wallet = /^0x[0-9a-f]{40}$/;
const zero = '0x' + '0'.repeat(40);
const weiPattern = /^[0-9]{1,78}$/;

// Sum retained balances, never gross funding events. Repeated deposits and
// withdrawals belong to the same final wallet/bounty/chain participation.
function aggregateFunding(rows: Funding[]) {
  const creators = new Map<string, Creator>();
  const skipped: { chainId: Chain; id: number; reason: string }[] = [];
  for (const row of rows) {
    const { id, chainId } = row;
    if (chainId !== 1 && chainId !== 42161 && chainId !== 8453) continue;
    if (chainId === 42161 && id < firstArbitrumV3) continue;
    if (chainId === 8453 && id < firstBaseV3) continue;
    const issuer = row.issuer.toLowerCase();
    const balances = new Map<string, bigint>();
    let invalid = !wallet.test(issuer) || issuer === zero || !weiPattern.test(row.amount);
    for (const p of row.participations) {
      const address = p.userAddress.toLowerCase();
      if (!wallet.test(address) || address === zero || balances.has(address) ||
          !weiPattern.test(p.amount)) {
        invalid = true;
        break;
      }
      balances.set(address, BigInt(p.amount));
    }
    if (invalid) {
      skipped.push({ chainId, id, reason: 'Invalid or duplicate balance' });
      continue;
    }
    if (!balances.has(issuer)) {
      skipped.push({ chainId, id, reason: 'Missing creator balance' });
      continue;
    }
    const own = balances.get(issuer) ?? 0n;
    balances.delete(issuer);
    const outside = [...balances.values()].filter((value) => value > 0n);
    const wei = outside.reduce((sum, value) => sum + value, 0n);
    if (own + wei !== BigInt(row.amount)) {
      skipped.push({ chainId, id, reason: 'Balances differ from reward' });
      continue;
    }
    if (wei === 0n) continue;
    const creator = creators.get(issuer) ?? { wei: 0n, credits: [] as Credit[] };
    creator.wei += wei;
    creator.credits.push({ chainId, id, wei, backers: outside.length });
    creators.set(issuer, creator);
  }
  return { creators, skipped, reviewed: rows.length };
}

// Percentage of 1,000 points per ETH. Round once with the original score.
function boostPoints(wei: bigint, percent = 25) {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError('Expected a whole percentage from 0 to 100');
  }
  const scaled = wei * BigInt(percent * 10);
  return Number(scaled / 10n ** 18n) + Number(scaled % 10n ** 18n) / 1e18;
}

async function readCreatorFunding() {
  const rows = await prisma.bounties.findMany({
    where: {
      isMultiplayer: true,
      inProgress: false,
      isCanceled: false,
      claims: { some: { isAccepted: true } },
      OR: [
        { chainId: 1 },
        { chainId: 42161, id: { gte: firstArbitrumV3 } },
        { chainId: 8453, id: { gte: firstBaseV3 } },
      ],
    },
    select: {
      id: true, chainId: true, issuer: true, amount: true,
      participations: { select: { userAddress: true, amount: true } },
    },
  });
  return aggregateFunding(rows);
}

async function readSnapshot() {
  const [funding, rows, extras] = await Promise.all([
    readCreatorFunding(),
    prisma.leaderboard.findMany({
      where: { chainId: { in: [8453, 666666666, 42161, 1] } },
      select: { address: true, chainId: true, paid: true, earned: true, nfts: true },
    }),
    prisma.usersExtra.findMany({
      where: { extraPoints: { not: 0 } },
      select: { address: true, extraPoints: true },
    }),
  ]);
  const points = new Map<string, Map<number, number>>();
  for (const row of rows) {
    const address = row.address.toLowerCase();
    if (!wallet.test(address)) continue;
    const values = points.get(address) ?? new Map<number, number>();
    const score = row.chainId === 666666666 ? scoreDegen : scoreETH;
    values.set(row.chainId, score({ earned: row.earned, paid: row.paid, NFTheld: row.nfts }));
    points.set(address, values);
  }
  const manual = new Map<string, number>();
  for (const row of extras) {
    const address = row.address.toLowerCase();
    if (!wallet.test(address)) continue;
    manual.set(address, Number(row.extraPoints));
    if (!points.has(address)) points.set(address, new Map());
  }
  const accounts = new Map<string, number>();
  for (const [address, values] of points) {
    accounts.set(address, (values.get(8453) ?? 0) + (values.get(666666666) ?? 0)
      + (values.get(42161) ?? 0) + (values.get(1) ?? 0) + (manual.get(address) ?? 0));
  }
  for (const address of funding.creators.keys()) {
    if (!accounts.has(address)) {
      accounts.set(address, manual.get(address) ?? 0);
    }
  }
  return { ...funding, accounts, time: new Date().toISOString() };
}

type Snapshot = Awaited<ReturnType<typeof readSnapshot>>;
let cached: Snapshot | undefined;
let pending: Promise<Snapshot> | undefined;
async function getSnapshot() {
  if (cached && Date.now() - Date.parse(cached.time) < 300_000) return cached;
  if (!pending) pending = readSnapshot().then((result) => {
    cached = result;
    return result;
  }).finally(() => { pending = undefined; });
  return pending;
}

function simulate(data: Snapshot, rate: number) {
  const people = Array.from(data.accounts, ([address, original]) => {
    const wei = data.creators.get(address)?.wei ?? 0n;
    const bonus = boostPoints(wei, rate);
    const before = Math.round(original);
    const after = Math.round(original + bonus);
    return { address, wei, before, after, bonus, gain: after - before, was: 0, now: 0 };
  });
  // Keep the same tie order in each scenario. Tied wallets share a rank.
  people.sort((a, b) => a.address.localeCompare(b.address));
  const old = [...people].sort((a, b) => b.before - a.before);
  const next = [...people].sort((a, b) => b.after - a.after);
  old.forEach((p, i) => { p.was = i && old[i - 1].before === p.before ? old[i - 1].was : i + 1; });
  next.forEach((p, i) => { p.now = i && next[i - 1].after === p.after ? next[i - 1].now : i + 1; });
  const start = people.reduce((sum, p) => sum + p.before, 0);
  const gain = people.reduce((sum, p) => sum + p.gain, 0);
  const beneficiaries = people.filter((p) => p.wei > 0n)
    .sort((a, b) => b.gain - a.gain || b.bonus - a.bonus);
  const top = next.slice(0, 100);
  const previous = new Set(old.slice(0, 100).map((p) => p.address));
  return {
    rate, start, gain, beneficiaries, top, people,
    entrants: top.filter((p) => !previous.has(p.address)).length,
    boosted: people.filter((p) => p.gain > 0).length,
    voting: people.filter((p) => getVotingWeight(p.before) !== getVotingWeight(p.after)).length,
    dilution: start > 0 ? (100 * gain / (start + gain)).toFixed(3) + '%' : '—',
  };
}

type Person = ReturnType<typeof simulate>['people'][number];
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 5 });
function eth(wei: bigint) {
  const digits = wei.toString().padStart(19, '0');
  return (digits.slice(0, -18) + '.' + digits.slice(-18)).replace(/\.?0+$/, '');
}
function bountyLink(chainId: Chain, id: number) {
  return `<a href="/${chains[chainId]}/bounty/${id}">${chains[chainId]} #${id}</a>`;
}

function report(data: Snapshot, rate: number, address: string) {
  const scenarios = [...new Set([0, 10, 25, 50, 100, rate])].sort((a, b) => a - b)
    .map((r) => simulate(data, r));
  const s = scenarios.find((item) => item.rate === rate)!;
  // Embed this exact simulation so cache expiry or a different server cannot
  // change the recipient list between viewing the report and downloading it.
  const recipients = s.beneficiaries.filter((p) => p.gain > 0);
  const csv = ['wallet_address,points_added', ...recipients.map((p) =>
    [p.address, p.gain].join(','))].join('\r\n') + '\r\n';
  const csvName = `poidh-creator-boost-${rate}pct-${data.time.replace(/[:.]/g, '-')}.csv`;
  const fullCsv = ['wallet_address,score_before,points_added,score_after', ...s.people.map((p) =>
    [p.address, p.before, p.gain, p.after].join(','))].join('\r\n') + '\r\n';
  const selected = s.people.find((p) => p.address === address);
  const url = (r: number, a = address) => `?rate=${r}&amp;address=${a}`;
  const table = (people: Person[]) => `<div class="scroll"><table><thead><tr><th>Creator</th><th>Outside ETH</th><th>Before</th><th>Boost</th><th>After</th><th>Rank</th></tr></thead>
    <tbody>${people.map((p) => `<tr><td><a href="${url(rate, p.address)}#wallet" title="${p.address}">${p.address.slice(0, 8)}…${p.address.slice(-6)}</a></td>
    <td>${eth(p.wei)}</td><td>${fmt(p.before)}</td><td>+${fmt(p.gain)}</td><td>${fmt(p.after)}</td><td>${p.was} → ${p.now}</td></tr>`).join('')}</tbody></table></div>`;
  const badgeCounts = [10n ** 16n, 10n ** 17n, 10n ** 18n].map((min) =>
    s.beneficiaries.filter((p) => p.wei >= min).length);
  const credits = data.creators.get(address)?.credits ?? [];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>poidh · Creator boost preview</title>
  <style>
  *{box-sizing:border-box}body{background:#102941;color:#f5fbff;font:15px/1.6 ui-monospace,monospace;margin:auto;max-width:1050px;padding:28px 16px 80px}
  h1,h2{line-height:1.2;letter-spacing:-.04em}h2{margin-top:34px}p,small{color:#c4dcee}
  a{color:#a2e5ff;text-underline-offset:3px}strong{color:#95efc3}.scroll{overflow:auto;border-radius:12px;border:1px solid #45627c}
  table{border-collapse:collapse;width:100%;background:#16344f;font-size:14px}td,th{padding:10px 14px;text-align:right;white-space:nowrap}
  th{background:#1f4566}td{border-top:1px solid #34536d}td:first-child,th:first-child{text-align:left}.active{background:#225f80}
  form{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:22px 0}input,button{font:inherit;padding:9px;border:1px solid #6791ac;border-radius:9px;background:#16344f;color:white}
  input[type=text]{min-width:0;flex:1 1 280px}button{background:#e55755;cursor:pointer}summary{cursor:pointer}details{margin-top:25px}
  </style></head><body><strong>poidh / read-only staging preview</strong>
  <h1>Creator boost · ${rate}%</h1>
  <p>${rate * 10} points per ETH from other wallets on completed V3 multiplayer bounties. Your own funding is excluded. The existing score and boost are combined before rounding.</p>
  <form method="get"><label>Boost <input type="number" name="rate" value="${rate}" min="0" max="100" step="1" required> %</label>
  <input name="address" aria-label="Wallet address" type="text" placeholder="Optional wallet address" value="${address}" maxlength="42" pattern="0[xX][a-fA-F0-9]{40}"><button>Compare</button></form>
  <div class="scroll"><table><thead><tr><th>Rate</th><th>Points added</th><th>Scores up</th><th>New top 100</th><th>Vote weights up</th><th>Dilution</th></tr></thead><tbody>
  ${scenarios.map((v) => `<tr class="${rate === v.rate ? 'active' : ''}"><td><a href="${url(v.rate)}">${v.rate}%</a></td><td>+${fmt(v.gain)}</td><td>${v.boosted}</td><td>${v.entrants}</td><td>${v.voting}</td><td>${v.dilution}</td></tr>`).join('')}
  </tbody></table></div>
  <p>${fmt(s.start)} → ${fmt(s.start + s.gain)} total points. Dilution measures how much an unchanged wallet’s share of total points shrinks. Vote weights are projected for future votes only.</p>
  <p><a href="data:text/csv;charset=utf-8,${encodeURIComponent(csv)}" download="${csvName}">Download ${rate}% recipients · CSV</a>
  <br>${s.boosted} wallets · +${fmt(s.gain)} points. Includes only wallets whose rounded score increases.</p>
  ${data.skipped.length ? '<p>Some bounties were excluded. Check <a href="#review">Funding review</a> before using this list.</p>' : ''}
  <p><a href="data:text/csv;charset=utf-8,${encodeURIComponent(fullCsv)}" download="all-wallets-${csvName}">Download all ${s.people.length} wallets · CSV</a>
  <br>Includes unchanged scores. Totals and ranks include wallets hidden on the public leaderboard.</p>
  <section id="wallet">${selected ? `<h2>Wallet breakdown</h2><a style="overflow-wrap:anywhere" href="/account/${address}">${address}</a>${table([selected])}
    <p>Unrounded bonus +${fmt(selected.bonus)} · voting weight ${getVotingWeight(selected.before)} → ${getVotingWeight(selected.after)}</p>
    ${credits.map((c) => `<div>${bountyLink(c.chainId,c.id)} · ${eth(c.wei)} ETH · ${c.backers} outside wallets</div>`).join('')}` : address ? '<p>Wallet not found in this snapshot.</p>' : ''}</section>
  <p><a href="?rate=${rate}&amp;export=json" download>Download ${rate}% breakdown · JSON</a></p>
  <h2>Badge eligibility</h2><p>Organizer ≥ 0.01 ETH · ${badgeCounts[0]} &nbsp; Mobilizer ≥ 0.1 ETH · ${badgeCounts[1]} &nbsp; Rainmaker ≥ 1 ETH · ${badgeCounts[2]}</p>
  <p>Counts include everyone who reached each threshold, including higher tiers.</p>
  <h2>25 biggest boosts</h2>${table(s.beneficiaries.slice(0,25))}
  <details><summary>Projected top 100</summary>${table(s.top)}</details>
  <details id="review" ${data.skipped.length ? 'open' : ''}><summary>Funding review · ${data.skipped.length} of ${data.reviewed} bounties excluded</summary>
  ${data.skipped.map((x) => `<p>${bountyLink(x.chainId,x.id)} · ${x.reason}</p>`).join('')}
  </details>
  <p>Based on indexed final balances. Only includes Ethereum, Arbitrum #${firstArbitrumV3} onward and Base #${firstBaseV3} onward. Ties share a rank and use wallet order for the top 100 cutoff. Separate wallets can share an owner.</p>
  <small>Snapshot ${data.time} · cached for five minutes per server instance</small></body></html>`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  // Never enable on the public production site.
  const local = process.env.NODE_ENV === 'development' &&
    ['localhost', '127.0.0.1'].includes(url.hostname);
  const host = (request.headers.get('host') ?? url.host).toLowerCase().split(':')[0];
  if (!local && (host !== 'staging.poidh.xyz' || url.hostname === 'poidh.xyz')) {
    return new Response(null, { status: 404 });
  }
  const rate = Number(url.searchParams.get('rate') ?? '25');
  const address = (url.searchParams.get('address') ?? '').trim().toLowerCase();
  if (!Number.isInteger(rate) || rate < 0 || rate > 100 || (address && !wallet.test(address))) {
    return new Response('Enter a whole percentage from 0 to 100 and an optional wallet address.', { status: 400 });
  }
  try {
    const data = await getSnapshot();
    if (url.searchParams.get('export') === 'json') {
      const result = simulate(data, rate);
      const payload = {
        previewOnly: true,
        snapshot: data.time,
        percent: rate,
        pointsPerEth: rate * 10,
        totalBefore: result.start,
        totalAfter: result.start + result.gain,
        pointsAdded: result.gain,
        dilution: result.dilution,
        top100Entrants: result.entrants,
        projectedVotingWeightChanges: result.voting,
        bountiesReviewed: data.reviewed,
        excludedBounties: data.skipped,
        top100: result.top,
        creators: result.beneficiaries.map((p) => ({
          ...p,
          outsideEth: eth(p.wei),
          votingWeightBefore: getVotingWeight(p.before),
          votingWeightAfter: getVotingWeight(p.after),
          bounties: data.creators.get(p.address)?.credits,
        })),
      };
      return new Response(JSON.stringify(payload, (_, value) =>
        typeof value === 'bigint' ? value.toString() : value, 2), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="poidh-creator-boost-${rate}.json"`,
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }
    return new Response(report(data, rate, address), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    });
  } catch (error) {
    console.error('Creator boost preview unavailable', error);
    return new Response('Could not read the indexed snapshot. Check the staging logs.', { status: 503 });
  }
}
