"""Gera data/dim_paises.json a partir de data/Reporters.xlsx e data/Partners.xlsx.

Roda de qualquer pasta: os caminhos são resolvidos a partir da raiz do projeto
(a pasta acima de /scripts). Uso:  py scripts\\gerar_dim_paises.py
"""
import json
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DATA = RAIZ / "data"


def cod3(valor):
    """Código com 3 dígitos e zeros à esquerda (ex.: 76 -> '076')."""
    return str(int(float(valor))).zfill(3)


def texto(valor):
    return "" if pd.isna(valor) else str(valor).strip()


def eh_grupo(valor):
    """isGroup pode vir como True/False ou como texto (ex.: 'WORLD')."""
    if pd.isna(valor):
        return False
    if isinstance(valor, str):
        return valor.strip().upper() not in ("", "FALSE", "0", "NAO", "NÃO")
    return bool(valor)


def montar(df, col_cod, col_nome, col_ue, col_iso2, col_iso3, col_grupo):
    saida = {}
    for _, r in df.iterrows():
        if pd.isna(r[col_cod]):
            continue
        saida[cod3(r[col_cod])] = {
            "nome": texto(r[col_nome]),
            "nome_ue": texto(r[col_ue]) or texto(r[col_nome]),
            "iso2": texto(r[col_iso2]),
            "iso3": texto(r[col_iso3]),
            "is_group": eh_grupo(r[col_grupo]),
        }
    return saida


df_rep = pd.read_excel(DATA / "Reporters.xlsx", sheet_name="Reporters")
df_par = pd.read_excel(DATA / "Partners.xlsx", sheet_name="Partners")

reporters = montar(df_rep, "reporterCode", "reporterDesc", "ReporterDesc_UE",
                   "reporterCodeIsoAlpha2", "reporterCodeIsoAlpha3", "isGroup_Reporter")
partners = montar(df_par, "PartnerCode", "PartnerDesc", "PartnerDesc_UE",
                  "PartnerCodeIsoAlpha2", "PartnerCodeIsoAlpha3", "isGroup_Partner")

destino = DATA / "dim_paises.json"
with open(destino, "w", encoding="utf-8") as f:
    json.dump({"reporters": reporters, "partners": partners}, f, ensure_ascii=False, indent=2)

print(f"Gerado {destino}: {len(reporters)} reporters e {len(partners)} partners!")