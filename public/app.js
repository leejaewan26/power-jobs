// 링크 과제판 화면.
// 목록·거르기·AI 답 확인은 여기서 하고, AI 는 /api/ask (functions/api/ask.js) 만 부른다.
// 프로필과 코치 대화는 이 브라우저(localStorage)에만 저장한다. 서버에 저장하지 않는다.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

// ── 아이콘 ─────────────────────────────────────────────
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12.5h18"/>',
  trophy: '<path d="M8 21h8M12 16.5V21M7 4h10v5a5 5 0 0 1-10 0zM17 5.5h3v1.5a3 3 0 0 1-3 3M7 5.5H4v1.5a3 3 0 0 0 3 3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.6 9.4c-.5-.9-1.5-1.4-2.6-1.4-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.5-2.6-1.4M12 6.5V8m0 8v1.5"/>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-5A8.5 8.5 0 1 1 21 12z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M19 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  send: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = (n) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

// ── 저장 (이 브라우저에만) ─────────────────────────────
const KEY = { profile: "link_profile", chat: "link_chat", ref: "link_coach_ref" };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));
let profile = load(KEY.profile, null);
const saveProfile = () => store(KEY.profile, profile);

// ── 자료 ───────────────────────────────────────────────
const cache = {};
const data = (name) => (cache[name] ??= fetch(`/${name}.json`).then((r) => r.json()));
let meta = null;
const getMeta = () => (meta ??= fetch("/api/meta").then((r) => r.json()).catch(() => ({})));

const NCS = [
  "사업관리", "경영·회계·사무", "금융·보험", "교육·자연·사회과학", "법률·경찰·소방·교도·국방",
  "보건·의료", "사회복지·종교", "문화·예술·디자인·방송", "운전·운송", "영업판매", "경비·청소",
  "이용·숙박·여행·오락·스포츠", "음식서비스", "건설", "기계", "재료", "화학·바이오", "섬유·의복",
  "전기·전자", "정보통신", "식품가공", "인쇄·목재·가구·공예", "환경·에너지·안전", "농림어업", "연구",
];
const REGIONS = ["서울", "경기", "인천", "강원", "대전", "세종", "충북", "충남", "광주", "전북", "전남", "대구", "부산", "울산", "경북", "경남", "제주"];
const REGION_RE = {
  경기: /경기|성남|판교|분당|수원|용인|화성|안양|고양|부천|안산|평택|시흥|하남|과천|의왕|광명|파주|김포|이천|구리|남양주|의정부/,
  충북: /충북|충청북|청주|충주/, 충남: /충남|충청남|천안|아산|당진|서산/, 전북: /전북|전라북|전주|익산|군산/,
  전남: /전남|전라남|여수|순천|목포|나주/, 경북: /경북|경상북|포항|구미|경주|안동/, 경남: /경남|경상남|창원|김해|진주|거제|양산/,
  강원: /강원|춘천|원주|강릉/, 제주: /제주|서귀포/,
};

// 전공 이름 → NCS 직무 분야. 여기서 못 찾으면 AI(기능: 분야)에게 묻고, 사람이 고친 것이 언제나 우선한다.
const MAJOR_MAP = [
  [/간호|의예|의학|치의|치위생|치기공|한의|약학|물리치료|작업치료|방사선|임상병리|응급구조|보건|의료|언어치료|안경|재활|수의/, ["보건·의료"]],
  [/사회복지|청소년|상담|신학|종교|아동/, ["사회복지·종교"]],
  [/컴퓨터|소프트웨어|정보|데이터|인공지능|AI|전산|통신|보안|게임|사이버/, ["정보통신"]],
  [/교육|사범|교직/, ["교육·자연·사회과학"]],
  [/수학|수리|통계|물리|천문|지구과학/, ["교육·자연·사회과학", "연구"]],
  [/사회학|심리|지리|역사|사학|철학|국어|국문|영문|영어|어문|문학|언어|인류|고고/, ["교육·자연·사회과학"]],
  [/경영|회계|세무|행정|비서|사무|정치|외교|국제|공공/, ["경영·회계·사무"]],
  [/금융|경제|보험|재무|투자|통계/, ["금융·보험"]],
  [/법|경찰|소방|군사|국방|경호|교정/, ["법률·경찰·소방·교도·국방"]],
  [/디자인|미술|회화|조소|음악|연극|영화|방송|미디어|신문|언론|사진|애니메이션|문예창작|공연|영상|콘텐츠/, ["문화·예술·디자인·방송"]],
  [/광고|홍보|마케팅|유통|무역|소비자|커머스/, ["영업판매"]],
  [/전기|전자|반도체|제어|디스플레이/, ["전기·전자"]],
  [/기계|자동차|항공우주|조선|메카트로닉스|로봇|모빌리티/, ["기계"]],
  [/재료|신소재|금속/, ["재료"]],
  [/화학|화공|생명|생물|바이오|제약|고분자/, ["화학·바이오", "연구"]],
  [/건축|토목|도시|조경|건설|부동산|인테리어/, ["건설"]],
  [/환경|에너지|원자력|안전|기후|해양/, ["환경·에너지·안전"]],
  [/농|원예|축산|산림|수산|식물/, ["농림어업"]],
  [/식품|영양/, ["식품가공"]],
  [/조리|외식|제과|제빵/, ["음식서비스"]],
  [/관광|호텔|체육|스포츠|레저|뷰티|미용|항공서비스|승무/, ["이용·숙박·여행·오락·스포츠"]],
  [/물류|운송|항공운항|해운|철도/, ["운전·운송"]],
  [/의류|패션|섬유|의상/, ["섬유·의복"]],
  [/산업공학|경영공학|시스템공학/, ["사업관리"]],
];
const MAJORS = [
  "간호학과", "경영학과", "경제학과", "회계학과", "행정학과", "법학과", "사회복지학과", "유아교육과", "국어국문학과",
  "영어영문학과", "심리학과", "미디어커뮤니케이션학과", "시각디자인학과", "산업디자인학과", "실용음악과", "컴퓨터공학과",
  "소프트웨어학과", "수리데이터사이언스학과", "통계학과", "수학과", "전기공학과", "전자공학과", "기계공학과",
  "자동차공학과", "화학공학과", "신소재공학과", "생명과학과", "건축학과", "토목공학과", "환경공학과", "산업공학과",
  "식품영양학과", "물리치료학과", "방사선학과", "치위생학과", "약학과", "관광경영학과", "호텔조리학과", "체육학과",
  "물류학과", "의류학과", "농업경제학과", "경찰행정학과",
];
function fieldsFor(major) {
  const out = [];
  for (const [re, fs] of MAJOR_MAP) if (re.test(major)) for (const f of fs) if (!out.includes(f)) out.push(f);
  return out.slice(0, 3);
}

// ── 날짜 ───────────────────────────────────────────────
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const dday = (end) => (end ? Math.round((Date.parse(end) - Date.parse(TODAY)) / 86400000) : null);
const isOpen = (x) => x.always || !x.end || x.end >= TODAY;
function ddayChip(x) {
  if (x.always) return '<span class="chip">상시</span>';
  const d = dday(x.end);
  if (d === null) return '<span class="chip">마감 공고 확인</span>';
  if (d === 0) return '<span class="chip warn">오늘 마감</span>';
  if (d <= 3) return `<span class="chip warn">D-${d}</span>`;
  if (d <= 7) return `<span class="chip amber">D-${d}</span>`;
  return `<span class="chip">D-${d}</span>`;
}
const fmtDate = (s) => (s ? s.replaceAll("-", ".") : "");

// ── 나와 맞추기 ────────────────────────────────────────
const mine = (x) => (x.fields || []).some((f) => profile?.fields?.includes(f));
function inRegion(str) {
  if (!profile?.regions?.length) return true;
  if (!str || /전국|외\s*\d|무관|재택|원격|해외/.test(str)) return true;
  return profile.regions.some((r) => (REGION_RE[r] || new RegExp(r)).test(str));
}
const profileText = () =>
  [profile.major, profile.grade, profile.intro, profile.certs, ...(profile.experiences || []).flatMap((e) => [e.name, e.did, e.skills])]
    .filter(Boolean).join("\n");
// AI 는 서버가 꾸민 프로필 글(functions/api/ask.js 의 프로필글)에서 구절을 옮기므로, 그 꼴로도 대조한다
const profileCheckText = () => {
  const e = (profile.experiences || []).filter((x) => x.name || x.did || x.skills)
    .map((x, i) => `${i + 1}. ${x.name || "(이름 없음)"} — 한 일: ${x.did || "(안 적음)"} / 쓴 기술·역량: ${x.skills || "(안 적음)"}`);
  return [profileText(), `전공: ${profile.major}${profile.grade ? ` (${profile.grade})` : ""}`, `한 줄 소개: ${profile.intro || ""}`,
    `자격·어학: ${profile.certs || ""}`, ...e].join("\n");
};
const payload = () => ({
  major: profile.major, grade: profile.grade, fields: profile.fields, intro: profile.intro, certs: profile.certs,
  experiences: (profile.experiences || []).filter((e) => e.name || e.did || e.skills),
});

// 어느 공고에나 있는 말은 겹치는 말로 치지 않는다 (_config.js 추천 규칙 3과 같은 목록)
const STOP = new Set("신입 채용 모집 지원 경험 업무 전공 공고 직무 관련 분야 능력 가능 우대 자격 학과 대학 졸업 학년 수행 담당 활용 이해 기반 통한 위한 대한 있는 했다 하고 그리고 등을 등의".split(" "));
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ");
const squash = (s) => String(s || "").toLowerCase().replace(/[\s·.,()[\]{}'"“”‘’「」『』<>~\-–—:;!?/|…]/g, "");
function has(word, text) {
  const w = norm(word).trim();
  if (w.length < 2 || STOP.has(w)) return false;
  // 한글 낱말은 끝 글자 하나를 뗀 줄기로도 본다 (간호사 ↔ 간호학과)
  if (/^[가-힣]{3,}$/.test(w) && !norm(text).includes(w)) { const s = w.slice(0, -1); return !STOP.has(s) && norm(text).includes(s); }
  // 영문·숫자 낱말은 앞뒤 경계를 본다 (BLDC 안의 LDC 를 잡지 않도록)
  if (/^[a-z0-9.+#/-]+$/.test(w)) {
    const e = w.replace(/[.+#/-]/g, "\\$&");
    return new RegExp(`(?<![a-z0-9])${e}(?![a-z0-9])`).test(norm(text));
  }
  return norm(text).includes(w);
}
const quoteIn = (q, text) => { const s = squash(q); return s.length >= 2 && squash(text).includes(s); };
// 서버가 AI 에 넣는 공고 글(functions/api/ask.js 의 공고글)과 같은 꼴
const postingText = (x) => [`기관: ${x.org}`, `제목: ${x.title}`, x.fields?.length && `분야: ${x.fields.join(", ")}`, x.region && `근무지: ${x.region}`,
  x.type && `고용 형태: ${x.type}`, x.end && `마감: ${x.end}`, x.prize && `상금: ${x.prize}`, x.who && `참가 자격: ${x.who}`, x.role, x.text].filter(Boolean).join("\n");

// 경험 낱말이 공고에 몇 번 나오는지로 미리 줄 세운다 (AI 에 보낼 후보 40개를 고르는 데만 쓴다)
function majorWords() {
  const base = (profile.major || "").replace(/\s/g, "").replace(/(학과|학부|전공|계열|과)$/, "");
  return [...new Set([base, base.replace(/(공학|과학|학)$/, "")])].filter((w) => w.length >= 2);
}
function tokens() {
  const set = new Set(majorWords().map((w) => w.toLowerCase()));
  for (let t of profileText().split(/[^0-9A-Za-z가-힣+#]+/)) {
    t = t.replace(/(에서|으로|에게|까지|부터|하고|하여|해서|했다|하였다|이며|이고|을|를|이|가|은|는|의|에|와|과|도|로)$/, "");
    if (t.length >= 2 && !STOP.has(t.toLowerCase())) set.add(t.toLowerCase());
  }
  return [...set];
}
function score(x, toks) {
  const title = norm(x.title), body = norm(x.text);
  return toks.reduce((s, t) => s + (title.includes(t) ? 2 : 0) + (body.includes(t) ? 1 : 0), 0);
}

// ── AI 부르기 ──────────────────────────────────────────
async function ask(body) {
  try {
    const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { 상태: "오류", 내용: "AI 답을 받지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
}
const thinking = (t = "AI 가 읽고 있어요") => `<div class="row muted small"><span class="dots"><i></i><i></i><i></i></span>${esc(t)}</div>`;
const askBox = (t) => `<div class="ask">${esc(t)} <a href="#me">내 정보에서 적기 →</a></div>`;
const errBox = (t) => `<div class="err">${esc(t)}</div>`;

// ── 틀 ─────────────────────────────────────────────────
const TABS = [
  ["home", "홈", "home"], ["jobs", "채용", "jobs"], ["contests", "공모전", "trophy"],
  ["support", "지원", "coin"], ["coach", "AI 코치", "chat"], ["me", "내 정보", "user"],
];
const app = $("#app");
$("#tabbar").innerHTML = TABS.map(([k, l, i]) => `<a href="#${k}" data-tab="${k}">${icon(i)}<span>${l}</span></a>`).join("");
$("#topnav").innerHTML = TABS.map(([k, l]) => `<a href="#${k}" data-tab="${k}">${l}</a>`).join("");
function setNav(name) {
  for (const a of $$("[data-tab]")) a.dataset.tab === name ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  $(".tabbar").hidden = $("#topnav").hidden = !profile?.major;
}

const state = { page: "home", list: {}, rec: null, sheetFromApp: false };
const PAGES = { home: renderHome, jobs: renderJobs, contests: renderContests, support: renderSupport, coach: renderCoach, me: renderMe, about: renderAbout };
const DETAIL = { job: "jobs", contest: "contests", program: "support" };

function route() {
  const [name, ...rest] = decodeURIComponent(location.hash.slice(1) || "home").split("/");
  if (!profile?.major && name !== "about") { closeSheet(true); setNav(""); return renderWelcome(); }
  if (DETAIL[name]) {
    if (!app.dataset.page) showPage(state.page);
    return openSheet(name, rest.join("/"));
  }
  closeSheet(true);
  state.sheetFromApp = false;
  showPage(PAGES[name] ? name : "home");
}
function showPage(name) {
  if (app.dataset.page !== name) scrollTo(0, 0);
  state.page = name;
  app.dataset.page = name;
  setNav(name);
  PAGES[name]();
}
addEventListener("hashchange", () => {
  const was = state.page;
  if (DETAIL[location.hash.slice(1).split("/")[0]] && app.dataset.page === was) state.sheetFromApp = true;
  route();
});

// ── 카드 ───────────────────────────────────────────────
const shortRegion = (r) => (r.length > 14 ? `${r.slice(0, 13)}…` : r);
function card(x, kind) {
  const chips = [ddayChip(x)];
  if (kind === "program") {
    chips.push(`<span class="chip ${x.kind === "장학금" ? "dark" : "good"}">${esc(x.kind)}</span>`);
    if (x.region) chips.push(`<span class="chip">${esc(shortRegion(x.region))}</span>`);
  } else {
    for (const f of (x.fields || []).slice(0, 2)) chips.push(`<span class="chip${profile.fields.includes(f) ? " good" : ""}">${esc(f)}</span>`);
    if (kind === "contest" && x.category) chips.push(`<span class="chip">${esc(x.category)}</span>`);
    if (x.type) chips.push(`<span class="chip">${esc(x.type)}</span>`);
  }
  const sub = kind === "job" && x.region ? ` · ${esc(shortRegion(x.region))}` : "";
  return `<a class="item" href="#${kind}/${encodeURIComponent(x.id)}">
    <div class="org">${esc(x.org)}${sub}</div>
    <div class="ttl">${esc(x.title)}</div>
    <div class="chips">${chips.join("")}</div>
  </a>`;
}
const skeletons = (n = 4) => `<div class="list">${'<div class="skeleton"></div>'.repeat(n)}</div>`;

// ── 처음 화면 ──────────────────────────────────────────
const welcome = { step: 1, major: "", grade: "4학년", fields: [], regions: [], exp: { name: "", did: "", skills: "" }, note: "" };
function renderWelcome() {
  app.dataset.page = "";
  const w = welcome;
  const steps = `<div class="steps" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= w.step ? "on" : ""}"></i>`).join("")}</div>`;
  let body = "";
  if (w.step === 1) {
    body = `
      <div class="page-head"><h1>전공을 알려 주세요</h1><p>전공에 맞는 직무 분야의 채용·공모전을 모아 드려요.</p></div>
      <label>전공<input class="field" id="w-major" list="majors" placeholder="예) 간호학과" value="${esc(w.major)}" autocomplete="off"></label>
      <datalist id="majors">${MAJORS.map((m) => `<option value="${m}">`).join("")}</datalist>
      <label>지금 상태<select class="field" id="w-grade">${["1학년", "2학년", "3학년", "4학년", "졸업 예정", "졸업"].map((g) => `<option${g === w.grade ? " selected" : ""}>${g}</option>`).join("")}</select></label>
      <button class="btn block" id="w-next" type="button">다음</button>`;
  } else if (w.step === 2) {
    body = `
      <div class="page-head"><h1>이 분야의 공고를 볼게요</h1><p>${esc(w.major)} 기준으로 골랐어요. 눌러서 고칠 수 있어요. (최대 5개)</p></div>
      ${w.note ? `<p class="note">${esc(w.note)}</p>` : ""}
      <div class="chips" role="group" aria-label="관심 직무 분야">${NCS.map((f) => `<button type="button" class="pill" data-wfield="${f}" aria-pressed="${w.fields.includes(f)}">${f}</button>`).join("")}</div>
      <div class="btns"><button class="btn sub" id="w-back" type="button">이전</button><button class="btn" id="w-next" type="button" ${w.fields.length ? "" : "disabled"}>다음</button></div>`;
  } else {
    body = `
      <div class="page-head"><h1>거의 다 됐어요</h1><p>둘 다 건너뛰어도 돼요. 나중에 내 정보에서 고칠 수 있어요.</p></div>
      <div class="label">희망 근무 지역 <small>고르지 않으면 전국</small></div>
      <div class="chips" role="group" aria-label="희망 근무 지역">${REGIONS.map((r) => `<button type="button" class="pill" data-wregion="${r}" aria-pressed="${w.regions.includes(r)}">${r}</button>`).join("")}</div>
      <div class="exp">
        <div class="exp-head">경험 하나 <small class="muted">AI 추천·분석·자소서에 쓰여요</small></div>
        <input class="field" id="w-ename" placeholder="경험 이름 — 예) 성인간호학 실습" value="${esc(w.exp.name)}">
        <textarea class="field" id="w-edid" placeholder="직접 한 일">${esc(w.exp.did)}</textarea>
        <input class="field" id="w-eskills" placeholder="쓴 기술·역량 — 예) 활력징후 측정, 간호기록" value="${esc(w.exp.skills)}">
      </div>
      <div class="btns"><button class="btn sub" id="w-back" type="button">이전</button><button class="btn" id="w-done" type="button">시작하기</button></div>`;
  }
  app.innerHTML = `<div class="welcome page">
    <section class="hero"><div class="eyebrow">링크 · 기말 과제판</div><h1>흩어진 채용·공모전을<br>내 전공에 맞춰 한눈에</h1>
      <p>로그인 없이 써요. 적은 내용은 이 브라우저에만 저장돼요.</p></section>
    <section class="panel form">${steps}${body}
      <p class="hint">이름·연락처·학번은 적지 마세요.</p></section></div>`;

  const keep = () => {
    if ($("#w-major")) w.major = $("#w-major").value.trim();
    if ($("#w-grade")) w.grade = $("#w-grade").value;
    if ($("#w-ename")) Object.assign(w.exp, { name: $("#w-ename").value.trim(), did: $("#w-edid").value.trim(), skills: $("#w-eskills").value.trim() });
  };
  $("#w-back")?.addEventListener("click", () => { keep(); w.step--; renderWelcome(); });
  $("#w-major")?.addEventListener("keydown", (e) => e.key === "Enter" && $("#w-next").click());
  $("#w-next")?.addEventListener("click", async (e) => {
    keep();
    if (w.step === 1) {
      if (w.major.length < 2) return $("#w-major").focus();
      const found = fieldsFor(w.major);
      w.note = "";
      if (found.length) w.fields = found;
      else {
        e.target.disabled = true;
        e.target.innerHTML = thinking("AI 가 전공에 맞는 분야를 고르고 있어요");
        const r = await ask({ 기능: "분야", 전공: w.major });
        const picked = r.상태 === "답" ? r.내용.split(/[,\n]/).map((s) => s.trim()).filter((s) => NCS.includes(s)).slice(0, 3) : [];
        w.fields = picked;
        w.note = picked.length ? "AI 가 고른 분야예요. 맞지 않으면 눌러서 고쳐 주세요." : r.상태 === "물음" ? r.내용 : "분야를 직접 골라 주세요.";
      }
    }
    w.step++;
    renderWelcome();
  });
  for (const b of $$("[data-wfield]")) b.addEventListener("click", () => {
    const f = b.dataset.wfield;
    w.fields = w.fields.includes(f) ? w.fields.filter((x) => x !== f) : w.fields.length < 5 ? [...w.fields, f] : w.fields;
    renderWelcome();
  });
  for (const b of $$("[data-wregion]")) b.addEventListener("click", () => {
    keep();
    const r = b.dataset.wregion;
    w.regions = w.regions.includes(r) ? w.regions.filter((x) => x !== r) : [...w.regions, r];
    renderWelcome();
  });
  $("#w-done")?.addEventListener("click", () => {
    keep();
    profile = {
      major: w.major, grade: w.grade, fields: w.fields, regions: w.regions, intro: "", certs: "",
      experiences: w.exp.name || w.exp.did || w.exp.skills ? [w.exp] : [],
    };
    saveProfile();
    location.hash = "#home";
    route();
  });
  setTimeout(() => $("#w-major")?.focus(), 0);
}

// ── 홈 ─────────────────────────────────────────────────
async function renderHome() {
  app.innerHTML = `<div class="page">${skeletons(3)}</div>`;
  const [jobs, contests, support] = await Promise.all([data("jobs"), data("contests"), data("support")]);
  if (state.page !== "home") return;
  const myJobs = jobs.items.filter((x) => isOpen(x) && mine(x) && inRegion(x.region));
  const myContests = contests.items.filter((x) => isOpen(x) && mine(x));
  const scholar = support.items.filter((x) => isOpen(x) && x.kind === "장학금" && inRegion(x.region));
  const youth = support.items.filter((x) => isOpen(x) && x.kind !== "장학금" && inRegion(x.region));
  // 마감 임박도 내 전공·경험 낱말이 많이 나오는 공고부터 (같은 분야 안의 다른 직무가 앞에 오지 않도록)
  const toks0 = tokens();
  const soon = myJobs.filter((x) => x.end && dday(x.end) <= 7)
    .map((x) => [x, score(x, toks0)]).sort((a, b) => b[1] - a[1] || a[0].end.localeCompare(b[0].end)).slice(0, 5).map(([x]) => x);
  const contestShow = (myContests.length ? myContests : contests.items.filter(isOpen)).slice(0, 3);

  app.innerHTML = `<div class="page">
    <section class="hero">
      <div class="eyebrow">${esc(profile.major)} · ${esc(profile.grade || "")}</div>
      <h1>내 분야 채용 공고 ${myJobs.length.toLocaleString()}건</h1>
      <p>${esc(profile.fields.join(" · "))}${profile.regions?.length ? ` · ${esc(profile.regions.join(", "))}` : " · 전국"}</p>
      <div class="stats">
        <a href="#jobs"><b>${myJobs.length.toLocaleString()}</b><span>채용</span></a>
        <a href="#contests"><b>${myContests.length.toLocaleString()}</b><span>공모전</span></a>
        <a href="#support"><b>${(scholar.length + youth.length).toLocaleString()}</b><span>장학·지원</span></a>
      </div>
    </section>
    <div class="cols"><div>
      <section class="panel ai" id="rec">
        <h2><span class="ai-tag">${icon("spark")}AI</span>내 경험으로 공고 추천</h2>
        <p class="muted small" style="margin:0 0 12px">내 분야 공고 가운데 내 경험·자격과 겹치는 말이 있는 공고를 AI 가 골라요. 겹치는 말이 양쪽 글에 실제로 있는 것만 세 개까지 보여 드려요.</p>
        <div id="rec-out"></div>
        <button class="btn block" id="rec-btn" type="button">${icon("spark")}추천 받기</button>
      </section>
      <section class="panel"><h2>마감 임박 <span class="muted small">7일 안</span><a class="more" href="#jobs">전체 보기</a></h2>
        <div class="list">${soon.map((x) => card(x, "job")).join("") || '<p class="muted small">일주일 안에 마감하는 내 분야 공고가 없어요.</p>'}</div></section>
    </div><aside>
      <section class="panel"><h2>공모전${myContests.length ? "" : ' <span class="muted small">전체</span>'}<a class="more" href="#contests">더 보기</a></h2>
        <div class="list">${contestShow.map((x) => card(x, "contest")).join("") || '<p class="muted small">접수 중인 공모전이 없어요.</p>'}</div></section>
      <section class="panel"><h2>장학금<a class="more" href="#support">더 보기</a></h2>
        <div class="list">${scholar.slice(0, 3).map((x) => card(x, "program")).join("") || '<p class="muted small">접수 중인 장학금이 없어요.</p>'}</div></section>
    </aside></div></div>`;

  const out = $("#rec-out");
  if (state.rec) out.innerHTML = state.rec;
  $("#rec-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    out.innerHTML = thinking("내 분야 공고를 읽고 있어요");
    const toks = tokens();
    const cands = myJobs.map((x) => [x, score(x, toks)]).sort((a, b) => b[1] - a[1] || (a[0].end || "9").localeCompare(b[0].end || "9")).slice(0, 40).map(([x]) => x);
    const r = await ask({ 기능: "추천", 프로필: payload(), 후보: cands.map((x) => x.id) });
    btn.disabled = false;
    btn.innerHTML = `${icon("spark")}다시 추천 받기`;
    if (r.상태 === "물음") return (out.innerHTML = askBox(r.내용));
    if (r.상태 !== "답") return (out.innerHTML = errBox(r.내용));
    // 화면이 확인: 겹치는 말이 프로필 글과 공고 글 양쪽에 실제로 있는 것만, 세 개까지
    const me = profileText();
    const picks = [];
    let dropped = 0;
    for (const line of r.내용.split("\n")) {
      const m = line.match(/^\s*(\d+)\s*\|\s*(.+)$/);
      const x = m && cands[Number(m[1]) - 1];
      if (!x) continue;
      const stem = (w) => (/^[가-힣]{3,}$/.test(w) && !(norm(me).includes(w) && norm(postingText(x)).includes(w)) ? w.slice(0, -1) : w);
      const words = [...new Set(m[2].split(/[,，、]/).map((w) => w.trim()).filter((w) => has(w, me) && has(w, postingText(x))).map(stem))];
      if (!words.length) { dropped++; continue; }
      if (!picks.some((p) => p.x === x)) picks.push({ x, words });
      if (picks.length === 3) break;
    }
    const basis = (w) => {
      const e = (profile.experiences || []).find((e) => has(w, [e.name, e.did, e.skills].join(" ")));
      return e ? e.name || "내 경험" : has(w, profile.certs) ? "자격·어학" : has(w, profile.intro) ? "한 줄 소개" : "전공";
    };
    out.innerHTML = picks.length
      ? `<div class="list" style="margin-bottom:12px">${picks.map(({ x, words }) => `<div class="pick">${card(x, "job")}
          <div class="why">겹치는 말 ${words.map((w) => `<mark>${esc(w)}</mark>`).join(" ")} · 근거: ${esc([...new Set(words.map(basis))].join(", "))}</div></div>`).join("")}</div>
         ${dropped ? `<p class="hint">겹치는 말이 원문에서 확인되지 않은 ${dropped}건은 뺐어요.</p>` : ""}`
      : `<p class="muted small">내 경험과 겹치는 공고를 찾지 못했어요. 내 정보에서 경험의 '한 일'과 '쓴 기술'을 더 자세히 적어 보세요.</p>`;
    state.rec = out.innerHTML;
  });
}

// ── 목록 화면 공통 ─────────────────────────────────────
function listPage({ key, title, sub, items, kind, filters, match, note }) {
  const st = (state.list[key] ??= { q: "", scope: "mine", opt: "", shown: 30 });
  const draw = () => {
    const q = norm(st.q).trim();
    let rows = items.filter((x) => match(x, st) && (!q || norm(`${x.title} ${x.org} ${x.role || ""} ${x.category || ""}`).includes(q)));
    const fit = st.scope === "mine" && kind !== "program";
    if (fit) { const toks = tokens(); rows = rows.map((x) => [x, score(x, toks)]).sort((a, b) => b[1] - a[1]).map(([x]) => x); }
    $("#rows").innerHTML = rows.length
      ? rows.slice(0, st.shown).map((x) => card(x, kind)).join("") +
        (rows.length > st.shown ? `<button class="btn line block" id="more" type="button">더 보기 (${(rows.length - st.shown).toLocaleString()}건 남음)</button>` : "")
      : `<div class="empty">조건에 맞는 공고가 없어요.<br>${st.scope === "mine" ? "‘전체’를 눌러 다른 분야도 볼 수 있어요." : "검색어를 바꿔 보세요."}</div>`;
    $("#count").textContent = `${rows.length.toLocaleString()}건 · ${fit ? "내 전공·경험 낱말이 많이 나오는 순" : "마감 빠른 순"}`;
    $("#more")?.addEventListener("click", () => { st.shown += 30; draw(); });
  };
  app.innerHTML = `<div class="page">
    <div class="page-head"><h1>${title}</h1><p>${sub}</p></div>
    <div class="filters">
      <div class="search">${icon("search")}<input class="field" id="q" type="search" placeholder="제목·기관 검색" value="${esc(st.q)}" aria-label="검색"></div>
      ${filters(st)}
    </div>
    <div class="count" id="count"></div>
    <div class="list" id="rows"></div>
    ${note ? `<p class="hint">${note}</p>` : ""}
  </div>`;
  $("#q").addEventListener("input", (e) => { st.q = e.target.value; st.shown = 30; draw(); });
  for (const b of $$("[data-set]")) b.addEventListener("click", () => {
    const [k, v] = b.dataset.set.split("=");
    st[k] = v; st.shown = 30;
    if (k === "scope") st.opt = "";
    listPage({ key, title, sub, items, kind, filters, match, note });
  });
  $("#opt")?.addEventListener("change", (e) => { st.opt = e.target.value; st.shown = 30; draw(); });
  draw();
}
const pills = (k, opts, cur) =>
  `<div class="seg" role="group">${opts.map(([v, l, n]) => `<button type="button" class="pill" data-set="${k}=${v}" aria-pressed="${cur === v}">${esc(l)}${n !== undefined ? `<span class="n">${n.toLocaleString()}</span>` : ""}</button>`).join("")}</div>`;
const countBy = (items, f) => items.reduce((m, x) => { for (const k of f(x)) m[k] = (m[k] || 0) + 1; return m; }, {});
function fieldSelect(items, st, label) {
  const c = countBy(items, (x) => x.fields || []);
  const opts = NCS.filter((f) => c[f]);
  return `<select class="field" id="opt" aria-label="${label}"><option value="">모든 분야</option>${opts.map((f) => `<option value="${f}"${st.opt === f ? " selected" : ""}>${f} (${c[f]})</option>`).join("")}</select>`;
}

// ── 채용 ───────────────────────────────────────────────
const jobType = (x) => (/인턴/.test(x.type) ? "intern" : /정규|무기/.test(x.type) ? "full" : "etc");
async function renderJobs() {
  app.innerHTML = `<div class="page">${skeletons()}</div>`;
  const all = (await data("jobs")).items.filter(isOpen);
  if (state.page !== "jobs") return;
  const regional = all.filter((x) => inRegion(x.region));
  listPage({
    key: "jobs", kind: "job", items: regional,
    title: "채용",
    sub: `신입이 지원할 수 있는 공고 · ${profile.regions?.length ? esc(profile.regions.join(", ")) : "전국"}`,
    filters: (st) => {
      const base = regional.filter((x) => st.scope !== "mine" || mine(x));
      const t = countBy(base, (x) => [jobType(x)]);
      return `${pills("scope", [["mine", "내 분야", regional.filter(mine).length], ["all", "전체", regional.length]], st.scope)}
        ${st.scope === "all" ? fieldSelect(regional, st, "직무 분야") : ""}
        ${pills("type", [["", "모든 형태"], ["full", "정규·무기계약", t.full || 0], ["intern", "인턴", t.intern || 0], ["etc", "계약·기타", t.etc || 0]], st.type || "")}`;
    },
    match: (x, st) => (st.scope === "mine" ? mine(x) : !st.opt || x.fields?.includes(st.opt)) && (!st.type || jobType(x) === st.type),
    note: "공공기관 공고는 잡알리오(기획재정부 공공기관 채용정보), IT 공고는 회사 채용 페이지에서 모았어요. 지원 전에 원문을 꼭 확인하세요.",
  });
}

// ── 공모전 ─────────────────────────────────────────────
async function renderContests() {
  app.innerHTML = `<div class="page">${skeletons()}</div>`;
  const all = (await data("contests")).items.filter(isOpen);
  if (state.page !== "contests") return;
  // 내 분야 공모전이 하나도 없으면 처음엔 전체를 보여 준다
  state.list.contests ??= { q: "", scope: all.some(mine) ? "mine" : "all", opt: "", shown: 30 };
  listPage({
    key: "contests", kind: "contest", items: all,
    title: "공모전", sub: "접수 중인 공모전·대회",
    filters: (st) => `${pills("scope", [["mine", "내 분야", all.filter(mine).length], ["all", "전체", all.length]], st.scope)}${st.scope === "all" ? fieldSelect(all, st, "분야") : ""}`,
    match: (x, st) => (st.scope === "mine" ? mine(x) : !st.opt || x.fields?.includes(st.opt)),
    note: "공모전은 주최 쪽 페이지와 주최자가 직접 접수받는 곳(이벤터스)에서만 모아요. 모으는 쪽 사이트는 쓰지 않아서 아직 수가 적어요.",
  });
}

// ── 지원 ───────────────────────────────────────────────
async function renderSupport() {
  app.innerHTML = `<div class="page">${skeletons()}</div>`;
  const all = (await data("support")).items.filter((x) => isOpen(x) && inRegion(x.region));
  if (state.page !== "support") return;
  const st0 = (state.list.support ??= { q: "", scope: "장학금", opt: "", shown: 30 });
  if (st0.scope === "mine") st0.scope = "장학금";
  listPage({
    key: "support", kind: "program", items: all,
    title: "장학금·청년 정책", sub: `접수 중이거나 상시 접수 · ${profile.regions?.length ? esc(profile.regions.join(", ")) : "전국"}`,
    filters: (st) => {
      const c = countBy(all, (x) => [x.kind]);
      const cat = countBy(all.filter((x) => x.kind === "청년 정책"), (x) => [x.category]);
      return `${pills("scope", [["장학금", "장학금", c["장학금"] || 0], ["청년 정책", "청년 정책", c["청년 정책"] || 0]], st.scope)}
        ${st.scope === "청년 정책" ? `<select class="field" id="opt" aria-label="분야"><option value="">모든 분야</option>${Object.keys(cat).map((k) => `<option${st.opt === k ? " selected" : ""}>${esc(k)}</option>`).join("")}</select>` : ""}`;
    },
    match: (x, st) => x.kind === st.scope && (!st.opt || x.category === st.opt),
    note: "청년 정책은 온통청년(한국고용정보원), 장학금은 장학재단 공지에서 모았어요. 신청 자격은 원문에서 꼭 확인하세요.",
  });
}

// ── 상세 시트 ──────────────────────────────────────────
const KIND_NAME = { job: "채용 공고", contest: "공모전", program: "장학금·지원" };
async function openSheet(kind, id) {
  const root = $("#sheet-root");
  const d = await data(DETAIL[kind]);
  const x = d.items.find((i) => i.id === id);
  document.body.style.overflow = "hidden";
  const facts = (rows) => `<dl class="facts">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
  let main = "";
  if (!x) {
    main = `<section class="panel"><p>공고를 찾지 못했어요. 마감돼서 내려갔을 수 있어요.</p></section>`;
  } else if (kind === "program") {
    main = `<section class="panel"><div class="org muted small">${esc(x.org)}</div><h1>${esc(x.title)}</h1>
        <div class="chips" style="margin-bottom:14px">${ddayChip(x)}<span class="chip ${x.kind === "장학금" ? "dark" : "good"}">${esc(x.kind)}</span>${x.category ? `<span class="chip">${esc(x.category)}</span>` : ""}</div>
        ${facts([["운영 기관", x.org], ["대상 지역", x.region], ["나이", x.age], ["신청 기간", x.always ? "상시" : [fmtDate(x.start), fmtDate(x.end)].filter(Boolean).join(" ~ ")]])}</section>
      ${x.summary ? `<section class="panel"><h2>한눈에</h2><p style="margin:0">${esc(x.summary)}</p></section>` : ""}
      ${x.support ? `<section class="panel"><h2>지원 내용</h2><div class="body-text open">${esc(x.support)}</div></section>` : ""}
      ${x.who ? `<section class="panel"><h2>신청 자격</h2><div class="body-text open">${esc(x.who)}</div></section>` : ""}
      <div class="btns">${x.applyUrl ? `<a class="btn" href="${esc(x.applyUrl)}" target="_blank" rel="noopener">${icon("ext")}신청 페이지</a>` : ""}<a class="btn ${x.applyUrl ? "line" : ""}" href="${esc(x.url)}" target="_blank" rel="noopener">${icon("ext")}원문 보기</a></div>
      <p class="src">출처: ${x.kind === "장학금" ? "장학재단 공지" : "온통청년(한국고용정보원)"} · ${esc(d.updated)} 기준</p>`;
  } else {
    const isJob = kind === "job";
    main = `<section class="panel"><div class="org muted small">${esc(x.org)}</div><h1>${esc(x.title)}</h1>
        <div class="chips" style="margin-bottom:14px">${ddayChip(x)}${(x.fields || []).map((f) => `<span class="chip${profile.fields.includes(f) ? " good" : ""}">${esc(f)}</span>`).join("")}</div>
        ${facts(isJob
          ? [["근무 분야", x.role], ["고용 형태", x.type], ["채용 구분", x.career], ["학력", x.edu], ["근무지", x.region], ["채용 인원", x.people], ["급여", x.pay], ["마감", x.end ? `${fmtDate(x.end)}까지` : "공고에서 확인"]]
          : [["주최", x.org], ["분야", x.category], ["참가 자격", x.who], ["상금", x.prize], ["접수 마감", x.end ? `${fmtDate(x.end)}까지` : "공고에서 확인"]])}
        <div class="btns" style="margin-top:16px"><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">${icon("ext")}원문 공고</a>${x.srcUrl ? `<a class="btn line" href="${esc(x.srcUrl)}" target="_blank" rel="noopener">${icon("ext")}잡알리오</a>` : `<button class="btn line" type="button" data-coach>${icon("chat")}코치에게 묻기</button>`}</div>
      </section>
      <section class="panel ai" id="an"><h2><span class="ai-tag">${icon("spark")}AI</span>내 기준 맞춤 분석</h2>
        <p class="muted small" style="margin:0 0 12px">맞는 점·부족한 점마다 공고 글과 내 프로필의 구절을 근거로 달아요. 원문에 없는 근거를 단 항목은 화면에서 뺍니다.</p>
        <div id="an-out"></div><button class="btn block" id="an-btn" type="button">${icon("spark")}분석하기</button></section>
      ${isJob ? `<section class="panel ai" id="es"><h2><span class="ai-tag">${icon("spark")}AI</span>자기소개서 초안</h2>
        <div class="form" style="gap:12px">
          ${x.essay?.length ? `<div class="chips">${x.essay.map((q, i) => `<button type="button" class="pill" data-q="${i}">문항 ${i + 1}</button>`).join("")}</div>` : ""}
          <label>문항<textarea class="field" id="es-q" rows="2" placeholder="예) 우리 기관에 지원한 동기와 입사 후 하고 싶은 일을 적어 주세요.">${esc(x.essay?.[0] || "")}</textarea></label>
          <div class="row"><span class="small muted">글자 수</span>${[500, 700, 1000].map((n) => `<button type="button" class="pill" data-len="${n}" aria-pressed="${n === 700}">${n}자</button>`).join("")}</div>
          <div id="es-out"></div><button class="btn block" id="es-btn" type="button">${icon("spark")}초안 쓰기</button>
        </div></section>` : ""}
      ${x.text ? `<section class="panel"><h2>공고 내용</h2><div class="body-text" id="bt">${esc(x.text)}</div>
        <button class="btn ghost" id="bt-more" type="button">펼치기</button></section>` : ""}
      ${isJob ? `<button class="btn line block" type="button" data-coach>${icon("chat")}AI 코치에게 이 공고 물어보기</button>` : ""}
      <p class="src">출처: ${esc(x.src || (x.id.startsWith("eventus") ? "이벤터스(주최자 직접 접수)" : "주최 쪽 페이지"))} · ${esc(d.updated)} 기준. 마감·자격은 원문이 우선이에요.</p>`;
  }
  root.innerHTML = `<div class="sheet-bg" data-close></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${KIND_NAME[kind]}">
      <div class="sheet-head"><b>${KIND_NAME[kind]}</b><button class="icon-btn" type="button" data-close aria-label="닫기">${icon("x")}</button></div>
      <div class="sheet-body">${main}</div></div>`;
  for (const b of $$("[data-close]", root)) b.addEventListener("click", () => leaveSheet());
  $(".icon-btn", root).focus();
  if (!x) return;

  $("#bt-more")?.addEventListener("click", (e) => { $("#bt").classList.toggle("open"); e.target.textContent = $("#bt").classList.contains("open") ? "접기" : "펼치기"; });
  for (const b of $$("[data-coach]", root)) b.addEventListener("click", () => {
    store(KEY.ref, { 종류: kind, id: x.id, title: x.title, org: x.org });
    location.hash = "#coach";
  });
  $("#an-btn")?.addEventListener("click", (e) => analyze(e.currentTarget, kind, x));
  let len = 700;
  for (const b of $$("[data-len]", root)) b.addEventListener("click", () => {
    len = Number(b.dataset.len);
    for (const o of $$("[data-len]", root)) o.setAttribute("aria-pressed", o === b);
  });
  for (const b of $$("[data-q]", root)) b.addEventListener("click", () => { $("#es-q").value = x.essay[Number(b.dataset.q)]; });
  $("#es-btn")?.addEventListener("click", (e) => essay(e.currentTarget, x, $("#es-q").value.trim(), len));
}
function leaveSheet() {
  if (state.sheetFromApp) history.back();
  else location.hash = `#${state.page}`;
}
function closeSheet(silent) {
  const root = $("#sheet-root");
  if (!root.innerHTML) return;
  root.innerHTML = "";
  document.body.style.overflow = "";
  if (!silent) leaveSheet();
}
addEventListener("keydown", (e) => e.key === "Escape" && $("#sheet-root").innerHTML && leaveSheet());

async function analyze(btn, kind, x) {
  const out = $("#an-out");
  btn.disabled = true;
  out.innerHTML = thinking("공고와 내 프로필을 견주고 있어요");
  const r = await ask({ 기능: "분석", 프로필: payload(), 종류: kind, id: x.id });
  btn.disabled = false;
  btn.innerHTML = `${icon("spark")}다시 분석하기`;
  if (r.상태 === "물음") return (out.innerHTML = askBox(r.내용));
  if (r.상태 !== "답") return (out.innerHTML = errBox(r.내용));
  // 화면이 확인: 근거 구절이 원문에 실제로 있는 항목만 보여 준다
  const post = postingText(x), me = profileCheckText();
  let dropped = 0;
  // 전공·학년만 근거로 단 맞는 점은 누구에게나 맞는 말이라 뺀다 (_config.js 분석 규칙 1)
  const trivial = (q) => squash(`전공: ${profile.major} (${profile.grade || ""})`).includes(squash(q));
  const good = (r.맞는점 || []).filter((i) => (quoteIn(i.공고근거, post) && quoteIn(i.내근거, me) && !trivial(i.내근거)) || (dropped++, false));
  const gap = (r.부족한점 || []).filter((i) => quoteIn(i.공고근거, post) || (dropped++, false));
  const list = (title, arr, f) => (arr.length ? `<h3>${title}</h3><ul>${arr.map(f).join("")}</ul>` : "");
  out.innerHTML = `${r.내용 ? `<p style="margin:0 0 4px">${esc(r.내용)}</p>` : ""}
    ${list("맞는 점", good, (i) => `<li>${esc(i.설명)}<span class="why">공고 <mark>${esc(i.공고근거)}</mark> ↔ 내 프로필 <mark>${esc(i.내근거)}</mark></span></li>`)}
    ${list("부족한 점", gap, (i) => `<li>${esc(i.설명)}<span class="why">공고 <mark>${esc(i.공고근거)}</mark></span></li>`)}
    ${list("지원 전에 할 일", (r.할일 || []).filter((s) => typeof s === "string"), (s) => `<li>${esc(s)}</li>`)}
    ${list("확인 필요", (r.확인필요 || []).filter((s) => typeof s === "string"), (s) => `<li>${esc(s)}</li>`)}
    ${!good.length && !gap.length ? '<p class="muted small">근거가 확인된 맞는 점·부족한 점이 없어요. 경험을 더 자세히 적으면 나아져요.</p>' : ""}
    ${dropped ? `<p class="hint">원문에서 근거 구절을 찾지 못한 ${dropped}개는 뺐어요.</p>` : ""}
    <p class="hint">AI 분석이에요. 마감·자격은 원문 공고가 우선이에요.</p>`;
}

async function essay(btn, x, 문항, 글자수) {
  const out = $("#es-out");
  btn.disabled = true;
  out.innerHTML = thinking("내 경험으로 초안을 쓰고 있어요");
  const r = await ask({ 기능: "자소서", 프로필: payload(), 종류: "job", id: x.id, 문항, 글자수 });
  btn.disabled = false;
  btn.innerHTML = `${icon("spark")}다시 쓰기`;
  if (r.상태 === "물음") return (out.innerHTML = askBox(r.내용));
  if (r.상태 !== "답") return (out.innerHTML = errBox(r.내용));
  // 화면이 확인: 프로필에 없는 숫자와 [확인 필요] 자리를 표시하고, 글자 수를 센다
  const me = profileText().replace(/,/g, "");
  let unknown = 0;
  const html = r.내용.split(/(\[확인 필요[^\]]*\])/).map((part, i) => {
    if (i % 2) return `<mark>${esc(part)}</mark>`;
    return esc(part).replace(/\d[\d,.]*/g, (n) => (me.includes(n.replace(/,/g, "").replace(/\.$/, "")) ? n : (unknown++, `<mark title="프로필에 없는 숫자">${n}</mark>`)));
  }).join("");
  const n = r.내용.length;
  out.innerHTML = `<div class="draft">${html}</div>
    <div class="row" style="margin-top:8px;justify-content:space-between">
      <span class="small ${n > 글자수 ? "" : "muted"}" style="${n > 글자수 ? "color:var(--warn);font-weight:700" : ""}">${n.toLocaleString()}자 / ${글자수}자${n > 글자수 ? " · 넘었어요" : ""}</span>
      <button class="btn ghost" type="button" id="es-copy">복사</button></div>
    ${unknown ? `<p class="hint">노란 숫자 ${unknown}개는 내 프로필에 없는 숫자예요. 사실이 아니면 고치거나 지워 주세요.</p>` : ""}
    <p class="hint">초안이에요. 내 말로 다듬어서 쓰세요.</p>`;
  $("#es-copy").addEventListener("click", async (e) => { await navigator.clipboard?.writeText(r.내용); e.target.textContent = "복사했어요"; });
}

// ── AI 코치 ────────────────────────────────────────────
const SUGGEST = ["내 전공으로 갈 수 있는 직무를 알려 줘", "지금부터 졸업 전까지 뭘 준비하면 좋을까?", "자기소개서 첫 문장은 어떻게 시작해?", "면접에서 내 경험을 어떻게 말하면 좋을까?"];
function renderCoach() {
  const msgs = load(KEY.chat, []);
  const ref = load(KEY.ref, null);
  app.innerHTML = `<div class="page">
    <div class="page-head row" style="justify-content:space-between"><div><h1>AI 코치</h1><p>${esc(profile.major)} 기준으로 답해요. 대화는 이 브라우저에만 남아요.</p></div>
      ${msgs.length ? '<button class="btn ghost" id="clear" type="button">대화 지우기</button>' : ""}</div>
    <div class="chat" id="chat">${msgs.length ? msgs.map(bubble).join("") : `<section class="panel"><h2><span class="ai-tag">${icon("spark")}AI</span>무엇이든 물어보세요</h2>
      <p class="muted small" style="margin:0 0 12px">채용 공고 화면에서 ‘코치에게 묻기’를 누르면 그 공고를 붙여서 물어볼 수 있어요.</p>
      <div class="chips">${SUGGEST.map((s) => `<button class="pill" type="button" data-say="${esc(s)}">${esc(s)}</button>`).join("")}</div></section>`}</div>
    <form class="composer" id="composer">
      <div>
        ${ref ? `<div class="attached"><span>공고</span><b>${esc(ref.org)} · ${esc(ref.title)}</b><button type="button" id="unref" aria-label="붙인 공고 빼기">${icon("x")}</button></div>` : ""}
        <textarea id="say" rows="1" placeholder="궁금한 것을 적어 주세요" aria-label="코치에게 보낼 말"></textarea>
      </div>
      <button class="btn" type="submit" aria-label="보내기">${icon("send")}</button>
    </form></div>`;
  const chat = $("#chat");
  scrollTo(0, document.body.scrollHeight);
  $("#clear")?.addEventListener("click", () => { store(KEY.chat, []); renderCoach(); });
  $("#unref")?.addEventListener("click", () => { localStorage.removeItem(KEY.ref); renderCoach(); });
  const say = $("#say");
  say.addEventListener("input", () => { say.style.height = "auto"; say.style.height = `${say.scrollHeight}px`; });
  say.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("#composer").requestSubmit(); } });
  for (const b of $$("[data-say]")) b.addEventListener("click", () => { say.value = b.dataset.say; $("#composer").requestSubmit(); });
  $("#composer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = say.value.trim();
    if (!text) return;
    const list = load(KEY.chat, []);
    list.push({ role: "user", content: text });
    store(KEY.chat, list);
    if (!chat.querySelector(".msg")) chat.innerHTML = "";
    chat.insertAdjacentHTML("beforeend", bubble({ role: "user", content: text }) + `<div class="msg ai-msg" id="wait">${thinking("생각하고 있어요")}</div>`);
    say.value = ""; say.style.height = "auto";
    scrollTo(0, document.body.scrollHeight);
    const r = await ask({
      기능: "코치", 프로필: payload(), 종류: ref?.종류, id: ref?.id,
      대화: list.filter((m) => m.role === "user" || m.role === "assistant").map(({ role, content }) => ({ role, content })),
    });
    const m = r.상태 === "답" || r.상태 === "물음" ? { role: "assistant", content: r.내용, ask: r.상태 === "물음" } : { role: "error", content: r.내용 };
    list.push(m);
    store(KEY.chat, list.slice(-40));
    $("#wait")?.remove();
    chat.insertAdjacentHTML("beforeend", bubble(m));
    if (!$("#clear")) $(".page-head").insertAdjacentHTML("beforeend", '<button class="btn ghost" id="clear" type="button">대화 지우기</button>'), $("#clear").addEventListener("click", () => { store(KEY.chat, []); renderCoach(); });
    scrollTo(0, document.body.scrollHeight);
  });
}
function bubble(m) {
  if (m.role === "user") return `<div class="msg me">${esc(m.content)}</div>`;
  if (m.role === "error") return `<div class="msg ai-msg err">${esc(m.content)}</div>`;
  return `<div class="msg ai-msg${m.ask ? " ask-msg" : ""}"><span class="who">${m.ask ? "되묻는 중" : "AI 코치"}</span>${esc(m.content)}</div>`;
}

// ── 내 정보 ────────────────────────────────────────────
function renderMe() {
  const p = profile;
  p.experiences ??= [];
  const exp = (e, i) => `<div class="exp" data-i="${i}">
      <div class="exp-head">경험 ${i + 1}<button class="btn ghost" type="button" data-del="${i}">빼기</button></div>
      <input class="field" data-k="name" placeholder="경험 이름 — 예) 성인간호학 실습, 마케팅 동아리, 졸업 프로젝트" value="${esc(e.name)}" aria-label="경험 ${i + 1} 이름">
      <textarea class="field" data-k="did" placeholder="${esc("직접 한 일 — " + "예) 중환자실 환자의 활력징후를 측정하고 간호기록을 작성했다.")}" aria-label="경험 ${i + 1} 한 일">${esc(e.did)}</textarea>
      <input class="field" data-k="skills" placeholder="쓴 기술·역량 — 예) 활력징후 측정, 엑셀, 파이썬" value="${esc(e.skills)}" aria-label="경험 ${i + 1} 기술·역량">
    </div>`;
  app.innerHTML = `<div class="page"><div class="cols"><div>
    <div class="page-head"><h1>내 정보</h1><p>적는 대로 이 브라우저에 저장돼요. <span class="saved" id="saved" hidden>저장했어요</span></p></div>
    <section class="panel form">
      <div class="note">이름·연락처·학번은 적지 마세요. 이 정보는 서버에 저장되지 않고, AI 기능을 쓸 때만 그 순간 AI 에 보내요.</div>
      <label>전공<input class="field" id="m-major" list="majors2" value="${esc(p.major)}" autocomplete="off"></label>
      <datalist id="majors2">${MAJORS.map((m) => `<option value="${m}">`).join("")}</datalist>
      <label>지금 상태<select class="field" id="m-grade">${["1학년", "2학년", "3학년", "4학년", "졸업 예정", "졸업"].map((g) => `<option${g === p.grade ? " selected" : ""}>${g}</option>`).join("")}</select></label>
      <div class="label">관심 직무 분야 <small>최대 5개 · 이 분야의 공고를 ‘내 분야’로 보여 드려요</small></div>
      <div class="chips" role="group" aria-label="관심 직무 분야">${NCS.map((f) => `<button type="button" class="pill" data-field="${f}" aria-pressed="${p.fields.includes(f)}">${f}</button>`).join("")}</div>
      <button class="btn ghost" id="refield" type="button" style="justify-self:start">전공으로 다시 고르기</button>
      <div class="label">희망 근무 지역 <small>고르지 않으면 전국</small></div>
      <div class="chips" role="group" aria-label="희망 근무 지역">${REGIONS.map((r) => `<button type="button" class="pill" data-region="${r}" aria-pressed="${(p.regions || []).includes(r)}">${r}</button>`).join("")}</div>
    </section>
    <section class="panel form">
      <h2 style="margin:0">경험 <small class="muted small">AI 추천·분석·자소서가 이 글만 근거로 써요</small></h2>
      <div id="exps" style="display:grid;gap:12px">${p.experiences.map(exp).join("")}</div>
      <button class="btn sub" id="add" type="button" ${p.experiences.length >= 8 ? "disabled" : ""}>${icon("plus")}경험 더하기</button>
      <label>한 줄 소개<input class="field" id="m-intro" value="${esc(p.intro)}" placeholder="예) 환자 곁에서 꼼꼼하게 기록하는 간호사가 되고 싶어요"></label>
      <label>자격·어학<input class="field" id="m-certs" value="${esc(p.certs)}" placeholder="예) 간호사 면허(취득 예정), BLS, 토익 850"></label>
    </section>
  </div><aside>
    <section class="panel"><h2>이렇게 쓰여요</h2><p class="small muted" style="margin:0">전공 → 관심 분야로 공고를 고르고(코드), 경험 글 → AI 추천·분석·자소서·코치에 근거로 들어가요. AI 가 적은 근거는 화면이 이 글과 공고 원문에서 다시 찾아 확인해요.</p></section>
    <section class="panel"><h2>처음부터 다시</h2><p class="small muted" style="margin:0 0 12px">이 브라우저에 저장된 프로필과 코치 대화를 모두 지워요.</p>
      <button class="btn line block" id="reset" type="button">모두 지우기</button></section>
  </aside></div></div>`;

  let t;
  const saved = () => { saveProfile(); state.rec = null; const s = $("#saved"); s.hidden = false; clearTimeout(t); t = setTimeout(() => (s.hidden = true), 1200); };
  $("#m-major").addEventListener("change", (e) => { p.major = e.target.value.trim() || p.major; saved(); });
  $("#m-grade").addEventListener("change", (e) => { p.grade = e.target.value; saved(); });
  $("#m-intro").addEventListener("input", (e) => { p.intro = e.target.value; saved(); });
  $("#m-certs").addEventListener("input", (e) => { p.certs = e.target.value; saved(); });
  for (const b of $$("[data-field]")) b.addEventListener("click", () => {
    const f = b.dataset.field;
    if (p.fields.includes(f)) { if (p.fields.length > 1) p.fields = p.fields.filter((x) => x !== f); }
    else if (p.fields.length < 5) p.fields = [...p.fields, f];
    saved(); renderMe();
  });
  for (const b of $$("[data-region]")) b.addEventListener("click", () => {
    const r = b.dataset.region;
    p.regions = (p.regions || []).includes(r) ? p.regions.filter((x) => x !== r) : [...(p.regions || []), r];
    saved(); renderMe();
  });
  $("#refield").addEventListener("click", async (e) => {
    let f = fieldsFor(p.major);
    if (!f.length) {
      e.target.innerHTML = thinking("AI 가 고르고 있어요");
      const r = await ask({ 기능: "분야", 전공: p.major });
      f = r.상태 === "답" ? r.내용.split(/[,\n]/).map((s) => s.trim()).filter((s) => NCS.includes(s)).slice(0, 3) : [];
    }
    if (f.length) { p.fields = f; saved(); }
    renderMe();
  });
  $("#exps").addEventListener("input", (e) => {
    const box = e.target.closest("[data-i]");
    if (!box || !e.target.dataset.k) return;
    p.experiences[Number(box.dataset.i)][e.target.dataset.k] = e.target.value;
    saved();
  });
  for (const b of $$("[data-del]")) b.addEventListener("click", () => { p.experiences.splice(Number(b.dataset.del), 1); saved(); renderMe(); });
  $("#add").addEventListener("click", () => { p.experiences.push({ name: "", did: "", skills: "" }); saved(); renderMe(); $$("#exps [data-k=name]").at(-1)?.focus(); });
  $("#reset").addEventListener("click", () => {
    if (!confirm("프로필과 코치 대화를 모두 지울까요?")) return;
    for (const k of Object.values(KEY)) localStorage.removeItem(k);
    profile = null; state.rec = null; Object.assign(welcome, { step: 1, major: "", fields: [], regions: [], exp: { name: "", did: "", skills: "" } });
    location.hash = "#home"; route();
  });
}

// ── 안내 ───────────────────────────────────────────────
async function renderAbout() {
  setNav("");
  app.innerHTML = `<div class="page">${skeletons(2)}</div>`;
  const [m, jobs, contests, support] = await Promise.all([getMeta(), data("jobs"), data("contests"), data("support")]);
  if (state.page !== "about" && profile?.major) return;
  const n = (arr, f) => arr.filter(f).length.toLocaleString();
  const 기능 = Object.values(m.기능 || {});
  app.innerHTML = `<div class="page"><div class="cols"><div>
    <section class="hero"><div class="eyebrow">기말 과제 · 남을 위한 AI 서비스</div><h1>${esc(m.제목 || "링크")} — ${esc(m.부제 || "")}</h1><p>${esc(m.설명 || "")}</p></section>
    <section class="panel"><h2>누구를 위한 것인가</h2><p style="margin:0;white-space:pre-line">${esc(m.대상 || "")}</p></section>
    <section class="panel"><h2>AI 가 하는 일과 기준</h2>
      <p class="small muted" style="margin:0 0 12px">모델: Cloudflare Workers AI <code>${esc(m.모델 || "")}</code> (무료 한도 안에서, API 키 없이 바인딩으로 불러요). ‘화면이 확인’ 기준은 AI 답을 받은 뒤 이 화면이 원문과 대조해 지켜요.</p>
      <div style="display:grid;gap:12px">${기능.map((f) => `<div class="exp"><b>${esc(f.이름)}</b>
        <ol class="small" style="margin:0;padding-left:20px">${f.기준.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>
        <div class="small muted" style="white-space:pre-line"><b>멈추는 지점</b> ${esc(f.멈춤)}</div></div>`).join("")}</div></section>
  </div><aside>
    <section class="panel"><h2>모은 자료</h2><dl class="facts">
      <dt>채용</dt><dd>${n(jobs.items, isOpen)}건 (공공기관 ${n(jobs.items, (x) => x.id.startsWith("alio"))} · IT 기업 ${n(jobs.items, (x) => x.id.startsWith("link"))})</dd>
      <dt>공모전</dt><dd>${n(contests.items, isOpen)}건</dd>
      <dt>장학금</dt><dd>${n(support.items, (x) => x.kind === "장학금")}건</dd>
      <dt>청년 정책</dt><dd>${n(support.items, (x) => x.kind !== "장학금")}건 (일자리·교육)</dd>
      <dt>기준 시각</dt><dd>${esc(jobs.updated)}</dd></dl>
      <p class="hint">모으는 곳은 회사·주최 쪽 페이지와 정부 공식 누리집(잡알리오, 온통청년)뿐이에요. 다른 채용 사이트의 글은 옮기지 않아요.</p></section>
    <section class="panel"><h2>개인정보</h2><p class="small" style="margin:0">로그인이 없어요. 프로필과 대화는 이 브라우저에만 저장되고, AI 기능을 쓰는 순간에만 서버를 거쳐 AI 에 보내요. 서버는 저장하거나 기록하지 않아요.</p></section>
    <section class="panel"><h2>한계</h2><ul class="small" style="margin:0;padding-left:18px">
      <li>민간 기업은 아직 IT 공고만 있어요. 다른 전공은 공공기관 공고가 중심이에요.</li>
      <li>무료 AI 한도(하루 10,000 뉴런)를 넘으면 그날은 AI 기능이 쉬어요.</li>
      <li>AI 답은 초안이에요. 마감·자격은 원문 공고가 우선이에요.</li></ul></section>
    <a class="btn line block" href="https://github.com/leejaewan26/power-jobs" target="_blank" rel="noopener">${icon("ext")}GitHub 저장소</a>
  </aside></div></div>`;
}

route();
