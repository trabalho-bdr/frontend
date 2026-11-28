"""Consultas de leitura para a investigação sobre votos de legenda (Q5)."""

from core.sql import query_sql
from fastapi import APIRouter, HTTPException
from datetime import datetime, timezone

router = APIRouter(prefix="/api/legenda-investigacao", tags=["legenda-investigacao"])
UFS = ("CE", "MA", "MS", "RJ", "RN", "RS")
YEARS = {
    "VEREADOR": (2020, 2024),
    "DEPUTADO ESTADUAL": (2018, 2022),
    "DEPUTADO FEDERAL": (2018, 2022),
}


def validate(cargo, uf, partido, municipio):
    cargo = cargo.strip().upper()
    uf = uf.strip().upper()
    partido = partido.strip().upper()
    municipio = municipio.strip()
    if cargo not in YEARS:
        raise HTTPException(422, "Selecione um cargo proporcional disponível.")
    if uf and uf not in UFS:
        raise HTTPException(422, "UF fora dos seis estados disponíveis.")
    if len(partido) > 35 or (partido and not all(c.isalnum() or c in " .-" for c in partido)):
        raise HTTPException(422, "Sigla partidária inválida.")
    if municipio and (not uf or not municipio.isdigit() or len(municipio) > 12):
        raise HTTPException(422, "Selecione primeiro uma UF e um código municipal válido.")
    return cargo, uf, partido, municipio


def read(sql, params):
    from core.dependencies import execute as _rows
    from core.config import DB

    try:
        return _rows(sql.replace("{db}", DB), params)
    except Exception:
        raise HTTPException(503, "Não foi possível consultar os votos de legenda na base v4.")


@router.get("/serie")
def serie(cargo: str = "VEREADOR", uf: str = "", partido: str = "", municipio: str = ""):
    cargo, uf, partido, municipio = validate(cargo, uf, partido, municipio)
    # Primeiro agregamos as linhas da própria tabela de votos. Cada voto entra
    # uma única vez; percentual só é calculado após somar legenda e nominais.
    sql = query_sql(
        "questions/q05_votos_legenda/sql/compatibility/legenda_investigacao_serie_01.sql"
    )
    years = YEARS[cargo]
    rows = read(sql, [*years, cargo, uf, uf, partido, partido, municipio, municipio])
    return {
        "rows": rows,
        "scope": {
            "cargo": cargo,
            "anos": years,
            "uf": uf,
            "partido": partido,
            "municipio": municipio,
        },
        "database": "pipeline_bdr_der_completo_v4",
        "source": "live",
        "extracted_at": datetime.now(timezone.utc).isoformat(),
        "method": "Votos de legenda ÷ (votos de legenda + votos nominais); primeiro turno, eleições ordinárias, seis UFs. Cada cargo é comparado apenas com o mesmo cargo.",
    }


@router.get('/panorama')
def legenda_panorama():
    rows = read(query_sql("questions/q05_votos_legenda/sql/panorama.sql"), [])
    return {'rows': rows, 'source': 'consulta'}


def _legenda_resultados(votes, candidates):
    """Combine independently aggregated votes and one row per candidature."""
    parties = {str(r['id_partido']): {**r, 'eleitos': [], 'candidaturas': 0} for r in votes}
    winners, losers = [], []
    seen = set()
    for row in candidates:
        if row['id'] in seen:
            continue
        seen.add(row['id'])
        key = str(row['id_partido'])
        party = parties.setdefault(key, {'id_partido': row['id_partido'],
            'partido': row['partido'], 'legenda': None, 'nominais': None,
            'eleitos': [], 'candidaturas': 0})
        party['candidaturas'] += 1
        result = str(row.get('resultado') or '').strip().upper()
        if result.startswith('ELEITO'):
            party['eleitos'].append(row)
            if row.get('votos') is not None:
                winners.append(row)
        elif result in ('SUPLENTE', 'NÃO ELEITO', 'NAO ELEITO') and row.get('votos') is not None:
            losers.append(row)
    winners.sort(key=lambda r: (r['votos'], str(r['id'])), reverse=True)
    pairs = []
    # One closest lower-voted winner per unsuccessful candidate, never cross disputes.
    for loser in sorted(losers, key=lambda r: (-r['votos'], str(r['id']))):
        winner = next((w for w in winners if w['votos'] < loser['votos']), None)
        if winner:
            pairs.append({'nao_eleito': loser, 'eleito': winner})
    for party in parties.values():
        party['eleitos'].sort(key=lambda r: (r.get('votos') is None, -(r.get('votos') or 0), str(r['id'])))
    return {'partidos': sorted(parties.values(), key=lambda r: (r['nominais'] is None,
        -((r['nominais'] or 0)+(r['legenda'] or 0)), r['partido'] or '')),
        'comparacoes': pairs[:100], 'total_comparacoes': len(pairs),
        'candidaturas': len(seen), 'source': 'consulta'}


@router.get('/disputa')
def legenda_disputa(ano: int = 2024, cargo: str = 'VEREADOR', uf: str = '', municipio: str = ''):
    cargo, uf, _, municipio = validate(cargo, uf, "", municipio)
    if not uf or ano not in range(2002, 2025, 2):
        raise HTTPException(400, 'Selecione ano e UF disponíveis')
    if (cargo == 'VEREADOR') != (ano % 4 == 0):
        raise HTTPException(400, 'Cargo e ano incompatíveis')
    if cargo == 'VEREADOR' and not municipio:
        raise HTTPException(400, 'Selecione um município para vereador')
    if len(municipio) > 80:
        raise HTTPException(400, 'Município inválido')
    if cargo != 'VEREADOR':
        municipio = ''
    votes = read(query_sql("questions/q05_votos_legenda/sql/disputa_votos.sql"), [ano,cargo,uf,municipio,municipio])
    candidates = read(query_sql("questions/q05_votos_legenda/sql/disputa_candidaturas.sql"),
      [ano,cargo,uf,municipio,municipio])
    return _legenda_resultados(votes, candidates)
