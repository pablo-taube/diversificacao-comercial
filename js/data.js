let rawData = [];
let dimPaises = { reporters: {}, partners: {} };
let dimPaisesStatus = { ok: false, error: null };

// Funções auxiliares para traduzir códigos numéricos em nomes
function getReporterName(code) {
  const c = String(code).padStart(3, '0');
  return dimPaises.reporters[c]?.nome || `Código ${c}`;
}

function getPartnerName(code) {
  const c = String(code).padStart(3, '0');
  return dimPaises.partners[c]?.nome || `Código ${c}`;
}

function getReporterIso3(code) {
  const c = String(code).padStart(3, '0');
  return dimPaises.reporters[c]?.iso3 || '';
}

// Blocos/agregados (ex.: União Europeia) se sobrepõem aos países-membros
function isGroupReporter(code) {
  return !!dimPaises.reporters[String(code).padStart(3, '0')]?.is_group;
}

function isGroupPartner(code) {
  return !!dimPaises.partners[String(code).padStart(3, '0')]?.is_group;
}

const SQL_REFERENCE = `-- Lê o arquivo único pré-agregado pelo Python
SELECT
  LPAD(CAST(CD_CMD AS VARCHAR), 6, '0')      AS CD_CMD,
  LPAD(CAST(CD_REPORTER AS VARCHAR), 3, '0') AS CD_REPORTER,
  LPAD(CAST(CD_PARTNER AS VARCHAR), 3, '0')  AS CD_PARTNER,
  CAST(NR_YEAR AS INTEGER)                   AS NR_YEAR,
  COALESCE(VL_CIF, 0)                        AS VL_CIF,
  COALESCE(VL_FOB, 0)                        AS VL_FOB
FROM 'fato_comercio_sh6.parquet';`;

async function loadDimPaises() {
  try {
    const resp = await fetch('./data/dim_paises.json', { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    dimPaises = await resp.json();
    dimPaisesStatus = { ok: true, error: null };
  } catch (err) {
    dimPaisesStatus = { ok: false, error: String(err.message || err) };
    console.warn('dim_paises.json indisponível:', err);
  }
}

async function loadParquetData(onStatus = () => {}) {
  onStatus('Carregando dicionário de países…');
  await loadDimPaises();

  onStatus('Iniciando o motor DuckDB-Wasm…');
  const duckdbModule = await import('https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm');
  const bundle = await duckdbModule.selectBundle(duckdbModule.getJsDelivrBundles());
  const worker_url = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' })
  );

  const worker = new Worker(worker_url);
  const db = new duckdbModule.AsyncDuckDB(new duckdbModule.ConsoleLogger(), worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(worker_url);

  onStatus('Baixando a base Parquet…');
  const response = await fetch('./data/fato_comercio_sh6.parquet');
  if (!response.ok) {
    throw new Error(`Não foi possível carregar ./data/fato_comercio_sh6.parquet (HTTP ${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  await db.registerFileBuffer('fato_comercio_sh6.parquet', new Uint8Array(buffer));

  onStatus('Lendo os registros…');
  const conn = await db.connect();
  const result = await conn.query(SQL_REFERENCE);

  rawData = result.toArray().map(row => ({
    NR_YEAR: Number(row.NR_YEAR),
    CD_REPORTER: String(row.CD_REPORTER).padStart(3, '0'),
    CD_PARTNER: String(row.CD_PARTNER).padStart(3, '0'),
    CD_CMD: String(row.CD_CMD).padStart(6, '0'),
    VL_CIF: Number(row.VL_CIF),
    VL_FOB: Number(row.VL_FOB)
  }));

  await conn.close();
  console.log(`DuckDB-Wasm carregou ${rawData.length.toLocaleString('pt-BR')} registros!`);
}