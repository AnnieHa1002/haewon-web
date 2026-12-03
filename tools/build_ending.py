#!/usr/bin/env python3
"""꺼지지 않는 이름 · 엔딩북 원고(글) → site/ending/assets/book.js

원고는 data/ending/endingbook.txt (원고 문서 「엔딩북」 탭을 글로 옮긴 것, 문단 하나가 한 줄).

  python3 tools/build_ending.py                    # 저장된 원고로
  python3 tools/build_ending.py --docjson 파일.json  # 구글 문서 API 응답(JSON)에서 「엔딩북」 탭을 꺼내 원고를 덮어쓴 뒤 만든다

원고 형식(지금 탭 그대로):
- 제목 줄: '원탁의 지목' 아래 인물·결과 이름, '문이 열리고', '①~④ …', '별꽃 A · …' 같은 개인 엔딩,
  '재회 · …', '마무리', '늦은 편지', '3. 진상 해설 …', '오늘 밤의 일', '그날들의 진실', '제비가 하려던 말'
- 문단 맨 앞 '(읽는 사람: 별꽃)' → 읽는 사람
- 문단 전체가 [ ] → 진행 안내(낭독하지 않음)
- 문단 안 [병뚜껑이 공개됐다면] … [공개되지 않았다면] … [계속] … → 갈래. 아래 COND 표에 없는 [ ]는 빌드 경고
- [임시] 표시는 화면에 내지 않는다. [둘 다 A라면 여기서 멈춘다] → 멈춤 표시

화면에 바로 보이는 글자로 두지 않으려고(늦은 편지 비밀번호 등) 내용을 섞어서 넣는다. 암호가 아니라 가림막이다.
"""
import base64
import datetime
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "ending", "endingbook.txt")
OUT = os.path.join(ROOT, "site", "ending", "assets", "book.js")

VOTE = ["외골수", "별꽃", "하늘바라기", "가우디", "하늘", "사고", "그 밖의 경우"]
ROLE = ["별꽃", "하늘바라기", "가우디", "외골수"]
TRUTH = ["오늘 밤의 일", "그날들의 진실", "제비가 하려던 말"]
CARD = {"병뚜껑": "cap", "시계": "watch", "정화유 병": "oil", "칼": "knife"}

# [조건] → (키, 참일 때 읽음 여부). None이면 늘 읽음.
COND = {
    "어느 경우든": None, "계속": None,
    "재투표도 동표라면": ("tie", True), "모두 기권했다면": ("abst", True),
    "별꽃이 B라면": ("starB", True), "별꽃이 A라면": ("starB", False),
    "외골수가 지목됐다면": ("ogAcc", True), "외골수가 지목되지 않았다면": ("ogAcc", False),
    "보안 폴더를 열지 않았다면": ("sec", False), "열었다면": ("sec", True),
}
COND.update({
    "병뚜껑이 공개됐다면": ("cap", True), "시계가 공개됐다면": ("watch", True),
    "정화유 병이 공개됐다면": ("oil", True), "칼이 공개됐다면": ("knife", True),
})
DROP = {"임시"}
STOP = "둘 다 A라면 여기서 멈춘다"

warnings = []


def from_docjson(path):
    d = json.load(open(path, encoding="utf-8"))
    d = d.get("content", d)

    def walk(tabs):
        for t in tabs:
            yield t
            yield from walk(t.get("childTabs", []))

    def text(body):
        out = []
        for el in body.get("content", []):
            if "paragraph" in el:
                out.append("".join(e.get("textRun", {}).get("content", "") for e in el["paragraph"]["elements"]))
        return "".join(out)

    for t in walk(d["tabs"]):
        if t["tabProperties"]["title"].strip() == "엔딩북":
            return text(t["documentTab"]["body"])
    sys.exit("[ending] 문서에서 「엔딩북」 탭을 찾지 못했습니다.")


def para(s, sec):
    s = s.strip()
    m = re.match(r"^\(([^)]*읽[^)]*)\)\s*", s)
    if m:
        r = m.group(1)
        sec["reader"] = r.split(":", 1)[1].strip() if r.startswith("읽는 사람") else r
        s = s[m.end():]
    if re.fullmatch(r"\[[^\[\]]+\]", s):
        return {"t": "note", "x": s[1:-1].strip()}
    parts = re.split(r"\[([^\]]+)\]", s)
    segs, cur, last_card = [], None, None
    for i, p in enumerate(parts):
        if i % 2 == 0:
            if p.strip():
                if segs and segs[-1].get("c") == cur and "stop" not in segs[-1]:
                    segs[-1]["x"] += p
                else:
                    seg = {"x": p}
                    if cur:
                        seg["c"] = cur
                    segs.append(seg)
            continue
        tag = p.strip()
        if tag in DROP:
            continue
        if tag == STOP:
            segs.append({"stop": 1})
            continue
        if tag == "공개되지 않았다면":
            if not last_card:
                warnings.append(f"'{sec['title']}': 앞에 카드 조건 없이 [공개되지 않았다면]")
                continue
            cur = [last_card, False]
            continue
        if tag in COND:
            c = COND[tag]
            cur = [c[0], c[1]] if c else None
            if c and c[0] in CARD.values():
                last_card = c[0]
            continue
        warnings.append(f"'{sec['title']}': 모르는 표시 [{tag}] — 그대로 둠")
        segs.append({"x": f"[{tag}]", **({"c": cur} if cur else {})})
    for g in segs:
        g["x"] = re.sub(r"\s+", " ", g.get("x", "")).strip() if "x" in g else None
        if g.get("x") is None:
            g.pop("x", None)
    segs = [g for g in segs if g.get("x") or g.get("stop")]
    return {"t": "p", "s": segs}


def build(lines):
    secs, notes = [], {}
    sec = None
    group = None

    def new(sid, title, grp, **kw):
        nonlocal sec
        sec = {"id": sid, "title": title, "g": grp, "b": [], **kw}
        secs.append(sec)

    for raw in lines:
        s = raw.strip()
        if not s or s == "엔딩북":
            continue
        if s.startswith("진행 카드 F의 투표를 마친 뒤"):
            notes["intro"] = s
            continue
        if s == "1. 전체 엔딩":
            group = "all"; sec = None; continue
        if s == "원탁의 지목":
            group = "vote"; sec = None; continue
        if group == "all" and sec is None and s.startswith("먼저"):
            notes["vote"] = s; continue
        if group in ("vote",) and s in VOTE:
            new("vote:" + s, s, "vote"); continue
        if s == "문이 열리고":
            group = "door"; new("door", s, "door"); continue
        m = re.match(r"^([①②③④])\s*(.+)$", s)
        if m:
            new(f"police{'①②③④'.index(m.group(1)) + 1}", m.group(2), "police", reader="가우디"); continue
        if s == "2. 개인 엔딩":
            group = "end"; sec = None; continue
        if group == "end" and sec is None and not re.match(r"^(별꽃|하늘바라기|가우디|외골수) [AB] · ", s):
            notes["end"] = s; continue
        m = re.match(r"^(별꽃|하늘바라기|가우디|외골수) ([AB]) · (.+)$", s)
        if m:
            new(f"end:{m.group(1)}{m.group(2)}", m.group(3), "end", role=m.group(1), ab=m.group(2)); continue
        if s.startswith("재회 · "):
            new("reunion", "재회", "reunion", sub=s.split("·", 1)[1].strip()); continue
        if s == "마무리":
            new("outro", s, "outro"); continue
        if s == "늦은 편지":
            new("letter", s, "letter"); continue
        if s.startswith("3. 진상 해설"):
            group = "truth"; sec = None; notes["truthHead"] = s.split("·", 1)[1].strip() if "·" in s else ""; continue
        if group == "truth" and sec is None and s not in TRUTH:
            notes["truth"] = s; continue
        if s in TRUTH:
            new("truth:" + s, s, "truth"); continue
        if sec is None:
            warnings.append(f"어느 절에도 속하지 않는 문단: {s[:40]}")
            continue
        if sec["id"] == "letter":
            kv = re.split(r"\s{2,}|\t", s, maxsplit=1)
            sec["b"].append({"t": "kv", "k": kv[0], "v": kv[1] if len(kv) > 1 else ""})
            continue
        b = para(s, sec)
        if sec["id"] == "door" and b["t"] == "note":
            notes["police"] = b["x"]
            continue
        sec["b"].append(b)

    need = ["vote:" + v for v in VOTE] + ["door", "police1", "police2", "police3", "police4"] + \
        [f"end:{r}{ab}" for r in ROLE for ab in "AB"] + ["reunion", "outro", "letter"] + ["truth:" + t for t in TRUTH]
    have = {x["id"] for x in secs}
    for n in need:
        if n not in have:
            warnings.append(f"원고에서 '{n}' 절을 찾지 못함")
    for x in secs:
        if not x["b"]:
            warnings.append(f"'{x['id']}' 절이 비어 있음")
    return {"secs": secs, "notes": notes}


def main():
    if "--docjson" in sys.argv:
        txt = from_docjson(sys.argv[sys.argv.index("--docjson") + 1])
        open(SRC, "w", encoding="utf-8").write(txt)
        print(f"[ending] 문서 「엔딩북」 탭 → {os.path.relpath(SRC, ROOT)}")
    lines = open(SRC, encoding="utf-8").read().splitlines()
    book = build(lines)
    book["built"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    raw = json.dumps(book, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    mixed = bytes(b ^ 0x5A for b in raw)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 자동 생성: tools/build_ending.py · 원고 data/ending/endingbook.txt */\n")
        f.write("window.EB_RAW=\"" + base64.b64encode(mixed).decode("ascii") + "\";\n")
    for w in warnings:
        print("[ending] 경고:", w, file=sys.stderr)
    print(f"[ending] 절 {len(book['secs'])}개 → {os.path.relpath(OUT, ROOT)} ({len(raw)//1024} KB)")


if __name__ == "__main__":
    main()
