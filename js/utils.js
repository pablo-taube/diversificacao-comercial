// Utilitários compartilhados: formatação, HTML seguro, CSV

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const fmtUSD = (v) => {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return `US$ ${(v / 1e9).toFixed(2).replace('.', ',')} Bi`;
  if (a >= 1e6) return `US$ ${(v / 1e6).toFixed(1).replace('.', ',')} Mi`;
  if (a >= 1e3) return `US$ ${(v / 1e3).toFixed(1).replace('.', ',')} mil`;
  return `US$ ${Math.round(v).toLocaleString('pt-BR')}`;
};

// Participações pequenas (< 1%) ganham 2 casas para não aparecerem como "0,0%"
const fmtPct = (v, sign = false) => {
  if (v == null || !isFinite(v)) return '—';
  const digits = v !== 0 && Math.abs(v) < 0.01 ? 2 : 1;
  const s = sign && v > 0 ? '+' : '';
  return `${s}${(v * 100).toFixed(digits).replace('.', ',')}%`;
};

const fmtPP = (v) => {
  if (v == null || !isFinite(v)) return '—';
  const digits = v !== 0 && Math.abs(v) < 0.1 ? 2 : 1;
  const txt = Math.abs(v).toFixed(digits).replace('.', ',');
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${txt} p.p.`;
};

const fmtAxisUSD = (v) => {
  if (v >= 1e9) return `${(v / 1e9).toFixed(1).replace('.', ',')} Bi`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(0)} Mi`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(0)} mil`;
  return String(v);
};

// Crescimento indefinido (base zero) vira null e é exibido como "—"
const growth = (from, to) => (from > 0 ? (to - from) / from : null);

// Classe de cor (definida em styles.css): verde, vermelho ou neutro
const trendClass = (v) => (v == null || !isFinite(v) || v === 0 ? 'flat' : v > 0 ? 'pos' : 'neg');

function showMapError(el, err) {
  console.error(err);
  el.innerHTML = `<div class="h-full flex items-center justify-center text-center text-sm text-rose-700 px-6">
    Não foi possível carregar o mapa-múndi (world-atlas). Verifique a conexão e recarregue a página.</div>`;
}

// ---------- CSV (Excel pt-BR: separador ";", vírgula decimal, BOM para acentos) ----------
const asText = (code) => `="${code}"`; // preserva zeros à esquerda no Excel

function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  const s = String(v);
  if (/^="\d+"$/.test(s)) return s;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSV(filename, header, rows) {
  const text = [header.join(';'), ...rows.map(r => r.map(csvCell).join(';'))].join('\r\n');
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}