from core.sql import query_sql
from core.config import DB
from catalogo import TRAJECTORY_BASE, where
from questions.shared.statistics import percent
from .patterns import PATTERNS, pattern_sql


def calculate(f, context):
    read = context.query
    from party_events import RENAMES, EVENTS, transition_kind

    cohort = {**f, "ano": None}
    condition, params = where(cohort)
    base = TRAJECTORY_BASE + ", scoped AS (SELECT * FROM b WHERE " + condition + ") "
    mapping = (
        "CASE WHEN partido='PL' AND ano<2006 THEN 'PL-HISTORICO' WHEN partido='PR' THEN 'PL' WHEN partido='PSD' AND ano<2011 THEN 'PSD-HISTORICO' "
        + " ".join(
            ("WHEN partido='" + old + "' THEN '" + new + "'" for (old, new) in RENAMES.items())
        )
        + " ELSE partido END"
    )
    labels = set(EVENTS) | {v[0] for v in EVENTS.values()}
    events = []
    for old in labels:
        for new in labels:
            for year in (2003, 2006, 2007, 2019, 2022, 2023):
                if transition_kind(old, new, year) == "Fusão/incorporação":
                    events.append(
                        "(anterior_partido='"
                        + old
                        + "' AND organizacao='"
                        + new
                        + "' AND ano>="
                        + str(year)
                        + ")"
                    )
                    break
    event = " OR ".join(events) or "FALSE"
    rows = read(
        base
        + query_sql(
            "questions/q10_trajetorias/sql/service_calculate_01.sql",
            fragment_0=DB,
            fragment_1=mapping,
            fragment_2=event,
            fragment_3=pattern_sql("participacoes", "intervalos>0"),
        ),
        params,
    )
    total = sum((r["pessoas"] for r in rows))
    for row in rows:
        row["grupo"] = PATTERNS[row["tipo"]]
        row["valor"] = percent(row["pessoas"], total)
    return dict(
        rows=rows,
        summary={
            "pessoas": total,
            "mais_de_um_cargo": sum((r["mais_de_um_cargo"] for r in rows)),
            "mudanca_organizacional": sum((r["mudanca_organizacional"] for r in rows)),
        },
        unit="percent",
        method="Coorte: pessoas que passaram pelo cargo, partido e território selecionados em qualquer ano. Histórico: todos os registros disponíveis dessas pessoas nas seis UFs, a partir de 2002. Uma pessoa por identidade consistente; categorias de frequência mutuamente exclusivas.",
        limitations=[
            "Primeiro/último registro do acervo não provam estreia ou encerramento de carreira. Candidaturas não são mandatos exercidos.",
            "Intervalo é ausência de candidatura observada por mais de quatro anos, uma definição operacional; não comprova interrupção da atividade política.",
            "Mais de um cargo e mudança organizacional são indicadores adicionais que podem se sobrepor. Renomeações e eventos conhecidos de fusão/incorporação não contam como mudança entre organizações.",
            "Para ordenar as transições, usa-se um registro estável por pessoa/ano; todas as combinações de cargo continuam nas fichas individuais.",
        ],
    )
