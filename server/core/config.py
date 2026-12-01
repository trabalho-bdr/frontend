import os
import re
from pathlib import Path

DB = "pipeline_bdr_der_completo_v4"
SAMPLE_DB = "brasil_amostra"
SAMPLE_SHARE = re.compile(
    rf"md:_share/{SAMPLE_DB}/[0-9a-f]{{8}}(?:-[0-9a-f]{{4}}){{3}}-[0-9a-f]{{12}}",
    re.IGNORECASE,
)


def motherduck_target():
    target = os.getenv("MOTHERDUCK_DATABASE") or os.getenv("MOTHERDUCK_SHARE_URL", "")
    if target == f"md:{SAMPLE_DB}" or SAMPLE_SHARE.fullmatch(target):
        return target, SAMPLE_DB
    # Older environments may still contain the legacy share variable.
    if not os.getenv("MOTHERDUCK_DATABASE") or target == f"md:{DB}":
        return f"md:{DB}", DB
    raise RuntimeError("MOTHERDUCK_DATABASE deve apontar para o banco completo ou para brasil_amostra")


DATA_DIR = Path(__file__).resolve().parents[1] / "data"
UFS = ("CE", "MA", "MS", "RJ", "RN", "RS")
