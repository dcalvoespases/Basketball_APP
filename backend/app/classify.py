"""Keyword classification of news (injury / transfer / general) and team/player matching."""
import re
import unicodedata

INJURY = [
    r"lesi[oó]n", r"lesionad", r"lesiona", r"lesionar", r"\bbaja\b", r"\bbajas\b", r"se pierde",
    r"\bparche\b", r"fractura", r"rotura", r"esguince", r"operad", r"intervenci[oó]n quir",
    r"duda para", r"no estar[aá]", r"lesi[oó]", r"lesionat", r"es perd", r"injur",
    r"\bout for\b", r"sidelined", r"ruled out", r"\bbaixa\b",
]
TRANSFER = [
    r"ficha", r"fichaje", r"fichar", r"renueva", r"renovaci[oó]n", r"traspaso", r"rescinde",
    r"rescisi[oó]n", r"cede a", r"cedido", r"incorpora", r"refuerzo", r"nuevo jugador", r"nuevo fichaje", r"continuar[aá] su carrera", r"sale del", r"cesi[oó]n", r"contrata", r"fitxa", r"renova", r"\bsigns?\b", r"signing",
    r"\bjoins?\b", r"\bextends?\b", r"traded?\b", r"\bwaives?\b", r"parts? ways",
]
# a player leaving his club (a subset of transfers): Spanish, Catalan and English
DEPARTURE = [
    r"separan sus caminos", r"separen (els seus )?camins", r"desvincula", r"rescinde", r"rescisi[oó]n",
    r"(deja|abandona) (el|la) (club|equipo|disciplina|entidad)", r"(deixa|abandona) (el|la) (club|equip|entitat)",
    # "abandona Girona", but not leaving a game, the court or the team hotel
    r"\babandona (?!(el |la )?(partido|encuentro|pista|cancha|campo|concentraci|partit))",
    r"acuerdo de salida", r"(sale|se despide) del (club|equipo)", r"\bparts? ways\b", r"\bwaives?\b",
]
TRANSFER += DEPARTURE

RECOVERY = [r"recuperad", r"recupera", r"reaparece", r"vuelve", r"alta m[eé]dica", r"regresa",
            r"\bback\b", r"returns?\b", r"torna", r"recuperat"]

# a coach leaving or arriving (not just a coach being quoted): Spanish, Catalan and English
COACH = [r"destitu", r"\bcesad[oa]\b", r"\bcesa (a|al)\b", r"despide (a|al) (su )?(entrenador|t[eé]cnico)",
         r"nuevo (entrenador|t[eé]cnico)", r"nou entrenador", r"deja el banquillo", r"deixa la banqueta",
         r"dimite", r"dimisi[oó]n", r"relevo en el banquillo", r"new head coach", r"\bfired\b",
         r"parts? ways with (head )?coach", r"(entrenador|t[eé]cnico) (hasta|para) (final|el final) de temporada"]

_INJURY = re.compile("|".join(INJURY), re.I)
_COACH = re.compile("|".join(COACH), re.I)
_TRANSFER = re.compile("|".join(TRANSFER), re.I)
_RECOVERY = re.compile("|".join(RECOVERY), re.I)
_DEPARTURE = re.compile("|".join(DEPARTURE), re.I)
# a headline that also announces an arrival ("rescinde con el Madrid y ficha por el Bilbao") is not a plain departure
_ARRIVAL = re.compile(r"fich[aó] por|ficha con|\bllega a\b|se incorpora|\bsigns? (with|for)\b|\bjoins\b|nuevo jugador", re.I)

# Extra aliases per ACB club id (clubId in team pages, not the per-edition team id).
EXTRA_ALIASES = {
    9: ["madrid"],  # only used as part of "real madrid" matching below; see _AMBIGUOUS
    2: ["barca", "fc barcelona", "barcelona"],
    8: ["joventut", "penya", "badalona"],
    16: ["zaragoza", "basket zaragoza"],
    591: ["girona", "bàsquet girona", "basquet girona"],
    658: ["lleida", "ilerna"],
    10: ["manresa", "baxi manresa", "kids and us manresa"],
    3: ["baskonia", "saski baskonia", "kosner"],
    28: ["tenerife", "la laguna tenerife", "canarias"],
    657: ["coruna", "basquet coruna", "leyma"],
    57: ["obradoiro", "monbus"],
    22: ["andorra", "bc andorra", "morabanc"],
    549: ["burgos", "san pablo burgos", "recoletas"],
    25: ["breogan", "rio breogan", "lugo"],
    4: ["bilbao", "bilbao basket", "surne"],
    13: ["valencia basket", "valencia"],
    12: ["ucam murcia", "murcia"],
    14: ["unicaja", "malaga"],
}
_AMBIGUOUS = {"madrid"}  # never matched alone


def norm(text: str) -> str:
    """Lowercase, accent-free, alphanumeric words separated by single spaces."""
    t = unicodedata.normalize("NFKD", text or "")
    t = "".join(c for c in t if not unicodedata.combining(c)).lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", t).split())


def classify(text: str) -> tuple[str, bool]:
    """Return (category, is_recovery). Injury wins over transfer when both match."""
    recovery = bool(_RECOVERY.search(text))
    if _INJURY.search(text):
        return "injury", recovery
    if _TRANSFER.search(text):
        return "transfer", False
    return "general", False


def is_departure(title: str) -> bool:
    """The headline says a player is leaving his club (not just a transfer rumour or a signing)."""
    t = title or ""
    return bool(_DEPARTURE.search(t)) and not _ARRIVAL.search(t) and not is_coach_change(t)


def is_coach_change(title: str) -> bool:
    return bool(_COACH.search(title or ""))


def team_aliases(team: dict) -> set[str]:
    out = {norm(team["name"]), norm(team["short_name"] or "")}
    for a in EXTRA_ALIASES.get(team["club_id"], []):
        if a not in _AMBIGUOUS:
            out.add(norm(a))
    return {a for a in out if len(a) >= 4}


def _has_phrase(haystack: str, phrase: str) -> bool:
    return f" {phrase} " in f" {haystack} "


def match_teams(title: str, teams: list[dict]) -> list[int]:
    """Team ids (per-edition ids) whose name/aliases appear in the title."""
    h = norm(title)
    return [t["id"] for t in teams if any(_has_phrase(h, a) for a in team_aliases(t))]


def match_player(title: str, players: list[dict]) -> int | None:
    """Player id mentioned in the title: full name, or a unique surname of 5+ letters."""
    h = norm(title)
    surnames: dict[str, list[int]] = {}
    for p in players:
        full = norm(p["name"] or "")
        if full and " " in full and _has_phrase(h, full):
            return p["id"]
        alt = norm(f"{p.get('first_name') or ''} {p.get('last_name') or ''}")
        if alt and " " in alt and _has_phrase(h, alt):
            return p["id"]
        last = norm(p["name"] or "").split(" ")[-1] if p["name"] else ""
        if len(last) >= 5:
            surnames.setdefault(last, []).append(p["id"])
    for last, ids in surnames.items():
        if len(ids) == 1 and _has_phrase(h, last):
            return ids[0]
    return None
