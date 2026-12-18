let chartInstance = null;
let worldMapPromise = null;

// Registra UMA única vez o mapa-múndi (world-atlas) para todos os gráficos
function ensureWorldMapRegistered() {
  if (!worldMapPromise) {
    worldMapPromise = fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then(r => {
        if (!r.ok) throw new Error('Falha ao baixar world-atlas: ' + r.status);
        return r.json();
      })
      .then(topology => {
        const geoJson = topojson.feature(topology, topology.objects.countries);
        echarts.registerMap('world-atlas', geoJson);
      })
      .catch(err => {
        worldMapPromise = null; // permite tentar de novo
        throw err;
      });
  }
  return worldMapPromise;
}

// Normaliza nomes do Reporters.xlsx para os nomes do world-atlas
const NAME_MAP = {
  'USA': 'United States of America',
  'United States of America': 'United States of America',
  'United States': 'United States of America',
  'Russian Federation': 'Russia',
  'Rep. of Korea': 'South Korea',
  'Türkiye': 'Turkey',
  'Viet Nam': 'Vietnam',
  'Iran (Islamic Rep. of)': 'Iran',
  'Bolivia (Plurinational State of)': 'Bolivia',
  'United Rep. of Tanzania': 'Tanzania',
  'Czechia': 'Czechia',
  'Bosnia Herzegovina': 'Bosnia and Herz.',
  'Dominican Rep.': 'Dominican Rep.'
};

function toMapName(reporterName) {
  return NAME_MAP[reporterName] || reporterName;
}

function toMapName(reporterName) {
  return NAME_MAP[reporterName] || reporterName;
}

// Agrega os pares (Reporter x SH6) para o nível de País (Reporter) no mapa
function aggregateByReporter(items) {
  const map = new Map();
  for (const d of items) {
    if (!map.has(d.CD_REPORTER)) {
      map.set(d.CD_REPORTER, {
        CD_REPORTER: d.CD_REPORTER,
        nome: getReporterName(d.CD_REPORTER),
        mundo2020: 0, mundo2025: 0,
        br2020: 0, br2025: 0,
        sampleItem: d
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
    return {
      ...r,
      CD_CMD: 'Todos SH6',
      part2020, part2025, varPP, crescMundo, crescBr, strategy
    };
  });
}

async function renderQuadrantChart(items, onSelectItem) {
  await ensureWorldMapRegistered();

  const dom = document.getElementById('quadrant-chart');
  if (!chartInstance) {
    chartInstance = echarts.init(dom);
    chartInstance.on('click', params => {
      if (params.data && params.data.raw) {
        onSelectItem(params.data.raw);
      }
    });
  }

  const countryItems = aggregateByReporter(items);

  const seriesData = countryItems.map(d => ({
    name: toMapName(d.nome),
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
          return `<strong>${p.name}</strong><br/><span style="color:#94A3B8">Sem dados no recorte</span>`;
        }
        const d = p.data.raw;
        return `
          <strong>${d.nome} (${d.CD_REPORTER})</strong><br/>
          Estratégia: <span style="font-weight:700;color:${STRATEGY_COLORS[d.strategy]}">${d.strategy}</span><br/>
          Mercado 2025: ${fmtUSD(d.mundo2025)}<br/>
          Part. Brasil 2025: ${fmtPct(d.part2025)}<br/>
          Var. Part.: ${d.varPP >= 0 ? '+' : ''}${d.varPP.toFixed(1).replace('.', ',')} p.p.
        `;
      }
    },
        series: [{
      name: 'Diversificação Comercial',
      type: 'map',
      map: 'world-atlas',   // <-- era 'world'
      roam: true,
      emphasis: {
        label: { show: false },
        itemStyle: { areaColor: '#1E293B', borderColor: '#FFFFFF', borderWidth: 1 }
      },
      itemStyle: {
        areaColor: '#F1F5F9',
        borderColor: '#CBD5E1',
        borderWidth: 0.6
      },
      data: seriesData
    }]
  });
}

function resizeChart() {
  if (chartInstance) chartInstance.resize();
}