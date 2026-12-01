"""Pergunta 02 (patrimônio × eleição) na base nacional: todas as UFs, presidente e anos anteriores.

Uma única consulta genérica (sql/patrimonio_base.sql) calcula cortes, faixas e
contagens; as opções de filtro vêm de outra leitura única (sql/patrimonio_opcoes.sql);
o ranking de candidatos usa sql/patrimonio_ranking_*.sql.
"""

import re
import unicodedata

from fastapi import APIRouter, HTTPException

from core.sql import query_sql
from local_brasil.database import rows
from questions.shared.statistics import percent, wilson

router = APIRouter(prefix="/api/brasil/patrimonio", tags=["brasil-patrimonio"])

BASE = "local_brasil/sql/patrimonio_base.sql"
OPCOES = "local_brasil/sql/patrimonio_opcoes.sql"
RANK_BASE = "local_brasil/sql/patrimonio_ranking_base.sql"
RANK_RESUMO = "local_brasil/sql/patrimonio_ranking_resumo.sql"
RANK_PAGINA = "local_brasil/sql/patrimonio_ranking_pagina.sql"
CARGOS = {
    1: "PRESIDENTE",
    3: "GOVERNADOR",
    5: "SENADOR",
    6: "DEPUTADO FEDERAL",
    7: "DEPUTADO ESTADUAL",
    11: "PREFEITO",
    13: "VEREADOR",
}
MUNICIPAIS = (11, 13)  # só prefeito e vereador têm município; os demais cargos, só UF
MIN_POR_GRUPO = 30
ORDENS = {
    "patrimonio_desc": "r.conhecido DESC, r.patrimonio DESC NULLS LAST, "
    "r.votos DESC NULLS LAST, r.id_candidato",
    "patrimonio_asc": "r.conhecido DESC, r.patrimonio ASC NULLS LAST, "
    "r.votos DESC NULLS LAST, r.id_candidato",
    "votos": "r.votos DESC NULLS LAST, r.posicao ASC NULLS LAST, r.id_candidato",
}


def _escopo(ano, cargo, uf, municipio):
    """Valida e normaliza ano, cargo, UF e município; devolve os parâmetros da consulta."""
    if cargo not in CARGOS:
        raise HTTPException(400, "Cargo não disponível")
    uf = (uf or "").upper()
    if uf and not re.fullmatch(r"[A-Z]{2}", uf):
        raise HTTPException(400, "UF inválida")
    if not 1990 <= ano <= 2100:
        raise HTTPException(400, "Ano inválido")
    municipio = municipio or ""
    if municipio and not re.fullmatch(r"\d{7}", municipio):
        raise HTTPException(400, "Município inválido")
    if municipio and cargo not in MUNICIPAIS:
        raise HTTPException(
            400, "Só prefeito e vereador têm município; para este cargo o local é a UF."
        )
    return {"ano": ano, "cargo": cargo, "uf": uf, "municipio": municipio}


def _sem_acento(text):
    return unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().upper()


def _status(row):
    """Rótulo legível do resultado final (o texto bruto traz acentos e variações)."""
    raw = _sem_acento(row["situacao"])
    if row["eleito"]:
        if "QP" in raw:
            return "Eleito (quociente)"
        if "MEDIA" in raw:
            return "Eleito (média)"
        return "Eleito"
    if "SUPLENTE" in raw:
        return "Suplente"
    if "2" in raw and "TURNO" in raw:
        return "Não passou do 2º turno" if row["ultimo_turno"] == 2 else "Foi ao 2º turno"
    if raw.startswith("MEDIA"):
        return "Suplente por média"
    return "Não eleito"


def _rotulo(faixa, bins):
    if faixa == 0:
        return "Zero declarado"
    return f"Decil {faixa}" if bins == 10 else f"{faixa}º quartil"


@router.get("/opcoes")
def opcoes():
    """Anos, cargos e UFs com patrimônio conhecido (uma linha por ano × cargo × UF)."""
    return {"cargos": CARGOS, "recortes": rows(query_sql(OPCOES))}


@router.get("")
def patrimonio(ano: int, cargo: int, uf: str = "", municipio: str = "", excluir_zero: int = 0):
    scope = _escopo(ano, cargo, uf, municipio)
    zero = 1 if excluir_zero else 0
    found = rows(query_sql(BASE), {**scope, "excluir_zero": zero})
    bins = found[0]["bins"] if found else 4
    n_pos = found[0]["n_pos"] if found else 0
    summary = {
        "candidaturas": found[0]["total_candidaturas"] if found else 0,
        "conhecidos": found[0]["total_conhecidos"] if found else 0,
        "definidos": found[0]["total_definidos"] if found else 0,
    }
    result = []
    for row in found:
        item = {
            k: row[k] for k in ("faixa", "candidaturas", "eleitos", "minimo", "maximo", "mediana")
        }
        item["grupo"] = _rotulo(item["faixa"], bins)
        item["valor"] = percent(item["eleitos"], item["candidaturas"])
        (item["intervalo_inferior"], item["intervalo_superior"]) = wilson(
            item["eleitos"], item["candidaturas"]
        )
        item["amostra_pequena"] = item["candidaturas"] < MIN_POR_GRUPO
        result.append(item)
    return dict(
        rows=result,
        summary=summary,
        unit="percent",
        bins=bins,
        scope=dict(**scope, cargo_nome=CARGOS[cargo]),
        excluir_zero=bool(zero),
        method=(
            "Taxa = eleitos ÷ candidaturas com resultado definido e patrimônio conhecido, "
            "no 1º turno da eleição ordinária; quem foi eleito no 2º turno conta como eleito. "
            + (
                "Zero declarado foi excluído da análise, a pedido do filtro. "
                if zero
                else "Zero declarado permanece como grupo separado, fora dos cortes. "
            )
            + f"Patrimônio positivo neste recorte: {n_pos} candidaturas; cortes por "
            + ("decis" if bins == 10 else "quartis")
            + (
                " (amostra suficiente para ao menos 30 candidaturas por grupo)."
                if bins == 10
                else " (amostra insuficiente para decis; usa quartis, com grupos maiores)."
            )
            + " Valores empatados ficam na mesma faixa."
        ),
        limitations=[
            "Associação descritiva, sem estimar efeito causal ou controlar experiência e partido. "
            "Faixas podem ter tamanhos diferentes devido a empates.",
            "Intervalos de Wilson de 95% são uma medida descritiva da precisão do grupo, "
            "não corrigem seleção nem confundimento.",
            "Eleições anteriores a 2006 não têm patrimônio declarado na base. "
            "Candidaturas sem patrimônio conhecido ficam de fora e não viram zero.",
        ],
    )


def _caso(value):
    return value if value and value.get("nome") else None


def _resumo(r):
    """Resumo do recorte inteiro: vagas, acertos do topo de patrimônio e casos extremos."""
    n = r["eleitos_conhecidos"]
    total = r["conhecidos"]
    acertos = r["acertos_topo"]
    esperado = n * n / total if total else None
    return {
        "total": r["total"],
        "conhecidos": total,
        "sem_patrimonio": r["total"] - total,
        "sem_resultado": r["sem_resultado"],
        "eleitos": r["eleitos"],
        "vagas_com_patrimonio": n,
        "acertos_topo": acertos,
        "acertos_esperados": esperado,
        "vezes_o_acaso": (acertos / esperado) if esperado else None,
        "percentil_mediano_eleito": r["percentil_mediano_eleito"],
        "mediana_eleitos": r["mediana_eleitos"],
        "mediana_nao_eleitos": r["mediana_nao_eleitos"],
        "patrimonio_maximo": r["patrimonio_maximo"],
        "eleito_mais_pobre": _caso(r["eleito_mais_pobre"]),
        "eleito_mais_rico": _caso(r["eleito_mais_rico"]),
        "rico_nao_eleito": _caso(r["rico_nao_eleito"]),
        "curva": r["curva"] or [],
    }


@router.get("/ranking")
def ranking(
    ano: int,
    cargo: int,
    uf: str = "",
    municipio: str = "",
    busca: str = "",
    so_eleitos: int = 0,
    ordem: str = "patrimonio_desc",
    limite: int = 50,
    deslocamento: int = 0,
):
    """Todos os candidatos do recorte, do mais rico ao mais pobre, com o resultado de cada um."""
    scope = _escopo(ano, cargo, uf, municipio)
    if ordem not in ORDENS:
        raise HTTPException(400, "Ordem inválida")
    if not 1 <= limite <= 100 or not 0 <= deslocamento <= 1_000_000:
        raise HTTPException(400, "Paginação inválida")
    busca = re.sub(r"[%_\\]", " ", busca or "").strip()[:60]
    base = query_sql(RANK_BASE)
    resumo_rows = rows(base + query_sql(RANK_RESUMO), scope)
    pagina = rows(
        base + query_sql(RANK_PAGINA, ordem=ORDENS[ordem]),
        {
            **scope,
            "busca": busca,
            "so_eleitos": 1 if so_eleitos else 0,
            "limite": limite,
            "deslocamento": deslocamento,
        },
    )
    candidatos = [
        {
            "posicao": p["posicao"],
            "id": p["id_candidato"],
            "nome_urna": p["nome_urna"],
            "nome": p["nome"],
            "partido": p["partido"],
            "uf": p["uf"],
            "municipio": p["municipio"],
            "patrimonio": p["patrimonio"] if p["conhecido"] else None,
            "eleito": bool(p["eleito"]),
            "status": _status(p),
            "votos": p["votos"],
        }
        for p in pagina
    ]
    return {
        "scope": {**scope, "cargo_nome": CARGOS[cargo]},
        "resumo": _resumo(resumo_rows[0]) if resumo_rows else None,
        "candidatos": candidatos,
        "filtrados": pagina[0]["filtrados"] if pagina else 0,
        "limite": limite,
        "deslocamento": deslocamento,
        "metodo": (
            "Ranking do 1º turno de eleição ordinária, só com candidaturas de resultado definido. "
            "A posição 1 é o maior patrimônio declarado; quem não declarou aparece no fim, sem "
            "posição. Quem foi eleito no 2º turno conta como eleito. 'Entre os mais ricos' "
            "compara o número de eleitos com o mesmo número de candidatos mais ricos; o esperado "
            "ao acaso é eleitos × eleitos ÷ candidatos."
        ),
    }
