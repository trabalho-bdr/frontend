"""Conexão somente leitura com o arquivo DuckDB nacional e cache em memória.

A base vem de LOCAL_DUCKDB_PATH (arquivo .duckdb local) ou, na falta dele, do
compartilhamento nacional MotherDuck em MOTHERDUCK_SHARE_URL (com MOTHERDUCK_TOKEN),
ambos em server/.env. É independente da conexão MotherDuck v4 usada pelo restante
do portal.
"""

import os
import threading
import time
from copy import deepcopy
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from fastapi import HTTPException

_lock = threading.Lock()
_cache_lock = threading.Lock()
_con = None
_catalog = None  # catálogo do compartilhamento; cada cursor precisa de "USE" próprio
_cache = {}
CACHE_TTL = 900
CACHE_SIZE = 128


def _open():
    global _con, _catalog
    if _con is not None:
        return _con
    import duckdb

    path = os.getenv("LOCAL_DUCKDB_PATH", "").strip()
    if path and Path(path).is_file():
        _con = duckdb.connect(path, read_only=True)
        return _con
    share = os.getenv("MOTHERDUCK_SHARE_URL", "").strip()
    token = os.getenv("MOTHERDUCK_TOKEN", "").strip()
    if not share or not token:
        raise HTTPException(
            503,
            "Base nacional não encontrada. Defina LOCAL_DUCKDB_PATH ou "
            "MOTHERDUCK_SHARE_URL (com MOTHERDUCK_TOKEN) em server/.env.",
        )
    # A extensão MotherDuck lê o token em minúsculas.
    os.environ["motherduck_token"] = token
    con = duckdb.connect(":memory:")
    con.execute("ATTACH '" + share.replace("'", "''") + "' AS brasil (READ_ONLY)")
    con.execute("USE brasil")
    _catalog = "brasil"
    _con = con
    return con


def _clean(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


_built = set()


def ensure_table(name, sql, params=None):
    """Materializa uma vez a tabela temporária `name` na conexão principal.

    Serve para agregados caros reutilizados por vários filtros; o arquivo .duckdb segue
    somente leitura. Tabelas temporárias só existem nessa conexão: consulte-as com
    rows(..., main=True).
    """
    if name in _built:
        return name
    with _lock:
        if name not in _built:
            _open().execute(f"CREATE OR REPLACE TEMP TABLE {name} AS {sql}", params or {})
            _built.add(name)
    return name


def rows(sql, params=None, main=False):
    """Executa uma consulta com parâmetros nomeados ($nome) e devolve dicionários."""
    params = params or {}
    key = (sql, repr(sorted(params.items())))
    with _cache_lock:
        hit = _cache.get(key)
        if hit and time.monotonic() - hit[0] < CACHE_TTL:
            return deepcopy(hit[1])
    with _lock:
        # main=True usa a conexão principal (onde ficam as tabelas temporárias).
        cur = _open() if main else _open().cursor()
        try:
            if _catalog:
                cur.execute("USE " + _catalog)
            result = cur.execute(sql, params)
            cols = [c[0] for c in result.description]
            data = [dict(zip(cols, map(_clean, r))) for r in result.fetchall()]
        finally:
            if not main:
                cur.close()
    with _cache_lock:
        if len(_cache) >= CACHE_SIZE:
            _cache.pop(next(iter(_cache)))
        _cache[key] = (time.monotonic(), data)
    return deepcopy(data)
