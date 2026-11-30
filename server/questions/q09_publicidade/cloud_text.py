"""Deterministic indexing of original expense descriptions."""

import re
import unicodedata
from functools import lru_cache

CONNECTORS = set("a ao aos as com da das de do dos e em na nas no nos o os para por".split())
STOP = CONNECTORS | set(
    "servico servicos pagamento pagamentos despesa despesas valor valores contratado contratada "
    "contratacao referente diversos diversas outros outras fornecimento aquisicao".split()
)
VARIANTS = {
    "materiais": "material", "graficos": "gráfico", "grafico": "gráfico",
    "carros": "carro", "producao": "produção", "videos": "vídeo", "video": "vídeo",
    "conteudos": "conteúdo", "conteudo": "conteúdo", "adesivos": "adesivo",
    "santinhos": "santinho", "bandeiras": "bandeira", "impulsionamentos": "impulsionamento",
}


def fold(text):
    return " ".join(
        token for token in re.findall(
            r"[a-z0-9]+",
            "".join(c for c in unicodedata.normalize("NFD", text.casefold()) if not unicodedata.combining(c)),
        )
    )


@lru_cache(maxsize=4096)
def expressions(text):
    terms = set()
    for clause in re.split(r"[^\w\s]+", (text or "").casefold()):
        tokens = re.findall(r"[^\W_]+", clause)
        words = [fold(token) for token in tokens]
        meaningful = [len(word) >= 3 and word.isalpha() and word not in STOP for word in words]
        canonical = [fold(VARIANTS.get(word, word)) for word in words]
        for start, valid in enumerate(meaningful):
            if not valid:
                continue
            terms.add(canonical[start])
            for end in range(start + 1, min(len(words), start + 3)):
                if meaningful[end] and all(
                    meaningful[i] or words[i] in CONNECTORS for i in range(start + 1, end)
                ):
                    terms.add(" ".join(canonical[start : end + 1]))
    return frozenset(terms)


def display(term, original):
    """Prefer the source spelling, with accents, when the expression appears verbatim."""
    tokens = re.findall(r"[^\W_]+", original.casefold())
    size = len(term.split())
    for i in range(len(tokens) - size + 1):
        window = tokens[i : i + size]
        if " ".join(fold(VARIANTS.get(fold(token), token)) for token in window) == term:
            return " ".join(VARIANTS.get(fold(token), token) for token in window)
    return term
