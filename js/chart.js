let chartInstance = null;

function renderQuadrantChart(items, onSelectItem) {
  const dom = document.getElementById('quadrant-chart');
  if (!chartInstance) {
    chartInstance = echarts.init(dom);
    chartInstance.on('click', params => {
      if (params.data && params.data.raw) {
        onSelectItem(params.data.raw);
      }
    });
  }

  const seriesData = items.map(d => ({
    name: `Rep ${d.CD_REPORTER} | SH6 ${d.CD_CMD}`,
    value: [(d.crescMundo * 100).toFixed(1), (d.crescBr * 100).toFixed(1), d.mundo2025],
    raw: d,
    itemStyle: {
      color: STRATEGY_COLORS[d.strategy] || '#64748B',
      opacity: 0.85,
      borderColor: '#FFFFFF',
      borderWidth: 1.5
    }
  }));

  chartInstance.setOption({
    grid: { left: 55, right: 25, top: 30, bottom: 50 },
    tooltip: {
      trigger: 'item',
      formatter: p => {
        const d = p.data.raw;
        return `<strong>CD_CMD: ${d.CD_CMD}</strong><br/>CD_REPORTER: ${d.CD_REPORTER}<br/>Mercado 2025: ${fmtUSD(d.mundo2025)}<br/>Cresc. Mundo: ${fmtPct(d.crescMundo, true)}<br/>Cresc. Brasil: ${fmtPct(d.crescBr, true)}`;
      }
    },
    xAxis: {
      name: 'Cresc. Demanda Mundial (%)',
      nameLocation: 'middle',
      nameGap: 30,
      splitLine: { lineStyle: { type: 'dashed', color: '#E2E8F0' } },
      axisLine: { lineStyle: { color: '#94A3B8' } }
    },
    yAxis: {
      name: 'Cresc. Brasil (%)',
      nameLocation: 'middle',
      nameGap: 40,
      splitLine: { lineStyle: { type: 'dashed', color: '#E2E8F0' } },
      axisLine: { lineStyle: { color: '#94A3B8' } }
    },
    series: [{
      type: 'scatter',
      symbolSize: val => Math.max(22, Math.min(60, Math.sqrt(val[2] / 1e8) * 6)),
      data: seriesData
    }]
  });
}

function resizeChart() {
  if (chartInstance) chartInstance.resize();
}