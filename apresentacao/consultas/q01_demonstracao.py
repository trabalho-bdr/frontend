"""Roda os exemplos da Q1 usando a mesma configuração e base do painel."""

from pathlib import Path
from pprint import pprint
import sys

from dotenv import load_dotenv


def main():
    root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(root / "server"))
    load_dotenv(root / "server" / ".env")
    from catalogo import read
    from questions.q01_custo_cadeira.service import story_base
    from questions.shared.scope import candidate_scope

    scope, params = candidate_scope(
        {"cargo": "VEREADOR", "uf": "MA"}, base=story_base()
    )
    base = scope + """
    , dados AS (
        SELECT *, CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END AS despesa
        FROM scoped
    )
    """
    sql = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    for number, query in enumerate(sql.strip().rstrip(";").split(";"), start=1):
        print(f"\nConsulta {number}")
        pprint(read(base + query, params), sort_dicts=False)


if __name__ == "__main__":
    main()
