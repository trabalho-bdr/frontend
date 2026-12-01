"""Funil de permanência: de cada 100 estreantes, quantos disputam de novo.

Só entram pessoas cuja primeira aparição no acervo é de 2004 a `estreia_ate`, para que todas
tenham pelo menos 12 anos de acompanhamento. Quem aparece só em 2024/2026 ainda não teve chance
de voltar e distorceria o resultado (censura à direita).
"""

from fastapi import HTTPException

from core.config import DB
from core.sql import query_sql

PASSOS = ("pessoas", "disputaram_2", "disputaram_3", "disputaram_4", "disputaram_5")


def calcular(consultar, estreia_ate=2014):
    if not 2004 <= estreia_ate <= 2014:
        raise HTTPException(422, "O funil aceita coortes de estreia entre 2004 e 2014.")
    linhas = consultar(
        query_sql("questions/q10_trajetorias/sql/funnel_01.sql", fragment_0=DB), [estreia_ate]
    )
    grupos = {}
    for linha in linhas:
        chave = "venceu" if linha["venceu_na_estreia"] else "perdeu"
        base = int(linha["pessoas"] or 0)
        grupos[chave] = {
            "pessoas": base,
            "passos": [
                {
                    "passo": i + 1,
                    "pessoas": int(linha[nome] or 0),
                    "por_100": round(100 * int(linha[nome] or 0) / base, 1) if base else None,
                }
                for i, nome in enumerate(PASSOS)
            ],
        }
    return {
        "estreia_de": 2004,
        "estreia_ate": estreia_ate,
        "grupos": grupos,
        "metodo": "Pessoas com identidade consistente (um título e uma data de nascimento) nas seis UFs; primeira aparição observada entre 2004 e o ano limite; eleições suplementares excluídas.",
        "limites": [
            "Primeira aparição no acervo não prova estreia na política.",
            "Disputar de novo não significa exercer mandato; candidatura não é mandato.",
            "Quem não volta ao acervo pode ter concorrido fora das seis UFs.",
        ],
    }
