-- Lê o arquivo único já filtrado (CD_FLOW = 'M') e pré-agregado pelo Python
SELECT
  LPAD(CAST(CD_CMD AS VARCHAR), 6, '0')      AS CD_CMD,
  LPAD(CAST(CD_REPORTER AS VARCHAR), 3, '0') AS CD_REPORTER,
  LPAD(CAST(CD_PARTNER AS VARCHAR), 3, '0')  AS CD_PARTNER,
  CAST(NR_YEAR AS INTEGER)                   AS NR_YEAR,
  COALESCE(VL_CIF, 0)                        AS VL_CIF,
  COALESCE(VL_FOB, 0)                        AS VL_FOB
FROM 'fato_comercio_sh6.parquet';