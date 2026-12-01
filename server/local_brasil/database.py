"""Conexão somente leitura com o arquivo DuckDB nacional e cache em memória.

O caminho vem de LOCAL_DUCKDB_PATH (server/.env). A base é independente da
conexão MotherDuck v4 usada pelo restante do portal.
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
_cache = {}
CACHE_TTL = 900
CACHE_SIZE = 128


def _open():
    global _con
    if _con is not None:
        return _con
    path = os.getenv("LOCAL_DUCKDB_PATH", "").strip()
    if not path or not Path(path).is_file():
        raise HTTPException(
            503,
            "Base nacional local não encontrada. Defina LOCAL_DUCKDB_PATH em server/.env.",
        )
    import duckdb

    _con = duckdb.connect(path, read_only=True)
    return _con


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
