#!/usr/bin/env python3
"""공고·공모전·지원사업 자료(public/jobs.json · contests.json · support.json)를 새로 만든다.

  python3 scripts/update_data.py

모으는 곳 (회사·주최·정부 공식 페이지만, 모으는 쪽 사이트는 쓰지 않는다)
  1. 잡알리오 job.alio.go.kr — 기획재정부 공공기관 채용정보. 접수 중이고 신입이 지원할 수 있는 공고.
     공고마다 NCS 직무 분야가 붙어 있어 전공과 맞춰 볼 수 있다.
  2. 링크 DB (이 맥의 PostgreSQL `link`) — 회사 채용 페이지에서 모은 IT 신입 공고, IT 공모전,
     청년 정책(온통청년)·장학금(재단 공지). 링크 수집기가 하루 네 번 채운다.
  3. 이벤터스 — 주최자가 직접 대회를 열고 접수받는 곳. 접수 중인 '대회/공모전' 전 분야.

표준 라이브러리만 쓴다. 링크 DB 는 psql 로 읽는다.
"""
import html
import json
import re
import subprocess
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public"
UA = "Mozilla/5.0 (compatible; link-assignment/0.1)"
KST = timezone(timedelta(hours=9))
TODAY = datetime.now(KST).date()


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def text_of(fragment):
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", fragment, flags=re.S)
    s = re.sub(r"<br\s*/?>|</(p|div|li|tr|dd|dt|h\d)>", "\n", s)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    lines = [re.sub(r"[ \t ]+", " ", l).strip() for l in s.split("\n")]
    return "\n".join(l for l in lines if l)


PHONE = re.compile(r"(?<!\d)(?:0\d{1,2}[-.)\s]?\d{3,4}[-.\s]?\d{4}|1[5-9]\d{2}-\d{4})(?:\(\d{3,4}\))?(?!\d)")
MAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")


def cut(s, n):
    s = MAIL.sub("(메일 생략)", PHONE.sub("(전화 생략)", (s or "").strip()))
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


# ── 1. 잡알리오 ────────────────────────────────────────────────

NCS = [
    "사업관리", "경영·회계·사무", "금융·보험", "교육·자연·사회과학", "법률·경찰·소방·교도·국방",
    "보건·의료", "사회복지·종교", "문화·예술·디자인·방송", "운전·운송", "영업판매", "경비·청소",
    "이용·숙박·여행·오락·스포츠", "음식서비스", "건설", "기계", "재료", "화학·바이오", "섬유·의복",
    "전기·전자", "정보통신", "식품가공", "인쇄·목재·가구·공예", "환경·에너지·안전", "농림어업",
    "연구",  # NCS 24개 밖에 잡알리오가 따로 두는 분야 (연구기관 연구직)
]


def ncs_of(raw):
    """'경영.회계.사무, 정보통신' → 표준 이름 목록. '화학'처럼 앞 낱말만 오면 그 낱말로 시작하는 분야로 본다"""
    out = []
    for part in re.split(r"[,/\n]", raw):
        key = re.sub(r"[.·ㆍ\s]", "", part)
        hit = [n for n in NCS if key and n.replace("·", "") == key] or [n for n in NCS if key and n.split("·")[0] == key]
        out += [n for n in hit[:1] if n not in out]
    return out


def alio_list():
    """접수 중 + 신입/신입+경력 공고의 번호 목록"""
    ids, page = [], 1
    while True:
        s = get(f"https://job.alio.go.kr/recruit.do?ing=2&career=R2010&career=R2030&pageSet=100&pageNo={page}")
        table = re.findall(r"<table.*?</table>", s, re.S)
        rows = re.findall(r"recruitview\.do\?idx=(\d+)", table[-1]) if table else []
        ids += [r for r in rows if r not in ids]
        time.sleep(1.2)
        if len(rows) < 100 or page >= 20:
            return ids
        page += 1


FIELDS = ["표준직무(NCS)", "학력정보", "근무분야", "채용구분", "고용형태", "대체인력여부", "근무지",
          "급여정보", "채용인원", "우대조건", "채용기간", "등록일"]
SECTIONS = ["응시자격", "결격사유", "우대내용", "전형절차/방법"]


def alio_detail(idx):
    s = get(f"https://job.alio.go.kr/recruitview.do?idx={idx}")
    lines = text_of(s).split("\n")
    at = lambda label: lines.index(label) if label in lines else -1
    # 기관 이름과 제목은 "공고 URL :" (없으면 "표준직무(NCS)") 바로 위 두 줄
    i = at("공고 URL :") if at("공고 URL :") >= 0 else at("표준직무(NCS)")
    org, title = (lines[i - 2], lines[i - 1]) if i >= 2 else ("", "")
    f = {}
    for k in FIELDS:
        j = at(k)
        f[k] = lines[j + 1] if j >= 0 and j + 1 < len(lines) and lines[j + 1] not in FIELDS else ""
    j = at("공고 URL :")
    origin = lines[j + 1] if j >= 0 and lines[j + 1].startswith("http") else ""
    body = {}
    for n, k in enumerate(SECTIONS):
        a = at(k)
        if a < 0:
            continue
        stops = [at(x) for x in SECTIONS[n + 1:] + ["구분", "공고문"] if at(x) > a]
        b = min(stops) if stops else a + 30
        body[k] = "\n".join(lines[a + 1: b])
    period = re.findall(r"(\d{2})\.(\d{2})\.(\d{2})", f["채용기간"])
    end = date(2000 + int(period[-1][0]), int(period[-1][1]), int(period[-1][2])) if period else None
    text = "\n".join(
        [f"직무 분야: {f['표준직무(NCS)']}", f"근무 분야: {f['근무분야']}", f"학력: {f['학력정보']}",
         f"채용 구분: {f['채용구분']}", f"고용 형태: {f['고용형태']}", f"채용 인원: {f['채용인원']}",
         f"우대 조건: {f['우대조건']}"]
        + [f"[{k}]\n{v}" for k, v in body.items() if v]
    )
    return {
        "id": f"alio:{idx}",
        "src": "잡알리오",
        "title": title,
        "org": org,
        "fields": ncs_of(f["표준직무(NCS)"]),
        "role": f["근무분야"],
        "region": f["근무지"],
        "type": f["고용형태"],
        "career": f["채용구분"],
        "edu": f["학력정보"],
        "people": f["채용인원"],
        "end": end.isoformat() if end else None,
        "url": origin or f"https://job.alio.go.kr/recruitview.do?idx={idx}",
        "srcUrl": f"https://job.alio.go.kr/recruitview.do?idx={idx}",
        "text": cut(text, 2400),
    }


def alio_jobs(cache):
    out = []
    ids = alio_list()
    print(f"잡알리오: 접수 중 신입 공고 {len(ids)}건", flush=True)
    for n, idx in enumerate(ids, 1):
        key = f"alio:{idx}"
        if key in cache:
            out.append(cache[key])
            continue
        try:
            out.append(alio_detail(idx))
        except Exception as e:  # 한 건이 깨져도 나머지는 받는다
            print(f"  ! {idx}: {e}", flush=True)
        time.sleep(1.2)
        if n % 50 == 0:
            print(f"  … {n}/{len(ids)}", flush=True)
    return [j for j in out if j["title"] and (not j["end"] or j["end"] >= TODAY.isoformat())]


# ── 2. 링크 DB ─────────────────────────────────────────────────

def psql(sql):
    r = subprocess.run(["psql", "-d", "link", "-At", "-c", sql], capture_output=True, text=True, check=True)
    return [json.loads(l) for l in r.stdout.splitlines() if l.strip()]


# 링크 직무 → NCS 분야 (임베디드·반도체는 전기·전자에도 건다)
ROLE_FIELDS = {"임베디드·반도체": ["정보통신", "전기·전자"]}


def link_jobs():
    rows = psql(
        "select row_to_json(j) from (select id, company, title, role, salary_min, salary_max, region, summary,"
        " duties, requirements, preferred, skills, certificates, essay_questions, deadline, apply_url"
        " from job where active and is_entry and (deadline is null or deadline >= current_date)) j"
    )
    out = []
    for r in rows:
        lst = lambda k: [x for x in (r.get(k) or []) if isinstance(x, str)]
        text = "\n".join(
            [f"직무: {r['role']}", f"요약: {r['summary']}"]
            + (["[하는 일]", *lst("duties")] if lst("duties") else [])
            + (["[자격 요건]", *lst("requirements")] if lst("requirements") else [])
            + (["[우대 사항]", *lst("preferred")] if lst("preferred") else [])
            + ([f"기술: {', '.join(lst('skills'))}"] if lst("skills") else [])
        )
        pay = ""
        if r.get("salary_min"):
            pay = f"{r['salary_min']:,}만 원" + (f"~{r['salary_max']:,}만 원" if r.get("salary_max") else " 이상")
        out.append({
            "id": f"link:{r['id']}",
            "src": "회사 채용 페이지",
            "title": r["title"],
            "org": r["company"],
            "fields": ROLE_FIELDS.get(r["role"], ["정보통신"]),
            "role": r["role"],
            "region": r["region"] or "",
            "type": "정규직",
            "career": "신입",
            "pay": pay,
            "end": r["deadline"],
            "url": r["apply_url"],
            "skills": lst("skills")[:12],
            "essay": lst("essay_questions")[:5],
            "text": cut(text, 2400),
        })
    return out


def link_contests():
    rows = psql(
        "select row_to_json(c) from (select id, host, title, prize, prize_detail, deadline, deliverable, details,"
        " eligibility, skills, apply_url from contest where active and (deadline is null or deadline >= current_date)) c"
    )
    out = []
    for r in rows:
        det = [x for x in (r.get("details") or []) if isinstance(x, str)]
        out.append({
            "id": f"link:{r['id']}",
            "title": r["title"],
            "org": r["host"],
            "fields": ["정보통신"],
            "category": "IT·SW",
            "end": r["deadline"],
            "prize": r.get("prize_detail") or "",
            "who": r.get("eligibility") or "",
            "url": r["apply_url"],
            "text": cut("\n".join([f"제출물: {r.get('deliverable') or ''}", f"참가 자격: {r.get('eligibility') or ''}",
                                   f"상금: {r.get('prize_detail') or ''}", *det]), 1800),
        })
    return out


def link_support():
    rows = psql(
        "select row_to_json(p) from (select id, kind, title, summary, support, host, operator, category, region,"
        " age_min, age_max, eligibility, apply_start, apply_end, always, url, apply_url from program"
        " where active and (kind = 'scholarship' or (kind = 'youth' and category in ('일자리','교육·직업훈련')))"
        " and (always or apply_end is null or apply_end >= current_date)) p"
    )
    out = []
    for r in rows:
        age = ""
        if r.get("age_min") or r.get("age_max"):
            age = f"만 {r.get('age_min') or ''}~{r.get('age_max') or ''}세"
        out.append({
            "id": f"link:{r['id']}",
            "kind": "장학금" if r["kind"] == "scholarship" else "청년 정책",
            "title": r["title"],
            "org": r["operator"] or r["host"],
            "category": r["category"],
            "region": r["region"] or "전국",
            "age": age,
            "start": r["apply_start"],
            "end": r["apply_end"],
            "always": r["always"],
            "summary": cut(r["summary"], 140),
            "support": cut(r["support"], 300),
            "who": cut(r["eligibility"], 300),
            "url": r["url"],
            "applyUrl": r["apply_url"] or "",
        })
    return out


# ── 3. 이벤터스 ────────────────────────────────────────────────

EVENTUS_FIELDS = {
    "IT/프로그래밍": ["정보통신"], "게임": ["정보통신", "문화·예술·디자인·방송"],
    "디자인/영상": ["문화·예술·디자인·방송"], "예술": ["문화·예술·디자인·방송"],
    "마케팅": ["영업판매", "경영·회계·사무"], "창업": ["경영·회계·사무"], "경제/금융": ["금융·보험"],
    "인문/사회": ["교육·자연·사회과학"], "과학기술": ["교육·자연·사회과학", "화학·바이오", "전기·전자"],
    "교육": ["교육·자연·사회과학"], "의료/건강": ["보건·의료"], "환경": ["환경·에너지·안전"],
}
CONTEST = re.compile(r"(공모전|경진대회|해커톤|챌린지|대회|아이디어톤|hackathon|challenge|\bCTF\b)", re.I)


def eventus():
    body = {
        "query": "", "page": {"current": 1, "size": 100},
        "filters": {"all": [{"state": "Start"}, {"disclosure_status": "open"}, {"is_ignore": "false"},
                            {"event_type": ["대회/공모전"]},
                            {"register_due_date": {"from": datetime.now(timezone.utc).isoformat()}}]},
        "sort": [{"id": "desc"}],
    }
    r = json.loads(get("https://api.event-us.kr/api/v1/engine/search", json.dumps(body).encode(),
                       {"content-type": "application/json"}))
    raw = lambda h, k: "" if (h.get(k) or {}).get("raw") is None else str(h[k]["raw"])
    out = []
    for h in r.get("results", []):
        if not CONTEST.search(raw(h, "title")):
            continue
        cat = raw(h, "category")
        due = raw(h, "register_due_date")
        end = datetime.fromisoformat(due.replace("Z", "+00:00")).astimezone(KST).date().isoformat() if due else None
        out.append({
            "id": f"eventus:{raw(h, 'id')}",
            "title": raw(h, "title"),
            "org": raw(h, "app_title") or "이벤터스 주최자",
            "fields": EVENTUS_FIELDS.get(cat, []),
            "category": cat.replace("/", "·") or "기타",
            "end": end,
            "prize": "",
            "who": "",
            "url": f"https://event-us.kr/{raw(h, 'subdomain')}/event/{raw(h, 'id')}",
            "text": cut(text_of(raw(h, "description")), 1800),
        })
    return out


# ── 묶어서 쓰기 ────────────────────────────────────────────────

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    old = OUT / "jobs.json"
    # 지난번에 받은 잡알리오 공고는 상세를 다시 받지 않는다
    cache = {j["id"]: j for j in json.loads(old.read_text()).get("items", [])} if old.exists() else {}

    jobs = alio_jobs(cache) + link_jobs()
    # 같은 대회가 링크 DB 와 이벤터스 양쪽에서 오면 하나만 남긴다
    contests, seen = [], set()
    for x in link_contests() + eventus():
        key = re.sub(r"[^0-9a-z가-힣]", "", x["title"].lower())
        if key not in seen:
            seen.add(key)
            contests.append(x)
    support = link_support()
    jobs.sort(key=lambda x: (x["end"] or "9999", x["title"]))
    contests.sort(key=lambda x: (x["end"] or "9999", x["title"]))
    support.sort(key=lambda x: (x["kind"] != "장학금", x["always"], x["end"] or "9999"))

    stamp = datetime.now(KST).strftime("%Y-%m-%d %H:%M")
    for name, items in [("jobs", jobs), ("contests", contests), ("support", support)]:
        (OUT / f"{name}.json").write_text(json.dumps({"updated": stamp, "items": items}, ensure_ascii=False))
        print(f"{name}.json: {len(items)}건", flush=True)


if __name__ == "__main__":
    sys.exit(main())
