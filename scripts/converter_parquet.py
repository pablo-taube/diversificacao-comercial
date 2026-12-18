import pandas as pd

# 1. Lê os dois arquivos Parquet existentes
df_2020 = pd.read_parquet("data/Importacoes_Todos_Quadrantes_2020.parquet")
df_2025 = pd.read_parquet("data/Importacoes_Todos_Quadrantes_2025.parquet")

# Garante a identificação do ano caso não esteja preenchida
df_2020["NR_YEAR"] = 2020
df_2025["NR_YEAR"] = 2025

# 2. Empilha (concatena) os dois anos
df = pd.concat([df_2020, df_2025], ignore_index=True)

# 3. Filtra apenas importações (CD_FLOW = 'M')
df = df[df["CD_FLOW"].astype(str).str.strip() == "M"].copy()

# 4. Garante tipagem correta: códigos como texto sem ".0" e com zeros à esquerda
for col in ["CD_CMD", "CD_REPORTER", "CD_PARTNER", "CD_PARTNER2", "CD_FLOW"]:
    if col in df.columns:
        df[col] = (
            df[col]
            .astype(str)
            .str.strip()
            .str.replace(r"\.0$", "", regex=True)
        )

df["CD_CMD"] = df["CD_CMD"].str.zfill(6)
df["CD_REPORTER"] = df["CD_REPORTER"].str.zfill(3)
df["CD_PARTNER"] = df["CD_PARTNER"].str.zfill(3)

df["CD_CMD"] = df["CD_CMD"].str.zfill(6)

# 5. Agrega por (NR_YEAR, CD_REPORTER, CD_PARTNER, CD_CMD) para reduzir drasticamente o tamanho
df_agg = (
    df.groupby(["NR_YEAR", "CD_REPORTER", "CD_PARTNER", "CD_CMD"], as_index=False)
    .agg(
        VL_CIF=("VL_CIF", "sum"),
        VL_FOB=("VL_FOB", "sum"),
        VL_WGT_NET=("VL_WGT_NET", "sum"),
    )
)

# 6. Exporta o arquivo único compactado para o site
df_agg.to_parquet("data/fato_comercio_sh6.parquet", index=False, compression="zstd")
print(f"Base unificada gerada com {len(df_agg):,} linhas em data/fato_comercio_sh6.parquet!")