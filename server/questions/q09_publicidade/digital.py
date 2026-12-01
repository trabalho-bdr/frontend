"""Reportagem descritiva sobre publicidade digital contratada."""

from fastapi import HTTPException

from core.sql import query_sql
from . import repository as q9
from .history import TAXONOMY

SQL = "questions/q09_publicidade/sql/"
MUNICIPAIS = {"VEREADOR", "PREFEITO", "VICE-PREFEITO"}

ORDENADAS = """(
    SELECT *,
           row_number() OVER (ORDER BY digital DESC NULLS LAST, id_candidatura) ordem,
           rank() OVER (ORDER BY digital DESC NULLS LAST) posicao
    FROM candidaturas
) ordenadas"""
RANKING = """,
    sum(digital) FILTER (WHERE ordem <= 5 AND digital > 0) maiores,
    list(struct_pack(id_candidatura := id_candidatura, valor := cast(digital AS DOUBLE),
                     publicidade := cast(publicidade AS DOUBLE), posicao := posicao)
         ORDER BY ordem) FILTER (WHERE ordem <= 5 AND digital > 0) ranking,
    count(*) FILTER (WHERE ordem > 5 AND posicao <= 5 AND digital > 0) empatadas
"""


def _indicadores(row):
    if not row or not row["registros"]:
        return {"status": "empty"}
    digital, publicidade = row["digital"], row["publicidade"]
    if digital is None and row["com_valor"] and not row["digital_sem_valor"]:
        digital = 0
    parcial = bool(row["com_valor"] < row["candidaturas"] or row["publicidade_sem_valor"])
    participacao = (
        digital / publicidade
        if digital is not None and publicidade and 0 <= digital <= publicidade
        else None
    )
    concentracao = (
        row["maiores"] / digital
        if row.get("maiores") is not None
        and digital
        and digital > 0
        and not row["ajustes"]
        and not row["digital_sem_valor"]
        else None
    )
    return {
        "status": (
            "partial"
            if parcial
            else "zero"
            if digital == 0
            else "no-share"
            if participacao is None
            else "ok"
        ),
        "digital": digital,
        "publicidade": publicidade,
        "participacao": float(participacao) if participacao is not None else None,
        "usuarias": row["usuarias"] if digital is not None else None,
        "com_valor": row["com_valor"],
        "candidaturas": row["candidaturas"],
        "maiores": row.get("maiores"),
        "concentracao": float(concentracao) if concentracao is not None else None,
        "empatadas": row.get("empatadas"),
    }


def consultar_reportagem(
    consultar, ano=None, cargo=None, uf=None, municipio=None, partido=None, criterio="sugeridas"
):
    if uf and uf not in q9.UFS:
        raise HTTPException(422, "UF fora da cobertura da Q9.")
    if criterio not in ("sugeridas", "explicitas"):
        raise HTTPException(422, "Critério de classificação inválido.")
    if ano is not None and (ano not in q9.ANOS or not cargo or not cargo.strip()):
        raise HTTPException(422, "Selecione um ano e cargo válidos.")
    refs = q9._fontes(consultar)
    faltam = {"partido", "municipio"} - refs.keys()
    if (partido and "partido" in faltam) or (ano is not None and faltam):
        raise HTTPException(503, "Cadastro eleitoral necessário à reportagem indisponível.")

    where = "e.ano IN (2018,2020,2022,2024,2026) AND c.uf IN ('CE','MA','MS','RJ','RN','RS','BR')"
    cargo_sql = "upper(strip_accents(trim(e.cargo)))"
    where += f" AND nullif({cargo_sql}, '') IS NOT NULL"
    params = []
    for column, value in (
        ("e.ano", ano),
        (cargo_sql, q9._codigo(cargo) if cargo else None),
        ("c.uf", uf),
        ("c.id_municipio", municipio),
    ):
        if value is not None:
            where += f" AND {column}=?"
            params.append(value)
    if partido:
        where += (
            f" AND EXISTS (SELECT 1 FROM {refs['partido']} p WHERE "
            "p.id_partido=c.id_partido AND upper(trim(p.sigla))=?)"
        )
        params.append(partido.strip().upper())
    normalizacao, parametros_normalizacao = _classificacao(consultar, refs, where, params)
    digitais = tuple(grupo for grupo, modo in TAXONOMY["groups"].items() if modo == "digital")
    rows = consultar(
        query_sql(
            SQL + "digital_totals.sql",
            candidatura=refs["candidatura"],
            eleicao=refs["eleicao"],
            despesa_candidatura=refs["despesa_candidatura"],
            where=where,
            normalizacao=normalizacao,
            ranking=RANKING if ano is not None else "",
            agregacao=ORDENADAS if ano is not None else "candidaturas",
        ),
        [*params, *parametros_normalizacao, criterio == "sugeridas", digitais],
    )
    if ano is not None:
        return _recorte(consultar, refs, rows, ano)
    return _calendario(consultar, refs, rows, bool(municipio))


def _classificacao(consultar, refs, where, params):
    # Reuse the installed Q9 rules on the database without transferring
    # hundreds of thousands of original descriptions across the connection.
    if "vw_q9_categorias" in refs:
        source = q9._normalizacao_do_recorte(consultar, refs, "lancamentos")
        if source:
            return source, []

    source = f"{refs['candidatura']} c JOIN {refs['eleicao']} e USING (id_eleicao)"
    categorias = [
        row["categoria"]
        for row in consultar(
            f"SELECT DISTINCT d.categoria FROM {refs['despesa_candidatura']} d "
            f"SEMI JOIN (SELECT c.id_candidatura FROM {source} WHERE {where}) USING (id_candidatura)",
            params,
        )
    ]
    (_, _, grupos, publicidade, status, revisar), _ = q9._normalizacao(consultar, refs, categorias)
    elegiveis = [
        (raw, grupo, flag, estado, rev)
        for raw, grupo, flag, estado, rev in zip(categorias, grupos, publicidade, status, revisar)
        if flag is True
    ]
    columns = list(zip(*elegiveis)) if elegiveis else [()] * 5
    return (
        """SELECT unnest(?::VARCHAR[]) categoria_original, unnest(?::VARCHAR[]) grupo_despesa,
        unnest(?::BOOLEAN[]) eh_publicidade_sugerida, unnest(?::VARCHAR[]) status_classificacao,
        unnest(?::BOOLEAN[]) requer_revisao""",
        columns,
    )


def _recorte(consultar, refs, rows, ano):
    row = rows[0] if rows else None
    indicadores = _indicadores(row)
    if indicadores["status"] == "empty" and ano not in _anos_disponiveis(consultar):
        indicadores["status"] = "unavailable"
    ranking = row["ranking"] if row else None
    if not ranking:
        return {**indicadores, "ranking": []}
    ids = tuple(item["id_candidatura"] for item in ranking)
    cadastro = consultar(
        f"""SELECT c.id_candidatura,c.id_candidato,c.nome_urna nome,c.uf,m.nome municipio,
            p.sigla partido,e.ano,upper(strip_accents(trim(e.cargo))) cargo
            FROM {refs["candidatura"]} c JOIN {refs["eleicao"]} e USING (id_eleicao)
            LEFT JOIN {refs["partido"]} p USING (id_partido)
            LEFT JOIN {refs["municipio"]} m USING (id_municipio)
            WHERE c.id_candidatura IN (SELECT unnest(?::VARCHAR[]))
            QUALIFY row_number() OVER (PARTITION BY c.id_candidatura ORDER BY e.turno DESC)=1""",
        [ids],
    )
    por_id = {item["id_candidatura"]: item for item in cadastro}
    return {
        **indicadores,
        "ranking": [{**item, **por_id[item["id_candidatura"]]} for item in ranking],
    }


def _anos_disponiveis(consultar):
    return {item["ano"] for item in q9.opcoes(consultar)["opcoes"]}


def _calendario(consultar, refs, rows, municipio):
    pares = consultar(
        f"""SELECT DISTINCT e.ano, upper(strip_accents(trim(e.cargo))) cargo
            FROM {refs["eleicao"]} e
            WHERE e.ano IN (2018,2020,2022,2024,2026) AND nullif(trim(e.cargo),'') IS NOT NULL"""
    )
    disponiveis = _anos_disponiveis(consultar)
    disputados = {(item["ano"], item["cargo"]) for item in pares}
    por_par = {(item["ano"], item["cargo"]): item for item in rows}
    cargos = sorted({cargo for _, cargo in disputados})
    celulas = []
    for cargo in cargos:
        for ano in q9.ANOS:
            chave = ano, cargo
            if ano not in disponiveis:
                item = {"status": "unavailable"}
            elif chave not in disputados:
                item = {"status": "not-contested"}
            elif municipio and cargo not in MUNICIPAIS:
                item = {"status": "incompatible"}
            else:
                item = _indicadores(por_par.get(chave))
            celulas.append({"ano": ano, "cargo": cargo, **item})
    return {"anos": q9.ANOS, "cargos": cargos, "celulas": celulas}
