// =====================================================================
// Página "Importações do País": o que um país importou (SH6) de cada fornecedor
// =====================================================================
let paisState = { code: null, sh6: null, search: '' };
let paisChart = null;
let paisCache = null;
let paisView = { list: [] };
let rowsByReporterCache = null;

const PAIS_SH6_LIMIT = 100;
const PAIS_COLOR_BR = '#009E73';
const PAIS_COLOR_OTHER = '#1142D4';

// ---------- dados ----------
function getRowsByReporter(code) {
  if (!rowsByReporterCache) {
    rowsByReporterCache = new Map();
    for (const r of rawData) {
      let arr = rowsByReporterCache.get(r.CD_REPORTER);
      if (!arr) { arr = []; rowsByReporterCache.set(r.CD_REPORTER, arr); }
      arr.push(r);
    }
  }
  return rowsByReporterCache.get(code) || [];
}

// Uma passada nas linhas do país: totais por fornecedor e por SH6 (com fornecedores dentro)
function buildPaisData(code) {
  const field = currentValueField;
  const global = new Map();
  const bySh6 = new Map();

  for (const r of getRowsByReporter(code)) {
    if (r.NR_YEAR !== 2020 && r.NR_YEAR !== 2025) continue;
    const key = r.NR_YEAR === 2020 ? 'v2020' : 'v2025';
    const v = r[field] || 0;

    let g = global.get(r.CD_PARTNER);
    if (!g) { g = { partner: r.CD_PARTNER, v2020: 0, v2025: 0 }; global.set(r.CD_PARTNER, g); }
    g[key] += v;

    let s = bySh6.get(r.CD_CMD);
    if (!s) { s = { cmd: r.CD_CMD, v2020: 0, v2025: 0, partners: new Map() }; bySh6.set(r.CD_CMD, s); }
    s[key] += v;

    let sp = s.partners.get(r.CD_PARTNER);
    if (!sp) { sp = { partner: r.CD_PARTNER, v2020: 0, v2025: 0 }; s.partners.set(r.CD_PARTNER, sp); }
    sp[key] += v;
  }
  return { global, bySh6 };
}

function getPaisData() {
  const key = `${paisState.code}|${currentValueField}`;
  if (!paisCache || paisCache.key !== key) {
    paisCache = { key, data: buildPaisData(paisState.code) };
  }
  return paisCache.data;
}

// Fornecedores no recorte atual (todos os SH6 ou um SH6 filtrado)
function paisPartnersInScope(data) {
  const scope = paisState.sh6 ? data.bySh6.get(paisState.sh6)?.partners : data.global;
  const list = Array.from((scope || new Map()).values()).filter(p => p.v2020 > 0 || p.v2025 > 0);
  const tot2020 = list.reduce((s, p) => s + p.v2020, 0);
  const tot2025 = list.reduce((s, p) => s + p.v2025, 0);
  list.forEach(p => {
    p.share2020 = tot2020 > 0 ? p.v2020 / tot2020 : 0;
    p.share2025 = tot2025 > 0 ? p.v2025 / tot2025 : 0;
    p.dpp = (p.share2025 - p.share2020) * 100;
    p.cresc = growth(p.v2020, p.v2025);
  });
  list.sort((a, b) => (b.v2025 - a.v2025) || (b.v2020 - a.v2020));
  return { list, tot2020, tot2025 };
}

// ---------- navegação ----------
function openCountryPage(code, sh6 = null) {
  paisState = { code: String(code).padStart(3, '0'), sh6: sh6 || null, search: '' };
  const inp = document.getElementById('pais-sh6-search');
  if (inp) inp.value = '';
  switchTab('pais');
}

// Botão "Abrir detalhamento" do painel lateral: usa o país selecionado e o SH6 filtrado (se houver)
function openSelectedCountry() {
  if (!selectedItem) return;
  openCountryPage(selectedItem.CD_REPORTER, selectedSH6);
}

function togglePaisSH6(cmd) {
  paisState.sh6 = paisState.sh6 === cmd ? null : cmd;
  renderCountryPage();
  if (paisState.sh6) document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearPaisSH6() {
  paisState.sh6 = null;
  renderCountryPage();
}

function onPaisSearch(value) {
  paisState.search = value;
  renderPaisSh6Table();
}

function exportPaisCSV() {
  if (!paisState.code) return;
  const name = getReporterName(paisState.code);
  const f = currentValueField;
  const rows = paisView.list.map(p => [
    asText(p.partner), getPartnerName(p.partner),
    Math.round(p.v2020), Math.round(p.v2025),
    Number(p.share2020.toFixed(6)), Number(p.share2025.toFixed(6)),
    Number(p.dpp.toFixed(4)), p.cresc == null ? '' : Number(p.cresc.toFixed(6))
  ]);
  downloadCSV(
    `fornecedores_${paisState.code}${paisState.sh6 ? '_SH6_' + paisState.sh6 : ''}_${f}.csv`,
    ['CD_PARTNER', 'FORNECEDOR', `${f}_2020`, `${f}_2025`, 'SHARE_2020', 'SHARE_2025', 'VAR_SHARE_PP', 'CRESCIMENTO'],
    rows
  );
}

// ---------- renderização ----------
function kpiCard(label, value, sub, subClass = '') {
  return `
    <div class="card card-pad">
      <div class="kpi-label">${label}</div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-sub ${subClass}">${sub}</div>
    </div>`;
}

function renderPaisChart(list) {
  const el = document.getElementById('pais-bar-chart');
  if (!el) return;
  if (!paisChart) paisChart = echarts.init(el);

  const top = list.filter(p => p.v2025 > 0).slice(0, 15);
  const br = list.find(p => p.partner === PARAMS.BRASIL_CODE && p.v2025 > 0);
  if (br && !top.includes(br)) top.push(br);   // Brasil sempre aparece, mesmo fora do top 15

  paisChart.setOption({
    grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      confine: true,
      formatter: ps => {
        const p = ps[0].data.raw;
        return `<strong>${escapeHtml(getPartnerName(p.partner))}</strong><br/>
          Importado em 2025: ${fmtUSD(p.v2025)}<br/>
          Share 2025: ${fmtPct(p.share2025)}<br/>
          Var. share: ${fmtPP(p.dpp)}`;
      }
    },
    xAxis: {
      type: 'value',
      axisLabel: { formatter: fmtAxisUSD, fontSize: 10, color: '#64748B' },
      splitLine: { lineStyle: { color: '#F1F5F9' } }
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: top.map(p => getPartnerName(p.partner)),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#E2E8F0' } },
      axisLabel: { fontSize: 11, color: '#334155', width: 110, overflow: 'truncate' }
    },
    series: [{
      type: 'bar',
      barMaxWidth: 18,
      data: top.map(p => ({
        value: p.v2025,
        raw: p,
        itemStyle: { color: p.partner === PARAMS.BRASIL_CODE ? PAIS_COLOR_BR : PAIS_COLOR_OTHER, borderRadius: [0, 3, 3, 0] }
      })),
      label: {
        show: true, position: 'right', fontSize: 10, color: '#475569',
        formatter: p => fmtPct(p.data.raw.share2025)
      }
    }]
  }, true);
  paisChart.resize();
}

function renderCountryPage() {
  const code = paisState.code;
  const titleEl = document.getElementById('pais-title');
  if (!titleEl) return;

  if (!code) {
    titleEl.textContent = 'Selecione um país';
    document.getElementById('pais-eyebrow').textContent = '';
    document.getElementById('pais-subtitle').textContent = 'Volte à Análise de Mercado e selecione um país.';
    return;
  }

  const data = getPaisData();
  if (paisState.sh6 && !data.bySh6.has(paisState.sh6)) paisState.sh6 = null;

  const { list, tot2020, tot2025 } = paisPartnersInScope(data);
  paisView = { list };
  const name = getReporterName(code);
  const activeCount = list.filter(p => p.v2025 > 0).length;
  const br = list.find(p => p.partner === PARAMS.BRASIL_CODE);
  const brPos = br && br.v2025 > 0 ? list.filter(p => p.v2025 > br.v2025).length + 1 : null;
  const total = growth(tot2020, tot2025);

  updateTopbar('pais', name);

  // Cabeçalho
  document.getElementById('pais-eyebrow').textContent = `CD_REPORTER ${code}`;
  titleEl.textContent = `Importações de ${name}`;
  document.getElementById('pais-subtitle').textContent =
    `De quem ${name} compra: valor ${currentValueField}, 2020 e 2025, por fornecedor (CD_PARTNER)` +
    (paisState.sh6 ? `, somente SH6 ${paisState.sh6}.` : ', todos os SH6.');

  document.getElementById('pais-filter-bar').innerHTML = paisState.sh6
    ? `<span class="chip chip-blue"><i data-lucide="filter" class="w-3.5 h-3.5"></i> SH6 ${paisState.sh6}</span>
       <button onclick="clearPaisSH6()" class="btn"><i data-lucide="x" class="w-3.5 h-3.5"></i> Ver todos os SH6</button>`
    : `<span class="text-xs text-slate-500">Mostrando todos os SH6. Clique em um SH6 na tabela abaixo para detalhar.</span>`;

  // KPIs
  document.getElementById('pais-kpis').innerHTML = [
    kpiCard(`Importações 2025 (${currentValueField})`, fmtUSD(tot2025),
      `${fmtPct(total, true)} vs. 2020`, trendClass(total)),
    kpiCard('Fornecedores ativos', activeCount,
      paisState.sh6 ? `no SH6 ${paisState.sh6}` : `${data.bySh6.size} SH6 importados`),
    kpiCard('Participação do Brasil', fmtPct(br ? br.share2025 : 0),
      br ? `${fmtPP(br.dpp)} vs. 2020` : 'Sem registro de fornecimento',
      br ? trendClass(br.dpp) : ''),
    kpiCard('Posição do Brasil', brPos ? `${brPos}º` : '—',
      brPos ? `entre ${activeCount} fornecedores` : 'fora dos fornecedores de 2025')
  ].join('');

  // Gráfico + tabela de fornecedores
  document.getElementById('pais-chart-title').textContent =
    `Maiores fornecedores em 2025${paisState.sh6 ? ' · SH6 ' + paisState.sh6 : ''}`;
  renderPaisChart(list);

  document.getElementById('pais-partners-tbody').innerHTML = list.length
    ? list.map((p, i) => {
        const isBR = p.partner === PARAMS.BRASIL_CODE;
        return `
          <tr class="${isBR ? 'row-br' : ''}">
            <td class="text-slate-400 num">${i + 1}</td>
            <td>${escapeHtml(getPartnerName(p.partner))}
              <span class="text-slate-400 font-normal">(${p.partner})</span>
              ${isBR ? '<span class="tag tag-br ml-1">Brasil</span>' : ''}
              ${isGroupPartner(p.partner) ? '<span class="tag ml-1">agregado</span>' : ''}
            </td>
            <td class="num">${fmtUSD(p.v2020)}</td>
            <td class="num">${fmtUSD(p.v2025)}</td>
            <td class="num">${fmtPct(p.share2020)}</td>
            <td class="num">${fmtPct(p.share2025)}</td>
            <td class="num ${trendClass(p.dpp)}">${fmtPP(p.dpp)}</td>
            <td class="num ${trendClass(p.cresc)}">${fmtPct(p.cresc, true)}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="8" class="text-center text-slate-400 py-10">Sem importações registradas neste recorte.</td></tr>`;

  renderPaisSh6Table();
  if (window.lucide) lucide.createIcons();
}

// Tabela "por SH6": quanto o país importou, de quem, e como o Brasil se classifica
function renderPaisSh6Table() {
  const tbody = document.getElementById('pais-sh6-tbody');
  const note = document.getElementById('pais-sh6-note');
  if (!tbody || !paisState.code) return;

  const data = getPaisData();
  const q = (paisState.search || '').trim();
  let all = Array.from(data.bySh6.values()).filter(s => s.v2020 > 0 || s.v2025 > 0);
  const total = all.length;
  if (q) all = all.filter(s => s.cmd.startsWith(q));
  all.sort((a, b) => b.v2025 - a.v2025);
  const shown = all.slice(0, PAIS_SH6_LIMIT);

  note.textContent = all.length > shown.length
    ? `Mostrando os ${shown.length} maiores de ${all.length} SH6${q ? ' encontrados' : ''}. Use a busca para localizar um código.`
    : `${all.length} de ${total} SH6${q ? ' encontrados' : ' importados'}.`;

  tbody.innerHTML = shown.length
    ? shown.map(s => {
        const selected = paisState.sh6 === s.cmd;
        const brv = s.partners.get(PARAMS.BRASIL_CODE);
        const brShare25 = s.v2025 > 0 && brv ? brv.v2025 / s.v2025 : 0;
        const brShare20 = s.v2020 > 0 && brv ? brv.v2020 / s.v2020 : 0;
        const strat = classify(brShare20, brShare25);
        const top3 = Array.from(s.partners.values())
          .filter(p => p.v2025 > 0)
          .sort((a, b) => b.v2025 - a.v2025)
          .slice(0, 3);
        const pills = top3.map(p => {
          const isBR = p.partner === PARAMS.BRASIL_CODE;
          const sh = s.v2025 > 0 ? p.v2025 / s.v2025 : 0;
          return `<span class="inline-block mr-1 mb-0.5 px-1.5 py-0.5 rounded ${isBR ? 'bg-emerald-100 text-emerald-700 font-semibold' : 'bg-slate-100 text-slate-600'}">${escapeHtml(getPartnerName(p.partner))} ${fmtPct(sh)}</span>`;
        }).join('');
        return `
          <tr class="row-click ${selected ? 'row-selected' : ''}" onclick="togglePaisSH6('${s.cmd}')" title="Ver os fornecedores do SH6 ${s.cmd}">
            <td class="font-mono font-semibold ${selected ? 'text-cniRoyal' : 'text-slate-800'}">${s.cmd}</td>
            <td class="num">${fmtUSD(s.v2020)}</td>
            <td class="num">${fmtUSD(s.v2025)}</td>
            <td class="num ${trendClass(growth(s.v2020, s.v2025))}">${fmtPct(growth(s.v2020, s.v2025), true)}</td>
            <td class="text-[11px]">${pills || '<span class="text-slate-400">—</span>'}</td>
            <td class="num">${fmtPct(brShare25)}</td>
            <td><span class="inline-flex items-center text-[11px] font-semibold ${STRATEGY_STYLES[strat].text}"><span class="dot" style="background:${STRATEGY_COLORS[strat]}"></span>${strat}</span></td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="7" class="text-center text-slate-400 py-10">Nenhum SH6 encontrado.</td></tr>`;
}

function resizePaisChart() {
  if (paisChart) paisChart.resize();
}