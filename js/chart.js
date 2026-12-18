let chartInstance = null;
let worldMapPromise = null;
let selectedSH6 = null;
let chartClickHandler = null;
let rankingRows = [];

const ATLAS_NAMES = {}; // id ISO numérico -> nome em inglês (para tooltip)

// Códigos UN Comtrade que diferem do ISO numérico usado pelo world-atlas
const COMTRADE_TO_ISO = {
  '842': '840', // EUA
  '251': '250', // França
  '381': '380', // Itália
  '579': '578', // Noruega
  '757': '756', // Suíça
  '699': '356', // Índia
  '490': '158'  // Taiwan
};

function toAtlasId(code) {
  const c = String(code).padStart(3, '0');
  return COMTRADE_TO_ISO[c] || c;
}

// Evita as "linhas" horizontais de polígonos que cruzam o meridiano 180°
function unwrapRing(ring) {
  const out = [];
  let offset = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    if (i > 0) {
      const d = lon - ring[i - 1][0];
      if (d > 180) offset -= 360;
      else if (d < -180) offset += 360;
    }
    out.push([lon + offset, lat]);
  }
  return offset === 0 ? out : ring; // se não fechou, mantém o original
}

function unwrapGeometry(geom) {
  if (!geom) return;
  if (geom.type === 'Polygon') {
    geom.coordinates = geom.coordinates.map(unwrapRing);
  } else if (geom.type === 'MultiPolygon') {
    geom.coordinates = geom.coordinates.map(poly => poly.map(unwrapRing));
  }
}

function ensureWorldMapRegistered() {
  if (!worldMapPromise) {
    worldMapPromise = fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then(r => {
        if (!r.ok) throw new Error('Falha ao baixar world-atlas: ' + r.status);
        return r.json();
      })
      .then(topology => {
        const geo = topojson.feature(topology, topology.objects.countries);
        geo.features = geo.features.filter(f => String(f.id) !== '010'); // remove Antártida
        geo.features.forEach(f => {
          const id = f.id != null ? String(f.id).padStart(3, '0') : null;
          const original = f.properties && f.properties.name;
          if (id) ATLAS_NAMES[id] = original;
          // o "name" da região passa a ser o código numérico
          f.properties = { ...f.properties, name: id || original };
          unwrapGeometry(f.geometry);
        });
        echarts.registerMap('world-atlas', geo);
      })
      .catch(err => {
        worldMapPromise = null;
        throw err;
      });
  }
  return worldMapPromise;
}

// Agrega os pares (Reporter x SH6) para o nível de País (todos os SH6)
function aggregateByReporter(items) {
  const map = new Map();
  for (const d of items) {
    if (!map.has(d.CD_REPORTER)) {
      map.set(d.CD_REPORTER, {
        CD_REPORTER: d.CD_REPORTER,
        nome: getReporterName(d.CD_REPORTER),
        mundo2020: 0, mundo2025: 0,
        br2020: 0, br2025: 0
      });
    }
    const r = map.get(d.CD_REPORTER);
    r.mundo2020 += d.mundo2020;
    r.mundo2025 += d.mundo2025;
    r.br2020 += d.br2020;
    r.br2025 += d.br2025;
  }

  return Array.from(map.values()).map(r => {
    const part2020 = r.mundo2020 > 0 ? r.br2020 / r.mundo2020 : 0;
    const part2025 = r.mundo2025 > 0 ? r.br2025 / r.mundo2025 : 0;
    const varPP = (part2025 - part2020) * 100;
    const crescMundo = r.mundo2020 > 0 ? (r.mundo2025 - r.mundo2020) / r.mundo2020 : 0;
    const crescBr = r.br2020 > 0 ? (r.br2025 - r.br2020) / r.br2020 : 0;
    const strategy = classify(part2020, part2025);
    return { ...r, CD_CMD: 'Todos SH6', part2020, part2025, varPP, crescMundo, crescBr, strategy };
  });
}

// Linhas exibidas: visão geral por país OU países que importaram o SH6 filtrado
function buildCountryRows(items) {
  if (!selectedSH6) return aggregateByReporter(items);
  return items
    .filter(d => d.CD_CMD === selectedSH6 && (d.mundo2020 > 0 || d.mundo2025 > 0))
    .map(d => ({ ...d, nome: getReporterName(d.CD_REPORTER) }));
}

function renderFilterBar(rows) {
  const bar = document.getElementById('sh6-filter-bar');
  const title = document.getElementById('country-view-title');
  if (!bar) return;
  if (selectedSH6) {
    const total = rows.reduce((s, r) => s + r.mundo2025, 0);
    if (title) title.textContent = `Países importadores do SH6 ${selectedSH6}`;
    bar.innerHTML = `
      <span class="inline-flex items-center gap-2 bg-cniSoft text-cniRoyal font-semibold text-xs px-3 py-1.5 rounded-full">
        <i data-lucide="filter" class="w-3.5 h-3.5"></i>
        SH6 ${selectedSH6} · ${rows.length} países · ${fmtUSD(total)} em 2025
      </span>
      <button onclick="clearSH6()" class="text-xs border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-md font-medium inline-flex items-center gap-1.5">
        <i data-lucide="x" class="w-3.5 h-3.5"></i> Limpar filtro
      </button>`;
  } else {
    if (title) title.textContent = 'Visão por País (todos os SH6)';
    bar.innerHTML = `<span class="text-xs text-slate-500">Mostrando o total de cada país. Clique em um SH6 na tabela do mapa de pizzas para ver quais países o importaram.</span>`;
  }
  if (window.lucide) lucide.createIcons();
}

function renderRanking(rows) {
  const el = document.getElementById('country-ranking');
  if (!el) return;
  rankingRows = [...rows].sort((a, b) => b.mundo2025 - a.mundo2025);
  el.innerHTML = `
    <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
      ${selectedSH6 ? 'Países que importaram este SH6' : 'Ranking de países (2025)'}
    </div>
    <div class="border border-slate-200 rounded-lg overflow-hidden">
      <table class="w-full text-[11px] text-left">
        <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
          <tr>
            <th class="px-2 py-1.5 font-semibold">País</th>
            <th class="px-2 py-1.5 font-semibold text-right">Imp. 2025</th>
            <th class="px-2 py-1.5 font-semibold text-right">Part. BR</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${rankingRows.map((r, i) => `
            <tr class="hover:bg-slate-50 cursor-pointer" onclick="pickRanking(${i})">
              <td class="px-2 py-1.5">
                <span class="inline-block w-2 h-2 rounded-full mr-1.5" style="background:${STRATEGY_COLORS[r.strategy] || '#94A3B8'}"></span>${r.nome}
              </td>
              <td class="px-2 py-1.5 text-right tabular-nums">${fmtUSD(r.mundo2025)}</td>
              <td class="px-2 py-1.5 text-right tabular-nums">${fmtPct(r.part2025)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function pickRanking(i) {
  const r = rankingRows[i];
  if (!r) return;
  selectedItem = r;
  renderDetailPanel(r);
}

async function renderQuadrantChart(items, onSelectItem) {
  await ensureWorldMapRegistered();
  chartClickHandler = onSelectItem;

  const dom = document.getElementById('quadrant-chart');
  if (!chartInstance) {
    chartInstance = echarts.init(dom);
    chartInstance.on('click', params => {
      if (params.data && params.data.raw && chartClickHandler) {
        chartClickHandler(params.data.raw);
      }
    });
  }

  const countryItems = buildCountryRows(items);
  renderFilterBar(countryItems);
  renderRanking(countryItems);

  // Mantém o painel de detalhe coerente com o modo atual
  const expected = selectedSH6 || 'Todos SH6';
  if (!selectedItem || selectedItem.CD_CMD !== expected) {
    const same = selectedItem && countryItems.find(c => c.CD_REPORTER === selectedItem.CD_REPORTER);
    const top = [...countryItems].sort((a, b) => b.mundo2025 - a.mundo2025)[0];
    const next = same || top;
    if (next) onSelectItem(next);
  }

  const seriesData = countryItems.map(d => ({
        name: toAtlasId(d.CD_REPORTER),
    value: d.mundo2025,
    raw: d,
    itemStyle: {
      areaColor: STRATEGY_COLORS[d.strategy] || '#94A3B8',
      borderColor: '#FFFFFF',
      borderWidth: 0.7
    }
  }));

  chartInstance.setOption({
    tooltip: {
      trigger: 'item',
      formatter: p => {
        if (!p.data || !p.data.raw) {
                    return `<strong>${ATLAS_NAMES[p.name] || p.name}</strong><br/><span style="color:#94A3B8">${selectedSH6 ? 'Não importou este SH6' : 'Sem dados no recorte'}</span>`;
        }
        const d = p.data.raw;
        return `
          <strong>${d.nome} (${d.CD_REPORTER})</strong><br/>
          ${selectedSH6 ? 'SH6 ' + d.CD_CMD + '<br/>' : ''}
          Estratégia: <span style="font-weight:700;color:${STRATEGY_COLORS[d.strategy]}">${d.strategy}</span><br/>
          Importações 2025: ${fmtUSD(d.mundo2025)}<br/>
          Part. Brasil 2025: ${fmtPct(d.part2025)}<br/>
          Var. Part.: ${d.varPP >= 0 ? '+' : ''}${d.varPP.toFixed(1).replace('.', ',')} p.p.
        `;
      }
    },
    series: [{
      name: 'Diversificação Comercial',
      type: 'map',
      map: 'world-atlas',
      roam: true,
      emphasis: {
        label: { show: false },
        itemStyle: { areaColor: '#1E293B', borderColor: '#FFFFFF', borderWidth: 1 }
      },
      itemStyle: { areaColor: '#F1F5F9', borderColor: '#CBD5E1', borderWidth: 0.6 },
      data: seriesData
    }]
  }, true);
}

// ---- Filtro por SH6 ----
function refreshCountryView() {
  renderQuadrantChart(aggregatedItems, (item) => {
    selectedItem = item;
    renderDetailPanel(item);
  });
  if (typeof lastCountryData !== 'undefined' && lastCountryData) {
    renderCountryDetail(lastCountryData); // atualiza o destaque da linha
  }
}

function selectSH6(cmd) {
  selectedSH6 = (selectedSH6 === cmd) ? null : cmd; // clicar de novo limpa
  refreshCountryView();
  if (selectedSH6) {
    document.getElementById('quadrant-section')?.scrollIntoView({ behavior: 'smooth' });
  }
}

function clearSH6() {
  selectedSH6 = null;
  refreshCountryView();
}

function resizeChart() {
  if (chartInstance) chartInstance.resize();
}