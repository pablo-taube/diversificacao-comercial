let mapChartInstance = null;
let lastCountryData = null;

const MAP_COLORS = {
  'Abertura': '#009E73',
  'Consolidação': '#F59E0B',
  'Manutenção': '#003B73',
  'Recuperação': '#991B1B'
};

// Coordenadas (lon, lat) dos principais códigos UN Comtrade / ISO-3 numéricos
const COUNTRY_COORDS = {
  '842': [-98.5, 39.8],   // Estados Unidos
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

// Aliases: códigos do UN Comtrade que diferem do ISO numérico
COUNTRY_COORDS['251'] = COUNTRY_COORDS['250']; // França
COUNTRY_COORDS['381'] = COUNTRY_COORDS['380']; // Itália
COUNTRY_COORDS['579'] = COUNTRY_COORDS['578']; // Noruega
COUNTRY_COORDS['757'] = COUNTRY_COORDS['756']; // Suíça
COUNTRY_COORDS['699'] = COUNTRY_COORDS['356']; // Índia

// Agrupa aggregatedItems por CD_REPORTER
function groupItemsByCountry(items) {
  const byCountry = new Map();
  for (const d of items) {
    const code = String(d.CD_REPORTER).padStart(3, '0');
    if (!byCountry.has(code)) {
      byCountry.set(code, {
        code,
        name: getReporterName(d.CD_REPORTER),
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

// Renderiza o painel lateral com a lista de SH6 do país clicado
function renderCountryDetail(countryData) {
  const container = document.getElementById('country-map-detail');
  if (!container || !countryData) return;
  lastCountryData = countryData;

  const order = ['Abertura', 'Manutenção', 'Consolidação', 'Recuperação'];
  const grouped = order.map(cat => ({
    cat,
    list: countryData.items
      .filter(i => i.strategy === cat)
      .sort((a, b) => b.mundo2025 - a.mundo2025)
  })).filter(g => g.list.length > 0);

  container.innerHTML = `
    <div class="mb-4 pb-3 border-b border-slate-200">
      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">CD_REPORTER ${countryData.code}</div>
      <h4 class="text-lg font-extrabold text-slate-900">${countryData.name}</h4>
      <div class="flex flex-wrap gap-2 mt-2 text-[11px]">
        ${order.map(cat => {
          const n = countryData.counts[cat] || 0;
          if (!n) return '';
          return `<span class="px-2 py-0.5 rounded-full text-white font-semibold" style="background:${MAP_COLORS[cat]}">${cat}: ${n}</span>`;
        }).join('')}
      </div>
      <p class="text-[11px] text-slate-400 mt-2">Clique em um SH6 para ver quais países o importaram.</p>
    </div>

    <div class="space-y-4">
      ${grouped.map(g => `
        <div>
          <div class="flex items-center gap-2 text-xs font-bold mb-1.5" style="color:${MAP_COLORS[g.cat]}">
            <span class="w-2 h-2 rounded-full" style="background:${MAP_COLORS[g.cat]}"></span>
            ${g.cat} (${g.list.length} SH6)
          </div>
          <div class="overflow-x-auto border border-slate-200 rounded-lg">
            <table class="w-full text-[11px] text-left">
              <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th class="px-2 py-1.5 font-semibold">SH6</th>
                  <th class="px-2 py-1.5 font-semibold text-right">Imp. 2020</th>
                  <th class="px-2 py-1.5 font-semibold text-right">Imp. 2025</th>
                  <th class="px-2 py-1.5 font-semibold text-right">Sh. 2020</th>
                  <th class="px-2 py-1.5 font-semibold text-right">Sh. 2025</th>
                  <th class="px-2 py-1.5 font-semibold text-right">Cresc. Merc.</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${g.list.map(item => `
                  <tr class="cursor-pointer ${selectedSH6 === item.CD_CMD ? 'bg-cniSoft' : 'hover:bg-slate-50'}"
                      onclick="selectSH6('${item.CD_CMD}')" title="Ver países que importaram o SH6 ${item.CD_CMD}">
                    <td class="px-2 py-1.5 font-mono font-semibold ${selectedSH6 === item.CD_CMD ? 'text-cniRoyal' : 'text-slate-800'}">${item.CD_CMD}</td>
                    <td class="px-2 py-1.5 text-right tabular-nums">${fmtUSD(item.mundo2020)}</td>
                    <td class="px-2 py-1.5 text-right tabular-nums">${fmtUSD(item.mundo2025)}</td>
                    <td class="px-2 py-1.5 text-right tabular-nums">${fmtPct(item.part2020)}</td>
                    <td class="px-2 py-1.5 text-right tabular-nums">${fmtPct(item.part2025)}</td>
                    <td class="px-2 py-1.5 text-right tabular-nums font-semibold ${item.crescMundo >= 0 ? 'text-emerald-600' : 'text-rose-600'}">
                      ${fmtPct(item.crescMundo, true)}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// Renderiza o mapa mundial com gráficos de pizza
async function renderWorldPieMap(items) {
  const el = document.getElementById('world-pie-map');
  if (!el) return;

  try {
    await ensureWorldMapRegistered(); // definido em chart.js
  } catch (err) {
    console.error(err);
    el.innerHTML = '<div style="padding:24px;color:#991B1B;font-size:13px">Não foi possível carregar o mapa-múndi (world-atlas). Verifique a conexão.</div>';
    return;
  }

  if (!mapChartInstance) {
    mapChartInstance = echarts.init(el);
    mapChartInstance.on('click', (params) => {
      if (params.data && params.data._countryData) {
        renderCountryDetail(params.data._countryData);
      }
    });
  }

  const countries = groupItemsByCountry(items);
  const maxTotal = Math.max(...countries.map(c => c.total2025), 1);

  const pieSeries = countries
    .filter(c => COUNTRY_COORDS[c.code])
    .map(c => {
      const ratio = Math.sqrt(c.total2025 / maxTotal);
      const radius = Math.max(8, Math.min(26, 8 + ratio * 18));
      return {
        name: c.name,
        type: 'pie',
        coordinateSystem: 'geo',
        center: COUNTRY_COORDS[c.code],
        radius: radius,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: '#ffffff', borderWidth: 1 },
        tooltip: {
          trigger: 'item',
          formatter: (p) => `
            <div style="font-size:12px">
              <strong>${c.name}</strong><br/>
              ${p.name}: <strong>${p.value} SH6</strong> (${p.percent}%)<br/>
              <span style="color:#64748b">Imp. 2025: ${fmtUSD(c.total2025)}</span>
            </div>`
        },
        data: Object.entries(c.counts)
          .filter(([, count]) => count > 0)
          .map(([cat, count]) => ({
            name: cat,
            value: count,
            itemStyle: { color: MAP_COLORS[cat] },
            _countryData: c
          }))
      };
    });

  mapChartInstance.setOption({
    backgroundColor: '#e2e8f0',
    tooltip: { trigger: 'item' },
    geo: {
      map: 'world-atlas',
      roam: true,
      zoom: 1.2,
      itemStyle: { areaColor: '#f8fafc', borderColor: '#cbd5e1' },
      emphasis: {
        itemStyle: { areaColor: '#f1f5f9' },
        label: { show: false }
      }
    },
    series: pieSeries
  }, true);
}

function resizeWorldMap() {
  if (mapChartInstance) mapChartInstance.resize();
}