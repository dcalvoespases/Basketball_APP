"""Decoder for Next.js RSC payloads embedded as self.__next_f.push([1,"..."]) chunks."""
import json
import re
from collections.abc import Iterator
from typing import Any

_PUSH = 'self.__next_f.push([1,"'
_REF = re.compile(r"^\$([0-9a-f]+)((?::[^:]+)*)$")
_ROW = re.compile(r"([0-9a-f]+):")
_MAX_DEPTH = 8


def extract_payload(html: str) -> str:
    """Concatenate and JSON-unescape every RSC chunk of a page."""
    parts = []
    dec = json.JSONDecoder()  # its C string reader is many times faster than a regular expression on half a megabyte
    pos = html.find(_PUSH)
    while pos >= 0:
        pos += len(_PUSH)
        try:
            text, end = dec.raw_decode(html, pos - 1)  # from the opening quote
            if html.startswith("])", end):
                parts.append(text)
                pos = end
        except ValueError:
            pass
        pos = html.find(_PUSH, pos)
    return "".join(parts)


def parse_rows(payload: str) -> dict[str, Any]:
    """Split the payload into `id -> value` rows. Text rows (T) keep their raw string."""
    rows: dict[str, Any] = {}
    pos, n = 0, len(payload)
    dec = json.JSONDecoder()
    while pos < n:
        m = _ROW.match(payload, pos)
        if not m:
            nl = payload.find("\n", pos)
            if nl < 0:
                break
            pos = nl + 1
            continue
        rid, start = m.group(1), m.end()
        if payload.startswith("T", start):
            lm = re.compile(r"T([0-9a-f]+),").match(payload, start)
            if lm:
                size = int(lm.group(1), 16)
                # length is in UTF-8 bytes
                chunk = payload[lm.end():lm.end() + size]
                while len(chunk.encode("utf-8")) > size and chunk:
                    chunk = chunk[:-1]
                rows[rid] = chunk
                pos = lm.end() + len(chunk)
                continue
        try:
            val, end = dec.raw_decode(payload, start)
            rows[rid] = val
            pos = end
        except ValueError:
            nl = payload.find("\n", start)
            if nl < 0:
                break
            pos = nl + 1
    return rows


def _lookup(rows: dict[str, Any], rid: str, path: str) -> Any:
    cur = rows.get(rid)
    for seg in [s for s in path.split(":") if s]:
        try:
            if isinstance(cur, list) and seg == "props" and len(cur) == 4 and cur[0] == "$":
                cur = cur[3]  # React element: ["$", type, key, props]
                continue
            cur = cur[int(seg)] if isinstance(cur, list) else cur[seg]
        except (KeyError, IndexError, ValueError, TypeError):
            return None
    return cur


def resolve(value: Any, rows: dict[str, Any], depth: int = 0) -> Any:
    """Deeply replace "$id:path" references and "$undefined" markers."""
    if depth > _MAX_DEPTH:
        return value
    if isinstance(value, str):
        if value == "$undefined":
            return None
        m = _REF.match(value)
        if m and m.group(1) in rows:
            return resolve(_lookup(rows, m.group(1), m.group(2)), rows, depth + 1)
        return value
    if isinstance(value, list):
        return [resolve(v, rows, depth) for v in value]
    if isinstance(value, dict):
        return {k: resolve(v, rows, depth) for k, v in value.items() if v != "$undefined"}
    return value


def find_key(rows: dict[str, Any], key: str) -> Iterator[Any]:
    """Yield every (unresolved) value stored under `key` anywhere in the payload."""
    stack = list(reversed(list(rows.values())))
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            if key in cur:
                yield cur[key]
            stack.extend(reversed(list(cur.values())))
        elif isinstance(cur, list):
            stack.extend(reversed(cur))


class Page:
    """A decoded page: query it by key name; references are resolved on the way out."""

    def __init__(self, html: str):
        self.payload = extract_payload(html)
        self.rows = parse_rows(self.payload)

    def get(self, key: str, check=None) -> Any:
        """First value under `key` that passes `check` (default: not None/empty)."""
        for v in find_key(self.rows, key):
            v = resolve(v, self.rows)
            if check is None:
                if v not in (None, "", [], {}):
                    return v
            elif check(v):
                return v
        return None
