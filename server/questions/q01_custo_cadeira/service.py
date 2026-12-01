import json
import re
from catalogo import catalog_base
from core.config import DB, SAMPLE_DB
from core.sql import query_sql
from fastapi import HTTPException
from questions.shared.scope import candidate_scope

MUNICIPAL_OFFICES = ("PREFEITO", "VEREADOR")
EXECUTIVE_OFFICES = ("PRESIDENTE", "GOVERNADOR", "PREFEITO")
STORY_YEARS = {
    **dict.fromkeys(
        ("PRESIDENTE", "GOVERNADOR", "SENADOR", "DEPUTADO FEDERAL", "DEPUTADO ESTADUAL"),
        tuple(range(2002, 2027, 4)),
    ),
    # Todos os anos da base local com despesas declaradas (gerais 2002–2026, municipais 2004–2024).
    **dict.fromkeys(MUNICIPAL_OFFICES, tuple(range(2004, 2025, 4))),
}
SQL = "questions/q01_custo_cadeira/sql/"
STATE_UF = "UPPER(TRIM(c.uf))"
STATE_UF_FILTER = f"regexp_full_match({STATE_UF}, '[A-Z]{{2}}') AND {STATE_UF} <> 'BR'"
STORY_LAST_YEAR = max(year for years in STORY_YEARS.values() for year in years)
if DB == SAMPLE_DB:
    STORY_BASE = query_sql(
        SQL + "sample_base.sql", db=DB, last_year=STORY_LAST_YEAR,
        state_uf=STATE_UF, state_uf_filter=STATE_UF_FILTER,
    )
else:
    STORY_BASE = catalog_base(
        last_year=STORY_LAST_YEAR,
        territory=(
            f"(UPPER(e.cargo) <> 'PRESIDENTE' AND {STATE_UF_FILTER}) OR "
            f"(UPPER(e.cargo) = 'PRESIDENTE' AND {STATE_UF} IN ('BR','BRASIL'))"
        ),
        contest_uf=f"CASE WHEN UPPER(e.cargo) = 'PRESIDENTE' THEN 'BR' ELSE {STATE_UF} END",
        result_uf=f"CASE WHEN c.cargo = 'PRESIDENTE' THEN 'BR' ELSE {STATE_UF} END",
    )


def story_base():
    """Base da Q1. No banco local ela é calculada uma vez e reaproveitada pelas
    várias consultas da página (sem isso, cada uma recalcula o Brasil inteiro)."""
    from core.database import materialize

    table = materialize("_q1_story_base", STORY_BASE + " SELECT * FROM b")
    return f"WITH b AS (SELECT * FROM {table})" if table else STORY_BASE


def calculate(f, context):
    read = context.query
    DATA = context.data_path
    series = {**f, "ano": None}
    (base, params) = candidate_scope(series, base=story_base())
    rows = read(
        base + query_sql("questions/q01_custo_cadeira/sql/service_calculate_01.sql"), params
    )
    ipca = json.loads((DATA / "ipca.json").read_text()) if (DATA / "ipca.json").exists() else {}
    for row in rows:
        row["grupo"] = str(row["ano"])
        row["valor"] = (
            row["total"] / row["eleitos"] if row["total"] is not None and row["eleitos"] else None
        )
        row["apenas_eleitos"] = (
            row["gasto_eleitos"] / row["eleitos"]
            if row["gasto_eleitos"] is not None and row["eleitos"]
            else None
        )
        factor = ipca.get("factors", {}).get(str(row["ano"]))
        row["corrigido"] = row["valor"] * factor if factor and row["valor"] is not None else None
    selected = next((r for r in rows if r["ano"] == f["ano"]), None)
    return dict(
        rows=rows,
        summary=selected,
        unit="money",
        method="Despesa conhecida de todas as candidaturas ÷ eleitos registrados. Último turno por candidatura. Não é custo por vaga disputada nem estimativa causal. Despesa ausente não é zero.",
        limitations=[
            "A mediana e o gasto apenas dos eleitos são indicadores distintos. Eleito registrado não comprova mandato exercido.",
            "Valores corrigidos usam IPCA de dezembro a dezembro, base dezembro/2024; é uma convenção para totais anuais, não a data de cada despesa.",
        ],
        inflation=ipca,
    )


def municipalities(f, context):
    from questions.shared.repository import candidate_municipalities

    result = candidate_municipalities(f, context.query, base=story_base())
    for row in result["rows"]:
        row["valor"] = row["gasto_por_eleito"]
    return result


def story_scope(ano, cargo, uf, partido="", municipio=""):
    cargo = cargo.strip().upper()
    uf = uf.strip().upper()
    if cargo not in STORY_YEARS or (ano is not None and ano not in STORY_YEARS[cargo]):
        raise HTTPException(422, "Escolha um cargo e um ano eleitoral compatível.")
    if cargo == "PRESIDENTE":
        uf, municipio = "", ""
    elif uf and (not re.fullmatch(r"[A-Z]{2}", uf) or uf == "BR"):
        raise HTTPException(422, "Informe uma sigla de UF válida.")
    elif cargo not in MUNICIPAL_OFFICES or not uf:
        municipio = ""
    if len(partido) > 100 or len(municipio) > 100:
        raise HTTPException(422, "Filtro muito longo.")
    return dict(ano=ano, cargo=cargo, uf=uf, partido=partido, municipio=municipio)


def story_query(f, context, name):
    base, params = candidate_scope(f, base=story_base())
    return context.query(base + query_sql(SQL + name + ".sql"), params)


def story_options(ano, cargo, uf, municipio, context):
    if not cargo:
        elections = story_query({}, context, "story_elections")
        return {
            "anos_por_cargo": STORY_YEARS,
            "cargos_municipais": MUNICIPAL_OFFICES,
            "cargos_executivos": EXECUTIVE_OFFICES,
            "anos_no_banco": [
                row["ano"]
                for row in context.query(
                    query_sql(SQL + "story_database_years.sql", fragment_0=DB), ()
                )
            ],
            "eleicoes": [row for row in elections if row["ano"] in STORY_YEARS.get(row["cargo"], ())],
        }
    f = story_scope(ano, cargo, uf, municipio=municipio)
    rows = (
        story_query({**f, "municipio": ""}, context, "story_options")
        if f["uf"] and f["cargo"] in MUNICIPAL_OFFICES else []
    )
    return {
        "municipios": [
            {"id": row["id"], "nome": row["nome"]}
            for row in rows if row["tipo"] == "municipio"
        ],
        "partidos": [
            row["nome"] for row in story_query(f, context, "story_parties") if row["nome"]
        ],
    }


def ratio(total, count):
    return total / count if total is not None and count else None


def distribution(ano, cargo, uf, partido, municipio, context):
    f = story_scope(ano, cargo, uf, partido, municipio)
    series = [
        row for row in story_query({**f, "ano": None}, context, "service_distribution_01")
        if row["ano"] in STORY_YEARS[f["cargo"]]
    ]
    for row in series:
        row["valor"] = ratio(row["total"], row["eleitos"])
        row["apenas_eleitos"] = ratio(row["gasto_eleitos"], row["eleitos"])
        row["media_eleitos"] = ratio(row["gasto_eleitos"], row["eleitos_com_valor"])
    selected = next((row for row in series if row["ano"] == ano), None)
    ipca = context.data_path / "ipca.json"
    cities = []
    if f["cargo"] in MUNICIPAL_OFFICES:
        cities = story_query({**f, "municipio": ""}, context, "story_cities")
    states = (
        story_query({**f, "uf": ""}, context, "story_states")
        if f["cargo"] not in (*MUNICIPAL_OFFICES, "PRESIDENTE") else []
    )
    for territory in cities + states:
        territory["valor"] = ratio(territory["total"], territory["eleitos"])
    return {
        "rows": series,
        "summary": selected,
        "inflation": json.loads(ipca.read_text(encoding="utf-8")) if ipca.exists() else {},
        "topo": [row["gastos"] for row in story_query(f, context, "service_distribution_02")] if selected else [],
        "faixas": story_query(f, context, "story_bands") if selected else [],
        "assentos": story_query(f, context, "story_seats") if selected else [],
        "concentracao": story_query(f, context, "service_distribution_03")[0] if selected else None,
        "municipios": cities,
        "estados": states,
    }
