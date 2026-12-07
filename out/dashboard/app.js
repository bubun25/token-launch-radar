// Token Launch Radar dashboard: reads window.RADAR (written by main.ts as data.js).
const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const fmt = (x) => x >= 1e9 ? '$' + (x / 1e9).toFixed(2) + 'B' : x >= 1e6 ? '$' + (x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? '$' + (x / 1e3).toFixed(0) + 'K' : '$' + Math.round(x);
const pct = (x) => x === null || x === undefined ? '—' : (x > 0 ? '+' : '') + x.toFixed(1) + '%';
let view = 'pre', sortKey = 'rank', sortDir = 1, multScale = 1;

$('facts').textContent = `Snapshot ${R.as_of} · ${R.rows.length} ranked rows (${R.watchlist_size} watchlist + ${R.early_size} early) · ${R.live_size} live tokens set aside · model ${R.model_version} · global multiple ${R.global_multiple.toFixed(3)}`;

const cats = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
for (const c of cats) { const o = document.createElement('option'); o.value = c; o.textContent = c; $('category').appendChild(o); }

function rows() {
  const q = $('search').value.trim().toLowerCase();
  const cat = $('category').value;
  let list = view === 'pre' ? R.rows : R.live.map((l, i) => ({ ...l, rank: i + 1, implied_value_usd: l.mcap_usd, change_7d: null, multiple: null, early: false }));
  if (q) list = list.filter((r) => (r.name + ' ' + r.slug).toLowerCase().includes(q));
  if (cat) list = list.filter((r) => r.category === cat);
  const k = sortKey;
  list = [...list].sort((a, b) => {
    const av = a[k], bv = b[k];
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    return (typeof av === 'string' ? av.localeCompare(bv) : av - bv) * sortDir;
  });
  return list;
}

function render() {
  const tb = $('rows');
  tb.innerHTML = '';
  for (const r of rows()) {
    const tr = document.createElement('tr');
    const chg = r.change_7d === null || r.change_7d === undefined ? '—' : pct(r.change_7d);
    const chgCls = (r.change_7d ?? 0) > 0 ? 'good' : '';
    const mult = r.multiple === null || r.multiple === undefined ? '—' : (r.multiple * multScale).toFixed(3);
    const imp = r.implied_value_usd === null || r.implied_value_usd === undefined ? '—' : fmt(r.implied_value_usd * (view === 'pre' && r.multiple ? multScale : 1));
    tr.innerHTML = `<td>${r.rank}</td><td><strong>${r.name}</strong> ${r.early ? '<span class="badge">early</span>' : ''}<br><span style="color:var(--muted);font-size:12px">${r.slug}</span></td><td>${r.category ?? '—'}</td><td class="num">${fmt(r.tvl_usd)}</td><td class="num ${chgCls}">${chg}</td><td class="num">${mult}</td><td class="num"><strong>${imp}</strong></td><td>${r.farm_steps ? r.farm_steps.length + ' steps' : '—'}</td>`;
    if (r.farm_steps) tr.addEventListener('click', () => showDetail(r));
    tb.appendChild(tr);
  }
}

function showDetail(r) {
  const d = $('detail');
  const b = r.breakdown;
  d.innerHTML = `<h2>${r.name} <span style="color:var(--muted)">#${r.rank}</span></h2>
  <p class="meta">${r.category ?? ''} · ${r.chains.join(', ')} · TVL ${fmt(r.tvl_usd)} · 7d ${pct(r.change_7d)}</p>
  <p><strong>Implied value ${fmt(r.implied_value_usd)}</strong> = ${fmt(b.base)} base × ${b.growth_mult.toFixed(2)} growth × ${b.maturity.toFixed(2)} maturity × ${b.chains_mult.toFixed(2)} chains, at a ${r.multiple.toFixed(3)}× category multiple.</p>
  <h3>Farm plan</h3><ol>${r.farm_steps.map((s) => `<li>${s.text}<br><span class="meta">Cost: ${s.cost} · Time: ${s.time}</span></li>`).join('')}</ol>
  <button id="close-detail">Close</button>`;
  d.showModal();
  $('close-detail').addEventListener('click', () => d.close());
}

document.querySelectorAll('#board th[data-sort]').forEach((th) => {
  th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
    render();
  });
});
$('search').addEventListener('input', render);
$('category').addEventListener('change', render);
$('tab-pre').addEventListener('click', () => { view = 'pre'; $('tab-pre').classList.add('active'); $('tab-live').classList.remove('active'); render(); });
$('tab-live').addEventListener('click', () => { view = 'live'; $('tab-live').classList.add('active'); $('tab-pre').classList.remove('active'); render(); });
$('sandbox-apply').addEventListener('click', () => {
  multScale = parseFloat($('sandbox-mult').value) || 1;
  $('sandbox-note').textContent = `Multiples scaled ×${multScale}. The board re-ranks on the scaled values.`;
  render();
});
render();
