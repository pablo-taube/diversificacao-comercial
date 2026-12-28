// Parâmetros metodológicos e paleta institucional (CNI)
const PARAMS = {
  BRASIL_CODE: '076',
  PART_ZERO: 0.0005, // 0,05%
  PART_ALTA: 0.10,   // 10,0%
  MAT_PP: 0.05,      // 0,05 p.p.
  LIM_REL: -0.05     // -5,0%
};

// Ordem de exibição das classificações (legendas, cards, listas)
const STRATEGY_ORDER = ['Abertura', 'Consolidação', 'Manutenção', 'Recuperação'];

// Paleta ÚNICA usada em mapa de pizzas, mapa por país, legendas, cards e tabelas
const STRATEGY_COLORS = {
  'Abertura':     '#009E73', // verde
  'Consolidação': '#F59E0B', // âmbar
  'Manutenção':   '#003B73', // azul-marinho
  'Recuperação':  '#B91C1C'  // vermelho
};
const MAP_COLORS = STRATEGY_COLORS; // alias de compatibilidade

// Classes Tailwind por classificação (texto sempre com contraste suficiente)
const STRATEGY_STYLES = {
  'Abertura':     { border: 'border-emerald-200', dot: 'bg-[#009E73]', text: 'text-emerald-700', badge: 'bg-emerald-50 text-emerald-700', bar: 'bg-[#009E73]' },
  'Consolidação': { border: 'border-amber-200',   dot: 'bg-[#F59E0B]', text: 'text-amber-700',   badge: 'bg-amber-50 text-amber-700',     bar: 'bg-[#F59E0B]' },
  'Manutenção':   { border: 'border-blue-200',    dot: 'bg-[#003B73]', text: 'text-[#003B73]',   badge: 'bg-blue-50 text-[#003B73]',      bar: 'bg-[#003B73]' },
  'Recuperação':  { border: 'border-red-200',     dot: 'bg-[#B91C1C]', text: 'text-red-700',     badge: 'bg-red-50 text-red-700',         bar: 'bg-[#B91C1C]' }
};

// Descrições geradas a partir de PARAMS: nunca ficam desatualizadas em relação à regra
const _pct = (v, d = 2) => (v * 100).toFixed(d).replace('.', ',') + '%';
function strategyDesc(cat) {
  switch (cat) {
    case 'Abertura':     return `Presença brasileira abaixo de ${_pct(PARAMS.PART_ZERO)} em 2020 e em 2025`;
    case 'Consolidação': return `Participação abaixo de ${_pct(PARAMS.PART_ALTA, 0)}, sem perda relevante`;
    case 'Manutenção':   return `Participação de ${_pct(PARAMS.PART_ALTA, 0)} ou mais, sem perda relevante`;
    case 'Recuperação':  return `Queda de ${String(PARAMS.MAT_PP).replace('.', ',')} p.p. ou mais e recuo relativo de ${_pct(-PARAMS.LIM_REL, 0)} ou mais`;
    default: return '';
  }
}

// Códigos UN Comtrade que diferem do ISO numérico usado pelo mapa (world-atlas)
const COMTRADE_TO_ISO = {
  '842': '840', // EUA
  '841': '840', // EUA + Porto Rico (histórico)
  '251': '250', // França
  '381': '380', // Itália
  '579': '578', // Noruega
  '757': '756', // Suíça
  '699': '356', // Índia
  '490': '158'  // "Other Asia, nes" (Taiwan)
};

function toAtlasId(code) {
  const c = String(code).padStart(3, '0');
  return COMTRADE_TO_ISO[c] || c;
}