"""Pergunta 02 (patrimônio × eleição) na base nacional: todas as UFs, presidente e anos anteriores.

Uma única consulta genérica (sql/patrimonio_base.sql) calcula cortes, faixas e
contagens; as opções de filtro vêm de outra leitura única (sql/patrimonio_opcoes.sql).
"""

import re

from fastapi import APIRouter, HTTPException

from core.sql import query_sql
from local_brasil.database import rows
from questions.shared.statistics import percent, wilson

router = APIRouter(prefix="/api/brasil/patrimonio", tags=["brasil-patrimonio"])

BASE = "local_brasil/sql/patrimonio_base.sql"
OPCOES = "local_brasil/sql/patrimonio_opcoes.sql"
CARGOS = {
    1: "PRESIDENTE",
    3: "GOVERNADOR",
    5: "SENADOR",
    6: "DEPUTADO FEDERAL",
    7: "DEPUTADO ESTADUAL",
    11: "PREFEITO",
    13: "VEREADOR",
}
MIN_POR_GRUPO = 30


def _rotulo(faixa, bins):
    if faixa == 0:
        return "Zero declarado"
    return f"Decil {faixa}" if bins == 10 else f"{faixa}º quartil"


@router.get("/opcoes")
def opcoes():
    """Anos, cargos e UFs com patrimônio conhecido (uma linha por ano × cargo × UF)."""
    return {"cargos": CARGOS, "recortes": rows(query_sql(OPCOES))}


@router.get("")
def patrimonio(ano: int, cargo: int, uf: str = "", excluir_zero: int = 0):
    if cargo not in CARGOS:
        raise HTTPException(400, "Cargo não disponível")
    uf = (uf or "").upper()
    if uf and not re.fullmatch(r"[A-Z]{2}", uf):
        raise HTTPException(400, "UF inválida")
    if not 1990 <= ano <= 2100:
        raise HTTPException(400, "Ano inválido")
    zero = 1 if excluir_zero else 0
    found = rows(query_sql(BASE), {"ano": ano, "cargo": cargo, "uf": uf, "excluir_zero": zero})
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
        scope=dict(ano=ano, cargo=cargo, cargo_nome=CARGOS[cargo], uf=uf),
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
