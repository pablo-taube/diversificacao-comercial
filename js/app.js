let currentValueField = 'VL_CIF';
let aggregatedItems = [];
let selectedItem = null;

// Utilitários de formatação
const fmtUSD = (v) => {
  if (v >= 1e9) return `US$ ${(v / 1e9).toFixed(2).replace('.', ',')} Bi`;
  if (v >= 1e6) return `US$ ${(v / 1e6).toFixed(1).replace('.', ',')} Mi`;
  return `US$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
};

const fmtPct = (v, sign = false) => {
  const s = sign && v > 0 ? '+' : '';
  return `${s}${(v * 100).toFixed(1).replace('.', ',')}%`;
};

// Classificação estratégica
function classify(p20, p25) {
  if (p20 < PARAMS.PART_ZERO && p25 < PARAMS.PART_ZERO) return 'Abertura';
  const varPP = (p25 - p20) * 100;
  const relVar = p20 > 0 ? (p25 / p20) - 1 : 0;
  if (varPP <= -PARAMS.MAT_PP && relVar <= PARAMS.LIM_REL) return 'Recuperação';
  if (p25 >= PARAMS.PART_ALTA) return 'Manutenção';
  return 'Consolidação';
}

// Agregação por (CD_REPORTER, CD_CMD)
function computeMetrics() {
  const map = new Map();
  for (const row of rawData) {
    const cmdText = String(row.CD_CMD).padStart(6, '0');
    const key = `${row.CD_REPORTER}|${cmdText}`;
    if (!map.has(key)) {
      map.set(key, {
        CD_REPORTER: row.CD_REPORTER,
        CD_CMD: cmdText,
        mundo2020: 0, mundo2025: 0,
        br2020: 0, br2025: 0
      });
    }
    const item = map.get(key);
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
    const crescMundo = d.mundo2020 > 0 ? (d.mundo2025 - d.mundo2020) / d.mundo2020 : 0;
    const crescBr = d.br2020 > 0 ? (d.br2025 - d.br2020) / d.br2020 : 0;
    const part2020 = d.mundo2020 > 0 ? d.br2020 / d.mundo2020 : 0;
    const part2025 = d.mundo2025 > 0 ? d.br2025 / d.mundo2025 : 0;
    const varPP = (part2025 - part2020) * 100;
    const strategy = classify(part2020, part2025);
    return { ...d, crescMundo, crescBr, part2020, part2025, varPP, strategy };
  });

  if (!selectedItem && aggregatedItems.length > 0) {
    selectedItem = aggregatedItems[0];
  }
}

function renderVisaoGeral() {
  const sh6Set = new Set(aggregatedItems.map(d => d.CD_CMD));
  const repSet = new Set(aggregatedItems.map(d => d.CD_REPORTER));
  const totMundo = aggregatedItems.reduce((s, d) => s + d.mundo2025, 0);
  const totBr = aggregatedItems.reduce((s, d) => s + d.br2025, 0);

  document.getElementById('kpi-sh6-count').textContent = sh6Set.size;
  document.getElementById('kpi-reporter-count').textContent = repSet.size;
  document.getElementById('kpi-world-total').textContent = fmtUSD(totMundo);

  const brPct = totMundo > 0 ? (totBr / totMundo) * 100 : 0;
  document.getElementById('bar-world').style.width = `${100 - brPct}%`;
  document.getElementById('bar-brazil').style.width = `${brPct}%`;
  document.getElementById('comp-rest-val').textContent = fmtUSD(totMundo - totBr);
  document.getElementById('comp-br-val').textContent = `${fmtUSD(totBr)} (${brPct.toFixed(1).replace('.', ',')}%)`;

  const container = document.getElementById('strategy-cards');
  container.innerHTML = ['Consolidação', 'Manutenção', 'Recuperação', 'Abertura'].map(cat => {
    const sub = aggregatedItems.filter(d => d.strategy === cat);
    const val = sub.reduce((s, d) => s + d.mundo2025, 0);
    const share = totMundo > 0 ? (val / totMundo * 100).toFixed(1).replace('.', ',') : '0,0';
    const st = STRATEGY_STYLES[cat];
    return `
      <div class="border ${st.border} rounded-xl p-5 flex flex-col justify-between bg-white">
        <div>
          <div class="flex items-center gap-2 font-bold ${st.text} mb-1">
            <span class="w-2.5 h-2.5 rounded-full ${st.dot}"></span> ${cat}
          </div>
          <p class="text-xs text-slate-500 mb-5">${st.desc}</p>
        </div>
        <div class="flex items-end justify-between">
          <div>
            <div class="text-2xl font-extrabold text-slate-900">${sub.length}</div>
            <div class="text-[11px] text-slate-400">pares (Reporter × SH6)</div>
          </div>
          <div class="text-right">
            <div class="text-lg font-extrabold text-slate-900">${fmtUSD(val)}</div>
            <span class="inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${st.badge}">${share}% do recorte</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderDetailPanel(d) {
  if (!d) return;
  const isPosPP = d.varPP >= 0;
  const isPosBr = d.crescBr >= 0;
  const isPosM = d.crescMundo >= 0;

  document.getElementById('detail-panel').innerHTML = `
    <div>
      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">CD_CMD ${d.CD_CMD}</div>
      <h3 class="text-xl font-extrabold text-slate-900 mt-0.5">${getReporterName(d.CD_REPORTER)} (${d.CD_REPORTER})</h3>
      <span class="inline-block mt-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">${d.strategy}</span>

      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-6 mb-2">Market Share do Brasil · 2020–2025</div>
      <div class="grid grid-cols-2 gap-3">
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Participação 2025</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${fmtPct(d.part2025)}</div>
        </div>
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Variação (p.p.)</div>
          <div class="text-xl font-extrabold ${isPosPP ? 'text-emerald-600' : 'text-rose-600'} mt-1">
            ${isPosPP ? '+' : ''}${d.varPP.toFixed(1).replace('.', ',')} p.p.
          </div>
        </div>
      </div>

      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-5 mb-2">Crescimento Nominal (2020 → 2025)</div>
      <div class="grid grid-cols-2 gap-3">
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Demanda Mundial</div>
          <div class="text-lg font-extrabold ${isPosM ? 'text-emerald-600' : 'text-rose-600'} mt-1">${fmtPct(d.crescMundo, true)}</div>
        </div>
        <div class="border border-slate-200 rounded-xl p-3">
          <div class="text-[11px] text-slate-500">Fornec. ${getPartnerName(PARAMS.BRASIL_CODE)} (${PARAMS.BRASIL_CODE})</div>
          <div class="text-lg font-extrabold ${isPosBr ? 'text-emerald-600' : 'text-rose-600'} mt-1">${fmtPct(d.crescBr, true)}</div>
        </div>
      </div>

      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-5 mb-2">Tamanho do Mercado (2025)</div>
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
        <span class="text-xs text-slate-600 font-medium">${currentValueField} Total</span>
        <span class="text-base font-extrabold text-slate-900">${fmtUSD(d.mundo2025)}</span>
      </div>
    </div>
  `;
}

function populatePartnerFilters() {
  const repSelect = document.getElementById('filter-reporter');
  const cmdSelect = document.getElementById('filter-cmd');
  const reps = [...new Set(rawData.map(d => d.CD_REPORTER))].sort((a, b) =>
    getReporterName(a).localeCompare(getReporterName(b), 'pt-BR')
  );
  const cmds = [...new Set(rawData.map(d => String(d.CD_CMD).padStart(6, '0')))].sort();

  repSelect.innerHTML = '<option value="ALL">Todos os CD_REPORTER</option>' +
    reps.map(r => `<option value="${r}">${getReporterName(r)} (${r})</option>`).join('');
  cmdSelect.innerHTML = '<option value="ALL">Todos os CD_CMD (SH6)</option>' +
    cmds.map(c => `<option value="${c}">SH6 ${c}</option>`).join('');
}

function renderPartnersTable() {
  const repFilter = document.getElementById('filter-reporter').value;
  const cmdFilter = document.getElementById('filter-cmd').value;

  const filtered = rawData.filter(d =>
    (repFilter === 'ALL' || d.CD_REPORTER === repFilter) &&
    (cmdFilter === 'ALL' || String(d.CD_CMD).padStart(6, '0') === cmdFilter)
  );

  const map = new Map();
  let total2025 = 0;
  for (const row of filtered) {
    if (!map.has(row.CD_PARTNER)) {
      map.set(row.CD_PARTNER, { partner: row.CD_PARTNER, v2020: 0, v2025: 0 });
    }
    const entry = map.get(row.CD_PARTNER);
    const val = row[currentValueField] || 0;
    if (row.NR_YEAR === 2020) entry.v2020 += val;
    if (row.NR_YEAR === 2025) {
      entry.v2025 += val;
      total2025 += val;
    }
  }

  const rows = Array.from(map.values()).sort((a, b) => b.v2025 - a.v2025);
  document.getElementById('partners-tbody').innerHTML = rows.map(r => {
    const share = total2025 > 0 ? r.v2025 / total2025 : 0;
    const cresc = r.v2020 > 0 ? (r.v2025 - r.v2020) / r.v2020 : 0;
    const isBR = r.partner === PARAMS.BRASIL_CODE;
    return `
      <tr class="${isBR ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50'}">
        <td class="px-5 py-3">
          ${getPartnerName(r.partner)} (${r.partner}) ${isBR ? '<span class="ml-2 text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded uppercase">Brasil</span>' : ''}
        </td>
        <td class="px-5 py-3 text-right tabular-nums">${fmtUSD(r.v2020)}</td>
        <td class="px-5 py-3 text-right tabular-nums">${fmtUSD(r.v2025)}</td>
        <td class="px-5 py-3 text-right tabular-nums">${fmtPct(share)}</td>
        <td class="px-5 py-3 text-right tabular-nums ${cresc >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${fmtPct(cresc, true)}</td>
      </tr>
    `;
  }).join('');
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabId}`).classList.remove('hidden');

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });

  if (tabId === 'mercado') {
    setTimeout(() => {
      renderWorldPieMap(aggregatedItems);
      resizeWorldMap();
      renderQuadrantChart(aggregatedItems, (item) => {
        selectedItem = item;
        renderDetailPanel(selectedItem);
      });
      renderDetailPanel(selectedItem);
      resizeChart();
    }, 50);
  }
  if (tabId === 'concorrentes') {
    renderPartnersTable();
  }
}

function setValueField(field) {
  currentValueField = field;
  document.getElementById('btn-cif').className = field === 'VL_CIF'
    ? 'px-3 py-1 rounded-md bg-white font-semibold shadow-sm text-slate-900'
    : 'px-3 py-1 rounded-md font-medium text-slate-500';
  document.getElementById('btn-fob').className = field === 'VL_FOB'
    ? 'px-3 py-1 rounded-md bg-white font-semibold shadow-sm text-slate-900'
    : 'px-3 py-1 rounded-md font-medium text-slate-500';

  computeMetrics();
  renderVisaoGeral();
  renderDetailPanel(selectedItem);
  if (document.getElementById('tab-mercado') && !document.getElementById('tab-mercado').classList.contains('hidden')) {
    renderWorldPieMap(aggregatedItems);
    renderQuadrantChart(aggregatedItems, (item) => {
      selectedItem = item;
      renderDetailPanel(selectedItem);
    });
  }
  renderPartnersTable();
}

function setValueField(field) {
  currentValueField = field;
  document.getElementById('btn-cif').className = field === 'VL_CIF'
    ? 'px-3 py-1 rounded-md bg-white font-semibold shadow-sm text-slate-900'
    : 'px-3 py-1 rounded-md font-medium text-slate-500';
  document.getElementById('btn-fob').className = field === 'VL_FOB'
    ? 'px-3 py-1 rounded-md bg-white font-semibold shadow-sm text-slate-900'
    : 'px-3 py-1 rounded-md font-medium text-slate-500';

  computeMetrics();
  renderVisaoGeral();
  renderDetailPanel(selectedItem);
  if (document.getElementById('tab-mercado') && !document.getElementById('tab-mercado').classList.contains('hidden')) {
    renderQuadrantChart(aggregatedItems, (item) => {
      selectedItem = item;
      renderDetailPanel(selectedItem);
    });
  }
  renderPartnersTable();
}

function goToConcorrentesFromSelected() {
  if (selectedItem) {
    document.getElementById('filter-reporter').value = selectedItem.CD_REPORTER;
    if (selectedItem.CD_CMD && selectedItem.CD_CMD !== 'Todos SH6') {
      document.getElementById('filter-cmd').value = selectedItem.CD_CMD;
    } else {
      document.getElementById('filter-cmd').value = 'ALL';
    }
  }
  switchTab('concorrentes');
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  sb.classList.toggle('w-60');
  sb.classList.toggle('w-16');
  sb.querySelectorAll('span, .text-xs.text-slate-500 > div').forEach(el => {
    if (!el.closest('button')) el.classList.toggle('hidden');
  });
  setTimeout(resizeChart, 220);
}

function exportCSV() {
  const header = ['CD_REPORTER', 'REPORTER_NOME', 'CD_CMD', 'MUNDO_2020', 'MUNDO_2025', 'BRASIL_2020', 'BRASIL_2025', 'ESTRATEGIA'];
  const lines = aggregatedItems.map(d =>
    [d.CD_REPORTER, getReporterName(d.CD_REPORTER), `="${d.CD_CMD}"`, d.mundo2020, d.mundo2025, d.br2020, d.br2025, d.strategy].join(';')
  );
  const blob = new Blob([[header.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'diversificacao_cni.csv';
  a.click();
}

window.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  document.getElementById('sql-preview').textContent = SQL_REFERENCE;

  try {
    document.getElementById('kpi-world-total').textContent = 'Carregando...';
    await loadParquetData();

    computeMetrics();
    populatePartnerFilters();
    renderVisaoGeral();
    renderPartnersTable();
  } catch (err) {
    console.error('Erro ao carregar base Parquet:', err);
    document.getElementById('kpi-world-total').textContent = 'Erro ao ler Parquet';
    alert(
      'Erro ao carregar data/fato_comercio_sh6.parquet.\n\n' +
      '1. Confirme se você já rodou o script Python e o arquivo existe em data/.\n' +
      '2. Abra o site via servidor local (Live Server ou python -m http.server), não por duplo clique.'
    );
  }
});

window.addEventListener('resize', () => {
  resizeChart();
  resizeWorldMap();
});