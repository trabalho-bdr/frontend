"""Q5: all recorded offices and years in the national read-only DuckDB."""

import os
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, Response
from local_brasil.database import rows

router = APIRouter(prefix='/api/legenda-investigacao/local', tags=['legenda-local'])
REGULAR = "e.turno=1 AND e.tipo_eleicao NOT ILIKE '%suplementar%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'"
BASE = f"""FROM Votos_Partido_Municipio v JOIN Eleicao e USING(id_eleicao)
    JOIN Cargo k USING(id_cargo) JOIN Municipio m USING(id_municipio)
    LEFT JOIN Partido p USING(id_partido)
    WHERE {REGULAR} AND m.uf NOT IN ('BR','ZZ') AND v.id_cargo=$cargo
    AND ($uf='' OR m.uf=$uf) AND ($municipio='' OR m.id_municipio=$municipio)
    AND ($partido='' OR v.id_partido=$partido)"""
COUNTS = """COUNT(*) registros,COUNT(DISTINCT m.id_municipio) municipios,
    COUNT(*) FILTER(WHERE v.votos_nominais IS NULL OR v.votos_legenda IS NULL) incompletos,
    SUM(v.votos_nominais) nominais,SUM(v.votos_legenda) legenda"""


def _source():
    return Path(os.getenv('LOCAL_DUCKDB_PATH', '')).stem


def _counts(record):
    if record.get('incompletos'):
        record['nominais'] = record['legenda'] = None
    a, b = record.get('legenda'), record.get('nominais')
    record['total'] = a + b if a is not None and b is not None else None
    record['valor'] = 100*a/(a+b) if a is not None and b is not None and a+b>0 else None
    return record


@router.get('/opcoes')
def options():
    if not os.getenv('LOCAL_DUCKDB_PATH'):
        return {'storage': 'motherduck'}
    elections = rows(f"""SELECT DISTINCT e.ano,v.id_cargo cargo,m.uf
        FROM Votos_Partido_Municipio v JOIN Eleicao e USING(id_eleicao)
        JOIN Municipio m USING(id_municipio)
        WHERE {REGULAR} AND m.uf NOT IN ('BR','ZZ') ORDER BY e.ano DESC,v.id_cargo,m.uf""")
    offices = rows('SELECT id_cargo id,nome,sistema FROM Cargo ORDER BY id_cargo')
    for office in offices:
        office['anos'] = sorted({e['ano'] for e in elections if e['cargo']==office['id']}, reverse=True)
    return {
        'storage': 'local', 'database': _source(), 'eleicoes': elections, 'cargos': offices,
        'anos': sorted({e['ano'] for e in elections}, reverse=True),
        'partidos': rows('SELECT id_partido id,sigla nome FROM Partido ORDER BY sigla,id_partido'),
        'estados': rows("SELECT uf,nome FROM Estado WHERE uf NOT IN ('BR','ZZ') ORDER BY nome"),
    }


def _validate(ano, cargo, uf, municipio, partido):
    if cargo not in {r['id_cargo'] for r in rows('SELECT id_cargo FROM Cargo')}:
        raise HTTPException(422, 'Cargo inválido.')
    if ano not in {r['ano'] for r in rows('SELECT DISTINCT ano FROM Eleicao')}:
        raise HTTPException(422, 'Ano ausente no banco.')
    uf = uf.strip().upper()
    if uf and uf not in {r['uf'] for r in rows("SELECT uf FROM Estado WHERE uf NOT IN ('BR','ZZ')")}:
        raise HTTPException(422, 'UF inválida.')
    if municipio:
        if not uf or not re.fullmatch(r'\d{7}', municipio):
            raise HTTPException(422, 'Selecione UF e código municipal válidos.')
        if not rows('SELECT 1 found FROM Municipio WHERE id_municipio=$id AND uf=$uf', {'id': municipio, 'uf': uf}):
            raise HTTPException(422, 'Município fora da UF selecionada.')
    if len(partido)>100 or (partido and not rows('SELECT 1 found FROM Partido WHERE id_partido=$id', {'id': partido})):
        raise HTTPException(422, 'Partido inválido.')
    return dict(cargo=cargo,uf=uf,municipio=municipio,partido=partido)


@router.get('/filtros')
def facets(ano: int, cargo: int, uf: str='', municipio: str=''):
    params = _validate(ano,cargo,uf,municipio,'')
    params['ano'] = ano
    parties = rows('SELECT DISTINCT p.id_partido id,p.sigla nome '+BASE+' AND e.ano=$ano AND p.id_partido IS NOT NULL ORDER BY p.sigla',params)
    towns = rows(f"""SELECT DISTINCT m.id_municipio id,m.nome
        FROM Votos_Partido_Municipio v JOIN Eleicao e USING(id_eleicao)
        JOIN Municipio m USING(id_municipio) WHERE {REGULAR}
        AND e.ano=$ano AND v.id_cargo=$cargo AND m.uf=$uf ORDER BY m.nome""",
        dict(ano=ano,cargo=cargo,uf=params['uf'])) if uf else []
    return {'partidos':parties,'municipios':towns}


@router.get('/dados')
def data(ano: int,cargo: int,uf: str='',municipio: str='',partido: str=''):
    params = _validate(ano,cargo,uf,municipio,partido)
    series = [_counts(r) for r in rows('SELECT e.ano,'+COUNTS+' '+BASE+' GROUP BY e.ano ORDER BY e.ano',params)]
    selected = next((r for r in series if r['ano']==ano),None)
    selected_params = {**params,'ano':ano}
    parties = [_counts(r) for r in rows("SELECT p.id_partido id,COALESCE(p.sigla,'Sem partido') nome,"+COUNTS+' '+BASE+' AND e.ano=$ano GROUP BY p.id_partido,p.sigla ORDER BY legenda DESC NULLS LAST,p.sigla',selected_params)]
    party_history = [_counts(r) for r in rows("SELECT e.ano,p.id_partido,COALESCE(p.sigla,'Sem partido') partido,"+COUNTS+' '+BASE+' GROUP BY e.ano,p.id_partido,p.sigla ORDER BY e.ano,p.sigla',params)]
    dimension = 'm.id_municipio id,m.nome' if uf else 'm.uf id,m.uf nome'
    territories = [_counts(r) for r in rows('SELECT '+dimension+','+COUNTS+' '+BASE+' AND e.ano=$ano GROUP BY ALL ORDER BY legenda DESC NULLS LAST,nome',selected_params)]
    system = rows('SELECT sistema FROM Cargo WHERE id_cargo=$cargo',dict(cargo=cargo))[0]['sistema']
    measure = 'legenda' if system=='PROPORCIONAL' else 'total'
    territories.sort(key=lambda r: (r[measure] is None,-(r[measure] or 0),r['nome']))
    parties.sort(key=lambda r: (r[measure] is None,-(r[measure] or 0),r['nome']))
    return {
        'rows':series,'summary':selected,'partidos':parties,'territorios':territories,
        'historico_partidos':party_history,
        'database':_source(),'storage':'local','legenda_aplicavel':system=='PROPORCIONAL',
        'method':'Votos de legenda ÷ (nominais + legenda), somados antes da divisão. Primeiro turno de eleições regulares; mesma seleção de cargo, UF, município e partido em toda a série.',
        'limitations':[
            'Ausência de registros não é zero. Células incompletas não recebem percentual.',
            'Cargos majoritários e cargos sem sistema proporcional não têm voto de legenda aplicável; as contagens registradas continuam disponíveis.',
            'Siglas e identificadores originais são preservados; fusões e renomeações não são unificadas automaticamente.',
        ],
    }


@router.get('/panorama')
def panorama():
    records = rows(f"""SELECT e.ano,k.nome cargo,{COUNTS}
        FROM Votos_Partido_Municipio v JOIN Eleicao e USING(id_eleicao)
        JOIN Cargo k USING(id_cargo) JOIN Municipio m USING(id_municipio)
        WHERE {REGULAR} AND m.uf NOT IN ('BR','ZZ') AND k.sistema='PROPORCIONAL'
        GROUP BY e.ano,k.nome ORDER BY e.ano,k.nome""")
    return {'rows':[_counts(r) for r in records]}


@router.get('/historico-estados')
def state_history(ano: int,cargo: int,partido: str=''):
    params = _validate(ano,cargo,'','',partido)
    records = rows('SELECT e.ano,m.uf,p.id_partido,COALESCE(p.sigla,\'Sem partido\') partido,'+COUNTS+' '+BASE+' GROUP BY e.ano,m.uf,p.id_partido,p.sigla ORDER BY e.ano,m.uf,p.sigla',params)
    return {'rows':[_counts(r) for r in records]}


@router.get('/eleitos')
def elected(ano: int,cargo: int,uf: str='',municipio: str='',partido: str=''):
    params = _validate(ano,cargo,uf,municipio,partido)
    if cargo in (11,13) and not municipio:
        return {'rows':[],'total':None,'message':'Selecione um município para consultar seus eleitos.'}
    # Presidential candidates are national tickets, not one candidate per UF.
    params['uf'] = '' if cargo==1 else params['uf']
    params['municipio'] = params['municipio'] if cargo in (11,13) else ''
    params['ano'] = ano
    people = rows("""WITH observed AS (
        SELECT c.id_candidatura id,c.id_candidato,c.nome_urna nome,c.uf,p.sigla partido,
            r.votos,r.situacao resultado,r.eleito,
            ROW_NUMBER() OVER(PARTITION BY c.id_candidato,c.uf,c.id_cargo,
              CASE WHEN c.id_cargo IN (11,13) THEN c.id_municipio ELSE '' END
              ORDER BY e.turno DESC,c.id_candidatura) last_round
        FROM Candidatura c JOIN Eleicao e USING(id_eleicao)
        LEFT JOIN Resultado_Candidatura r USING(id_candidatura)
        LEFT JOIN Partido p USING(id_partido)
        WHERE e.ano=$ano AND c.id_cargo=$cargo
        AND e.tipo_eleicao NOT ILIKE '%suplementar%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
        AND (($cargo=1 AND c.uf='BR') OR ($cargo<>1 AND c.uf NOT IN ('BR','ZZ')))
        AND ($uf='' OR c.uf=$uf) AND ($municipio='' OR c.id_municipio=$municipio)
        AND ($partido='' OR c.id_partido=$partido)
        ) SELECT *,COUNT(*) OVER() total_eleitos FROM observed
        WHERE last_round=1 AND eleito ORDER BY partido,votos DESC NULLS LAST,id LIMIT 2000""",params)
    if people:
        photos = rows('SELECT DISTINCT id_candidatura FROM Foto_Candidato WHERE id_candidatura IN (SELECT unnest($ids::VARCHAR[]))',{'ids':[p['id'] for p in people]})
        available = {r['id_candidatura'] for r in photos}
        for person in people:
            person['foto_url'] = '/api/legenda-investigacao/local/fotos/'+person['id'] if person['id'] in available else None
    return {'rows':people,'total':people[0]['total_eleitos'] if people else 0,
            'method':'Último turno observado por pessoa e disputa. Eleição presidencial é nacional; mandatos de deputados e senadores pertencem à UF. Votação municipal não delimita essas cadeiras.'}


@router.get('/fotos/{candidate_id}')
def photo(candidate_id: str):
    if len(candidate_id)>100:
        raise HTTPException(422,'Identificador inválido.')
    found = rows('SELECT imagem,mime_type FROM Foto_Candidato WHERE id_candidatura=$id AND imagem IS NOT NULL ORDER BY ano_foto DESC,sha256 LIMIT 1',{'id':candidate_id})
    if not found or found[0]['mime_type'] not in ('image/jpeg','image/png','image/webp'):
        raise HTTPException(404,'Fotografia indisponível.')
    return Response(content=found[0]['imagem'],media_type=found[0]['mime_type'],headers={'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'})
