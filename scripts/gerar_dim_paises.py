import json
import pandas as pd

def limpar_codigo(serie):
    return (
        serie.astype(str)
        .str.strip()
        .str.replace(r"\.0$", "", regex=True)
        .str.zfill(3)
    )

# 1. Lê as planilhas originais
df_rep = pd.read_excel("data/Reporters.xlsx", sheet_name="Reporters")
df_par = pd.read_excel("data/Partners.xlsx", sheet_name="Partners")

# 2. Monta dicionário de Reporters
reporters = {}
for _, r in df_rep.iterrows():
    cod = limpar_codigo(pd.Series([r["reporterCode"]])).iloc[0]
    reporters[cod] = {
        "nome": str(r["reporterDesc"]).strip(),
        "nome_ue": str(r["ReporterDesc_UE"]).strip(),
        "iso2": str(r["reporterCodeIsoAlpha2"]).strip() if pd.notna(r["reporterCodeIsoAlpha2"]) else "",
        "iso3": str(r["reporterCodeIsoAlpha3"]).strip() if pd.notna(r["reporterCodeIsoAlpha3"]) else "",
        "is_group": bool(r["isGroup_Reporter"]) if "isGroup_Reporter" in r and pd.notna(r["isGroup_Reporter"]) else False
    }

# 3. Monta dicionário de Partners
partners = {}
for _, p in df_par.iterrows():
    cod = limpar_codigo(pd.Series([p["PartnerCode"]])).iloc[0]
    partners[cod] = {
        "nome": str(p["PartnerDesc"]).strip(),
        "nome_ue": str(p["PartnerDesc_UE"]).strip(),
        "iso2": str(p["PartnerCodeIsoAlpha2"]).strip() if pd.notna(p["PartnerCodeIsoAlpha2"]) else "",
        "iso3": str(p["PartnerCodeIsoAlpha3"]).strip() if pd.notna(p["PartnerCodeIsoAlpha3"]) else "",
        "is_group": bool(p["isGroup_Partner"]) if "isGroup_Partner" in p and pd.notna(p["isGroup_Partner"]) else False
    }

# 4. Salva na pasta /data
saida = {"reporters": reporters, "partners": partners}
with open("data/dim_paises.json", "w", encoding="utf-8") as f:
    json.dump(saida, f, ensure_ascii=False, indent=2)

print(f"Gerado data/dim_paises.json: {len(reporters)} reporters e {len(partners)} partners!")