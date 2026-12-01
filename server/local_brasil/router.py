"""API das perguntas 07 (orientação partidária) e 08 (financiamento) na base nacional local."""

import json
import re
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException

from core.sql import query_sql
from local_brasil.database import rows, ensure_table

router = APIRouter(prefix="/api/brasil", tags=["brasil-local"])

CARGOS = {
    13: "Vereador",
    11: "Prefeito",
    7: "Deputado Estadual",
    6: "Deputado Federal",
    5: "Senador",
    3: "Governador",
    1: "Presidente",
}
REGIOES = ("Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul")
EIXOS = ("ESQUERDA", "CENTRO-ESQUERDA", "CENTRO", "CENTRO-DIREITA", "DIREITA")
SEM = "SEM CLASSIFICACAO"
FAIXAS = (
    ("so_privado", "Só privado"),
    ("ate_25", "Até 25% público"),
    ("ate_50", "25% a 50%"),
    ("ate_75", "50% a 75%"),
    ("mais_75", "Mais de 75%"),
    ("so_publico", "Só público"),
    ("nao_informado", "Origem não informada"),
    ("sem", "Sem financiamento declarado"),
)
PARTIES = Path(__file__).resolve().parents[2] / "shared" / "parties.json"

ORIENT = "local_brasil/sql/orientacao_base.sql"
FIN = "local_brasil/sql/financiamento_base.sql"


# ---------- validação ----------
def _cargo(value):
    if value not in CARGOS:
        raise HTTPException(400, "Cargo não disponível")
    return value


@lru_cache(maxsize=1)
def _ufs():
    return {r["uf"] for r in rows("SELECT uf FROM Estado")}


def _uf(value):
    value = (value or "").upper()
    if value and value not in _ufs():
        raise HTTPException(400, "UF inválida")
    return value


def _regiao(value):
    if value and value not in REGIOES:
        raise HTTPException(400, "Região inválida")
    return value or ""


def _municipio(value):
    if value and not re.fullmatch(r"\d{7}", value):
        raise HTTPException(400, "Município inválido")
    return value or ""


PORTES = (
    ("pequeno", "Até 20 mil habitantes"),
    ("medio", "20 mil a 100 mil"),
    ("grande", "100 mil a 500 mil"),
    ("metropole", "Mais de 500 mil"),
)


def _porte(value):
    if value and value not in dict(PORTES):
        raise HTTPException(400, "Porte inválido")
    return value or ""


@lru_cache(maxsize=1)
def _partidos():
    return {r["id_partido"]: r["sigla"] for r in rows("SELECT id_partido, sigla FROM Partido")}


def _partido(value):
    if value and value not in _partidos():
        raise HTTPException(400, "Partido inválido")
    return value or ""


# ---------- opções ----------
@router.get("/opcoes")
def opcoes():
    estados = rows(
        "SELECT uf, nome, regiao, codigo_ibge FROM Estado WHERE regiao IS NOT NULL ORDER BY nome"
    )
    orient = rows(
        """SELECT v.id_cargo, LIST(DISTINCT e.ano ORDER BY e.ano) AS anos
           FROM Votos_Partido_Municipio v JOIN Eleicao e USING (id_eleicao)
           WHERE e.turno = 1 AND e.tipo_eleicao ILIKE '%ordin%'
             AND e.tipo_eleicao NOT ILIKE '%extraordin%' GROUP BY 1"""
    )
    fin = rows(
        """SELECT c.id_cargo, LIST(DISTINCT e.ano ORDER BY e.ano) AS anos
           FROM Receita_Candidatura r JOIN Candidatura c USING (id_candidatura)
           JOIN Eleicao e USING (id_eleicao)
           WHERE e.turno = 1 AND e.tipo_eleicao ILIKE '%ordin%'
             AND e.tipo_eleicao NOT ILIKE '%extraordin%'
           GROUP BY 1"""
    )
    by_id = lambda items: {r["id_cargo"]: r["anos"] for r in items}
    o, f = by_id(orient), by_id(fin)
    cargos = [
        {"id": k, "nome": v, "anos_orientacao": o.get(k, []), "anos_financiamento": f.get(k, [])}
        for k, v in CARGOS.items()
    ]
    return {
        "regioes": list(REGIOES),
        "estados": estados,
        "cargos": cargos,
        "portes": [{"id": k, "nome": v} for k, v in PORTES],
    }


@router.get("/municipios")
def municipios(uf: str):
    uf = _uf(uf)
    if not uf:
        raise HTTPException(400, "Informe a UF")
    return rows(
        "SELECT id_municipio AS id, nome FROM Municipio WHERE uf = $uf ORDER BY nome", {"uf": uf}
    )


# ---------- Q07: orientação político-partidária ----------
@lru_cache(maxsize=1)
def _mapa_eixos():
    """Eixo por id_partido: classificação direta ou herdada por renomeação."""
    renames = json.loads(PARTIES.read_text(encoding="utf8"))["renames"]
    direto = {r["id_partido"]: r["eixo"] for r in rows("SELECT * FROM Orientacao_Partidaria")}
    por_sigla = {pid.split("-", 1)[1]: eixo for pid, eixo in direto.items()}
    ids, eixos, herdados = [], [], []
    for r in rows("SELECT id_partido, sigla FROM Partido"):
        eixo = direto.get(r["id_partido"])
        if not eixo and r["sigla"] in renames:
            eixo = por_sigla.get(renames[r["sigla"]])
            if eixo:
                herdados.append(f"{r['sigla']} → {renames[r['sigla']]}")
        if eixo:
            ids.append(r["id_partido"])
            eixos.append(eixo)
    return ids, eixos, sorted(herdados)


def _shares(items):
    total = sum(i["votos"] for i in items) or 1
    return {i["eixo"]: i["votos"] / total for i in items}


def _lider(shares):
    eixo = max(shares, key=shares.get)
    return {"eixo": eixo, "participacao": shares[eixo]}


@router.get("/orientacao")
def orientacao(
    cargo: int = 13, regiao: str = "", uf: str = "", municipio: str = "", porte: str = ""
):
    cargo, regiao, uf, municipio = _cargo(cargo), _regiao(regiao), _uf(uf), _municipio(municipio)
    porte = "" if municipio else _porte(porte)
    ids, eixos, herdados = _mapa_eixos()
    p = {
        "ids": ids,
        "eixos": eixos,
        "cargo": cargo,
        "regiao": regiao,
        "uf": uf,
        "municipio": municipio,
        "porte": porte,
    }

    serie_rows = rows(
        query_sql(
            ORIENT,
            consulta="SELECT ano, eixo, SUM(votos)::BIGINT AS votos FROM base GROUP BY ALL ORDER BY ano",
        ),
        p,
    )
    anos = sorted({r["ano"] for r in serie_rows})
    serie = []
    for ano in anos:
        items = [r for r in serie_rows if r["ano"] == ano]
        serie.append(
            {"ano": ano, "votos": sum(i["votos"] for i in items), "participacao": _shares(items)}
        )

    # Partes do território: regiões no Brasil, UFs dentro de uma região.
    partes = []
    nivel = "municipio" if municipio else "uf" if uf else "regiao" if regiao else "brasil"
    coluna = {"brasil": "regiao", "regiao": "uf"}.get(nivel)
    if coluna:
        parte_rows = rows(
            query_sql(
                ORIENT,
                consulta=f"SELECT {coluna} AS parte, ano, eixo, SUM(votos)::BIGINT AS votos "
                "FROM base GROUP BY ALL",
            ),
            p,
        )
        for nome in sorted({r["parte"] for r in parte_rows}):
            linha = []
            for ano in anos:
                items = [r for r in parte_rows if r["parte"] == nome and r["ano"] == ano]
                if items:
                    sh = _shares(items)
                    linha.append({"ano": ano, **_lider(sh), "participacao_eixos": sh})
            partes.append({"nome": nome, "anos": linha})

    # Estabilidade: eixo mais votado em cada município, eleição a eleição.
    estabilidade = None
    if nivel != "municipio":
        lideres = rows(
            query_sql(
                ORIENT,
                consulta="""SELECT id_municipio, ano, ARG_MAX(eixo, votos) AS lider
                FROM (SELECT id_municipio, ano, eixo, SUM(votos) AS votos FROM base GROUP BY ALL)
                GROUP BY ALL""",
            ),
            p,
        )
        por_mun = {}
        for r in lideres:
            por_mun.setdefault(r["id_municipio"], {})[r["ano"]] = r["lider"]
        transicoes = []
        for a, b in zip(anos, anos[1:]):
            pares = [(m[a], m[b]) for m in por_mun.values() if a in m and b in m]
            mudou = [x for x in pares if x[0] != x[1]]
            transicoes.append(
                {
                    "de": a,
                    "para": b,
                    "municipios": len(pares),
                    "mudaram": len(mudou),
                    "mudaram_com_sem_classificacao": sum(SEM in x for x in mudou),
                }
            )
        completos = [m for m in por_mun.values() if all(a in m for a in anos)]
        estabilidade = {
            "municipios": len(por_mun),
            "observados_em_todas": len(completos),
            "mesmo_lider_sempre": sum(len(set(m.values())) == 1 for m in completos),
            "transicoes": transicoes,
        }

    return {
        "escopo": {
            "nivel": nivel,
            "cargo": CARGOS[cargo],
            "regiao": regiao,
            "uf": uf,
            "municipio": municipio,
            "porte": porte,
        },
        "eixos": [*EIXOS, SEM],
        "serie": serie,
        "partes": partes,
        "estabilidade": estabilidade,
        "metodo": {
            "fonte": "Orientacao_Partidaria (base nacional local)",
            "renomeacoes_herdadas": herdados,
            "nota": "Votos nominais + legenda, 1º turno de eleições ordinárias. "
            "Partidos fora da classificação e fusões permanecem sem classificação.",
        },
    }


PESO_EIXO = """CASE eixo WHEN 'ESQUERDA' THEN -1 WHEN 'CENTRO-ESQUERDA' THEN -0.5
  WHEN 'CENTRO' THEN 0 WHEN 'CENTRO-DIREITA' THEN 0.5 WHEN 'DIREITA' THEN 1 END"""


INDICE_SQL = f"""ROUND(SUM(votos * {PESO_EIXO})
  / NULLIF(SUM(votos) FILTER (WHERE eixo <> '{SEM}'), 0), 3)"""


@router.get("/orientacao/porte")
def orientacao_porte(cargo: int = 13, regiao: str = "", uf: str = ""):
    """Índice de viés (−1 … +1) por porte do município em cada eleição."""
    cargo, regiao, uf = _cargo(cargo), _regiao(regiao), _uf(uf)
    ids, eixos, _ = _mapa_eixos()
    data = rows(
        query_sql(
            ORIENT,
            consulta=f"""SELECT ano, porte, {INDICE_SQL} AS indice,
              COUNT(DISTINCT id_municipio) AS municipios, SUM(votos)::BIGINT AS votos
              FROM base WHERE porte IS NOT NULL GROUP BY ALL ORDER BY ano""",
        ),
        {"ids": ids, "eixos": eixos, "cargo": cargo, "regiao": regiao, "uf": uf,
         "municipio": "", "porte": ""},
    )
    return {"portes": [{"id": k, "nome": v} for k, v in PORTES], "linhas": data}


@router.get("/orientacao/estados")
def orientacao_estados(cargo: int = 13, ano: int = 2024, porte: str = ""):
    """Índice de viés e divisão dos votos por eixo em cada UF, numa eleição."""
    cargo, porte = _cargo(cargo), _porte(porte)
    if not 2000 <= ano <= 2030:
        raise HTTPException(400, "Ano inválido")
    ids, eixos, _ = _mapa_eixos()
    shares = ", ".join(
        f"ROUND(SUM(votos) FILTER (WHERE eixo = '{e}') / NULLIF(SUM(votos), 0), 3) AS \"{e}\""
        for e in [*EIXOS, SEM]
    )
    data = rows(
        query_sql(
            ORIENT,
            consulta=f"""SELECT uf, {INDICE_SQL} AS indice,
              ROUND(SUM(votos) FILTER (WHERE eixo <> '{SEM}') / NULLIF(SUM(votos), 0), 3) AS cobertura,
              COUNT(DISTINCT id_municipio) AS municipios, SUM(votos)::BIGINT AS votos, {shares}
              FROM base WHERE ano = $ano GROUP BY 1 ORDER BY indice""",
        ),
        {"ids": ids, "eixos": eixos, "cargo": cargo, "regiao": "", "uf": "",
         "municipio": "", "porte": porte, "ano": ano},
    )
    for r in data:
        r["participacao"] = {e: r.pop(e) or 0 for e in [*EIXOS, SEM]}
    return {"ano": ano, "cargo": CARGOS[cargo], "estados": data}


@router.get("/orientacao/mapa")
def orientacao_mapa(cargo: int = 13, ano: int = 2024, porte: str = ""):
    """Índice de viés por município (−1 esquerda … +1 direita) entre votos classificados."""
    cargo, porte = _cargo(cargo), _porte(porte)
    if not 2000 <= ano <= 2030:
        raise HTTPException(400, "Ano inválido")
    ids, eixos, _ = _mapa_eixos()
    shares = ", ".join(
        f"ROUND(SUM(votos) FILTER (WHERE eixo = '{e}') / NULLIF(SUM(votos), 0), 3) AS \"{e}\""
        for e in [*EIXOS, SEM]
    )
    data = rows(
        query_sql(
            ORIENT,
            consulta=f"""SELECT id_municipio AS id,
              ANY_VALUE(municipio_nome) AS nome, ANY_VALUE(uf) AS uf,
              ROUND(SUM(votos * {PESO_EIXO}) / NULLIF(SUM(votos) FILTER (WHERE eixo <> '{SEM}'), 0), 3) AS indice,
              ROUND(SUM(votos) FILTER (WHERE eixo <> '{SEM}') / NULLIF(SUM(votos), 0), 3) AS cobertura,
              {shares}
              FROM base WHERE ano = $ano GROUP BY 1""",
        ),
        {
            "ids": ids,
            "eixos": eixos,
            "cargo": cargo,
            "regiao": "",
            "uf": "",
            "municipio": "",
            "porte": porte,
            "ano": ano,
        },
    )
    # Formato em colunas: ~5.570 municípios sem repetir nomes de campo.
    col = lambda key: [r[key] for r in data]
    return {
        "ano": ano,
        "cargo": CARGOS[cargo],
        "ids": col("id"),
        "nomes": col("nome"),
        "ufs": col("uf"),
        "indice": col("indice"),
        "cobertura": col("cobertura"),
        "participacao": {e: col(e) for e in [*EIXOS, SEM]},
    }


# ---------- Mulheres: eleitorado ----------
@router.get("/mulheres/eleitorado")
def mulheres_eleitorado():
    """Eleitorado apto por gênero e comparecimento total por eleição."""
    eleitorado = rows(query_sql("local_brasil/sql/mulheres_eleitorado.sql"))
    comparecimento = {
        r["ano"]: r for r in rows(query_sql("local_brasil/sql/mulheres_comparecimento.sql"))
    }
    for r in eleitorado:
        c = comparecimento.get(r["ano"], {})
        r["aptos_participacao"] = c.get("aptos")
        r["compareceram"] = c.get("compareceram")
    return {
        "anos": eleitorado,
        "metodo": {
            "eleitorado": "Perfil_Eleitorado: eleitores aptos por gênero, todos os municípios.",
            "comparecimento": "Participacao_Eleitoral: aptos e comparecimento do 1º turno "
            "de eleições ordinárias. A base não separa o comparecimento por gênero.",
        },
    }


CAND_F = "local_brasil/sql/mulheres_candidaturas.sql"


@router.get("/mulheres/representacao")
def mulheres_representacao(cargo: int = 13):
    """Parcela feminina no eleitorado, nas candidaturas e entre eleitos, por eleição."""
    cargo = _cargo(cargo)
    cand = rows(
        query_sql(
            CAND_F,
            consulta="""SELECT ano, COUNT(*) AS candidaturas, COUNT(*) FILTER (WHERE mulher) AS candidatas,
              SUM(eleito::INT) AS eleitos, SUM((eleito AND mulher)::INT) AS eleitas
              FROM base GROUP BY ano ORDER BY ano""",
        ),
        {"cargo": cargo, "ano": 0},
    )
    eleitorado = {r["ano"]: r for r in rows(query_sql("local_brasil/sql/mulheres_eleitorado.sql"))}
    for r in cand:
        e = eleitorado.get(r["ano"])
        r["eleitoras"] = e and e["feminino"] / (e["feminino"] + e["masculino"])
    return {"cargo": CARGOS[cargo], "anos": cand}


@router.get("/mulheres/estados")
def mulheres_estados(cargo: int = 6, ano: int = 2022):
    """Cargos estaduais e federais: mulheres entre os eleitos de cada UF e quem são elas."""
    cargo = _cargo(cargo)
    if cargo in (11, 13):
        raise HTTPException(400, "Use /mulheres/camaras para cargos municipais")
    data = rows(
        query_sql(
            CAND_F,
            consulta="""SELECT ano, uf, mulher, nome_urna AS nome, partido
              FROM base WHERE eleito""",
        ),
        {"cargo": cargo, "ano": 0},
    )
    anos = sorted({r["ano"] for r in data})
    if ano not in anos:
        raise HTTPException(400, "Ano sem eleição para este cargo")
    serie = [
        {
            "ano": a,
            "eleitos": sum(r["ano"] == a for r in data),
            "eleitas": sum(r["ano"] == a and r["mulher"] for r in data),
        }
        for a in anos
    ]
    estados = {}
    for r in data:
        if r["ano"] != ano:
            continue
        e = estados.setdefault(r["uf"], {"uf": r["uf"], "eleitos": 0, "eleitas": 0, "nomes": []})
        e["eleitos"] += 1
        if r["mulher"]:
            e["eleitas"] += 1
            e["nomes"].append({"nome": r["nome"], "partido": r["partido"]})
    for e in estados.values():
        e["nomes"].sort(key=lambda n: n["nome"] or "")
    return {
        "cargo": CARGOS[cargo],
        "ano": ano,
        "anos": anos,
        "serie": serie,
        "estados": sorted(estados.values(), key=lambda e: e["uf"]),
    }


@router.get("/mulheres/camaras")
def mulheres_camaras(ano: int = 2024, cargo: int = 13):
    """Mulheres eleitas por município (vereador ou prefeito) e municípios sem nenhuma eleita."""
    cargo = _cargo(cargo)
    if cargo not in (11, 13):
        raise HTTPException(400, "Cargo municipal inválido")
    por_mun = rows(
        query_sql(
            CAND_F,
            consulta="""SELECT ano, id_municipio AS id, SUM(eleito::INT) AS eleitos,
              SUM((eleito AND mulher)::INT) AS eleitas
              FROM base GROUP BY ALL""",
        ),
        {"cargo": cargo, "ano": 0},
    )
    # Candidaturas registradas, mas nenhum resultado (eleito/não eleito) na base.
    sem_resultado = [r["id"] for r in por_mun if r["ano"] == ano and not r["eleitos"]]
    por_mun = [r for r in por_mun if r["eleitos"]]
    anos = sorted({r["ano"] for r in por_mun})
    if ano not in anos:
        raise HTTPException(400, "Ano sem eleição municipal")
    serie = [
        {
            "ano": a,
            "municipios": sum(r["ano"] == a for r in por_mun),
            "sem_vereadora": sum(r["ano"] == a and r["eleitas"] == 0 for r in por_mun),
        }
        for a in anos
    ]
    atual = [r for r in por_mun if r["ano"] == ano]
    nomes = {
        r["id"]: r
        for r in rows("SELECT id_municipio AS id, nome, uf FROM Municipio")
    }
    # Por que um município fica sem dado neste ano.
    com_dado = {r["id"] for r in atual}
    faltantes = set(sem_resultado)

    def motivo(mid):
        if mid == "5300108":
            return "df"
        if mid == "2605459":
            return "distrito"
        return "sem_resultado" if mid in faltantes else "sem_eleicao"

    sem_dado = [
        {"id": mid, "nome": n["nome"], "uf": n["uf"], "motivo": motivo(mid)}
        for mid, n in sorted(nomes.items())
        if mid not in com_dado
    ]
    return {
        "ano": ano,
        "cargo": CARGOS[cargo],
        "anos": anos,
        "serie": serie,
        "ids": [r["id"] for r in atual],
        "nomes": [nomes.get(r["id"], {}).get("nome") for r in atual],
        "ufs": [nomes.get(r["id"], {}).get("uf") for r in atual],
        "eleitas": [r["eleitas"] for r in atual],
        "eleitos": [r["eleitos"] for r in atual],
        "sem_dado": sem_dado,
    }


@router.get("/mulheres/financiamento")
def mulheres_financiamento(cargo: int = 13):
    """Financiamento médio e mediano por candidatura de mulheres e homens, em cada eleição."""
    cargo = _cargo(cargo)
    data = rows(
        query_sql(
            CAND_F,
            consulta="""SELECT ano, mulher, COUNT(*) AS candidaturas,
              SUM(f.total) AS total, MEDIAN(COALESCE(f.total, 0)) AS mediana
              FROM base
              LEFT JOIN (
                SELECT id_candidatura, SUM(valor) AS total
                FROM Receita_Candidatura SEMI JOIN base USING (id_candidatura) GROUP BY 1
              ) f USING (id_candidatura)
              GROUP BY ALL ORDER BY ano""",
        ),
        {"cargo": cargo, "ano": 0},
    )
    anos = []
    for ano in sorted({r["ano"] for r in data}):
        g = {r["mulher"]: r for r in data if r["ano"] == ano}
        if True not in g or False not in g:
            continue
        media = lambda r: (r["total"] or 0) / r["candidaturas"] if r["candidaturas"] else None
        total_m, total_h = g[True]["total"] or 0, g[False]["total"] or 0
        cand_m, cand_h = g[True]["candidaturas"], g[False]["candidaturas"]
        anos.append(
            {
                "ano": ano,
                "total_mulheres": total_m,
                "total_homens": total_h,
                "media_mulheres": media(g[True]),
                "media_homens": media(g[False]),
                "candidatas": cand_m,
                "candidatos": cand_h,
                # Proporção: parcela das candidaturas x parcela do dinheiro.
                "parcela_candidaturas": cand_m / (cand_m + cand_h),
                "parcela_dinheiro": total_m / (total_m + total_h) if total_m + total_h else None,
            }
        )
    return {"cargo": CARGOS[cargo], "anos": [a for a in anos if a["total_homens"]]}


@router.get("/mulheres/campanha")
def mulheres_campanha(cargo: int = 13, ano: int = 2024):
    """Votos, financiamento e taxa de eleição de candidatas e candidatos."""
    cargo = _cargo(cargo)
    if not 2000 <= ano <= 2030:
        raise HTTPException(400, "Ano inválido")
    data = rows(
        query_sql(
            CAND_F,
            consulta="""SELECT mulher, COUNT(*) AS candidaturas, SUM(eleito::INT) AS eleitos,
              MEDIAN(votos) AS mediana_votos,
              MEDIAN(COALESCE(f.total, 0)) AS mediana_financiamento,
              SUM(f.publico) AS publico, SUM(f.total) AS total,
              COUNT(*) FILTER (WHERE votos <= 10) AS ate_10_votos
              FROM base
              LEFT JOIN (
                SELECT id_candidatura, SUM(valor) AS total,
                  SUM(valor) FILTER (WHERE tipo_financiamento = 'PUBLICO') AS publico
                FROM Receita_Candidatura
                SEMI JOIN base USING (id_candidatura)
                GROUP BY 1
              ) f USING (id_candidatura)
              GROUP BY mulher""",
        ),
        {"cargo": cargo, "ano": ano},
    )
    return {"cargo": CARGOS[cargo], "ano": ano, "grupos": data}


# ---------- Q08: financiamento público e privado ----------
FAIXA_SQL = """CASE
  WHEN pub + pri + ni = 0 THEN 'sem'
  WHEN pub + pri = 0 THEN 'nao_informado'
  WHEN pub = 0 THEN 'so_privado'
  WHEN pri = 0 THEN 'so_publico'
  WHEN pub / (pub + pri) <= 0.25 THEN 'ate_25'
  WHEN pub / (pub + pri) <= 0.50 THEN 'ate_50'
  WHEN pub / (pub + pri) <= 0.75 THEN 'ate_75'
  ELSE 'mais_75' END"""


@router.get("/financiamento")
def financiamento(ano: int = 2024, cargo: int = 13, uf: str = "", partido: str = ""):
    cargo, uf, partido = _cargo(cargo), _uf(uf), _partido(partido)
    if not 2000 <= ano <= 2030:
        raise HTTPException(400, "Ano inválido")
    p = {"cargo": cargo, "uf": uf, "ano": ano, "partido": partido, "municipio": ""}

    faixa_rows = rows(
        query_sql(
            FIN,
            consulta=f"""SELECT {FAIXA_SQL} AS faixa, COUNT(*) AS candidaturas,
              SUM(eleito::INT) AS eleitos, MEDIAN(votos) AS mediana_votos,
              MEDIAN(pub + pri + ni) AS mediana_financiamento
              FROM base GROUP BY 1""",
        ),
        p,
    )
    by_key = {r["faixa"]: r for r in faixa_rows}
    faixas = []
    for key, label in FAIXAS:
        r = by_key.get(key, {})
        n, e = r.get("candidaturas", 0), r.get("eleitos", 0) or 0
        faixas.append(
            {
                "faixa": key,
                "rotulo": label,
                "candidaturas": n,
                "eleitos": e,
                "taxa_eleicao": e / n if n else None,
                "mediana_votos": r.get("mediana_votos"),
                "mediana_financiamento": r.get("mediana_financiamento"),
            }
        )

    composicao = rows(
        query_sql(
            FIN,
            consulta="""SELECT eleito, COUNT(*) AS candidaturas,
              COUNT(*) FILTER (WHERE pub + pri + ni > 0) AS com_financiamento,
              SUM(pub) AS publico, SUM(pri) AS privado, SUM(ni) AS nao_informado,
              MEDIAN(pub + pri + ni) FILTER (WHERE pub + pri + ni > 0) AS mediana_financiamento,
              MEDIAN(pub / (pub + pri)) FILTER (WHERE pub + pri > 0) AS mediana_parcela_publica
              FROM base GROUP BY 1 ORDER BY eleito DESC""",
        ),
        p,
    )

    total = sum(f["candidaturas"] for f in faixas)
    eleitos = sum(f["eleitos"] for f in faixas)
    return {
        "escopo": {
            "ano": ano,
            "cargo": CARGOS[cargo],
            "uf": uf,
            "partido": _partidos().get(partido, ""),
        },
        "resumo": {
            "candidaturas": total,
            "eleitos": eleitos,
            "taxa_geral": eleitos / total if total else None,
        },
        "faixas": faixas,
        "composicao": composicao,
        "metodo": {
            "fonte": "Receita_Candidatura.tipo_financiamento (base nacional local)",
            "nota": "Parcela pública = público ÷ (público + privado). Candidaturas do 1º turno "
            "de eleições ordinárias com resultado registrado; eleito inclui o 2º turno.",
        },
    }


@router.get("/financiamento/serie")
def financiamento_serie(cargo: int = 13, uf: str = "", partido: str = ""):
    """Parcela pública do dinheiro de eleitos e não eleitos em todas as eleições do cargo."""
    cargo, uf, partido = _cargo(cargo), _uf(uf), _partido(partido)
    return rows(
        query_sql(
            FIN,
            consulta="""SELECT ano, eleito, SUM(pub) AS publico, SUM(pri) AS privado,
              SUM(ni) AS nao_informado FROM base GROUP BY ALL ORDER BY ano, eleito DESC""",
        ),
        {"cargo": cargo, "uf": uf, "ano": 0, "partido": partido, "municipio": ""},
    )


# "total" inclui o dinheiro de origem não informada (em 2002 é todo o dinheiro da base).
TIPOS = {"publico": "pub", "privado": "pri", "total": "pub + pri + ni"}
ORDEM_B = {"publico": "b.pub", "privado": "b.pri", "total": "b.pub + b.pri + b.ni"}


def _fin_cand():
    """Uma linha por candidatura (todas as eleições e cargos) com público/privado/não informado.

    Montada uma vez (~5 s); depois cada combinação de filtros responde em milissegundos.
    """
    return ensure_table(
        "fin_cand",
        query_sql(FIN, consulta="SELECT * FROM base"),
        {"cargo": 0, "uf": "", "ano": 0, "partido": "", "municipio": ""},
    )


def _aquecer_financiamento():
    """Monta a tabela de financiamento em segundo plano ao iniciar o servidor."""
    import os
    import threading

    if not os.getenv("LOCAL_DUCKDB_PATH"):
        return

    def run():
        try:
            _fin_cand()
        except Exception:  # sem base ou falha: a primeira consulta tenta de novo
            pass

    threading.Thread(target=run, name="aquecer-financiamento", daemon=True).start()


@router.on_event("startup")
def _startup():
    _aquecer_financiamento()


FIN_WHERE = """($ano = 0 OR ano = $ano) AND ($cargo = 0 OR id_cargo = $cargo)
  AND ($uf = '' OR uf = $uf) AND ($municipio = '' OR id_municipio = $municipio)"""


def _recorte_fin(ano, cargo, uf, municipio, tipo):
    """ano = 0 e cargo = 0 significam todas as eleições e todos os cargos."""
    cargo = cargo if cargo == 0 else _cargo(cargo)
    uf, municipio = _uf(uf), _municipio(municipio)
    if ano != 0 and not 2000 <= ano <= 2030:
        raise HTTPException(400, "Ano inválido")
    if tipo not in TIPOS:
        raise HTTPException(400, "Tipo de financiamento inválido")
    params = {"cargo": cargo, "uf": uf, "ano": ano, "municipio": municipio}
    return cargo, params


@router.get("/financiamento/partidos")
def financiamento_partidos(
    ano: int = 2024, cargo: int = 13, uf: str = "", municipio: str = "", tipo: str = "total"
):
    """Partidos ordenados pelo dinheiro público, privado ou total declarado no recorte."""
    cargo, p = _recorte_fin(ano, cargo, uf, municipio, tipo)
    data = rows(
        f"""SELECT id_partido, COUNT(*) AS candidaturas, SUM(eleito::INT) AS eleitos,
          SUM(pub) AS publico, SUM(pri) AS privado, SUM(ni) AS nao_informado
          FROM {_fin_cand()} WHERE {FIN_WHERE}
          GROUP BY 1 HAVING SUM({TIPOS[tipo]}) > 0
          ORDER BY SUM({TIPOS[tipo]}) DESC""",
        p,
        main=True,
    )
    siglas = _partidos()
    for r in data:
        r["sigla"] = siglas.get(r["id_partido"], r["id_partido"])
    return {"ano": ano, "cargo": CARGOS.get(cargo, "Todos os cargos"), "tipo": tipo, "partidos": data}


@router.get("/financiamento/ranking")
def financiamento_ranking(
    ano: int = 2024,
    cargo: int = 13,
    uf: str = "",
    municipio: str = "",
    tipo: str = "total",
    limite: int = 20,
):
    """Candidaturas que mais receberam dinheiro público, privado ou total no recorte."""
    cargo, p = _recorte_fin(ano, cargo, uf, municipio, tipo)
    limite = max(5, min(limite, 50))
    table = _fin_cand()
    data = rows(
        f"""SELECT b.nome_urna AS nome, b.id_partido, b.uf, m.nome AS municipio,
          b.ano, b.id_cargo, b.eleito, b.votos,
          b.pub AS publico, b.pri AS privado, b.ni AS nao_informado
          FROM (SELECT * FROM {table} WHERE {FIN_WHERE} AND {TIPOS[tipo]} > 0
                ORDER BY {TIPOS[tipo]} DESC LIMIT {limite}) b
          LEFT JOIN Municipio m USING (id_municipio)
          ORDER BY {ORDEM_B[tipo]} DESC""",
        p,
        main=True,
    )
    resumo = rows(
        f"""SELECT COUNT(*) AS candidaturas, SUM(pub) AS publico, SUM(pri) AS privado,
          SUM(ni) AS nao_informado,
          COUNT(*) FILTER (WHERE pub + pri + ni > 0) AS com_dinheiro
          FROM {table} WHERE {FIN_WHERE}""",
        p,
        main=True,
    )[0]
    siglas = _partidos()
    for r in data:
        r["partido"] = siglas.get(r.pop("id_partido"), "")
        r["cargo"] = CARGOS.get(r.pop("id_cargo"), "")
    return {
        "ano": ano,
        "cargo": CARGOS.get(cargo, "Todos os cargos"),
        "tipo": tipo,
        "resumo": resumo,
        "pessoas": data,
    }
