"""Read-only database connection, serialization and bounded query cache.

Com LOCAL_DUCKDB_PATH definido, as consultas usam o arquivo .duckdb local;
sem ele, usam o MotherDuck v4 (MOTHERDUCK_TOKEN).
"""

import os, re, threading, time
from copy import deepcopy
from datetime import date, datetime
from decimal import Decimal
from .config import DB, MOTHERDUCK_TARGET

_lock = threading.RLock()
_cache_lock = threading.Lock()
_con = None
_query_cache = {}
QUERY_CACHE_TTL = 900
QUERY_CACHE_SIZE = 128


# A base nacional local (pipeline_bdr_brasil) guarda os mesmos dados da v4 do
# MotherDuck com outro desenho. As consultas do portal foram escritas para a v4,
# então o modo local expõe, em memória, tabelas e views com os nomes e colunas
# da v4. Diferenças principais:
#   * v4 tem uma Eleicao por cargo; a local tem o cargo em id_cargo nas tabelas
#     de fatos. O id_eleicao da v4 vira "<id_eleicao local>#<id_cargo>".
#   * Resultado_Candidatura e Votos_Partido_Municipio da v4 têm `turno`.
#   * Participacao_Eleitoral da v4 tem uma linha por ano, cargo e município
#     (1º turno ordinário).
#   * Eleições "Extraordinárias" da base local são as suplementares da v4.
_L = "bdr_local.main"
_LOCAL_SETUP = [
    # Uma eleição v4 por par (eleição local, cargo) que aparece nos fatos.
    f"""CREATE TABLE {{db}}.main._pares AS
        SELECT DISTINCT id_eleicao, id_cargo FROM (
          SELECT id_eleicao, id_cargo FROM {_L}.Candidatura
          UNION ALL SELECT id_eleicao, id_cargo FROM {_L}.Votos_Partido_Municipio
          UNION ALL SELECT id_eleicao, id_cargo FROM {_L}.Participacao_Eleitoral)""",
    f"""CREATE TABLE {{db}}.main.Eleicao AS
        SELECT p.id_eleicao || '#' || p.id_cargo AS id_eleicao,
               e.id_eleicao AS id_eleicao_local, p.id_cargo,
               e.ano, UPPER(c.nome) AS cargo, e.data, e.turno,
               CASE WHEN e.tipo_eleicao ILIKE '%suplementar%'
                      OR e.tipo_eleicao ILIKE '%extraordin%' THEN 'ELEIÇÃO SUPLEMENTAR'
                    ELSE 'ELEIÇÃO ORDINÁRIA' END AS tipo_eleicao,
               e.cd_eleicao, e.descricao
        FROM {{db}}.main._pares p
        JOIN {_L}.Eleicao e ON e.id_eleicao = p.id_eleicao
        JOIN {_L}.Cargo c ON c.id_cargo = p.id_cargo""",
    f"""CREATE TABLE {{db}}.main._gastos AS
        SELECT id_candidatura, SUM(valor) AS total
        FROM {_L}.Despesa_Candidatura GROUP BY id_candidatura""",
]
_LOCAL_VIEWS = {
    "Candidato": f"""
        SELECT id_candidato, nome AS nome_civil, data_nascimento AS dt_nascimento,
               CAST(NULL AS VARCHAR) AS titulo_eleitoral, genero, raca,
               CAST(NULL AS VARCHAR) AS ocupacao, nome, data_nascimento,
               uf_nascimento, metodo_identificacao
        FROM {_L}.Candidato""",
    "Candidatura": f"""
        SELECT c.id_candidatura, c.id_candidato, c.id_eleicao || '#' || c.id_cargo AS id_eleicao,
               c.id_municipio, c.id_partido, c.uf, c.nome_urna, c.numero_urna,
               c.escolaridade AS escolaridade_candidatura, c.situacao_registro,
               CAST(c.patrimonio AS DOUBLE) AS patrimonio,
               CAST(g.total AS DOUBLE) AS gastos_campanha_total, c.sequencial,
               c.id_cargo, c.idade, c.escolaridade, c.ocupacao, c.reeleicao
        FROM {_L}.Candidatura c LEFT JOIN {{db}}.main._gastos g USING (id_candidatura)""",
    "Resultado_Candidatura": f"""
        SELECT r.id_candidatura, e.turno, r.situacao AS resultado, r.votos,
               r.percentual_votos, r.colocacao, r.situacao, r.eleito
        FROM {_L}.Resultado_Candidatura r
        JOIN {_L}.Candidatura c USING (id_candidatura)
        JOIN {_L}.Eleicao e ON e.id_eleicao = c.id_eleicao""",
    "Votos_Partido_Municipio": f"""
        SELECT v.id_eleicao || '#' || v.id_cargo AS id_eleicao, v.id_municipio, v.id_partido,
               e.turno, v.votos_nominais, v.votos_legenda, v.id_cargo
        FROM {_L}.Votos_Partido_Municipio v JOIN {_L}.Eleicao e USING (id_eleicao)""",
    "Participacao_Eleitoral": f"""
        SELECT p.id_municipio, e.ano AS ano_participacao, UPPER(c.nome) AS cargo,
               p.eleitorado_apto, p.comparecimento, p.abstencoes, p.taxa_abstencao,
               p.votos_brancos, p.votos_nulos, p.id_eleicao || '#' || p.id_cargo AS id_eleicao
        FROM {_L}.Participacao_Eleitoral p
        JOIN {_L}.Eleicao e USING (id_eleicao)
        JOIN {_L}.Cargo c ON c.id_cargo = p.id_cargo
        WHERE e.turno = 1 AND e.tipo_eleicao NOT ILIKE '%suplementar%'
          AND e.tipo_eleicao NOT ILIKE '%extraordin%'""",
    "Despesa_Candidatura": f"""
        SELECT id_despesa, id_candidatura, tipo_despesa AS categoria, valor,
               tipo_despesa, publicidade
        FROM {_L}.Despesa_Candidatura""",
    "Foto_Candidato": f"""
        SELECT id_candidato, ano_foto, uf, sequencial AS sq_candidato, mime_type,
               tamanho_bytes, largura, altura, sha256, url_fonte, imagem,
               CAST(NULL AS TIMESTAMP) AS coletada_em, id_candidatura, sequencial
        FROM {_L}.Foto_Candidato""",
    "Censo_Municipio": f"""
        SELECT id_municipio, ano_referencia, populacao, CAST(pib AS DOUBLE) AS pib,
               pib_per_capita, idhm,
               CAST(NULL AS DOUBLE) AS idade_mediana,
               CAST(NULL AS DOUBLE) AS indice_envelhecimento
        FROM {_L}.Indicadores_Municipio""",
    "Perfil_Eleitorado_Municipio": f"""
        SELECT id_municipio, ano, UPPER(faixa_etaria) AS faixa_etaria, UPPER(genero) AS genero,
               UPPER(escolaridade) AS grau_instrucao, eleitores AS quantidade_eleitores,
               idade_minima
        FROM {_L}.Perfil_Eleitorado""",
}


def _open_local(path):
    """Abre a base nacional local (somente leitura) com os nomes da v4.

    O arquivo é anexado como `bdr_local`; um catálogo em memória chamado como a
    v4 recebe uma view por tabela, mais as views de compatibilidade acima.
    Nada é gravado no arquivo .duckdb.
    """
    import duckdb

    if not os.path.isfile(path):
        raise RuntimeError(f"LOCAL_DUCKDB_PATH não encontrado: {path}")
    con = duckdb.connect(":memory:")
    quoted = path.replace("'", "''")
    con.execute(f"ATTACH '{quoted}' AS bdr_local (READ_ONLY)")
    con.execute(f"ATTACH ':memory:' AS {DB}")
    tables = con.execute(
        "SELECT table_name FROM information_schema.tables "
        "WHERE table_catalog = 'bdr_local' AND table_schema = 'main'"
    ).fetchall()
    for sql in _LOCAL_SETUP:
        con.execute(sql.format(db=DB))
    adapted = {"eleicao", *(name.lower() for name in _LOCAL_VIEWS)}
    for (name,) in tables:
        if name.lower() not in adapted:
            con.execute(f'CREATE VIEW {DB}.main."{name}" AS SELECT * FROM {_L}."{name}"')
    for name, sql in _LOCAL_VIEWS.items():
        con.execute(f'CREATE VIEW {DB}.main."{name}" AS {sql.format(db=DB)}')
    con.execute(f"USE {DB}")
    return con


def _open():
    global _con
    with _lock:
        if _con is not None:
            return _con
        local_path = os.getenv("LOCAL_DUCKDB_PATH", "").strip()
        if local_path:
            _con = _open_local(local_path)
            return _con
        if not os.getenv("MOTHERDUCK_TOKEN"):
            raise RuntimeError("MOTHERDUCK_TOKEN não configurado no servidor")
        # A extensão MotherDuck lê esta variável em minúsculas. O servidor
        # recebe a credencial como MOTHERDUCK_TOKEN no arquivo .env.
        os.environ["motherduck_token"] = os.environ["MOTHERDUCK_TOKEN"]
        import duckdb

        # Attach only the configured database to avoid unrelated workspace aliases.
        con = duckdb.connect(MOTHERDUCK_TARGET + "?attach_mode=single", read_only=True)
        _con = con
        return con


def _rows(sql, params=()):
    if not re.match(r"^\s*(SELECT|WITH|DESCRIBE|PRAGMA)\b", sql, re.I):
        raise RuntimeError("A API permite somente consultas de leitura")
    key = (sql, tuple(params))

    def cached_rows():
        # Cache hits must not wait for an unrelated database query.
        with _cache_lock:
            cached = _query_cache.get(key)
            if cached and time.monotonic() - cached[0] < QUERY_CACHE_TTL:
                return deepcopy(cached[1])
        return None

    cached = cached_rows()
    if cached is not None:
        return cached
    with _lock:
        # Another request may have populated this key while we waited.
        cached = cached_rows()
        if cached is not None:
            return cached
        con = _open()
        cur = con.execute(sql, list(params))
        cols = [x[0] for x in cur.description]
        result = cur.fetchall()

        def clean(v):
            if isinstance(v, Decimal):
                return float(v)
            if isinstance(v, (datetime, date)):
                return v.isoformat()
            return v

        rows = [dict(zip(cols, (clean(v) for v in row))) for row in result]
        with _cache_lock:
            if len(_query_cache) >= QUERY_CACHE_SIZE:
                _query_cache.pop(next(iter(_query_cache)))
            _query_cache[key] = (time.monotonic(), rows)
    return deepcopy(rows)


_materialized = set()


def materialize(name, sql):
    """No modo local, calcula `sql` uma única vez numa tabela em memória e devolve
    o nome qualificado; no MotherDuck (somente leitura) devolve None.

    Serve para bases caras repetidas por várias consultas (ex.: a base da Q1).
    Nada é gravado no arquivo .duckdb: a tabela fica no catálogo em memória.
    """
    if not os.getenv("LOCAL_DUCKDB_PATH", "").strip():
        return None
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
        raise ValueError("Invalid internal table identifier")
    target = f"{DB}.main.{name}"
    if name in _materialized:
        return target
    with _lock:
        if name not in _materialized:
            _open().execute(f"CREATE OR REPLACE TABLE {target} AS {sql}")
            _materialized.add(name)
    return target


def resolve_database(table_name):
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table_name):
        raise ValueError("Invalid internal table identifier")
    _rows(f"SELECT 1 FROM {DB}.main.{table_name} LIMIT 1")
    return DB
