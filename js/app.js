let currentValueField = 'VL_CIF';
let aggregatedItems = [];
let selectedItem = null;

const TAB_TITLES = {
  'inicio': 'Início',
  'visao-geral': 'Visão Geral',
  'mercado': 'Análise de Mercado',
  'pais': 'Análise de Mercado',
  'concorrentes': 'Concorrentes (Partners)',
  'sql': 'Motor DuckDB / Dados'
};

// ---------- classificação estratégica ----------
function classify(p20, p25) {
  if (p20 < PARAMS.PART_ZERO && p25 < PARAMS.PART_ZERO) return 'Abertura';
  const varPP = (p25 - p20) * 100;
  const relVar = p20 > 0 ? (p25 / p20) - 1 : 0;
  if (varPP <= -PARAMS.MAT_PP && relVar <= PARAMS.LIM_REL) return 'Recuperação';
  if (p25 >= PARAMS.PART_ALTA) return 'Manutenção';
  return 'Consolidação';
}

// ---------- agregação por (CD_REPORTER, CD_CMD) ----------
function computeMetrics() {
  const map = new Map();
  for (const row of rawData) {
    const key = `${row.CD_REPORTER}|${row.CD_CMD}`;
    let item = map.get(key);
    if (!item) {
      item = { CD_REPORTER: row.CD_REPORTER, CD_CMD: row.CD_CMD, mundo2020: 0, mundo2025: 0, br2020: 0, br2025: 0 };
      map.set(key, item);
    }
    const val = row[currentValueField] || 0;
    if (row.NR_YEAR === 2020) {
      item.mundo2020 += val;
      if (row.CD_PARTNER === PARAMS.BRASIL_CODE) item.br2020 += val;
    } else if (row.NR_YEAR === 2025) {
      item.mundo2025 += val;
      if (row.CD_PARTNER === PARAMS.BRASIL_CODE) item.br2025 += val;
    }
  }

  aggregatedItems = Array.from(map.values()).map(d => {
    const part2020 = d.mundo2020 > 0 ? d.br2020 / d.mundo2020 : 0;
    const part2025 = d.mundo2025 > 0 ? d.br2025 / d.mundo2025 : 0;
    return {
      ...d,
      isGroup: isGroupReporter(d.CD_REPORTER),
      crescMundo: growth(d.mundo2020, d.mundo2025),
      crescBr: growth(d.br2020, d.br2025),
      part2020, part2025,
      varPP: (part2025 - part2020) * 100,
      strategy: classify(part2020, part2025)
    };
  });
}

// ---------- legendas (geradas da paleta única) ----------
function renderStrategyLegend(id, withNoData = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = STRATEGY_ORDER.map(cat =>
    `<span title="${escapeHtml(strategyDesc(cat))}"><i class="dot" style="background:${STRATEGY_COLORS[cat]}"></i>${cat}</span>`
  ).join('') + (withNoData ? `<span><i class="dot" style="background:${NO_DATA_AREA}; border:1px solid #CBD5E1"></i>Sem dados</span>` : '');
}

// ---------- barra superior ----------
function updateTopbar(tabId, extra) {
  const el = document.getElementById('topbar-title');
  if (!el) return;
  const crumb = tabId === 'pais'
    ? `<span class="text-slate-400">Análise de Mercado</span><span class="text-slate-300 mx-1.5">/</span><span class="font-bold text-slate-900">${escapeHtml(extra || 'País')}</span>`
    : `<span class="font-bold text-slate-900">${TAB_TITLES[tabId] || ''}</span>`;
  el.innerHTML = crumb;
  document.getElementById('topbar-controls')?.classList.toggle('invisible', tabId === 'inicio' || tabId === 'sql');
}

// ---------- Visão Geral ----------
function renderVisaoGeral() {
  // Blocos (ex.: União Europeia) se sobrepõem aos países-membros: fora dos totais
  const items = aggregatedItems.filter(d => !d.isGroup);
  const sh6Set = new Set(items.map(d => d.CD_CMD));
  const repSet = new Set(items.map(d => d.CD_REPORTER));
  const totMundo = items.reduce((s, d) => s + d.mundo2025, 0);
  const totBr = items.reduce((s, d) => s + d.br2025, 0);

  document.getElementById('kpi-sh6-count').textContent = sh6Set.size.toLocaleString('pt-BR');
  document.getElementById('kpi-reporter-count').textContent = repSet.size.toLocaleString('pt-BR');
  document.getElementById('kpi-world-total').textContent = fmtUSD(totMundo);

  const brPct = totMundo > 0 ? (totBr / totMundo) * 100 : 0;
  const brBar = brPct > 0 ? Math.max(brPct, 0.8) : 0; // sempre visível, mesmo quando pequeno
  document.getElementById('bar-world').style.width = `${100 - brBar}%`;
  document.getElementById('bar-brazil').style.width = `${brBar}%`;
  document.getElementById('comp-rest-val').textContent = fmtUSD(totMundo - totBr);
  document.getElementById('comp-br-val').textContent = `${fmtUSD(totBr)} (${brPct.toFixed(1).replace('.', ',')}%)`;

  document.getElementById('strategy-cards').innerHTML = STRATEGY_ORDER.map(cat => {
    const sub = items.filter(d => d.strategy === cat);
    const val = sub.reduce((s, d) => s + d.mundo2025, 0);
    const share = totMundo > 0 ? val / totMundo : 0;
    const st = STRATEGY_STYLES[cat];
    return `
      <div class="card card-pad flex flex-col justify-between ${st.border}">
        <div>
          <div class="flex items-center gap-2 font-bold ${st.text} mb-1">
            <span class="w-2.5 h-2.5 rounded-full ${st.dot}"></span> ${cat}
          </div>
          <p class="text-xs text-slate-500 mb-5 leading-relaxed">${escapeHtml(strategyDesc(cat))}</p>
        </div>
        <div>
          <div class="flex items-end justify-between">
            <div>
              <div class="text-2xl font-extrabold text-slate-900">${sub.length.toLocaleString('pt-BR')}</div>
              <div class="text-[11px] text-slate-400">pares (Reporter × SH6)</div>
            </div>
            <div class="text-right">
              <div class="text-lg font-extrabold text-slate-900">${fmtUSD(val)}</div>
              <span class="inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${st.badge}">${fmtPct(share)} do recorte</span>
            </div>
          </div>
          <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-3">
            <div class="h-full ${st.bar}" style="width:${Math.min(100, share * 100)}%"></div>
          </div>
        </div>
      </div>`;
  }).join('');
}

// ---------- painel de detalhe do país selecionado ----------
function renderDetailPanel(d) {
  if (!d) return;
  const isAll = d.CD_CMD === 'Todos SH6';
  const name = getReporterName(d.CD_REPORTER);
  const st = STRATEGY_STYLES[d.strategy];

  document.getElementById('detail-panel').innerHTML = `
    <div>
      <div class="eyebrow">${isAll ? 'Todos os SH6' : 'SH6 ' + d.CD_CMD} · CD_REPORTER ${d.CD_REPORTER}</div>
      <h3 class="text-xl font-extrabold text-slate-900 mt-0.5 leading-tight">${escapeHtml(name)}${d.isGroup ? ' <span class="tag">bloco</span>' : ''}</h3>
      <span class="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.badge}">
        <span class="w-2 h-2 rounded-full ${st.dot}"></span>${d.strategy}
      </span>

      <div class="eyebrow mt-6 mb-2">Market share do Brasil · 2020–2025</div>
      <div class="grid grid-cols-2 gap-3">
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Participação 2025</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${fmtPct(d.part2025)}</div>
        </div>
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Variação</div>
          <div class="text-xl font-extrabold mt-1 ${trendClass(d.varPP)}">${fmtPP(d.varPP)}</div>
        </div>
      </div>

      <div class="eyebrow mt-5 mb-2">Crescimento nominal · 2020 → 2025</div>
      <div class="grid grid-cols-2 gap-3">
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Demanda mundial</div>
          <div class="text-lg font-extrabold mt-1 ${trendClass(d.crescMundo)}">${fmtPct(d.crescMundo, true)}</div>
        </div>
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Fornec. ${escapeHtml(getPartnerName(PARAMS.BRASIL_CODE))} (${PARAMS.BRASIL_CODE})</div>
          <div class="text-lg font-extrabold mt-1 ${trendClass(d.crescBr)}">${fmtPct(d.crescBr, true)}</div>
        </div>
      </div>

      <div class="eyebrow mt-5 mb-2">Tamanho do mercado · 2025</div>
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
        <span class="text-xs text-slate-600 font-medium">${currentValueField} total</span>
        <span class="text-base font-extrabold text-slate-900">${fmtUSD(d.mundo2025)}</span>
      </div>

      <div class="grid gap-2 mt-5">
        <button onclick="openSelectedCountry()" class="btn btn-primary btn-block">
          Abrir detalhamento de ${escapeHtml(name)} <i data-lucide="arrow-up-right" class="w-4 h-4"></i>
        </button>
        <button onclick="goToConcorrentesFromSelected()" class="btn btn-outline btn-block">
          Ver concorrentes deste recorte <i data-lucide="arrow-right" class="w-4 h-4"></i>
        </button>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons();
  highlightRankingRow();
}

function onSelectCountryItem(item) {
  selectedItem = item;
  renderDetailPanel(item);
}

// ---------- Concorrentes ----------
function populatePartnerFilters() {
  const repSelect = document.getElementById('filter-reporter');
  const cmdSelect = document.getElementById('filter-cmd');
  const reps = [...new Set(rawData.map(d => d.CD_REPORTER))].sort((a, b) =>
    getReporterName(a).localeCompare(getReporterName(b), 'pt-BR')
  );
  const cmds = [...new Set(rawData.map(d => d.CD_CMD))].sort();

  repSelect.innerHTML = '<option value="ALL">Todos os importadores (CD_REPORTER)</option>' +
    reps.map(r => `<option value="${r}">${escapeHtml(getReporterName(r))} (${r})</option>`).join('');
  cmdSelect.innerHTML = '<option value="ALL">Todos os SH6 (CD_CMD)</option>' +
    cmds.map(c => `<option value="${c}">SH6 ${c}</option>`).join('');
}

function renderPartnersTable() {
  const repFilter = document.getElementById('filter-reporter').value;
  const cmdFilter = document.getElementById('filter-cmd').value;

  const map = new Map();
  let total2025 = 0;
  for (const row of rawData) {
    if (repFilter !== 'ALL' && row.CD_REPORTER !== repFilter) continue;
    if (cmdFilter !== 'ALL' && row.CD_CMD !== cmdFilter) continue;
    let entry = map.get(row.CD_PARTNER);
    if (!entry) { entry = { partner: row.CD_PARTNER, v2020: 0, v2025: 0 }; map.set(row.CD_PARTNER, entry); }
    const val = row[currentValueField] || 0;
    if (row.NR_YEAR === 2020) entry.v2020 += val;
    if (row.NR_YEAR === 2025) { entry.v2025 += val; total2025 += val; }
  }

  const rows = Array.from(map.values()).sort((a, b) => b.v2025 - a.v2025);
  const brIdx = rows.findIndex(r => r.partner === PARAMS.BRASIL_CODE && r.v2025 > 0);
  document.getElementById('partners-summary').innerHTML = rows.length
    ? `<span class="chip">${rows.length} fornecedores</span>
       <span class="chip">${fmtUSD(total2025)} em 2025</span>
       <span class="chip ${brIdx >= 0 ? 'chip-blue' : ''}">Brasil: ${brIdx >= 0 ? (brIdx + 1) + 'º lugar' : 'sem fornecimento em 2025'}</span>`
    : '';

  document.getElementById('partners-tbody').innerHTML = rows.length
    ? rows.map((r, i) => {
        const share = total2025 > 0 ? r.v2025 / total2025 : 0;
        const cresc = growth(r.v2020, r.v2025);
        const isBR = r.partner === PARAMS.BRASIL_CODE;
        return `
          <tr class="${isBR ? 'row-br' : ''}">
            <td class="num text-slate-400">${i + 1}</td>
            <td>${escapeHtml(getPartnerName(r.partner))} <span class="text-slate-400 font-normal">(${r.partner})</span>
              ${isBR ? '<span class="tag tag-br ml-1">Brasil</span>' : ''}
              ${isGroupPartner(r.partner) ? '<span class="tag ml-1">agregado</span>' : ''}</td>
            <td class="num">${fmtUSD(r.v2020)}</td>
            <td class="num">${fmtUSD(r.v2025)}</td>
            <td class="num">${fmtPct(share)}</td>
            <td class="num ${trendClass(cresc)}">${fmtPct(cresc, true)}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="6" class="text-center text-slate-400 py-10">Sem registros para este recorte.</td></tr>`;
}

function goToConcorrentesFromSelected() {
  if (selectedItem) {
    const repSel = document.getElementById('filter-reporter');
    const cmdSel = document.getElementById('filter-cmd');
    repSel.value = selectedItem.CD_REPORTER;
    const cmd = selectedSH6 || (selectedItem.CD_CMD !== 'Todos SH6' ? selectedItem.CD_CMD : 'ALL');
    cmdSel.value = cmd;
    if (cmdSel.value !== cmd) cmdSel.value = 'ALL';
  }
  switchTab('concorrentes');
}

// ---------- navegação ----------
async function renderMercado() {
  await Promise.all([
    renderWorldPieMap(aggregatedItems),
    renderQuadrantChart(aggregatedItems, onSelectCountryItem)
  ]);
  resizeWorldMap();
  resizeChart();
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabId}`).classList.remove('hidden');

  // a página do país é "filha" da Análise de Mercado
  const navTab = tabId === 'pais' ? 'mercado' : tabId;
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === navTab);
  });
  updateTopbar(tabId);

  if (tabId === 'mercado') renderMercado();
  if (tabId === 'concorrentes') renderPartnersTable();
  if (tabId === 'pais') renderCountryPage();
  document.getElementById('main').scrollTo({ top: 0 });
}

function setValueField(field) {
  currentValueField = field;
  document.getElementById('btn-cif').classList.toggle('active', field === 'VL_CIF');
  document.getElementById('btn-fob').classList.toggle('active', field === 'VL_FOB');

  computeMetrics();
  renderVisaoGeral();
  if (!document.getElementById('tab-mercado').classList.contains('hidden')) renderMercado();
  if (!document.getElementById('tab-pais').classList.contains('hidden')) renderCountryPage();
  renderPartnersTable();
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const collapsed = sb.classList.toggle('collapsed');
  document.getElementById('sb-toggle').title = collapsed ? 'Expandir menu' : 'Recolher menu';
  // espera a animação de largura terminar para redimensionar os gráficos
  setTimeout(() => { resizeChart(); resizeWorldMap(); resizePaisChart(); }, 260);
}

// ---------- exportação ----------
function exportCSV() {
  const f = currentValueField;
  const rows = aggregatedItems.map(d => [
    asText(d.CD_REPORTER), getReporterName(d.CD_REPORTER), d.isGroup ? 'SIM' : '', asText(d.CD_CMD),
    Math.round(d.mundo2020), Math.round(d.mundo2025), Math.round(d.br2020), Math.round(d.br2025),
    Number(d.part2020.toFixed(6)), Number(d.part2025.toFixed(6)), Number(d.varPP.toFixed(4)),
    d.crescMundo == null ? '' : Number(d.crescMundo.toFixed(6)), d.strategy
  ]);
  downloadCSV(
    `diversificacao_cni_${f}.csv`,
    ['CD_REPORTER', 'REPORTER_NOME', 'BLOCO', 'CD_CMD', `MUNDO_2020_${f}`, `MUNDO_2025_${f}`,
     `BRASIL_2020_${f}`, `BRASIL_2025_${f}`, 'PART_BR_2020', 'PART_BR_2025', 'VAR_PP', 'CRESC_MUNDO', 'ESTRATEGIA'],
    rows
  );
}

// ---------- status da base (aba DuckDB) ----------
function renderDataStatus() {
  const el = document.getElementById('sql-status');
  if (!el) return;
  const reps = new Set(), parts = new Set(), cmds = new Set();
  for (const r of rawData) { reps.add(r.CD_REPORTER); parts.add(r.CD_PARTNER); cmds.add(r.CD_CMD); }
  const groupParts = [...parts].filter(isGroupPartner).map(c => `${getPartnerName(c)} (${c})`);
  const groupReps = [...reps].filter(isGroupReporter).map(c => `${getReporterName(c)} (${c})`);
  const stat = (label, value) => `<div class="border border-slate-200 rounded-xl p-3"><div class="text-[11px] text-slate-500">${label}</div><div class="text-lg font-extrabold text-slate-900 mt-0.5">${value}</div></div>`;
  el.innerHTML = `
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      ${stat('Registros', rawData.length.toLocaleString('pt-BR'))}
      ${stat('Importadores', reps.size)}
      ${stat('Fornecedores', parts.size)}
      ${stat('Códigos SH6', cmds.size.toLocaleString('pt-BR'))}
    </div>
    <ul class="mt-4 space-y-1.5 text-xs text-slate-600">
      <li>Dicionário de países: ${dimPaisesStatus.ok ? '<strong class="pos">carregado</strong>' : `<strong class="neg">indisponível</strong> (${escapeHtml(dimPaisesStatus.error || '')})`}</li>
      <li>Blocos entre os importadores (fora dos totais): ${groupReps.length ? escapeHtml(groupReps.join(', ')) : 'nenhum'}</li>
      <li>Agregados entre os fornecedores: ${groupParts.length ? escapeHtml(groupParts.join(', ')) + ' <span class="text-amber-700">· confira se não duplicam os países</span>' : 'nenhum'}</li>
    </ul>`;
}

function copySql() {
  navigator.clipboard?.writeText(SQL_REFERENCE).then(() => {
    const b = document.getElementById('btn-copy-sql');
    const old = b.innerHTML;
    b.textContent = 'Copiado!';
    setTimeout(() => { b.innerHTML = old; if (window.lucide) lucide.createIcons(); }, 1400);
  });
}

// ---------- carregamento ----------
function setLoading(msg) {
  const el = document.getElementById('app-loading-msg');
  if (el) el.textContent = msg;
}

function hideLoading() {
  document.getElementById('app-loading')?.classList.add('hidden');
}

function showFatalError(err) {
  console.error('Erro ao carregar a base:', err);
  document.getElementById('app-loading-spinner')?.classList.add('hidden');
  setLoading('Não foi possível carregar a base de dados');
  const box = document.getElementById('app-error');
  box.classList.remove('hidden');
  box.innerHTML = `
    <p class="font-semibold text-slate-800 mb-1">${escapeHtml(err && err.message ? err.message : String(err))}</p>
    <ol class="list-decimal pl-5 space-y-1 text-left">
      <li>Confirme que <code>data/fato_comercio_sh6.parquet</code> existe no repositório (rode o script Python ou o workflow).</li>
      <li>Ao testar localmente, use um servidor (Live Server ou <code>py -m http.server</code>), nunca duplo clique.</li>
    </ol>
    <button onclick="location.reload()" class="btn btn-primary mt-4">Tentar novamente</button>`;
}

async function initApp() {
  lucide.createIcons();
  renderStrategyLegend('map-legend');
  renderStrategyLegend('country-legend', true);
  document.getElementById('sql-preview').textContent = SQL_REFERENCE;
  updateTopbar('inicio');
  if (window.matchMedia('(max-width: 1023px)').matches) document.getElementById('sidebar').classList.add('collapsed');

  try {
    setLoading('Carregando a base…');
    await loadParquetData(setLoading);

    if (!dimPaisesStatus.ok) {
      const w = document.getElementById('data-warning');
      w.classList.remove('hidden');
      w.innerHTML = `<strong>Nomes de países indisponíveis.</strong> Não foi possível ler <code>data/dim_paises.json</code> (${escapeHtml(dimPaisesStatus.error || '')}); os países aparecem pelo código e blocos como a União Europeia entram nos totais.`;
    }

    computeMetrics();
    populatePartnerFilters();
    renderVisaoGeral();
    renderPartnersTable();
    renderDataStatus();
    hideLoading();
  } catch (err) {
    showFatalError(err);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();

window.addEventListener('resize', () => {
  resizeChart();
  resizeWorldMap();
  resizePaisChart();
});