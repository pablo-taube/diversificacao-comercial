// Query de referência (exibida na aba "Motor DuckDB / Dados")
const SQL_REFERENCE = `-- Lê o arquivo único pré-agregado pelo Python
SELECT
  LPAD(CAST(CD_CMD AS VARCHAR), 6, '0') AS CD_CMD,
  CAST(CD_REPORTER AS VARCHAR)          AS CD_REPORTER,
  CAST(CD_PARTNER AS VARCHAR)           AS CD_PARTNER,
  CAST(NR_YEAR AS INTEGER)              AS NR_YEAR,
  COALESCE(VL_CIF, 0)                   AS VL_CIF,
  COALESCE(VL_FOB, 0)                   AS VL_FOB
FROM 'fato_comercio_sh6.parquet';`;

let rawData = [];

// Carrega o arquivo .parquet real via DuckDB-Wasm no navegador
async function loadParquetData() {
  const duckdbModule = await import('https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm');

  const JSDELIVR_BUNDLES = duckdbModule.getJsDelivrBundles();
  const bundle = await duckdbModule.selectBundle(JSDELIVR_BUNDLES);
  const worker_url = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' })
  );

  const worker = new Worker(worker_url);
  const logger = new duckdbModule.ConsoleLogger();
  const db = new duckdbModule.AsyncDuckDB(logger, worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(worker_url);

  // Registra o arquivo Parquet da pasta /data
  const response = await fetch('./data/fato_comercio_sh6.parquet');
  if (!response.ok) {
    throw new Error('Não foi possível encontrar ./data/fato_comercio_sh6.parquet');
  }
  const buffer = await response.arrayBuffer();
  await db.registerFileBuffer('fato_comercio_sh6.parquet', new Uint8Array(buffer));

  const conn = await db.connect();
  const result = await conn.query(SQL_REFERENCE);

  // Converte o resultado do DuckDB para array de objetos JS
  rawData = result.toArray().map(row => ({
    NR_YEAR: Number(row.NR_YEAR),
    CD_REPORTER: String(row.CD_REPORTER),
    CD_PARTNER: String(row.CD_PARTNER),
    CD_CMD: String(row.CD_CMD).padStart(6, '0'),
    VL_CIF: Number(row.VL_CIF),
    VL_FOB: Number(row.VL_FOB)
  }));

  await conn.close();
  console.log(`DuckDB-Wasm carregou ${rawData.length.toLocaleString('pt-BR')} registros reais!`);
}