import pandas as pd

# Substitua pelo caminho da sua base original (CSV ou XLSX)
df = pd.read_csv(
    "base_bruta.csv",
    dtype={
        "CD_CMD": str,
        "CD_REPORTER": str,
        "CD_PARTNER": str,
        "CD_PARTNER2": str,
        "CD_FLOW": str,
    }
)

# Garante exatamente 6 dígitos em CD_CMD preservando zeros à esquerda
df["CD_CMD"] = df["CD_CMD"].str.strip().str.zfill(6)

# Exporta compactado para a pasta /data do site
df.to_parquet("data/fato_comercio_sh6.parquet", index=False, compression="zstd")
print("Arquivo data/fato_comercio_sh6.parquet gerado com sucesso!")