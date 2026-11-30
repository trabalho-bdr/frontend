from fastapi import HTTPException
from questions.shared.statistics import correlation
from questions.shared.repository import municipal_data
from core.sql import query_sql
from core.config import DB


def calculate(f, context, metric, target):
    read = context.query
    rows = municipal_data(f, read)
    if metric not in ("populacao", "pib_pc", "idhm", "aptos", "idade_mediana", "indice_envelhecimento"):
        raise HTTPException(422, "Indicador territorial inválido.")
    if target not in ("abstencao", "participacao_partido"):
        raise HTTPException(422, "Resultado territorial inválido.")
    porte = f.get("porte", "")
    if porte not in ("", "0", "1", "2"):
        raise HTTPException(422, "Porte inválido.")
    if porte:
        rows = [r for r in rows if r.get("populacao") is not None and str(0 if r["populacao"]<=20000 else 1 if r["populacao"]<=100000 else 2)==porte]
    for row in rows:
        row["x"] = row.get(metric)
        row["y"] = row.get(target)
    corr = correlation(rows, "x", "y")
    return dict(
        rows=rows,
        summary=corr,
        unit="scatter",
        x_label={
            "populacao": "População residente · 2022",
            "idhm": "IDHM · referência 2010",
            "aptos": "Eleitorado apto · ano eleitoral",
            "pib_pc": "PIB por habitante · PIB e população de 2022",
            "idade_mediana": "Idade mediana da população · 2022",
            "indice_envelhecimento": "Índice de envelhecimento · 2022",
        }[metric],
        y_label="Abstenção (%)"
        if target == "abstencao"
        else "Participação partidária nos votos (%)",
        method="Uma observação por município. Votos nominais + legenda do primeiro turno; participação da legenda no total do mesmo cargo. Pearson e Spearman sobre pares completos.",
        limitations=[
            "Associação territorial, não preferência individual nem causalidade. Referência censitária fixa, sem afirmar que descreve a situação de todos os anos.",
            "PIB 2022 conciliado com IBGE/SIDRA 5938 para 1.236 municípios; PIB por habitante calculado com a população do Censo 2022, não é renda domiciliar. Abstenção é municipal/ano, sem turno identificado.",
            "Sem partido escolhido, não se calcula participação partidária.",
        ],
    )


def party_profiles(f, context, metric):
    if metric not in ("populacao", "pib_pc", "idhm", "aptos"):
        raise HTTPException(422, "Indicador territorial inválido.")
    porte = f.get("porte", "")
    if porte not in ("", "0", "1", "2"):
        raise HTTPException(422, "Porte inválido.")
    rows = context.query(
        query_sql("questions/q03_territorio_voto_abstencao/sql/party_profiles.sql", fragment_0=DB),
        [f["ano"], f["cargo"], f["uf"], f["uf"], f["ano"], f["cargo"], metric, porte, porte, metric, metric],
    )
    return {"rows": rows, "source": "live", "metric": metric,
            "method": "Votos nominais + legenda no primeiro turno, divididos por todos os votos válidos do mesmo cargo nos municípios do perfil. Siglas da eleição, sem unir fusões ou renomeações."}
