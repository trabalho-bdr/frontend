"""Historical metrics over the same eligible expense rows as the Q9 summary."""

from collections import defaultdict
from decimal import Decimal
import json
from pathlib import Path
import re
from statistics import median

TAXONOMY = json.loads(
    (Path(__file__).resolve().parents[3] / "shared" / "q9-modalities.json").read_text(encoding="utf-8")
)
UNSPECIFIED = re.compile(TAXONOMY["unspecified"], re.IGNORECASE)


class HistoryMetrics:
    def __init__(self):
        self.covered = set()
        self.amounts = defaultdict(lambda: defaultdict(Decimal))
        self.missing = set()
        self.records = 0

    def add(self, row, group, eligible):
        self.records += row["registros"]
        candidate = row["id_candidatura"]
        numeric = row["registros"] > row["sem_valor"]
        if numeric and candidate is not None:
            self.covered.add(candidate)
        if not eligible:
            return
        mode = TAXONOMY["groups"].get(group)
        if mode is None:
            mode = "unspecified" if not group or UNSPECIFIED.search(group) else "other"
        if not numeric or row["sem_valor"] or candidate is None:
            self.missing.add(mode)
        if numeric and candidate is not None:
            self.amounts[mode][candidate] += Decimal(str(row["valor"]))

    def payload(self):
        return {
            "registros_campanha": self.records,
            "candidaturas_com_valor": len(self.covered),
            "modalidades": {
                mode: {
                    "valor": float(sum(values.values())) if values else None,
                    "mediana": float(median(positive)) if positive else None,
                    "candidaturas": len(positive) if values else None,
                    "frequencia": len(positive) / len(self.covered) if values and self.covered else None,
                    "parcial": mode in self.missing,
                }
                for mode in self.amounts.keys() | self.missing
                for values in [self.amounts[mode]]
                for positive in [[value for value in values.values() if value > 0]]
            },
        }
