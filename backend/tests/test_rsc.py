import json

from app.rsc import Page, extract_payload, find_key, parse_rows, resolve


def html_of(*chunks: str) -> str:
    return "".join("<script>self.__next_f.push([1," + json.dumps(c) + "])</script>" for c in chunks)


def test_chunks_are_concatenated_and_unescaped():
    # one JSON row split in the middle of a string across two chunks
    html = html_of('1:["$","$L2",null,{"data":{"name":"Joa', 'n \\"Pe\u00f1a\\"","n":3}}]\n')
    page = Page(html)
    assert page.get("name") == 'Joan "Peña"'
    assert page.get("n") == 3


def test_references_to_other_rows_are_resolved():
    payload = (
        '1:["$","$L2",null,{"data":{"teams":[{"id":1,"name":"A"},{"id":2,"name":"B"}]}}]\n'
        '2:["$","$L3",null,{"data":{"matches":[{"home":"$1:props:data:teams:1","away":"$undefined"}]}}]\n'
    )
    page = Page(html_of(payload))
    m = page.get("matches")
    assert m == [{"home": {"id": 2, "name": "B"}}]  # "$undefined" keys are dropped


def test_text_rows_and_non_json_rows_do_not_break_parsing():
    payload = 'a:I["x",[],"Comp"]\n5:T6,h\u00e9llo\n6:{"k":1}\n'
    rows = parse_rows(payload)
    assert rows["5"] == "h\u00e9llo"
    assert rows["6"] == {"k": 1}


def test_find_key_returns_all_occurrences_in_document_order():
    rows = {"1": {"a": {"standings": 1}, "b": [{"standings": 2}]}}
    assert list(find_key(rows, "standings")) == [1, 2]


def test_get_uses_check_to_skip_translation_dicts():
    html = html_of('1:{"standings":{"title":"Clasificaciones"},"x":{"standings":[{"position":1}]}}\n')
    page = Page(html)
    assert page.get("standings", lambda v: isinstance(v, list)) == [{"position": 1}]


def test_unknown_reference_is_left_untouched_and_cycles_terminate():
    rows = {"1": {"a": "$9:props:x", "b": "$1:b"}}
    out = resolve(rows["1"], rows)
    assert out["a"] == "$9:props:x"
    assert "b" in out  # depth limit stops the self reference


def test_extract_payload_joins_chunks_and_skips_broken_ones():
    push = lambda body: f"<script>self.__next_f.push([1,{body}])</script>"  # noqa: E731
    html = (push('"a\\"b\\\\"') + push('"bad \\x escape"') + push('"no end' + "x" * 5 + '"+1')
            + push('"\\u00e9\\n])"') + push('"last"') + 'self.__next_f.push([1,"cut off')
    assert extract_payload(html) == 'a"b\\é\n])last'


def test_extract_payload_ignores_pages_without_rsc():
    assert extract_payload("<html>nothing</html>") == ""
