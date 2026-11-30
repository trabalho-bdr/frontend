"""Word-cloud aggregates and paginated evidence over the Q9 classification."""

from collections import defaultdict
from decimal import Decimal
from functools import lru_cache

from fastapi import HTTPException

from core.sql import query_sql
from . import repository
from .cloud_text import VARIANTS, display, expressions, fold
from .history import TAXONOMY, UNSPECIFIED

PAGE_SIZE = 24
RECORDS_SIZE = 8
MODES = {"physical", "digital", "audiovisual", "other", "unspecified"}


def modality(group):
    known = TAXONOMY["groups"].get(group)
    return known or ("unspecified" if not group or UNSPECIFIED.search(group) else "other")


@lru_cache(maxsize=8)
def load_index(consult, window, year, office, state, town, party, candidate=None):
    if year not in repository.ANOS or not office.strip() or (state and state not in repository.UFS):
        raise HTTPException(422, "Recorte eleitoral inválido.")
    refs = repository._fontes(consult)
    where, params = repository._filtros_candidaturas(year, office, state, candidate, town)
    if party:
        if "partido" not in refs:
            raise HTTPException(503, "Cadastro de partidos indisponível.")
        where += f" AND EXISTS (SELECT 1 FROM {refs['partido']} p WHERE p.id_partido=c.id_partido AND upper(trim(p.sigla))=?)"
        params.append(party.strip().upper())
    scoped = query_sql(
        "questions/q09_publicidade/sql/cloud_scope.sql",
        fragment_0=refs["despesa_candidatura"],
        fragment_1=f"{refs['candidatura']} c JOIN {refs['eleicao']} e USING(id_eleicao)",
        fragment_2=where,
    )
    grouped = consult(
        f"""SELECT descricao, id_candidatura, count(*) registros, sum(valor) valor,
                   count(valor) com_valor
            FROM ({scoped}) GROUP BY descricao, id_candidatura ORDER BY descricao, id_candidatura""",
        params,
    )
    if not grouped:
        options = repository.opcoes(consult)
        available = any(int(row["ano"]) == year for row in options["opcoes"])
        return ("empty" if available else "unavailable"), {}, {}, scoped, params, refs
    originals = list(dict.fromkeys(row["descricao"] for row in grouped))
    arrays, _ = repository._normalizacao(consult, refs, originals)
    eligible = {
        original: modality(group)
        for original, (_, group, public, _, _) in zip(originals, zip(*arrays[1:]))
        if public is True and original
    }
    terms = defaultdict(set)
    totals = defaultdict(dict)
    for original in eligible:
        for term in expressions(original):
            terms[term].add(original)
    for row in grouped:
        original = row["descricao"]
        if original in eligible:
            totals[original][row["id_candidatura"]] = row
    return "ready", dict(terms), (eligible, totals, {}), scoped, params, refs


def summarize(term, originals, eligible, totals):
    records, known = 0, 0
    value = Decimal()
    candidates = set()
    by_mode = defaultdict(int)
    for original in originals:
        for candidate, row in totals[original].items():
            records += row["registros"]
            known += row["com_valor"]
            if row["valor"] is not None:
                value += Decimal(str(row["valor"]))
            if candidate is not None:
                candidates.add(candidate)
            by_mode[eligible[original]] += row["registros"]
    preferred = min(originals, key=lambda original: (-sum(r["registros"] for r in totals[original].values()), original))
    return {
        "id": term, "termo": display(term, preferred), "registros": records,
        "valor": float(value) if known else None, "candidaturas": len(candidates),
        "modalidades": dict(by_mode), "sem_valor": records - known,
    }


def explore(index, search="", mode="", metric="registros", page=0, term=""):
    status, terms, data, scoped, params, refs = index
    if status != "ready":
        return {"status": status}
    eligible, totals, cached = data
    words = [fold(VARIANTS.get(word, word)) for word in fold(search).split()]

    def matching(originals):
        return {original for original in originals if not mode or eligible[original] == mode}

    if term:
        originals = matching(terms.get(term, ()))
        if not originals:
            raise HTTPException(404, "Expressão fora do recorte.")
        return (
            summarize(term, originals, eligible, totals),
            sorted(originals),
            scoped,
            params,
            refs,
            eligible,
        )
    rows = []
    for key, originals in terms.items():
        if not all(word in key for word in words):
            continue
        cache_key = (mode, key)
        if cache_key not in cached:
            subset = matching(originals)
            cached[cache_key] = summarize(key, subset, eligible, totals) if subset else None
        if cached[cache_key]:
            rows.append(cached[cache_key])
    rows.sort(key=lambda row: (row[metric] is None, -(row[metric] or 0), row["id"]))
    return {"status": "ready", "total": len(rows), "termos": rows[page * PAGE_SIZE : (page + 1) * PAGE_SIZE]}


def evidence(consult, detail, page):
    if isinstance(detail, dict):
        return detail
    metrics, originals, scoped, params, refs, eligible = detail
    candidate = refs["candidatura"]
    party = refs.get("partido")
    town = refs.get("municipio")
    party_name = f"(SELECT min(p.sigla) FROM {party} p WHERE p.id_partido=c.id_partido)" if party else "NULL"
    town_name = f"(SELECT min(m.nome) FROM {town} m WHERE m.id_municipio=c.id_municipio)" if town else "NULL"
    rows = consult(
        f"""WITH sample AS (
            SELECT * FROM ({scoped}) WHERE descricao IN (SELECT unnest(?::VARCHAR[]))
            ORDER BY valor DESC NULLS LAST, id_despesa LIMIT ? OFFSET ?
        ) SELECT s.*, c.nome_urna AS candidatura, c.uf, {party_name} AS partido,
                 {town_name} AS municipio
           FROM sample s LEFT JOIN LATERAL (
               SELECT nome_urna, uf, id_partido, id_municipio FROM {candidate} c
               WHERE c.id_candidatura=s.id_candidatura
               ORDER BY nome_urna, uf, id_partido, id_municipio LIMIT 1
           ) c ON true
           ORDER BY s.valor DESC NULLS LAST, s.id_despesa""",
        [*params, originals, RECORDS_SIZE, page * RECORDS_SIZE],
    )
    return {
        "status": "ready",
        "termo": metrics,
        "lancamentos": [{**row, "modalidade": eligible[row["descricao"]]} for row in rows],
    }
