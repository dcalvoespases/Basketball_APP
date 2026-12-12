"""Translations: every label/notification text lives in app/locales/<lang>.json."""
import json
from functools import lru_cache
from pathlib import Path

LOCALES = Path(__file__).parent / "locales"
FALLBACK = "en"


@lru_cache(maxsize=None)
def _load(lang: str) -> dict:
    return json.loads((LOCALES / f"{lang}.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=None)  # read once: every translated label asks for it
def available() -> tuple[str, ...]:
    return tuple(sorted(p.stem for p in LOCALES.glob("*.json")))


def norm_lang(lang: str | None, default: str = FALLBACK) -> str:
    code = (lang or "").lower()[:2]
    return code if code in available() else default


class _Blank(dict):
    """Placeholders without a value render empty instead of raising."""
    def __missing__(self, key):
        return ""


def t(key: str, lang: str | None = None, **params) -> str:
    """Translate a dotted key; falls back to English, then to the key itself."""
    for code in (norm_lang(lang), FALLBACK):
        node = _load(code)
        for part in key.split("."):
            node = node.get(part) if isinstance(node, dict) else None
        if isinstance(node, str):
            return node.format_map(_Blank(params)) if params else node
    return key
