"""Pergunta 04 (escolaridade do eleitorado × dos candidatos) na base nacional.

Uma consulta genérica (sql/escolaridade_base.sql) devolve distribuição, faixas etárias,
gênero e municípios de uma vez; este módulo só calcula razões, ajuste por idade e correlação.
O perfil do eleitorado cobre parte dos municípios, então a comparação é feita só entre
vereadores e prefeitos desses municípios.
"""

import math
import re

from fastapi import APIRouter, HTTPException

from core.sql import query_sql
from local_brasil.database import rows
from questions.shared.statistics import wilson

router = APIRouter(prefix="/api/brasil/escolaridade", tags=["brasil-escolaridade"])

BASE = "local_brasil/sql/escolaridade_base.sql"
OPCOES = "local_brasil/sql/escolaridade_opcoes.sql"
CARGOS = {11: "PREFEITO", 13: "VEREADOR"}
GRAUS = {
    1: "Analfabeto",
    2: "Lê e escreve",
    3: "Fundamental incompleto",
    4: "Fundamental completo",
    5: "Médio incompleto",
    6: "Médio completo",
    7: "Superior incompleto",
    8: "Superior completo",
}
BANDAS = {1: "18 a 24", 2: "25 a 34", 3: "35 a 44", 4: "45 a 59", 5: "60 ou mais"}
MIN_CANDIDATOS_MUNICIPIO = 10  # menos que isso, a parcela do município oscila demais
MIN_CANDIDATOS_AGREGADO = 30  # idem para UF e porte (somas de vários municípios)
GENEROS = {1: "Homens", 2: "Mulheres"}
PORTES = (
    ("pequeno", "Até 20 mil habitantes", 20_000),
    ("medio", "20 a 100 mil", 100_000),
    ("grande", "100 a 500 mil", 500_000),
    ("metropole", "Mais de 500 mil", None),
)
SUPERIOR = 8


def _pct(part, total):
    return 100 * part / total if total else None


def _porte(pop):
    if pop is None:
        return None
    for chave, _, limite in PORTES:
        if limite is None or pop <= limite:
            return chave
    return None


def _agregado(rows_):
    """Soma municípios (de uma UF ou de um porte) e calcula as parcelas com diploma."""
    n1 = sum(r["n1"] or 0 for r in rows_)
    n2 = sum(r["n2"] or 0 for r in rows_)
    x = _pct(sum(r["n3"] or 0 for r in rows_), n1)
    y = _pct(sum(r["n4"] or 0 for r in rows_), n2)
    ok = n2 >= MIN_CANDIDATOS_AGREGADO and x is not None and y is not None
    return {
        "municipios": len(rows_),
        "eleitores": n1,
        "candidatos": n2,
        "x": x,
        "y": y,
        "diferenca": (y - x) if ok else None,
        "poucos_candidatos": not ok,
    }


def _pearson(points):
    n = len(points)
    if n < 4:
        return None
    mx = sum(x for x, _ in points) / n
    my = sum(y for _, y in points) / n
    sxx = sum((x - mx) ** 2 for x, _ in points)
    syy = sum((y - my) ** 2 for _, y in points)
    sxy = sum((x - mx) * (y - my) for x, y in points)
    if not sxx or not syy:
        return None
    r = sxy / math.sqrt(sxx * syy)
    z, se = math.atanh(max(-0.999999, min(0.999999, r))), 1 / math.sqrt(n - 3)
    return {
        "n": n,
        "pearson": r,
        "ic_inferior": math.tanh(z - 1.96 * se),
        "ic_superior": math.tanh(z + 1.96 * se),
        "r2": r * r,
    }


@router.get("/opcoes")
def opcoes():
    """Anos, cargos (prefeito e vereador) e UFs com eleitorado e candidatos comparáveis."""
    return {"cargos": CARGOS, "recortes": rows(query_sql(OPCOES))}


@router.get("")
def escolaridade(ano: int, cargo: int, uf: str = "", universo: str = "18mais"):
    if cargo not in CARGOS:
        raise HTTPException(400, "Só prefeito e vereador têm eleitorado comparável por município.")
    uf = (uf or "").upper()
    if uf and not re.fullmatch(r"[A-Z]{2}", uf):
        raise HTTPException(400, "UF inválida")
    if universo not in ("18mais", "todos"):
        raise HTTPException(400, "Universo inválido")
    if not 1990 <= ano <= 2100:
        raise HTTPException(400, "Ano inválido")
    found = rows(
        query_sql(BASE),
        {"ano": ano, "cargo": cargo, "uf": uf, "universo": 1 if universo == "18mais" else 0},
    )

    dist = {r["grau"]: r for r in found if r["parte"] == "dist"}
    el_total = sum(dist[g]["n1"] for g in GRAUS if g in dist)
    ca_total = sum(dist[g]["n2"] for g in GRAUS if g in dist)
    elected_total = sum(dist[g]["n3"] for g in GRAUS if g in dist)

    # Ajuste por idade: o eleitorado reponderado para ter a mesma distribuição etária dos candidatos.
    idade = {}
    for r in found:
        if r["parte"] == "idade":
            idade.setdefault(r["banda"], {})[r["grau"]] = r
    peso = {b: sum(x["n2"] for x in idade.get(b, {}).values()) for b in BANDAS}
    peso_total = sum(peso.values())
    el_banda = {b: sum(x["n1"] for x in idade.get(b, {}).values()) for b in BANDAS}

    def padronizado(grau):
        if not peso_total:
            return None
        acc = 0.0
        for b in BANDAS:
            if el_banda[b]:
                acc += (peso[b] / peso_total) * (idade[b].get(grau, {"n1": 0})["n1"] / el_banda[b])
        return 100 * acc

    categorias = []
    for g, nome in GRAUS.items():
        d = dist.get(g, {"n1": 0, "n2": 0, "n3": 0})
        pe, pc = _pct(d["n1"], el_total), _pct(d["n2"], ca_total)
        lo, hi = wilson(d["n3"], d["n2"]) if d["n2"] else (None, None)
        categorias.append(
            {
                "grau": g,
                "grupo": nome,
                "eleitores": d["n1"],
                "candidatos": d["n2"],
                "eleitos": d["n3"],
                "pct_eleitores": pe,
                "pct_candidatos": pc,
                "pct_eleitores_ajustado": padronizado(g),
                "pct_eleitos": _pct(d["n3"], elected_total),
                "razao": (pc / pe) if pe and pc is not None else None,
                "diferenca_pp": (pc - pe) if pe is not None and pc is not None else None,
                "esperados": (pe / 100 * ca_total) if pe is not None else None,
                "taxa_eleicao": _pct(d["n3"], d["n2"]),
                "taxa_inferior": lo,
                "taxa_superior": hi,
            }
        )

    faixas = []
    for b, nome in BANDAS.items():
        item = {"banda": b, "faixa": nome, "eleitores": el_banda[b], "candidatos": peso[b]}
        item["peso_candidatos"] = _pct(peso[b], peso_total)
        item["pct_eleitores_superior"] = _pct(
            idade.get(b, {}).get(SUPERIOR, {"n1": 0})["n1"], el_banda[b]
        )
        item["pct_candidatos_superior"] = _pct(
            idade.get(b, {}).get(SUPERIOR, {"n2": 0})["n2"], peso[b]
        )
        faixas.append(item)

    municipios = []
    for r in found:
        if r["parte"] != "municipio" or not r["n1"] or r["n2"] < MIN_CANDIDATOS_MUNICIPIO:
            continue
        municipios.append(
            {
                "id": r["id_municipio"],
                "nome": r["municipio"],
                "uf": r["uf"],
                "eleitores": r["n1"],
                "candidatos": r["n2"],
                "x": _pct(r["n3"], r["n1"]),
                "y": _pct(r["n4"], r["n2"]),
                "pop": r["pop"],
                "porte": _porte(r["pop"]),
            }
        )
        municipios[-1]["diferenca"] = municipios[-1]["y"] - municipios[-1]["x"]
    acima = sum(1 for m in municipios if m["y"] > m["x"])

    todos = [r for r in found if r["parte"] == "municipio" and r["n1"]]
    portes = []
    for chave, nome, _ in PORTES:
        grupo = [r for r in todos if _porte(r["pop"]) == chave]
        if grupo:
            portes.append({"porte": chave, "nome": nome, **_agregado(grupo)})
    ufs = []
    for sigla in sorted({r["uf"] for r in todos}):
        ufs.append({"uf": sigla, **_agregado([r for r in todos if r["uf"] == sigla])})

    por_genero = {}
    for r in found:
        if r["parte"] == "genero":
            por_genero.setdefault(r["gen"], {})[r["grau"]] = r
    totais = {
        g: (
            sum(x["n1"] for x in por_genero.get(g, {}).values()),
            sum(x["n2"] for x in por_genero.get(g, {}).values()),
            sum(x["n3"] for x in por_genero.get(g, {}).values()),
        )
        for g in GENEROS
    }
    soma_el = sum(t[0] for t in totais.values())
    soma_ca = sum(t[1] for t in totais.values())
    generos = []
    for g, nome in GENEROS.items():
        el, ca, ele = totais[g]
        cats = []
        for grau, rotulo in GRAUS.items():
            d = por_genero.get(g, {}).get(grau, {"n1": 0, "n2": 0, "n3": 0})
            pe, pc = _pct(d["n1"], el), _pct(d["n2"], ca)
            cats.append(
                {
                    "grau": grau,
                    "grupo": rotulo,
                    "candidatos": d["n2"],
                    "pct_eleitores": pe,
                    "pct_candidatos": pc,
                    "pct_eleitos": _pct(d["n3"], ele),
                    "razao": (pc / pe) if pe and pc is not None else None,
                }
            )
        sup_g = next(c for c in cats if c["grau"] == SUPERIOR)
        generos.append(
            {
                "gen": g,
                "nome": nome,
                "eleitores": el,
                "candidatos": ca,
                "eleitos": ele,
                "parcela_eleitorado": _pct(el, soma_el),
                "parcela_candidatos": _pct(ca, soma_ca),
                "taxa_eleicao": _pct(ele, ca),
                "categorias": cats,
                "superior": {
                    "pct_eleitores": sup_g["pct_eleitores"],
                    "pct_candidatos": sup_g["pct_candidatos"],
                    "razao": sup_g["razao"],
                },
            }
        )

    sup = next((c for c in categorias if c["grau"] == SUPERIOR), None)
    return {
        "scope": {"ano": ano, "cargo": cargo, "cargo_nome": CARGOS[cargo], "uf": uf},
        "universo": universo,
        "resumo": {
            "eleitores_conhecidos": el_total,
            "candidatos_conhecidos": ca_total,
            "eleitos_conhecidos": elected_total,
            "eleitores_excluidos": dist.get(0, {"n1": 0})["n1"],
            "candidatos_excluidos": dist.get(0, {"n2": 0})["n2"],
            "municipios_na_base": sum(1 for r in found if r["parte"] == "municipio"),
        },
        "categorias": categorias,
        "faixas": faixas,
        "municipios": municipios,
        "generos": generos,
        "portes": portes,
        "ufs": ufs,
        "lugares": {
            "analisados": len(municipios),
            "minimo_candidatos": MIN_CANDIDATOS_MUNICIPIO,
            "com_candidatos_acima": acima,
            "correlacao": _pearson([(m["x"], m["y"]) for m in municipios]),
        },
        "ajuste_idade": {
            "superior_eleitores": sup["pct_eleitores"] if sup else None,
            "superior_eleitores_ajustado": sup["pct_eleitores_ajustado"] if sup else None,
            "superior_candidatos": sup["pct_candidatos"] if sup else None,
        },
        "method": (
            "Comparação entre a escolaridade declarada dos candidatos do 1º turno e o perfil do "
            "eleitorado do mesmo ano, nos mesmos municípios. Percentuais entre quem tem "
            "escolaridade conhecida. "
            + (
                "Eleitorado de 18 anos ou mais."
                if universo == "18mais"
                else "Eleitorado de todas as idades."
            )
            + " Quem foi eleito no 2º turno conta como eleito."
        ),
        "limitations": [
            "O perfil do eleitorado cobre só parte dos municípios do país; a comparação vale "
            "para esses municípios, não para o Brasil inteiro.",
            "Eleitorado não é população residente. Escolaridade não informada fica fora dos "
            "percentuais.",
            "A diferença mostra que a lista de candidatos é diferente do eleitorado, não por que "
            "(partidos, autosseleção, recursos, idade).",
            "Analfabetos são inelegíveis (Constituição, art. 14, § 4º); candidatos cadastrados "
            "assim são provável erro de cadastro.",
        ],
    }
