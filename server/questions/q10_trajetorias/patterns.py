PATTERNS = {
    "unica": "Uma eleição observada",
    "continua": "Sequência sem intervalo maior que quatro anos",
    "retorno": "Retorno com intervalo maior que quatro anos",
}


def pattern_sql(elections, has_gap):
    return f"CASE WHEN {elections}=1 THEN 'unica' WHEN {has_gap} THEN 'retorno' ELSE 'continua' END"
