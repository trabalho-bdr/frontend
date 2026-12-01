"""HTTP compatibility facade; calculations and SQL belong to questions/q01...q10."""

from pathlib import Path
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from catalogo import read
from core.config import DB, DATA_DIR
from questions.shared.context import ResearchContext
from questions.q01_custo_cadeira.service import story_scope
from questions.shared.scope import scope_filter, candidate_scope, PROPORTIONAL, SCHOOLS
from questions.shared.statistics import percent, wilson, correlation
from questions.shared.repository import municipal_data as _municipal_data
from questions import registry

router = APIRouter(prefix="/api/pesquisa", tags=["pesquisa"])
DATA = DATA_DIR


def context():
    return ResearchContext(read, DATA)


@router.on_event("startup")
def _warm_q1_base():
    """No banco local, monta a base da Q1 em segundo plano ao iniciar o servidor."""
    import threading

    def warm():
        try:
            from questions.q01_custo_cadeira.service import story_base

            story_base()
            from catalogo import trajectory_base

            trajectory_base()  # Q10
        except Exception:
            pass  # a primeira consulta tenta de novo e mostra o erro real

    threading.Thread(target=warm, daemon=True).start()


def cost(f):
    return registry.calculate(1, f, context())


def wealth(f, excluir_zero=False):
    return registry.calculate(2, f, context(), excluir_zero=excluir_zero)


def municipal_data(f):
    return _municipal_data(f, read)


def territory(f, metric, target):
    return registry.calculate(3, f, context(), metric=metric, target=target)


@router.get("/3/partidos-perfil")
def territory_party_profiles(
    ano: int = 2024, cargo: str = "VEREADOR", uf: str = "", metric: str = "populacao", porte: str = ""
):
    from questions.q03_territorio_voto_abstencao.service import party_profiles

    municipal_years = (2004, 2008, 2012, 2016, 2020, 2024)
    general_years = (2002, 2006, 2010, 2014, 2018, 2022)
    cargo_up = cargo.upper().strip()
    if ano in municipal_years and cargo_up in ("VEREADOR", "PREFEITO"):
        pass
    elif ano in general_years and cargo_up in (
        "DEPUTADO FEDERAL",
        "DEPUTADO ESTADUAL",
        "GOVERNADOR",
        "SENADOR",
        "PRESIDENTE",
    ):
        pass
    else:
        raise HTTPException(422, "Escolha um ano (2002–2024) e cargo compatíveis.")
    f = scope_filter(ano, cargo_up, uf, "", "")
    f["porte"] = porte
    return party_profiles(f, context(), metric)


@router.get("/3/historico")
def territory_historical_series(
    uf: str = "", metric: str = "populacao", porte: str = "", cargo: str = "PREFEITO"
):
    from questions.q03_territorio_voto_abstencao.service import territory_history

    return territory_history({"uf": uf, "porte": porte}, context(), metric=metric, cargo_poder=cargo)


@router.get("/3/trajetoria")
def territory_general_trajectory():
    from questions.q03_territorio_voto_abstencao.service import territory_history
    return territory_history({}, context(), include_power=False)


@router.get("/3/municipio-poder")
def territory_municipality_power(municipio: str = ""):
    from questions.q03_territorio_voto_abstencao.service import municipality_power

    return municipality_power(municipio, context())


def electorate(f, question, youth, universe):
    return registry.calculate(question, f, context(), youth=youth, universe=universe)


def party_series(f, question, historico=False):
    return registry.calculate(question, f, context(), historico=historico)


def financing(f):
    return registry.calculate(8, f, context())


def trajectories(f):
    return registry.calculate(10, f, context())


@router.get("/{question}")
def research(
    question: int,
    ano: int = 2024,
    cargo: str = "VEREADOR",
    uf: str = "",
    partido: str = "",
    municipio: str = "",
    metric: str = "populacao",
    target: str = "abstencao",
    youth: str = "16_24",
    universe: str = "18mais",
    historico: str = "0",
    excluir_zero: str = "0",
    porte: str = "",
):
    if historico not in ("0", "1"):
        raise HTTPException(422, "Opção de histórico inválida.")
    if excluir_zero not in ("0", "1"):
        raise HTTPException(422, "Opção de patrimônio zero inválida.")
    if question not in (1, 2, 3, 4, 5, 6, 7, 8, 10):
        raise HTTPException(422, "Pergunta não atendida por este endpoint.")
    f = (
        story_scope(ano, cargo, uf, partido, municipio)
        if question == 1
        else scope_filter(
            None if question == 10 else ano, cargo, uf, partido, municipio,
            longitudinal=question == 10,
        )
    )
    if question == 3:
        f["porte"] = porte
    if question == 1:
        data = cost(f)
    elif question == 2:
        data = wealth(f, excluir_zero == "1")
    elif question == 3:
        data = territory(f, metric, target)
    elif question in (4, 6):
        data = electorate(f, question, youth, universe)
    elif question in (5, 7):
        data = party_series(f, question, historico == "1")
    elif question == 8:
        data = financing(f)
    else:
        data = trajectories(f)
    return {
        "question": question,
        "scope": {
            k: v for k, v in f.items() if k in ("ano", "cargo", "uf", "partido", "municipio")
        },
        "settings": {
            "metric": metric,
            "target": target,
            "youth": youth,
            "universe": universe,
            "historico": historico,
            "excluir_zero": excluir_zero,
        },
        "source": "live",
        "database": DB,
        "extracted_at": datetime.now(timezone.utc).isoformat(),
        "status": "disponivel",
        **data,
    }


@router.get("/1/recortes")
def cost_options(ano: int | None = None, cargo: str = "", uf: str = "", municipio: str = ""):
    from questions.q01_custo_cadeira import service

    return service.story_options(ano, cargo, uf, municipio, context())


@router.get("/1/distribuicao")
def cost_distribution(
    ano: int = 2024, cargo: str = "VEREADOR", uf: str = "", partido: str = "", municipio: str = ""
):
    from questions.q01_custo_cadeira import service

    return service.distribution(ano, cargo, uf, partido, municipio, context())


@router.get("/{question}/municipios")
def research_municipalities(
    question: int,
    ano: int = 2024,
    cargo: str = "VEREADOR",
    uf: str = "",
    partido: str = "",
    municipio: str = "",
):
    if question == 1:
        f = story_scope(ano, cargo, uf, partido, municipio)
    else:
        f = scope_filter(ano, cargo, uf, partido, municipio)
    if cargo not in ("VEREADOR", "PREFEITO"):
        raise HTTPException(
            422,
            "O mapa de candidaturas requer cargo municipal; cadeiras de deputados pertencem à UF.",
        )
    if question not in (1, 2, 5, 8):
        raise HTTPException(422, "Mapa não disponível para esta pergunta neste endpoint.")
    return registry.municipalities(question, f, context())
