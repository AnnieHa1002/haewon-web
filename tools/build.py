#!/usr/bin/env python3
"""data/*.csv (구글 시트 export) → site/assets/data.js

화면에 내보내지 않는 제작용 컬럼은 여기서 버린다:
  게시글 '연결된 진실·단서'·'핵심/분위기', 사용자 '실제 인물'·'메모'·'비밀번호',
  광고 '의미', 로그인 탭 전체(비밀번호는 해시로만 남긴다).
"""
import base64, csv, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "site", "assets", "data.js")

SALT = "haewon"
NOW = "2025-07-24 19:10"  # 4막에서 사이트를 보는 '지금'


def rows(name):
    """시트 탭 CSV + data/extra/ 의 같은 이름 CSV (시트에 없는 배경용 추가분)"""
    out = []
    for path in (os.path.join(DATA, name + ".csv"), os.path.join(DATA, "extra", name + ".csv")):
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                out += [{k.strip(): (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f)]
    first = next(iter(out[0])) if out else None
    out = [r for r in out if not first or r[first]]  # ID가 빈 행(지운 행)은 건너뛴다
    for r in out:
        if "일시" in r: r["일시"] = fix_date(r["일시"])
    return out


def gm_box(obj):
    """진행자 번호표 암호화: PBKDF2-SHA256(GM 코드) → SHA-256 카운터 키스트림 XOR. app.js의 gmOpen()이 푼다."""
    import hashlib, secrets
    path = os.path.join(DATA, "extra", "gm_code.txt")
    code = open(path, encoding="utf-8").read().strip() if os.path.exists(path) else ""
    if not code:
        return None
    salt = secrets.token_bytes(16)
    key = hashlib.pbkdf2_hmac("sha256", code.encode(), salt, 120000, 32)
    plain = json.dumps(obj, ensure_ascii=False).encode()
    ks = b"".join(hashlib.sha256(key + i.to_bytes(4, "big")).digest() for i in range(len(plain) // 32 + 1))
    ct = bytes(a ^ b for a, b in zip(plain, ks))
    return {"salt": base64.b64encode(salt).decode(), "it": 120000, "ct": base64.b64encode(ct).decode(),
            "chk": hashlib.sha256(key + b"chk").hexdigest()}


def fix_date(v):
    """시트가 날짜를 숫자(엑셀 일련값)로 내보낸 행과 '2025-04-20 1:10'처럼 한 자리 시를 바로잡는다."""
    if re.fullmatch(r"\d{5}(\.\d+)?", v):
        import datetime
        d = datetime.datetime(1899, 12, 30) + datetime.timedelta(days=float(v))
        d = d + datetime.timedelta(seconds=30)  # 반올림
        return d.strftime("%Y-%m-%d %H:%M")
    m = re.fullmatch(r"(\d{4}-\d{2}-\d{2}) (\d):(\d{2})", v)
    return f"{m.group(1)} 0{m.group(2)}:{m.group(3)}" if m else v


# [작가] = 작가가 쓸 자리. '들어갈 것' 메모만 있는 문단은 자리표시(⟦작가⟧)로 바꾸고, 초안 문장이 있는 문단은 표시만 뗀다.
# 'Claude 임시' 같은 제작 메모 꼬리도 뗀다.
TBD = "⟦작가⟧"
# [작가] 표시가 있어도 작가 초안 문장이 이미 들어 있는 행(문장을 그대로 보여 준다). 나머지 [작가] 문단은 모두 자리표시
DRAFT_TEXT = {"S2-DORAN-016", "S14-SMS-003", "S13-MAIL-001-A4"}
def author_text(x, rid=""):
    out = []
    for para in (x or "").split("\n"):
        if "[작가]" in para:
            head = re.match(r"^\([^)]*\)\s*", para)
            h = head.group(0) if head else ""
            rest = para[len(h):]
            para = h + (rest.replace("[작가]", "").strip() if rid in DRAFT_TEXT and "들어갈 것" not in rest else TBD)
        para = re.sub(r"\s*\(?(날짜는 )?Claude (임시|기본값)\)?\.?$", "", para)
        out.append(para)
    return "\n".join(out)
def author_title(t):
    t = (t or "").replace("[작가]", "").strip()
    return t


def cyrb53(s, seed=0):
    """app.js의 hash()와 같은 53비트 해시."""
    h1 = (0xDEADBEEF ^ seed) & 0xFFFFFFFF
    h2 = (0x41C6CE57 ^ seed) & 0xFFFFFFFF
    for ch in (ord(c) for c in s):
        h1 = ((h1 ^ ch) * 2654435761) & 0xFFFFFFFF
        h2 = ((h2 ^ ch) * 1597334677) & 0xFFFFFFFF
    h1 = ((h1 ^ (h1 >> 16)) * 2246822507) & 0xFFFFFFFF
    h1 ^= ((h2 ^ (h2 >> 13)) * 3266489909) & 0xFFFFFFFF
    h2 = ((h2 ^ (h2 >> 16)) * 2246822507) & 0xFFFFFFFF
    h2 ^= ((h1 ^ (h1 >> 13)) * 3266489909) & 0xFFFFFFFF
    return str(4294967296 * (2097151 & h2) + (h1 & 0xFFFFFFFF))


def secret(key, value):
    return cyrb53(f"{SALT}:{key}:{value.strip().lower()}")


def cond(raw):
    """공개 조건 문자열 → {t: ...}

    휴대폰 화면 안에서만 보이는 기록(제비·이다음 휴대폰, 4의 인물별 휴대폰 S12~S15, 주소창으로만 여는 S16)은
    휴대폰 화면이 사이트별로 직접 골라 보여 주므로 pub로 둔다. 이다음 휴대폰의 보안 폴더만 따로 잠근다.
    """
    c = raw.strip()
    if not c or c == "공개":
        return {"t": "pub"}
    m = re.match(r"공개\s*\(검색:\s*(.+)\)$", c)  # 뉴스 검색으로 찾게 둔 기사: 낱말을 검색어에 더한다
    if m:
        return {"t": "pub", "kw": [w.strip() for w in re.split(r"[·,]", m.group(1)) if w.strip()]}
    if c.startswith("S3 보안 폴더"):
        return {"t": "vault", "d": "S3F"}
    if re.search(r"메일 보관함\(잠김", c):  # 가우디 휴대폰 메일 보관함: 따로 잠김 (12-02 작가)
        return {"t": "pub", "box": "S15A"}
    if re.match(r"^(S2 휴대폰 카드|외골수 소지품 카드|S1[2-8]\b)", c):
        return {"t": "pub"}
    m = re.match(r"로그인 필요:\s*([\w-]+)", c)
    if m:
        return {"t": "acct", "a": m.group(1)}
    m = re.match(r"삭제됨\(원문은 (\S+) 로그인 시\)", c)
    if m:
        return {"t": "delorig", "a": m.group(1)}
    if c.startswith("삭제됨"):
        return {"t": "del"}
    m = re.match(r"블라인드 \(원문은 (\S+) 로그인 시\)", c)
    if m:
        return {"t": "blindorig", "a": m.group(1)}
    if c.startswith("블라인드"):
        return {"t": "blind"}
    sys.exit(f"알 수 없는 공개 조건: {raw!r}")


def num(v):
    try:
        return int(v.replace(",", ""))
    except ValueError:
        return 0


def build():
    sites = [{"id": r["사이트ID"], "name": r["이름"], "kind": r["성격"]} for r in rows("sites")]
    boards = {}
    for r in rows("boards"):
        boards.setdefault(r["사이트"], []).append({"name": r["게시판"], "desc": r["설명"]})

    users = {}
    for r in rows("users"):
        if r["아이디"].startswith("DEVICE_"):
            continue
        users[r["아이디"]] = {"n": r["닉네임"], "j": r["가입일"], "s": r["사이트"].split(",")[0].strip()}

    # 공개 조건이 빈 글: 로그인 탭 '열리면 보이는 것'에 글ID가 적혀 있으면 그 잠금을, 아니면 같은 게시판에 가장 많은 조건을 따른다
    post_rows = rows("posts")
    by_board = {}
    for r in post_rows:
        if r["공개 조건"]:
            by_board.setdefault((r["사이트"], r["게시판"]), []).append(r["공개 조건"])
    named = {}
    for r in rows("logins"):
        for pid in re.findall(r"S\d+-[A-Z]+-\d+", r["열리면 보이는 것"]):
            if r["계정"].startswith("S3 보안 폴더"):
                named[pid] = "S3 보안 폴더"
    for r in post_rows:
        if not r["공개 조건"]:
            if r["글ID"] in named:
                r["공개 조건"] = named[r["글ID"]]
            else:
                lst = by_board.get((r["사이트"], r["게시판"]), [])
                r["공개 조건"] = max(set(lst), key=lst.count) if lst else "공개"

    posts = []
    for r in post_rows:
        posts.append({
            "id": r["글ID"], "s": r["사이트"], "b": r["게시판"], "a": r["작성자 아이디"],
            "d": r["일시"], "t": author_title(r["제목"]), "x": author_text(r["본문"], r["글ID"]),
            "v": num(r["조회"]), "l": num(r["좋아요"]), "c": cond(r["공개 조건"]),
        })

    comments = {}
    for r in rows("comments"):
        comments.setdefault(r["글ID"], []).append({
            "id": r["댓글ID"], "a": r["작성자 아이디"], "d": r["일시"], "x": r["본문"], "r": r["대댓글 대상"],
        })
    for lst in comments.values():
        lst.sort(key=lambda c: (c["d"], c["id"]))

    messages = [{
        "id": r["메시지ID"], "s": r["사이트"], "f": r["보낸 사람"], "to": r["받는 사람"],
        "d": r["일시"], "x": author_text(r["본문"], r["메시지ID"]), "c": cond(r["공개 조건"]),
        **({"fail": 1} if "전송 실패" in r["공개 조건"] else {}),
        **({"u": 1} if re.search(r"읽지 않음|안 읽음", r["공개 조건"]) else {}),
    } for r in rows("messages")]
    messages.sort(key=lambda m: (m["d"], m["id"]))

    ads = [{
        "id": r["광고ID"], "s": r["사이트"], "pos": r["위치"], "who": r["광고주"],
        "x": r["문구"], "per": r["노출 기간"], "link": r["링크 대상"],
    } for r in rows("ads")]

    # 로그인: 사용자 탭 비밀번호 칸 + 로그인 탭 '아이디 / 비번' 표기를 합쳐 해시만 남긴다.
    def hashes(i, pw):  # "a|b|c" = 여러 표기를 모두 받는다
        hs = [secret(i, x.strip()) for x in pw.split("|") if x.strip()]
        return hs[0] if len(hs) == 1 else hs

    accounts = {}
    for r in rows("users"):
        pw = r["비밀번호"]
        if pw and not r["아이디"].startswith("DEVICE_") and not pw.startswith(("(", "S2", "패턴", "PIN", "잠금")):
            for s in r["사이트"].split(","):
                accounts[r["아이디"]] = {"s": s.strip(), "h": hashes(r["아이디"], pw)}
    devices = {}
    for r in rows("logins"):
        acct, site = r["계정"], r["사이트"]
        m = re.match(r"^([\w-]+)\s*/\s*(\S+)$", acct)
        if m:
            accounts[m.group(1)] = {"s": site, "h": hashes(m.group(1), m.group(2))}
            continue
        m = re.match(r"^(S1[2-58][AF]?) PIN (\d{4}|\d{8})$", acct)  # 4의 인물별 휴대폰 잠금 (시트 로그인 탭)
        if m:
            devices[m.group(1)] = {"k": "pin", "h": secret(m.group(1), m.group(2))}
            continue
        if acct.startswith("S3 보안 폴더"):  # 이다음 휴대폰 보안 폴더: 띄어쓰기·문장부호는 앱에서 지우고 비교
            m = re.search(r"입력값\s*(\S+)", r["비밀번호를 아는 경로"])
            if m:
                devices["S3F"] = {"k": "word", "h": secret("S3F", m.group(1))}
    for need in ("S3F", "S12", "S13", "S13F", "S14", "S15", "S15A", "S18"):
        if need not in devices:
            sys.exit(f"로그인 탭에서 {need} 잠금 정보를 찾지 못했습니다")

    # 휴대폰 화면에서 즐겨찾기로 열면 자동 로그인되는 계정
    #  S3(이다음 휴대폰): 로그인 탭 'S3 … 자동 로그인' 줄 · S12~S15: 사이트 탭 '주요 화면'의 "(S1, wiro_cha 자동 로그인)"
    autologin = {}
    for r in rows("logins"):
        if re.search(r"S3.*자동 로그인", r["비밀번호를 아는 경로"]):
            autologin.setdefault("S3", []).append([r["사이트"], r["계정"].split("/")[0].strip()])
    for r in rows("sites"):
        for site, acct in re.findall(r"\((S\d+),\s*([\w-]+) 자동 로그인\)", r["주요 화면"] + " " + r["여는 조건"]):
            autologin.setdefault(r["사이트ID"], []).append([site, acct])
    # 시트에 없는 자동 로그인 (저장소 임시, 12-02): 별꽃 휴대폰에서 한컷은 자기 계정 wiro_c로 열린다
    autologin.setdefault("S13", []).append(["S4", "wiro_c"])
    # 외골수 휴대폰에서 사내망(S7)은 자기 사번으로 열린다 (12-02 작가 확정, 설정지에서 사번·비밀번호는 뺌)
    if ["S7", "DW11-0347"] not in autologin.get("S14", []):
        autologin.setdefault("S14", []).append(["S7", "DW11-0347"])

    # 진행자 페이지(#/gm)의 번호표: GM 코드로만 풀리게 암호화한다(평문 번호는 배포 파일에 두지 않는다)
    gm_rows = []
    for r in rows("logins"):
        acct = r["계정"]
        m = re.match(r"^(S1[2-58][AF]?) PIN (\d+)$", acct)
        if m:
            gm_rows.append(["휴대폰", r["누가 열 수 있나"], m.group(1), m.group(2), r["비밀번호를 아는 경로"]])
        elif acct.startswith("S3 보안 폴더"):
            w = re.search(r"입력값\s*(\S+)", r["비밀번호를 아는 경로"])
            gm_rows.append(["휴대폰", "외골수 (내놓으면 모두)", "S3 보안 폴더", w.group(1) if w else "", "수첩 마지막 장 '봄. 바다.'"])
        else:
            m = re.match(r"^([\w-]+)\s*/\s*(\S+)$", acct)
            if m:
                gm_rows.append(["계정", r["누가 열 수 있나"], f'{r["사이트"]} {m.group(1)}', m.group(2).replace("|", " 또는 "), r["비밀번호를 아는 경로"][:80]])
    gm_rows.sort(key=lambda r: r[0] != "휴대폰")
    gm = gm_box({"rows": gm_rows})

    bundle = {
        "now": NOW, "sites": sites, "boards": boards, "users": users, "posts": posts,
        "comments": comments, "messages": messages, "ads": ads,
        # S20 럭키백과: 설정서에 나오는 낱말 사전 (국어사전 형식, 시트 '사전' 탭)
        "wiki": [{"t": r["표제어"], "o": r["원어"], "p": r["품사"], "f": r["분야"], "m": [x for x in r["뜻풀이"].split("\n") if x.strip()], "see": [x.strip() for x in r["참고 어휘"].split(",") if x.strip()], "n": r["차수"]} for r in rows("wiki")],
        "auth": {"salt": SALT, "accounts": accounts, "devices": devices, "auto": autologin}, "gm": gm,
    }
    raw = json.dumps(bundle, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build.py — 직접 고치지 말고 시트를 고친 뒤 다시 빌드 */\n")
        f.write("window.HW_DATA=\"" + base64.b64encode(raw).decode("ascii") + "\";\n")
    tbd = [p["id"] for p in posts if TBD in p["x"]] + [m["id"] for m in messages if TBD in m["x"]]
    if tbd: print(f"작가 글 들어갈 자리 {len(tbd)}: " + " ".join(tbd))
    print(f"posts {len(posts)} · comments {sum(map(len, comments.values()))} · messages {len(messages)}"
          f" · users {len(users)} · ads {len(ads)} · accounts {sorted(accounts)} → {os.path.relpath(OUT, ROOT)}"
          f" ({len(raw)//1024} KB)")


if __name__ == "__main__":
    build()
