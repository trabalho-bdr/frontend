from fastapi import HTTPException
from questions.shared.statistics import correlation
from questions.shared.repository import municipal_data
from party_events import canonical_party, transition_kind
from core.sql import query_sql
from core.config import DB, UFS

POWER_OFFICES = (
    "PREFEITO",
    "VEREADOR",
    "GOVERNADOR",
    "DEPUTADO FEDERAL",
    "DEPUTADO ESTADUAL",
)


def _display_party(canon_key):
    if canon_key == "PL-HISTORICO":
        return "PL (até 2004)"
    if canon_key == "PSD-HISTORICO":
        return "PSD (até 2010)"
    return canon_key


def calculate(f, context, metric, target):
    read = context.query
    rows = municipal_data(f, read)
    if metric not in (
        "populacao",
        "pib_pc",
        "idhm",
        "aptos",
        "idade_mediana",
        "indice_envelhecimento",
    ):
        raise HTTPException(422, "Indicador territorial inválido.")
    if target not in ("abstencao", "participacao_partido"):
        raise HTTPException(422, "Resultado territorial inválido.")
    porte = f.get("porte", "")
    if porte not in ("", "0", "1", "2"):
        raise HTTPException(422, "Porte inválido.")
    if porte:
        rows = [
            r
            for r in rows
            if r.get("populacao") is not None
            and str(0 if r["populacao"] <= 20000 else 1 if r["populacao"] <= 100000 else 2)
            == porte
        ]
    for row in rows:
        row["x"] = row.get(metric)
        row["y"] = row.get(target)
    corr = correlation(rows, "x", "y")
    return dict(
        rows=rows,
        summary=corr,
        unit="scatter",
        x_label={
            "populacao": "População residente · 2022",
            "idhm": "IDHM · referência 2010",
            "aptos": "Eleitorado apto · ano eleitoral",
            "pib_pc": "PIB por habitante · PIB e população de 2022",
            "idade_mediana": "Idade mediana da população · 2022",
            "indice_envelhecimento": "Índice de envelhecimento · 2022",
        }[metric],
        y_label="Abstenção (%)"
        if target == "abstencao"
        else "Participação partidária nos votos (%)",
        method="Uma observação por município. Votos nominais + legenda do primeiro turno; participação da legenda no total do mesmo cargo. Pearson e Spearman sobre pares completos.",
        limitations=[
            "Associação territorial, não preferência individual nem causalidade. Referência censitária fixa, sem afirmar que descreve a situação de todos os anos.",
            "PIB 2022 conciliado com IBGE/SIDRA 5938 para 1.236 municípios; PIB por habitante calculado com a população do Censo 2022, não é renda domiciliar. Abstenção é municipal/ano, sem turno identificado.",
            "Sem partido escolhido, não se calcula participação partidária.",
        ],
    )


def party_profiles(f, context, metric):
    if metric not in ("populacao", "pib_pc", "idhm", "aptos"):
        raise HTTPException(422, "Indicador territorial inválido.")
    porte = f.get("porte", "")
    if porte not in ("", "0", "1", "2"):
        raise HTTPException(422, "Porte inválido.")
    rows = context.query(
        query_sql("questions/q03_territorio_voto_abstencao/sql/party_profiles.sql", fragment_0=DB),
        [
            f["ano"],
            f["cargo"],
            f["uf"],
            f["uf"],
            f["ano"],
            f["cargo"],
            metric,
            porte,
            porte,
            metric,
            metric,
        ],
    )
    return {
        "rows": rows,
        "source": "live",
        "metric": metric,
        "method": "Votos nominais + legenda no primeiro turno, divididos por todos os votos válidos do mesmo cargo nos municípios do perfil. Siglas da eleição, sem unir fusões ou renomeações.",
    }


def territory_history(f, context, metric="populacao", cargo_poder="PREFEITO", include_power=True):
    if metric not in ("populacao", "pib_pc", "idhm"):
        raise HTTPException(422, "Indicador territorial inválido.")
    cargo_poder = (cargo_poder or "PREFEITO").upper().strip()
    if cargo_poder not in POWER_OFFICES:
        raise HTTPException(422, "Cargo inválido para série histórica.")
    uf = (f.get("uf") or "").upper().strip()
    if uf and uf not in UFS:
        raise HTTPException(422, "UF fora dos seis estados do acervo.")
    porte = f.get("porte", "")
    if porte not in ("", "0", "1", "2"):
        raise HTTPException(422, "Porte inválido.")

    turnout_rows = context.query(
        query_sql(
            "questions/q03_territorio_voto_abstencao/sql/abstention_trajectory.sql",
            fragment_0=DB,
        ),
        [metric, metric, metric, uf, uf, porte, porte],
    )

    by_year_totals = {}
    for r in turnout_rows:
        entry = by_year_totals.setdefault(r["ano"], {"aptos": 0, "abstencoes": 0, "municipios": 0})
        entry["aptos"] += r["aptos"] or 0
        entry["abstencoes"] += r["abstencoes"] or 0
        entry["municipios"] += r["municipios"] or 0

    abstencao_geral = [
        {
            "ano": ano,
            "municipios": vals["municipios"],
            "aptos": vals["aptos"],
            "abstencoes": vals["abstencoes"],
            "abstencao": (100.0 * vals["abstencoes"] / vals["aptos"]) if vals["aptos"] > 0 else None,
        }
        for ano, vals in sorted(by_year_totals.items())
    ]

    if not include_power:
        return {"source": "live", "abstencao_serie": turnout_rows, "abstencao_geral": abstencao_geral}

    power_raw = context.query(
        query_sql(
            "questions/q03_territorio_voto_abstencao/sql/party_power_history.sql",
            fragment_0=DB,
        ),
        [metric, metric, metric, porte, porte, uf, uf, cargo_poder],
    )

    observed_years = sorted({r["ano"] for r in power_raw})
    latest_year = observed_years[-1] if observed_years else None
    prev_year = observed_years[-2] if len(observed_years) >= 2 else None
    first_year = observed_years[0] if observed_years else None

    parties_map = {}
    for r in power_raw:
        ckey = canonical_party(r["partido"], r["ano"])
        item = parties_map.setdefault(
            ckey,
            {
                "partido": _display_party(ckey),
                "sigla_cor": r["partido"] if ckey.endswith("-HISTORICO") else ckey,
                "siglas_observadas": set(),
                "years": {},
                "grupos_atual": [0, 0, 0],
                "total_historico": 0,
            },
        )
        item["siglas_observadas"].add(r["partido"])
        cnt = int(r["eleitos"] or 0)
        item["years"][r["ano"]] = item["years"].get(r["ano"], 0) + cnt
        item["total_historico"] += cnt
        if r["ano"] == latest_year and r["grupo"] in (0, 1, 2):
            item["grupos_atual"][int(r["grupo"])] += cnt

    poder_partidos = []
    for item in parties_map.values():
        atual = item["years"].get(latest_year, 0) if latest_year else 0
        anterior = item["years"].get(prev_year, 0) if prev_year else None
        inicial = item["years"].get(first_year, 0) if first_year else None
        delta_rec = (atual - anterior) if anterior is not None else None
        delta_hist = (atual - inicial) if inicial is not None and first_year != latest_year else None
        tendencia = (
            "cresceu"
            if delta_rec is not None and delta_rec > 0
            else "diminuiu"
            if delta_rec is not None and delta_rec < 0
            else "manteve"
        )
        poder_partidos.append(
            {
                "partido": item["partido"],
                "sigla_cor": item["sigla_cor"],
                "siglas_observadas": sorted(item["siglas_observadas"]),
                "atual": atual,
                "anterior": anterior,
                "inicial": inicial,
                "delta_recente": delta_rec,
                "delta_historico": delta_hist,
                "tendencia": tendencia,
                "grupos_atual": item["grupos_atual"],
                "total_historico": item["total_historico"],
                "por_ano": [
                    {"ano": y, "eleitos": item["years"].get(y, 0)} for y in observed_years
                ],
            }
        )

    poder_partidos.sort(key=lambda x: (-x["atual"], -x["total_historico"], x["partido"]))

    governadores = context.query(
        query_sql(
            "questions/q03_territorio_voto_abstencao/sql/state_governors_history.sql",
            fragment_0=DB,
        ),
        [uf, uf],
    )

    return {
        "source": "live",
        "metric": metric,
        "cargo_poder": cargo_poder,
        "anos_poder": observed_years,
        "ano_atual_poder": latest_year,
        "ano_anterior_poder": prev_year,
        "ano_inicial_poder": first_year,
        "abstencao_serie": turnout_rows,
        "abstencao_geral": abstencao_geral,
        "poder_partidos": poder_partidos,
        "governadores": governadores,
        "limitations": [
            "Eleitos referem-se ao resultado das eleições ordinárias (1º ou 2º turno), sem capturar suplências em exercício, cassações ou eleições suplementares.",
            "Renomeações partidárias oficiais (como PMDB→MDB e PR→PL a partir de 2006) são agrupadas na trajetória; fusões como DEM+PSL→UNIÃO permanecem separadas.",
            "Faixas socioeconômicas usam referência fixa (População/PIB 2022 e IDHM 2010) para manter o mesmo grupo de municípios comparável de 2002 a 2024.",
        ],
    }


def municipality_power(municipio: str, context):
    municipio = (municipio or "").strip()
    if not municipio or len(municipio) > 32:
        raise HTTPException(422, "Identificador de município inválido.")

    elected = context.query(
        query_sql(
            "questions/q03_territorio_voto_abstencao/sql/municipality_elected_history.sql",
            fragment_0=DB,
        ),
        [municipio],
    )
    turnout = context.query(
        query_sql(
            "questions/q03_territorio_voto_abstencao/sql/municipality_turnout_history.sql",
            fragment_0=DB,
        ),
        [municipio],
    )

    mayors_raw = [r for r in elected if r["cargo"] == "PREFEITO"]
    mayors_by_year = {}
    for r in mayors_raw:
        # Keep top-voted elected mayor if multiple rows exist in a year
        if r["ano"] not in mayors_by_year:
            mayors_by_year[r["ano"]] = dict(r)

    mayor_years = sorted(mayors_by_year)
    latest_mayor_year = mayor_years[-1] if mayor_years else None
    prefeitos = []
    prev_mayor = None
    for y in mayor_years:
        m = mayors_by_year[y]
        m["atual"] = y == latest_mayor_year
        if prev_mayor is None:
            m["evento"] = "primeiro_registro"
        elif prev_mayor.get("id_candidato") and m.get("id_candidato") == prev_mayor.get("id_candidato"):
            m["evento"] = "reeleito"
        else:
            prev_c = canonical_party(prev_mayor.get("partido") or "", prev_mayor["ano"])
            curr_c = canonical_party(m.get("partido") or "", y)
            kind = transition_kind(prev_c, curr_c, y)
            m["evento"] = "mesmo_partido" if kind == "Mesma organização" else "troca_partido"
        prefeitos.append(m)
        prev_mayor = m

    council_raw = [r for r in elected if r["cargo"] == "VEREADOR"]
    council_years = sorted({r["ano"] for r in council_raw})
    c_latest = council_years[-1] if council_years else None
    c_prev = council_years[-2] if len(council_years) >= 2 else None

    council_map = {}
    for r in council_raw:
        ckey = canonical_party(r["partido"] or "", r["ano"])
        entry = council_map.setdefault(
            ckey,
            {
                "partido": _display_party(ckey),
                "sigla_cor": r["partido"] if ckey.endswith("-HISTORICO") else ckey,
                "years": {},
                "eleitos_atuais_nomes": [],
            },
        )
        entry["years"][r["ano"]] = entry["years"].get(r["ano"], 0) + 1
        if r["ano"] == c_latest:
            entry["eleitos_atuais_nomes"].append(r["nome"])

    camara_partidos = []
    for entry in council_map.values():
        at = entry["years"].get(c_latest, 0) if c_latest else 0
        ant = entry["years"].get(c_prev, 0) if c_prev else None
        if at == 0 and (ant is None or ant == 0):
            continue
        delta = (at - ant) if ant is not None else None
        camara_partidos.append(
            {
                "partido": entry["partido"],
                "sigla_cor": entry["sigla_cor"],
                "atual": at,
                "anterior": ant,
                "delta": delta,
                "tendencia": (
                    "cresceu"
                    if delta is not None and delta > 0
                    else "diminuiu"
                    if delta is not None and delta < 0
                    else "manteve"
                ),
                "nomes_atuais": entry["eleitos_atuais_nomes"][:8],
                "por_ano": [{"ano": y, "eleitos": entry["years"].get(y, 0)} for y in council_years],
            }
        )
    camara_partidos.sort(key=lambda x: (-x["atual"], -(x["anterior"] or 0), x["partido"]))

    return {
        "source": "live",
        "municipio_id": municipio,
        "prefeito_atual": prefeitos[-1] if prefeitos else None,
        "prefeitos": prefeitos,
        "ano_camara_atual": c_latest,
        "ano_camara_anterior": c_prev,
        "camara_partidos": camara_partidos,
        "abstencao_historica": turnout,
    }
