#!/usr/bin/env python3
"""사이트별 QR 코드(qr/*.svg)를 만들고 README의 QR 표를 갈아 끼운다.

  pip install segno
  python3 tools/qr.py                                   # GitHub Pages 주소
  python3 tools/qr.py https://haewon-web.pages.dev/     # 다른 주소로 배포했을 때
"""
import os, re, sys
import segno

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://annieha1002.github.io/haewon-web/").rstrip("/") + "/"

TARGETS = [
    ("stage", "stage.html", "진행 화면 (타이머·향·소리) — **테이블 가운데 노트북·태블릿용**"),
    ("s1", "S1", "S1 남은자리"),
    ("s2", "S2", "S2 송은혜의 휴대폰 — **보관함 꾸러미의 '제비의 휴대폰' 카드에 인쇄**"),
    ("phone-haneul", "haneul", "하늘바라기의 휴대폰 (번호 0717) — **하늘바라기 설정지 「지금, 여기」 첫 쪽에 인쇄**"),
    ("phone-byeolkkot", "byeolkkot", "별꽃의 휴대폰 (번호 5050) — **별꽃 설정지 「지금, 여기」 첫 쪽에 인쇄**"),
    ("phone-oegolsu", "oegolsu", "외골수의 휴대폰 (번호 0403) — **외골수 설정지 「지금, 여기」 첫 쪽에 인쇄**"),
    ("phone-gaudi", "gaudi", "가우디의 휴대폰 (번호 1998) — **가우디 설정지 「지금, 여기」 첫 쪽에 인쇄**"),
    ("phone-bareum", "bareum", "바름의 휴대폰 (잠금 2008-10-25) — **3막 천 가방 '가방 8 · 바름의 휴대폰' 카드에 인쇄**"),
    ("s3", "S3", "S3 이다음의 휴대폰 — **외골수 카드 1에 인쇄**"),
    ("s4", "S4", "S4 한컷 nare_nowhere"),
    ("s5", "S5", "S5 해원일보"),
    ("s6", "S6", "S6 금방울당"),
    ("s7", "S7", "S7 도원화학 사내망"),
    ("s8", "S8", "S8 천명그룹"),
    ("s9", "S9", "S9 사원증"),
    ("s11", "S11", "S11 하루글 (블로그 주소 입력 화면)"),
    ("reset", "reset", "기록 지우기 — **진행 화면 메뉴에 있음. 다음 팀 전에 기기마다 찍기**"),
]

out = os.path.join(ROOT, "qr")
os.makedirs(out, exist_ok=True)
rows = []
for name, route, label in TARGETS:
    url = BASE + (route if route.endswith(".html") else "#/" + route if route else "")
    segno.make(url, error="m").save(os.path.join(out, name + ".svg"), scale=6, border=2)
    if name == "reset":  # 진행 화면 메뉴에 띄운다
        segno.make(url, error="m").save(os.path.join(ROOT, "site", "img", "qr-reset.svg"), scale=6, border=2)
    rows.append((label, url, f"qr/{name}.svg"))

table = ["| 사이트 | QR | 주소 |", "| --- | --- | --- |"]
table += [f"| {label} | <img src=\"{img}\" width=\"140\" alt=\"{label.split(' — ')[0]} QR\"> | `{url}` |" for label, url, img in rows]
block = "<!-- QR:START -->\n" + "\n".join(table) + "\n<!-- QR:END -->"

readme = os.path.join(ROOT, "README.md")
text = open(readme, encoding="utf-8").read()
text = re.sub(r"<!-- QR:START -->.*?<!-- QR:END -->", lambda _: block, text, flags=re.S)
open(readme, "w", encoding="utf-8").write(text)
print(f"{len(rows)} QR → qr/  (base {BASE})")
