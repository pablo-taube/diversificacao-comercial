// =====================================================================
// Mapa "Visão por País": todos os SH6 somados, ou só os países que importaram um SH6
// Também registra o mapa-múndi (world-atlas) usado por TODOS os gráficos geográficos
// =====================================================================
let chartInstance = null;
let worldMapPromise = null;
let selectedSH6 = null;        // SH6 filtrado (null = visão geral por país)
let chartClickHandler = null;
let rankingRows = [];

const ATLAS_NAMES = {};        // id ISO numérico -> nome em inglês
const ATLAS_CENTROIDS = {};    // id ISO numérico -> [lon, lat] (centro do maior polígono)
const NO_DATA_AREA = '#EEF2F7';

// ---------- geometria: evita linhas atravessando o mapa (meridiano 180°) ----------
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
  return offset === 0 ? out : ring; // anel que não fecha (ex.: polo) é mantido
}

function unwrapGeometry(geom) {
  if (!geom) return;
  if (geom.type === 'Polygon') geom.coordinates = geom.coordinates.map(unwrapRing);
  else if (geom.type === 'MultiPolygon') geom.coordinates = geom.coordinates.map(p => p.map(unwrapRing));
}

function ringCentroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  a *= 0.5;
  if (!a) return null;
  return { area: Math.abs(a), c: [cx / (6 * a), cy / (6 * a)] };
}

function geometryCentroid(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
  let best = null;
  for (const poly of polys) {
    const r = ringCentroid(poly[0]);
    if (r && (!best || r.area > best.area)) best = r;
  }
  if (!best) return null;
  let [lon, lat] = best.c;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return [lon, lat];
}

// Registra UMA única vez o mapa-múndi. Cada região recebe como "name" o código ISO numérico.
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
          unwrapGeometry(f.geometry);
          if (id) {
            ATLAS_NAMES[id] = original;
            const c = geometryCentroid(f.geometry);
            if (c) ATLAS_CENTROIDS[id] = c;
          }
          f.properties = { ...f.properties, name: id || original };
        });
        echarts.registerMap('world-atlas', geo);
      })
      .catch(err => {
        worldMapPromise = null; // permite tentar de novo
        throw err;
      });
  }
  return worldMapPromise;
}

// ---------- dados ----------
// Agrega os pares (Reporter x SH6) para o nível de País (todos os SH6)
function aggregateByReporter(items) {
  const map = new Map();
  for (const d of items) {
    if (!map.has(d.CD_REPORTER)) {
      map.set(d.CD_REPORTER, {
        CD_REPORTER: d.CD_REPORTER,
        nome: getReporterName(d.CD_REPORTER),
        isGroup: d.isGroup,
        mundo2020: 0, mundo2025: 0, br2020: 0, br2025: 0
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
    return {
      ...r,
      CD_CMD: 'Todos SH6',
      part2020, part2025,
      varPP: (part2025 - part2020) * 100,
      crescMundo: growth(r.mundo2020, r.mundo2025),
      crescBr: growth(r.br2020, r.br2025),
      strategy: classify(part2020, part2025)
    };
  });
}

// Linhas exibidas: visão geral por país OU países que importaram o SH6 filtrado
function buildCountryRows(items) {
  if (!selectedSH6) return aggregateByReporter(items);
  return items
    .filter(d => d.CD_CMD === selectedSH6 && (d.mundo2020 > 0 || d.mundo2025 > 0))
    .map(d => ({ ...d, nome: getReporterName(d.CD_REPORTER) }));
}

// ---------- barra de filtro, ranking e seleção ----------
function renderFilterBar(rows) {
  const bar = document.getElementById('sh6-filter-bar');
  const title = document.getElementById('country-view-title');
  if (!bar) return;
  if (selectedSH6) {
    const total = rows.filter(r => !r.isGroup).reduce((s, r) => s + r.mundo2025, 0);
    if (title) title.textContent = `Países importadores do SH6 ${selectedSH6}`;
    bar.innerHTML = `
      <span class="chip chip-blue"><i data-lucide="filter" class="w-3.5 h-3.5"></i>
        SH6 ${selectedSH6} · ${rows.length} países · ${fmtUSD(total)} em 2025</span>
      <button onclick="clearSH6()" class="btn"><i data-lucide="x" class="w-3.5 h-3.5"></i> Limpar filtro</button>`;
  } else {
    if (title) title.textContent = 'Visão por País (todos os SH6)';
    bar.innerHTML = `<span class="text-xs text-slate-500">Cada país é pintado pela classificação do conjunto dos seus SH6. Clique em um SH6 na tabela do mapa de pizzas para ver quais países o importaram.</span>`;
  }
  if (window.lucide) lucide.createIcons();
}

function renderRanking(rows) {
  const el = document.getElementById('country-ranking');
  if (!el) return;
  rankingRows = [...rows].sort((a, b) => b.mundo2025 - a.mundo2025);
  el.innerHTML = `
    <div class="flex items-baseline justify-between mb-2">
      <div class="eyebrow">${selectedSH6 ? 'Países que importaram este SH6' : 'Ranking de países · 2025'}</div>
      <span class="text-[11px] text-slate-400">${rankingRows.length} países</span>
    </div>
    <div class="border border-slate-200 rounded-xl overflow-hidden">
      <div class="max-h-[340px] overflow-y-auto">
        <table class="data-table compact">
          <thead><tr><th>País</th><th class="num">Imp. 2025</th><th class="num">Part. BR</th></tr></thead>
          <tbody>
            ${rankingRows.map((r, i) => `
              <tr class="row-click ranking-row" data-reporter="${r.CD_REPORTER}" onclick="pickRanking(${i})">
                <td><span class="dot" style="background:${STRATEGY_COLORS[r.strategy] || '#94A3B8'}"></span>${escapeHtml(r.nome)}${r.isGroup ? ' <span class="tag">bloco</span>' : ''}</td>
                <td class="num">${fmtUSD(r.mundo2025)}</td>
                <td class="num">${fmtPct(r.part2025)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
  highlightRankingRow();
}

// Seleciona o país: atualiza o painel de detalhe, sem mudar de página
function pickRanking(i) {
  const r = rankingRows[i];
  if (!r) return;
  selectedItem = r;
  renderDetailPanel(r); // já chama highlightRankingRow()
}

function highlightRankingRow() {
  const code = selectedItem && selectedItem.CD_REPORTER;
  document.querySelectorAll('#country-ranking .ranking-row').forEach(tr => {
    tr.classList.toggle('row-selected', tr.dataset.reporter === code);
  });
}

// ---------- mapa ----------
async function renderQuadrantChart(items, onSelectItem) {
  const dom = document.getElementById('quadrant-chart');
  try {
    await ensureWorldMapRegistered();
  } catch (err) {
    showMapError(dom, err);
    return;
  }
  chartClickHandler = onSelectItem;

  if (!chartInstance) {
    dom.innerHTML = '';
    chartInstance = echarts.init(dom);
    chartInstance.on('click', params => {
      if (params.data && params.data.raw && chartClickHandler) chartClickHandler(params.data.raw);
    });
  }

  const rows = buildCountryRows(items);
  renderFilterBar(rows);
  renderRanking(rows);

  // Mantém o país selecionado (com números atualizados) ou escolhe o maior mercado
  const prev = selectedItem;
  let next = prev && rows.find(r => r.CD_REPORTER === prev.CD_REPORTER);
  if (!next) next = [...rows].filter(r => !r.isGroup).sort((a, b) => b.mundo2025 - a.mundo2025)[0];
  if (next) onSelectItem(next);

  const seriesData = rows
    .filter(d => toAtlasId(d.CD_REPORTER) in ATLAS_NAMES)
    .map(d => {
      const color = STRATEGY_COLORS[d.strategy] || '#94A3B8';
      return {
        name: toAtlasId(d.CD_REPORTER),
        value: d.mundo2025,
        raw: d,
        itemStyle: { areaColor: color, borderColor: '#FFFFFF', borderWidth: 0.7 },
        emphasis: { itemStyle: { areaColor: color, borderColor: '#0F172A', borderWidth: 1.6 } }
      };
    });

  chartInstance.setOption({
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: p => {
        if (!p.data || !p.data.raw) {
          return `<strong>${escapeHtml(ATLAS_NAMES[p.name] || p.name)}</strong><br/><span style="color:#94A3B8">${selectedSH6 ? 'Não importou este SH6' : 'Sem dados no recorte'}</span>`;
        }
        const d = p.data.raw;
        return `
          <strong>${escapeHtml(d.nome)} (${d.CD_REPORTER})</strong><br/>
          ${selectedSH6 ? 'SH6 ' + d.CD_CMD + '<br/>' : ''}
          Classificação: <span style="font-weight:700;color:${STRATEGY_COLORS[d.strategy]}">${d.strategy}</span><br/>
          Importações 2025: ${fmtUSD(d.mundo2025)}<br/>
          Part. Brasil 2025: ${fmtPct(d.part2025)}<br/>
          Var. Part.: ${fmtPP(d.varPP)}
        `;
      }
    },
    toolbox: {
      show: true, right: 8, top: 8, itemSize: 14,
      feature: {
        restore: { title: 'Restaurar zoom' },
        saveAsImage: { title: 'Salvar imagem', pixelRatio: 2, name: 'radar-diversificacao-paises' }
      }
    },
    series: [{
      name: 'Diversificação Comercial',
      type: 'map',
      map: 'world-atlas',
      roam: true,
      scaleLimit: { min: 1, max: 12 },
      selectedMode: false,
      label: { show: false },
      emphasis: { label: { show: false } },
      itemStyle: { areaColor: NO_DATA_AREA, borderColor: '#CBD5E1', borderWidth: 0.6 },
      data: seriesData
    }]
  }, true);
}

// ---------- filtro por SH6 ----------
function refreshCountryView() {
  renderQuadrantChart(aggregatedItems, onSelectCountryItem);
  if (typeof lastCountryData !== 'undefined' && lastCountryData) {
    renderCountryDetail(lastCountryData); // atualiza o destaque da linha
  }
}

function selectSH6(cmd) {
  selectedSH6 = (selectedSH6 === cmd) ? null : cmd; // clicar de novo limpa
  refreshCountryView();
  if (selectedSH6) {
    document.getElementById('quadrant-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function clearSH6() {
  selectedSH6 = null;
  refreshCountryView();
}

function resizeChart() {
  if (chartInstance) chartInstance.resize();
}