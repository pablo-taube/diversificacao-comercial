let rawData = [];
let dimPaises = { reporters: {}, partners: {} };

// Funções auxiliares para traduzir códigos numéricos em nomes oficiais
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

const SQL_REFERENCE = `-- Lê o arquivo único pré-agregado pelo Python
SELECT
  LPAD(CAST(CD_CMD AS VARCHAR), 6, '0')      AS CD_CMD,
  LPAD(CAST(CD_REPORTER AS VARCHAR), 3, '0') AS CD_REPORTER,
  LPAD(CAST(CD_PARTNER AS VARCHAR), 3, '0')  AS CD_PARTNER,
  CAST(NR_YEAR AS INTEGER)                   AS NR_YEAR,
  COALESCE(VL_CIF, 0)                        AS VL_CIF,
  COALESCE(VL_FOB, 0)                        AS VL_FOB
FROM 'fato_comercio_sh6.parquet';`;

async function loadParquetData() {
  // 1. Carrega dicionário de países (Reporters e Partners)
  const dimResp = await fetch('./data/dim_paises.json');
  if (dimResp.ok) {
    dimPaises = await dimResp.json();
    console.log('Dicionário dim_paises.json carregado!');
  }

  // 2. Carrega DuckDB-Wasm e o arquivo Parquet
  const duckdbModule = await import('https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm');
  const bundle = await duckdbModule.selectBundle(duckdbModule.getJsDelivrBundles());
  const worker_url = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' })
  );

  const worker = new Worker(worker_url);
  const db = new duckdbModule.AsyncDuckDB(new duckdbModule.ConsoleLogger(), worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(worker_url);

  const response = await fetch('./data/fato_comercio_sh6.parquet');
  if (!response.ok) {
    throw new Error('Não foi possível encontrar ./data/fato_comercio_sh6.parquet');
  }
  const buffer = await response.arrayBuffer();
  await db.registerFileBuffer('fato_comercio_sh6.parquet', new Uint8Array(buffer));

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