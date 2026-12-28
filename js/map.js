// =====================================================================
// Mapa-múndi com uma "pizza" por país: proporção de SH6 por classificação
// =====================================================================
let mapChartInstance = null;
let lastCountryData = null;

// Posições ajustadas à mão (chave = ISO numérico). Países fora desta lista usam o
// centro do maior polígono, calculado automaticamente em chart.js (ATLAS_CENTROIDS).
const COUNTRY_COORDS = {
  '840': [-98.5, 39.8],   // Estados Unidos
  '156': [104.2, 35.9],   // China
  '356': [78.9, 20.6],    // Índia
  '392': [138.2, 36.2],   // Japão
  '410': [127.8, 35.9],   // Coreia do Sul
  '036': [133.8, -25.3],  // Austrália
  '554': [174.9, -40.9],  // Nova Zelândia
  '826': [-3.4, 55.4],    // Reino Unido
  '276': [10.4, 51.2],    // Alemanha
  '250': [2.2, 46.2],     // França
  '380': [12.6, 41.9],    // Itália
  '724': [-3.7, 40.5],    // Espanha
  '528': [5.3, 52.1],     // Países Baixos
  '056': [4.5, 50.5],     // Bélgica
  '616': [19.1, 51.9],    // Polônia
  '578': [8.5, 60.5],     // Noruega
  '756': [8.2, 46.8],     // Suíça
  '792': [35.2, 38.9],    // Turquia
  '682': [45.1, 23.9],    // Arábia Saudita
  '784': [53.8, 23.4],    // Emirados Árabes
  '818': [30.8, 26.8],    // Egito
  '566': [8.7, 9.1],      // Nigéria
  '710': [22.9, -30.6],   // África do Sul
  '504': [-7.1, 31.8],    // Marrocos
  '024': [17.9, -11.2],   // Angola
  '032': [-63.6, -38.4],  // Argentina
  '152': [-71.5, -35.7],  // Chile
  '170': [-74.3, 4.6],    // Colômbia
  '604': [-75.0, -9.2],   // Peru
  '218': [-78.2, -1.8],   // Equador
  '600': [-58.4, -23.4],  // Paraguai
  '858': [-55.8, -32.5],  // Uruguai
  '068': [-63.6, -16.3],  // Bolívia
  '484': [-102.5, 23.6],  // México
  '124': [-106.3, 56.1],  // Canadá
  '360': [113.9, -0.8],   // Indonésia
  '458': [101.9, 4.2],    // Malásia
  '764': [100.9, 15.9],   // Tailândia
  '704': [108.3, 14.1],   // Vietnã
  '608': [121.8, 12.9],   // Filipinas
  '702': [103.8, 1.35],   // Singapura
  '586': [69.3, 30.4],    // Paquistão
  '398': [66.9, 48.0],    // Cazaquistão
  '417': [74.8, 41.2],    // Quirguistão
  '352': [-19.0, 65.0]    // Islândia
};

function pieCenter(code) {
  const id = toAtlasId(code);
  return COUNTRY_COORDS[id] || ATLAS_CENTROIDS[id] || null;
}

// Agrupa aggregatedItems por CD_REPORTER
function groupItemsByCountry(items) {
  const byCountry = new Map();
  for (const d of items) {
    const code = String(d.CD_REPORTER).padStart(3, '0');
    if (!byCountry.has(code)) {
      byCountry.set(code, {
        code,
        name: getReporterName(d.CD_REPORTER),
        isGroup: d.isGroup,
        total2025: 0,
        counts: { 'Abertura': 0, 'Consolidação': 0, 'Manutenção': 0, 'Recuperação': 0 },
        items: []
      });
    }
    const c = byCountry.get(code);
    c.total2025 += d.mundo2025;
    c.counts[d.strategy] = (c.counts[d.strategy] || 0) + 1;
    c.items.push(d);
  }
  return Array.from(byCountry.values());
}

// Painel lateral com a lista de SH6 do país clicado
function renderCountryDetail(countryData) {
  const container = document.getElementById('country-map-detail');
  if (!container || !countryData) return;
  lastCountryData = countryData;

  const grouped = STRATEGY_ORDER.map(cat => ({
    cat,
    list: countryData.items
      .filter(i => i.strategy === cat)
      .sort((a, b) => b.mundo2025 - a.mundo2025)
  })).filter(g => g.list.length > 0);

  container.innerHTML = `
    <div class="mb-4 pb-4 border-b border-slate-100">
      <div class="eyebrow">CD_REPORTER ${countryData.code}</div>
      <h4 class="text-lg font-extrabold text-slate-900 leading-tight">${escapeHtml(countryData.name)}${countryData.isGroup ? ' <span class="tag">bloco</span>' : ''}</h4>
      <div class="text-xs text-slate-500 mt-0.5">${countryData.items.length} SH6 · importações de ${fmtUSD(countryData.total2025)} em 2025</div>
      <div class="flex flex-wrap gap-1.5 mt-2.5">
        ${STRATEGY_ORDER.map(cat => {
          const n = countryData.counts[cat] || 0;
          if (!n) return '';
          return `<span class="px-2 py-0.5 rounded-full text-white text-[11px] font-semibold" style="background:${STRATEGY_COLORS[cat]}">${cat}: ${n}</span>`;
        }).join('')}
      </div>
      <button onclick="openCountryPage('${countryData.code}', selectedSH6)" class="btn btn-outline mt-3 w-full">
        Abrir detalhamento de ${escapeHtml(countryData.name)} <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>
      </button>
      <p class="text-[11px] text-slate-400 mt-2">Clique em um SH6 para ver quais países o importaram.</p>
    </div>

    <div class="space-y-5">
      ${grouped.map(g => `
        <div>
          <div class="flex items-center gap-2 text-xs font-bold mb-1.5" style="color:${STRATEGY_COLORS[g.cat]}">
            <span class="dot" style="background:${STRATEGY_COLORS[g.cat]}; margin:0"></span>
            ${g.cat} <span class="text-slate-400 font-semibold">(${g.list.length} SH6)</span>
          </div>
          <div class="overflow-x-auto border border-slate-200 rounded-lg">
            <table class="data-table compact">
              <thead>
                <tr>
                  <th>SH6</th>
                  <th class="num" title="Importações totais do país em 2020">Imp. 2020</th>
                  <th class="num" title="Importações totais do país em 2025">Imp. 2025</th>
                  <th class="num" title="Participação do Brasil em 2020">BR 2020</th>
                  <th class="num" title="Participação do Brasil em 2025">BR 2025</th>
                  <th class="num" title="Crescimento do mercado, 2020 → 2025">Cresc.</th>
                </tr>
              </thead>
              <tbody>
                ${g.list.map(item => `
                  <tr class="row-click ${selectedSH6 === item.CD_CMD ? 'row-selected' : ''}"
                      onclick="selectSH6('${item.CD_CMD}')" title="Ver países que importaram o SH6 ${item.CD_CMD}">
                    <td class="font-mono font-semibold ${selectedSH6 === item.CD_CMD ? 'text-cniRoyal' : 'text-slate-800'}">${item.CD_CMD}</td>
                    <td class="num">${fmtUSD(item.mundo2020)}</td>
                    <td class="num">${fmtUSD(item.mundo2025)}</td>
                    <td class="num">${fmtPct(item.part2020)}</td>
                    <td class="num">${fmtPct(item.part2025)}</td>
                    <td class="num font-semibold ${trendClass(item.crescMundo)}">${fmtPct(item.crescMundo, true)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  if (window.lucide) lucide.createIcons();
}

// Renderiza o mapa mundial com gráficos de pizza
async function renderWorldPieMap(items) {
  const el = document.getElementById('world-pie-map');
  if (!el) return;

  try {
    await ensureWorldMapRegistered(); // definido em chart.js
  } catch (err) {
    showMapError(el, err);
    return;
  }

  if (!mapChartInstance) {
    el.innerHTML = '';
    mapChartInstance = echarts.init(el);
    mapChartInstance.on('click', (params) => {
      let country = null;
      if (params.componentType === 'series' && params.data) country = params.data._countryData;
      else if (params.componentType === 'geo') country = mapChartInstance.__byAtlas && mapChartInstance.__byAtlas[params.name];
      if (country) renderCountryDetail(country);
    });
  }

  // Blocos (ex.: União Europeia) não têm geometria e distorceriam a escala das pizzas
  const countries = groupItemsByCountry(items).filter(c => !c.isGroup);
  const byAtlas = {};
  countries.forEach(c => { byAtlas[toAtlasId(c.code)] = c; });
  mapChartInstance.__byAtlas = byAtlas;

  // Mantém o painel lateral coerente com os números atuais (ex.: ao trocar CIF/FOB)
  if (lastCountryData) {
    const fresh = countries.find(c => c.code === lastCountryData.code);
    if (fresh) renderCountryDetail(fresh);
  }

  const drawable = countries.filter(c => pieCenter(c.code));
  const maxTotal = Math.max(...drawable.map(c => c.total2025), 1);

  // Maiores primeiro: as pizzas pequenas ficam por cima e continuam clicáveis
  const pieSeries = [...drawable]
    .sort((a, b) => b.total2025 - a.total2025)
    .map(c => {
      const ratio = Math.sqrt(c.total2025 / maxTotal);
      const radius = Math.max(5, Math.min(18, 5 + ratio * 13));
      return {
        name: c.name,
        type: 'pie',
        coordinateSystem: 'geo',
        center: pieCenter(c.code),
        radius: radius,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: '#ffffff', borderWidth: 1 },
        emphasis: { scaleSize: 3 },
        tooltip: {
          trigger: 'item',
          confine: true,
          formatter: (p) => `
            <div style="font-size:12px">
              <strong>${escapeHtml(c.name)}</strong><br/>
              ${p.name}: <strong>${p.value} SH6</strong> (${p.percent}%)<br/>
              <span style="color:#64748b">Imp. 2025: ${fmtUSD(c.total2025)}</span>
            </div>`
        },
        data: STRATEGY_ORDER
          .filter(cat => c.counts[cat] > 0)
          .map(cat => ({
            name: cat,
            value: c.counts[cat],
            itemStyle: { color: STRATEGY_COLORS[cat] },
            _countryData: c
          }))
      };
    });

  mapChartInstance.setOption({
    backgroundColor: '#EEF3F9',
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (p) => {
        if (p.componentType !== 'geo') return '';
        const c = byAtlas[p.name];
        const nome = escapeHtml(ATLAS_NAMES[p.name] || p.name);
        if (!c) return `<strong>${nome}</strong><br/><span style="color:#94A3B8">Sem dados no recorte</span>`;
        return `<strong>${escapeHtml(c.name)}</strong><br/>${c.items.length} SH6 · Imp. 2025: ${fmtUSD(c.total2025)}<br/><span style="color:#94A3B8">Clique para detalhar</span>`;
      }
    },
    toolbox: {
      show: true, right: 8, top: 8, itemSize: 14,
      feature: {
        restore: { title: 'Restaurar zoom' },
        saveAsImage: { title: 'Salvar imagem', pixelRatio: 2, name: 'radar-diversificacao-mapa' }
      }
    },
    geo: {
      map: 'world-atlas',
      roam: true,
      zoom: 1.15,
      scaleLimit: { min: 1, max: 12 },
      itemStyle: { areaColor: '#FFFFFF', borderColor: '#CBD5E1', borderWidth: 0.6 },
      emphasis: { itemStyle: { areaColor: '#E3EBF7' }, label: { show: false } },
      select: { disabled: true },
      // países com dados no recorte ficam levemente destacados
      regions: Object.keys(byAtlas).map(id => ({ name: id, itemStyle: { areaColor: '#E8EEF8' } }))
    },
    series: pieSeries
  }, true);
}

function resizeWorldMap() {
  if (mapChartInstance) mapChartInstance.resize();
}