// Parâmetros metodológicos e paleta institucional (CNI)
const PARAMS = {
  BRASIL_CODE: '076',
  PART_ZERO: 0.0005, // 0,05%
  PART_ALTA: 0.10,   // 10,0%
  MAT_PP: 0.05,      // 0,05 p.p.
  LIM_REL: -0.05     // -5,0%
};

// Paleta de cores das classificações (alto contraste para fundo claro)
const STRATEGY_COLORS = {
  'Abertura':     '#009E73', // Verde Esmeralda
  'Consolidação': '#003B73', // Azul Marinho Profundo
  'Manutenção':   '#0072B2', // Azul Ciano / Médio
  'Recuperação':  '#D55E00'  // Laranja Âmbar
};

const STRATEGY_STYLES = {
  'Consolidação': { border: 'border-sky-200',     dot: 'bg-[#003B73]', text: 'text-[#003B73]', badge: 'bg-sky-50 text-[#003B73]',     desc: 'Participação < 10%, sem perda relevante' },
  'Manutenção':   { border: 'border-blue-200',    dot: 'bg-[#0072B2]', text: 'text-[#0072B2]', badge: 'bg-blue-50 text-[#0072B2]',    desc: 'Participação ≥ 10%, posição sustentada' },
  'Recuperação':  { border: 'border-orange-200',  dot: 'bg-[#D55E00]', text: 'text-[#D55E00]', badge: 'bg-orange-50 text-[#D55E00]',  desc: 'Recuo relativo de participação superior a 5%' },
  'Abertura':     { border: 'border-emerald-200', dot: 'bg-[#009E73]', text: 'text-[#009E73]', badge: 'bg-emerald-50 text-[#009E73]', desc: 'Presença brasileira inferior a 0,05%' },
};