import os
import re
from pathlib import Path

FULL_DB = "pipeline_bdr_der_completo_v4"
SAMPLE_DB = "brasil_amostra"
SAMPLE_SHARE = re.compile(
    rf"md:_share/{SAMPLE_DB}/[0-9a-f]{{8}}(?:-[0-9a-f]{{4}}){{3}}-[0-9a-f]{{12}}",
    re.IGNORECASE,
)


def motherduck_target():
    target = os.getenv("MOTHERDUCK_DATABASE") or f"md:{FULL_DB}"
    if target not in {f"md:{FULL_DB}", f"md:{SAMPLE_DB}"} and not SAMPLE_SHARE.fullmatch(target):
        raise RuntimeError(f"MOTHERDUCK_DATABASE deve apontar para {FULL_DB} ou {SAMPLE_DB}")
    return target


MOTHERDUCK_TARGET = motherduck_target()
DB = FULL_DB if MOTHERDUCK_TARGET == f"md:{FULL_DB}" else SAMPLE_DB
DATA_DIR = Path(__file__).resolve().parents[1] / "data"
UFS = ("CE", "MA", "MS", "RJ", "RN", "RS")
