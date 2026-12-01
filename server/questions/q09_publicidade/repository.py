"""Consultas somente leitura da Q9; reutiliza a normalização existente."""

import os

from core.sql import query_sql
import unicodedata
import re
from decimal import Decimal
from functools import lru_cache

from fastapi import HTTPException
from .history import HistoryMetrics, history_mode, history_payload

# Base local: despesas de campanha de todas as UFs, de 2002 a 2026.
ANOS = tuple(range(2002, 2027, 2))
UFS = (
    "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
    "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
)


def _ident(value):
    return '"' + value.replace('"', '""') + '"'


def _codigo(value):
    text = unicodedata.normalize("NFD", value.strip())
    return "".join(c for c in text if unicodedata.category(c) != "Mn").upper()


def _fontes(consultar):
    rows = consultar(query_sql("questions/q09_publicidade/sql/repository__fontes_01.sql"))
    for schema in ("main", "der_bdr"):
        found = {
            r["table_name"].lower(): ".".join(
                map(_ident, (r["table_catalog"], schema, r["table_name"]))
            )
            for r in rows
            if r["table_schema"] == schema
        }
        if all(name in found for name in ("candidatura", "eleicao", "despesa_candidatura")):
            found["_schema"] = schema
            return found
    raise HTTPException(
        503, "O banco selecionado não contém as tabelas de despesas e candidaturas da Q9."
    )


def _filtros_candidaturas(ano, cargo, uf, id_candidatura=None, id_municipio=None):
    where = "e.ano=? AND upper(strip_accents(trim(e.cargo)))=? AND c.uf IS NOT NULL"
    params = [ano, _codigo(cargo)]
    if uf:
        where += " AND c.uf=?"
        params.append(uf)
    if id_municipio:
        where += " AND c.id_municipio=?"
        params.append(str(id_municipio))
    if id_candidatura:
        where += " AND c.id_candidatura=?"
        params.append(id_candidatura)
    return where, params


def _recorte(refs, ano, cargo, uf, id_candidatura=None, id_municipio=None):
    where, params = _filtros_candidaturas(ano, cargo, uf, id_candidatura, id_municipio)
    source = (
        f"{refs['despesa_candidatura']} d JOIN {refs['candidatura']} c USING(id_candidatura) "
        f"JOIN {refs['eleicao']} e USING(id_eleicao)"
    )
    return source, where, params


def _buscar_candidatos(
    consultar, refs, ano, cargo, uf, busca="", id_candidatura=None, id_municipio=None, partido=None
):
    if not all(t in refs for t in ("candidato", "municipio", "partido")):
        raise HTTPException(
            503, "O banco não contém o cadastro necessário para pesquisar candidatos."
        )
    source, where, params = _recorte(refs, ano, cargo, uf, id_candidatura, id_municipio)
    if partido:
        where += " AND upper(trim(p.sigla))=?"
        params.append(partido.strip().upper())
    if busca:
        where += """ AND (contains(upper(strip_accents(coalesce(c.nome_urna,''))),?)
            OR contains(upper(strip_accents(coalesce(a.nome_civil,''))),?))"""
        params += [_codigo(busca), _codigo(busca)]
    return consultar(
        query_sql(
            "questions/q09_publicidade/sql/repository__buscar_candidatos_01.sql",
            fragment_0=source,
            fragment_1=refs["candidato"],
            fragment_2=refs["municipio"],
            fragment_3=refs["partido"],
            fragment_4=where,
        ),
        params,
    )


def candidatos(consultar, ano, cargo, busca="", uf=None, id_municipio=None, partido=None):
    if ano not in ANOS or not cargo or not cargo.strip():
        raise HTTPException(422, "Selecione um ano e cargo válidos para a Q9.")
    uf = uf.upper() if uf else None
    if uf and uf not in UFS:
        raise HTTPException(422, "UF fora do recorte disponível.")
    busca = busca.strip() if busca else ""
    if len(busca) == 1:
        return {"candidatos": [], "tem_mais": False}
    if len(busca) > 120:
        raise HTTPException(422, "A busca aceita até 120 caracteres.")
    rows = _buscar_candidatos(
        consultar, _fontes(consultar), ano, cargo, uf, busca,
        id_municipio=id_municipio, partido=partido,
    )
    return {"candidatos": rows[:20], "tem_mais": len(rows) > 20}


def opcoes(consultar):
    refs = _fontes(consultar)
    rows = consultar(
        query_sql(
            "questions/q09_publicidade/sql/repository_opcoes_01.sql",
            fragment_0=refs["despesa_candidatura"],
            fragment_1=refs["candidatura"],
            fragment_2=refs["eleicao"],
        )
    )
    return {
        "opcoes": [
            dict(ano=r["ano"], cargo=r["cargo"], rotulo=r["cargo"].capitalize()) for r in rows
        ],
        "anos": list(ANOS),
        "ufs": list(UFS),
    }


def scope_parties(consultar, ano, cargo, uf=None, id_municipio=None):
    if ano not in ANOS or not cargo.strip():
        raise HTTPException(422, "Informe um ano e cargo válidos.")
    if uf and uf not in UFS:
        raise HTTPException(422, "UF fora da cobertura.")
    refs = _fontes(consultar)
    if "partido" not in refs:
        raise HTTPException(503, "Cadastro de partidos indisponível.")
    return consultar(
        query_sql(
            "questions/q09_publicidade/sql/repository_scope_parties.sql",
            fragment_0=refs["candidatura"],
            fragment_1=refs["eleicao"],
            fragment_2=refs["partido"],
        ),
        [ano, _codigo(cargo), uf, uf, id_municipio, id_municipio],
    )


@lru_cache(maxsize=50000)
def _classificar(categoria):
    # Não modifica o gerador ou as regras que o usuário decidiu manter.
    from q9_normalizacao.gerar_normalizacao import classify

    result = classify(categoria)
    return (
        result["categoria_padronizada"],
        result["grupo_despesa"],
        result["eh_publicidade_sugerida"],
        result["status_classificacao"],
        result["requer_revisao"],
    )


def _normalizacao_do_recorte(
    consultar, refs, fonte_categorias="unnest(?::VARCHAR[]) AS recorte(categoria)"
):
    """Reusa a definição instalada, trocando só a entrada da view gerada.

    A view global aplica regex sobre todas as descrições de despesas antes
    do filtro externo. A relação de parâmetros evita esse trabalho global,
    preservando aliases, regras e decisões de classificação do catálogo.
    Views personalizadas que não seguem esse formato continuam intactas.
    """
    if not all(
        name in refs
        for name in ("vw_q9_categorias", "vw_q9_regras_categorias", "vw_q9_aliases_categorias")
    ):
        return None
    definicoes = consultar(
        query_sql("questions/q09_publicidade/sql/repository__normalizacao_do_recorte_02.sql"),
        [refs["_schema"]],
    )
    if not definicoes or not definicoes[0]["sql"]:
        return None
    definicao = definicoes[0]["sql"]
    qualificador = r'(?:(?:"[^"]+"|\w+)\.)*'
    entrada = re.search(
        r"\bAS\s+WITH\s+distintas\s+AS\s*\(\s*SELECT\s+DISTINCT\s+"
        r"categoria\s+AS\s+categoria_original\s*,\s*"
        + qualificador
        + r"q9_normalizar_categoria\(categoria\)\s+AS\s+chave\s+FROM\s+"
        + qualificador
        + r'"?Despesa_Candidatura"?\s*\)\s*,\s*chaves\s+AS\s*\(',
        definicao,
        re.IGNORECASE,
    )
    if not entrada:
        return None
    schema = refs["vw_q9_categorias"].rsplit(".", 1)[0]
    return query_sql(
        "questions/q09_publicidade/sql/repository__normalizacao_do_recorte_01.sql",
        fragment_0=refs["vw_q9_regras_categorias"],
        fragment_1=refs["vw_q9_aliases_categorias"],
        fragment_2=schema,
        fragment_3=definicao[entrada.end() :].rstrip().rstrip(";"),
        fragment_4=fonte_categorias,
    )


def _normalizacao(consultar, refs, categorias):
    origem = "views_q9" if "vw_q9_categorias" in refs else "regras_locais_q9"
    dimension = {}
    if categorias and origem == "views_q9":
        consulta_recorte = _normalizacao_do_recorte(consultar, refs)
        fonte = f"({consulta_recorte})" if consulta_recorte else refs["vw_q9_categorias"]
        filtro = (
            ""
            if consulta_recorte
            else """JOIN unnest(?::VARCHAR[]) f(categoria)
            ON n.categoria_original IS NOT DISTINCT FROM f.categoria"""
        )
        rows = consultar(
            query_sql(
                "questions/q09_publicidade/sql/repository__normalizacao_01.sql",
                fragment_0=fonte,
                fragment_1=filtro,
            ),
            [tuple(categorias)],
        )
        for row in rows:
            raw = row["categoria_original"]
            if raw in dimension:
                raise HTTPException(
                    503, "Há classificações conflitantes para uma mesma descrição na Q9."
                )
            dimension[raw] = tuple(
                row[k]
                for k in (
                    "categoria_padronizada",
                    "grupo_despesa",
                    "eh_publicidade_sugerida",
                    "status_classificacao",
                    "requer_revisao",
                )
            )
        if set(dimension) != set(categorias):
            raise HTTPException(
                503, "A normalização da Q9 está incompleta para o recorte selecionado."
            )
    else:
        dimension = {raw: _classificar(raw) for raw in categorias}
    arrays = [categorias] + [[dimension[raw][i] for raw in categorias] for i in range(5)]
    return arrays, origem


_CATEGORIAS = {}


def _categorias_do_recorte(consultar, refs, recorte, params):
    """Categorias a classificar. No banco local são poucas dezenas no total: lê-se a
    lista inteira uma vez (sem varrer o recorte); no MotherDuck, só as do recorte."""
    if os.getenv("LOCAL_DUCKDB_PATH", "").strip():
        fonte = refs["despesa_candidatura"]
        if fonte not in _CATEGORIAS:
            _CATEGORIAS[fonte] = [
                r["categoria"]
                for r in consultar(f"SELECT DISTINCT categoria FROM {fonte} ORDER BY categoria")
            ]
        return _CATEGORIAS[fonte]
    return [
        r["categoria"]
        for r in consultar(
            f"WITH base AS ({recorte}) SELECT DISTINCT categoria FROM base ORDER BY categoria",
            params,
        )
    ]


def resumo(
    consultar,
    ano,
    cargo,
    uf=None,
    criterio="sugeridas",
    id_candidatura=None,
    id_municipio=None,
    partido=None,
    historico=False,
):
    if ano not in ANOS:
        raise HTTPException(422, "Ano fora da cobertura prevista da Q9.")
    if not cargo or not cargo.strip():
        raise HTTPException(422, "Selecione o cargo disputado.")
    uf = uf.upper() if uf else None
    if uf and uf not in UFS:
        raise HTTPException(422, "UF fora do recorte disponível.")
    if criterio not in ("sugeridas", "explicitas"):
        raise HTTPException(422, "Critério de classificação inválido.")
    refs = _fontes(consultar)
    candidato = None
    if id_candidatura:
        encontrados = _buscar_candidatos(
            consultar, refs, ano, cargo, uf, id_candidatura=id_candidatura
        )
        if not encontrados:
            raise HTTPException(
                404, "Candidatura sem despesas no ano, cargo e estado selecionados."
            )
        candidato = encontrados[0]
    where, params = _filtros_candidaturas(ano, cargo, uf, id_candidatura, id_municipio)
    source = f"{refs['candidatura']} c JOIN {refs['eleicao']} e USING(id_eleicao)"
    if partido:
        if "partido" not in refs:
            raise HTTPException(503, "Cadastro de partidos indisponível.")
        where += f" AND EXISTS (SELECT 1 FROM {refs['partido']} p WHERE p.id_partido=c.id_partido AND upper(trim(p.sigla))=?)"
        params.append(partido.strip().upper())
    # Agrega na fonte antes de trazer a classificação para o processo Python.
    # Um JOIN entre arrays locais e todas as despesas pode deslocar a leitura
    # inteira do MotherDuck para a máquina do servidor.
    # As somas são feitas no próprio banco: o Python recebe dezenas de linhas em vez
    # de uma por candidatura × categoria (mais de 1,7 milhão no Brasil inteiro).
    # Só a classificação das categorias (poucas dezenas) passa pelo Python.
    recorte = query_sql(
        "questions/q09_publicidade/sql/repository_resumo_01.sql",
        fragment_0=refs["despesa_candidatura"],
        fragment_1=source,
        fragment_2=where,
    )
    categorias = _categorias_do_recorte(consultar, refs, recorte, params)
    arrays, origem = _normalizacao(consultar, refs, categorias)
    classificacao = dict(zip(categorias, zip(*arrays[1:])))
    linhas = {"padronizada": [], "grupo": [], "elegivel": [], "campo": [], "revisar": [], "modo": []}
    for categoria in categorias:
        padronizada, grupo, publicidade, status, revisar = classificacao[categoria]
        elegivel = publicidade is True and (
            criterio == "sugeridas" or (status == "ALIAS_EXPLICITO" and revisar is False)
        )
        linhas["padronizada"].append(padronizada)
        linhas["grupo"].append(grupo)
        linhas["elegivel"].append(elegivel)
        linhas["campo"].append(
            "indefinido" if publicidade is None else "fora_publicidade" if publicidade is False
            else "excluido_criterio"
        )
        linhas["revisar"].append(revisar is True)
        linhas["modo"].append(history_mode(grupo))
    cls_params = [tuple(categorias)] + [tuple(linhas[k]) for k in linhas]
    # A base do recorte é lida uma vez (MATERIALIZED) e reaproveitada pelas somas.
    x = f"""WITH base AS ({recorte}),
        cls AS (SELECT unnest(?::VARCHAR[]) categoria, unnest(?::VARCHAR[]) padronizada,
                       unnest(?::VARCHAR[]) grupo, unnest(?::BOOLEAN[]) elegivel,
                       unnest(?::VARCHAR[]) campo, unnest(?::BOOLEAN[]) revisar,
                       unnest(?::VARCHAR[]) modo),
        x AS MATERIALIZED (
              SELECT b.*, cls.padronizada, cls.grupo, cls.elegivel, cls.campo, cls.revisar, cls.modo
              FROM base b JOIN cls ON b.categoria IS NOT DISTINCT FROM cls.categoria)"""
    all_params = params + cls_params
    # Uma consulta: total geral, por grupo e por grupo × categoria (GROUPING SETS).
    somas = consultar(
        x + """ SELECT GROUPING(grupo) g_grupo, GROUPING(padronizada) g_categoria,
            grupo grupo_despesa, padronizada categoria_padronizada,
            coalesce(sum(valor), 0) o_total_campanha,
            coalesce(sum(sem_valor), 0) o_sem_valor,
            coalesce(sum(registros), 0) o_registros_campanha,
            count(*) FILTER (WHERE elegivel) o_elegiveis,
            coalesce(sum(valor) FILTER (WHERE elegivel), 0) o_valor,
            coalesce(sum(registros) FILTER (WHERE elegivel), 0) o_registros,
            count(DISTINCT id_candidatura) FILTER (WHERE elegivel) o_candidaturas,
            coalesce(sum(valor) FILTER (WHERE elegivel AND revisar), 0) o_em_revisao,
            coalesce(sum(ajustes_negativos) FILTER (WHERE elegivel), 0) o_ajustes_negativos,
            coalesce(sum(valor) FILTER (WHERE NOT elegivel AND campo = 'indefinido'), 0) o_indefinido,
            coalesce(sum(valor) FILTER (WHERE NOT elegivel AND campo = 'fora_publicidade'), 0) o_fora_publicidade,
            coalesce(sum(valor) FILTER (WHERE NOT elegivel AND campo = 'excluido_criterio'), 0) o_excluido_criterio,
            count(DISTINCT id_candidatura) FILTER (WHERE registros > sem_valor) o_cobertas
          FROM x GROUP BY GROUPING SETS ((), (grupo), (grupo, padronizada))""",
        all_params,
    )
    somas = [{k[2:] if k.startswith("o_") else k: v for k, v in r.items()} for r in somas]
    t = next(r for r in somas if r["g_grupo"] and r["g_categoria"])
    denominator = Decimal(str(t["valor"]))

    def item(row):
        value = Decimal(str(row["valor"]))
        return {
            "grupo": row["grupo_despesa"],
            "categoria": row["categoria_padronizada"],
            "valor": float(value),
            "participacao": float(100 * value / denominator) if denominator > 0 else None,
            "candidaturas": row["candidaturas"],
            "registros": row["registros"],
            "em_revisao": float(row["em_revisao"]),
        }

    grupos = sorted(
        [item(r) for r in somas if not r["g_grupo"] and r["g_categoria"] and r["elegiveis"]],
        key=lambda r: (-r["valor"], r["grupo"] or ""),
    )
    palavras = sorted(
        [item(r) for r in somas if not r["g_grupo"] and not r["g_categoria"] and r["elegiveis"]],
        key=lambda r: (-r["valor"], r["categoria"] or ""),
    )
    historico_payload = None
    if historico:
        modos = consultar(
            x + """, per AS (
                SELECT modo, id_candidatura, sum(valor) v FROM x
                WHERE elegivel AND registros > sem_valor AND id_candidatura IS NOT NULL
                GROUP BY modo, id_candidatura)
              SELECT modo, sum(v) valor, median(v) FILTER (WHERE v > 0) mediana,
                     count(*) FILTER (WHERE v > 0) positivos, FALSE parcial
              FROM per GROUP BY modo
              UNION ALL
              SELECT DISTINCT modo, NULL, NULL, NULL, TRUE FROM x WHERE elegivel
                AND (registros <= sem_valor OR sem_valor > 0 OR id_candidatura IS NULL)""",
            all_params,
        )
        por_modo = [r for r in modos if not r["parcial"]]
        parciais = {r["modo"] for r in modos if r["parcial"]}
        historico_payload = history_payload(t["registros_campanha"], t["cobertas"], por_modo, parciais)
    return {
        "ano": ano,
        "cargo": _codigo(cargo),
        "uf": uf,
        "id_municipio": id_municipio,
        "ufs_cobertas": list(UFS),
        "criterio": criterio,
        "origem_normalizacao": origem,
        "grupos": grupos,
        "categorias": palavras,
        "candidato": candidato,
        **({"historico": historico_payload} if historico else {}),
        "resumo": {
            "publicidade": float(t["valor"]),
            "total_campanha": float(t["total_campanha"]),
            "indefinido": float(t["indefinido"]),
            "fora_publicidade": float(t["fora_publicidade"]),
            "excluido_criterio": float(t["excluido_criterio"]),
            "em_revisao": float(t["em_revisao"]),
            "registros": t["registros"],
            "candidaturas": t["candidaturas"],
            "sem_valor": t["sem_valor"],
            "ajustes_negativos": t["ajustes_negativos"],
            "tipos": len(grupos),
            "categorias": len(palavras),
        },
    }
