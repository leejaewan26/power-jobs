// 이 파일은 안 고쳐도 됩니다. 고칠 곳은 functions/_config.js 입니다.
//
// 하는 일: 화면이 고른 기능(추천·분석·자소서·코치·분야)에 맞춰 _config.js 의 설정으로 지시문을 만들고,
//          Workers AI 에 보내 「답」 또는 「되물음」 중 하나를 돌려줍니다.
//          공고 글은 화면이 보낸 글이 아니라 이 사이트의 public/*.json 에서 번호로 찾아 씁니다.
//
// 저장하지 않습니다. 사용자가 보낸 글을 로그에 남기지 않습니다.
// 이 줄을 지우려면 AGENTS.md 의 금지 항목도 같이 고치세요.

import { 대상, 기능, 모델 } from "../_config.js";

const NCS = [
  "사업관리", "경영·회계·사무", "금융·보험", "교육·자연·사회과학", "법률·경찰·소방·교도·국방",
  "보건·의료", "사회복지·종교", "문화·예술·디자인·방송", "운전·운송", "영업판매", "경비·청소",
  "이용·숙박·여행·오락·스포츠", "음식서비스", "건설", "기계", "재료", "화학·바이오", "섬유·의복",
  "전기·전자", "정보통신", "식품가공", "인쇄·목재·가구·공예", "환경·에너지·안전", "농림어업", "연구",
];

const 기본스키마 = {
  type: "object",
  properties: { status: { type: "string", enum: ["answer", "ask"] }, text: { type: "string" } },
  required: ["status", "text"],
};

const 분석스키마 = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["answer", "ask"] },
    text: { type: "string" },
    맞는점: {
      type: "array",
      items: {
        type: "object",
        properties: { 설명: { type: "string" }, 공고근거: { type: "string" }, 내근거: { type: "string" } },
        required: ["설명", "공고근거", "내근거"],
      },
    },
    부족한점: {
      type: "array",
      items: {
        type: "object",
        properties: { 설명: { type: "string" }, 공고근거: { type: "string" } },
        required: ["설명", "공고근거"],
      },
    },
    할일: { type: "array", items: { type: "string" } },
    확인필요: { type: "array", items: { type: "string" } },
  },
  required: ["status", "text", "맞는점", "부족한점", "할일", "확인필요"],
};

// 기능마다 답 형식 · 길이 · 온도
const 설정 = {
  추천: { 스키마: 기본스키마, 토큰: 400, 온도: 0.2 },
  분석: { 스키마: 분석스키마, 토큰: 1000, 온도: 0.2 },
  자소서: { 스키마: 기본스키마, 토큰: 1500, 온도: 0.5 },
  코치: { 스키마: 기본스키마, 토큰: 700, 온도: 0.3 },
  분야: { 스키마: 기본스키마, 토큰: 80, 온도: 0 },
};

const 줄임 = (s, n) => {
  s = typeof s === "string" ? s.trim() : "";
  return s.length > n ? `${s.slice(0, n)}…` : s;
};

// 프로필을 AI 가 읽을 글로. 빈 칸은 "(없음)" 으로 보내야 멈추는 지점이 작동한다.
function 프로필글(p) {
  p = p && typeof p === "object" ? p : {};
  const 경험 = (Array.isArray(p.experiences) ? p.experiences : [])
    .slice(0, 8)
    .filter((e) => e && (e.name || e.did || e.skills))
    .map((e, i) => `${i + 1}. ${줄임(e.name, 60) || "(이름 없음)"} — 한 일: ${줄임(e.did, 400) || "(안 적음)"} / 쓴 기술·역량: ${줄임(e.skills, 150) || "(안 적음)"}`);
  return [
    `전공: ${줄임(p.major, 40) || "(없음)"}${p.grade ? ` (${줄임(p.grade, 20)})` : ""}`,
    `관심 분야: ${(Array.isArray(p.fields) ? p.fields.filter((f) => NCS.includes(f)) : []).join(", ") || "(없음)"}`,
    `한 줄 소개: ${줄임(p.intro, 200) || "(없음)"}`,
    `자격·어학: ${줄임(p.certs, 200) || "(없음)"}`,
    `경험:${경험.length ? `\n${경험.join("\n")}` : " (없음)"}`,
  ].join("\n");
}

const 경험있음 = (p) => Array.isArray(p?.experiences) && p.experiences.some((e) => e && (e.did || e.skills || e.name));

// 이 사이트의 공고 자료를 읽는다 (한 번 읽으면 같은 서버 안에서는 다시 읽지 않는다)
const 자료 = {};
async function 목록(env, 요청, 종류) {
  const 파일 = 종류 === "contest" ? "/contests.json" : "/jobs.json";
  if (!자료[파일]) {
    const r = await env.ASSETS.fetch(new URL(파일, 요청.url));
    자료[파일] = new Map(((await r.json()).items || []).map((x) => [x.id, x]));
  }
  return 자료[파일];
}

const 공고글 = (x) =>
  [
    `기관: ${x.org}`,
    `제목: ${x.title}`,
    x.fields?.length ? `분야: ${x.fields.join(", ")}` : "",
    x.region ? `근무지: ${x.region}` : "",
    x.type ? `고용 형태: ${x.type}` : "",
    x.end ? `마감: ${x.end}` : "마감: 공고 확인",
    x.prize ? `상금: ${x.prize}` : "",
    x.who ? `참가 자격: ${x.who}` : "",
    `본문:\n${x.text || "(본문 없음 — 원문 확인 필요)"}`,
  ].filter(Boolean).join("\n");

function 지시문(이름, 답형식) {
  const f = 기능[이름];
  return `당신은 아래 사람을 위해 일합니다.

[쓰는 사람]
${대상.trim()}

[해야 할 일]
${f.하는일.trim()}

[잘된 것의 기준]
${f.기준.map((c, i) => `${i + 1}. ${c.replace(/\s*\(화면이 확인\)/, "")}`).join("\n")}

[멈추는 지점]
${f.멈춤.trim()}

멈추는 지점에 해당하면 추측해서 답하지 말고 status 를 "ask" 로 두고,
text 에는 되물을 질문을 한 문장만 적습니다.
답할 수 있으면 status 를 "answer" 로 둡니다. ${답형식}
모든 글은 한국어로 씁니다.`;
}

const 물음 = (내용) => Response.json({ 상태: "물음", 내용 });

function 객체로(x) {
  if (x && typeof x === "object" && !Array.isArray(x)) return x;
  if (typeof x === "string") {
    const s = x.indexOf("{"), e = x.lastIndexOf("}");
    if (s !== -1 && e > s) { try { return JSON.parse(x.slice(s, e + 1)); } catch { return null; } }
  }
  return null;
}

export async function onRequestPost({ request, env }) {
  const 디버그 = new URL(request.url).searchParams.get("debug") === "1";
  let body = {};
  try { body = (await request.json()) || {}; } catch { body = {}; }
  const 이름 = body.기능;
  if (typeof 이름 !== "string" || !Object.hasOwn(기능, 이름)) return Response.json({ 상태: "오류", 내용: "모르는 기능입니다." }, { status: 400 });

  const p = body.프로필 || {};
  const 나 = 프로필글(p);
  let 입력 = "";
  let 답형식 = "text 는 언제나 문자열 하나입니다.";
  let 대화 = [];

  // 모델을 부르기 전에 거르는 1차 멈춤. 한도도 아끼고, 멈춤이 눈에 보입니다. (문구는 _config.js 의 멈춤과 같게)
  if (이름 === "추천") {
    if (!경험있음(p) && !p.certs?.trim() && !p.intro?.trim()) {
      return 물음("수업·실습·동아리·인턴 가운데 직접 해 본 경험을 하나만 적어 주세요");
    }
    const 표 = await 목록(env, request, "job");
    const 후보 = (Array.isArray(body.후보) ? body.후보 : []).slice(0, 40).map((id) => 표.get(id)).filter(Boolean);
    if (!후보.length) return Response.json({ 상태: "답", 내용: "0 | 없음" });
    const 줄 = 후보.map((x, i) =>
      `${i + 1} | ${x.org} | ${x.title} | ${(x.fields || []).join(", ")} | ${줄임((x.text || "").replace(/\s+/g, " "), 220)}`);
    입력 = `[프로필]\n${나}\n\n[공고 목록]\n${줄.join("\n")}`;
  } else if (이름 === "분석" || 이름 === "자소서") {
    if (!경험있음(p) && (이름 === "자소서" || !p.certs?.trim())) {
      return 물음(이름 === "자소서" ? "이 문항에 쓸 경험을 하나만 적어 주세요" : "이 공고와 견줘 볼 경험이나 자격을 하나만 적어 주세요");
    }
    const x = (await 목록(env, request, body.종류)).get(body.id);
    if (!x) return Response.json({ 상태: "오류", 내용: "공고를 찾지 못했습니다. 새로고침해 주세요." }, { status: 404 });
    입력 = `[프로필]\n${나}\n\n[공고]\n${공고글(x)}`;
    if (이름 === "분석") {
      답형식 = "answer 이면 맞는점·부족한점·할일·확인필요를 채우고 text 에는 한 문장 요약을 적습니다.";
    } else {
      const 문항 = 줄임(body.문항, 300);
      if (!문항) return 물음("어떤 문항에 답할지 적어 주세요");
      const 글자수 = Math.min(1500, Math.max(300, Number(body.글자수) || 700));
      입력 += `\n\n[문항]\n${문항}\n\n[글자 수]\n${글자수}자 이내 (공백 포함)`;
    }
  } else if (이름 === "코치") {
    대화 = (Array.isArray(body.대화) ? body.대화 : [])
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-8)
      .map((m) => ({ role: m.role, content: 줄임(m.content, 1200) }));
    while (대화[0]?.role === "assistant") 대화.shift(); // 대화는 사람 말로 시작해야 순서가 맞다
    const 마지막 = 대화.at(-1);
    if (!마지막 || 마지막.role !== "user" || 마지막.content.length < 2) return 물음("무엇이 궁금한지 한 줄만 적어 주세요");
    let 공고 = "";
    if (body.id) {
      const x = (await 목록(env, request, body.종류)).get(body.id);
      if (x) 공고 = `\n\n[공고]\n${공고글(x)}`;
    }
    입력 = `[프로필]\n${나}${공고}`;
  } else if (이름 === "분야") {
    const 전공 = 줄임(body.전공, 40);
    if (전공.length < 2) return 물음("전공 이름을 적어 주세요");
    입력 = `[전공]\n${전공}\n\n[분야 목록]\n${NCS.join(", ")}`;
  }

  const 메시지 = [
    { role: "system", content: 지시문(이름, 답형식) },
    { role: "user", content: 입력 },
    // 코치는 지난 대화를 이어 붙인다. 첫 user 칸(프로필)에 이어 대화가 온다.
    ...(이름 === "코치" ? [{ role: "assistant", content: "프로필을 읽었습니다. 질문해 주세요." }, ...대화] : []),
  ];

  const { 스키마, 토큰, 온도 } = 설정[이름];
  let 결과 = null;
  try {
    결과 = await env.AI.run(모델, {
      messages: 메시지, max_tokens: 토큰, temperature: 온도,
      response_format: { type: "json_schema", json_schema: 스키마 },
    });
  } catch {
    // 스키마를 못 지키는 모델이면 한 번만 평범하게 다시 부른다.
    try {
      결과 = await env.AI.run(모델, { messages: 메시지, max_tokens: 토큰, temperature: 온도 });
    } catch {
      return Response.json(
        { 상태: "오류", 내용: "지금은 AI 가 답할 수 없어요. 오늘 무료 사용 한도를 넘었을 수 있어요. 내일 다시 시도해 주세요." },
        { status: 503 },
      );
    }
  }

  let 원시 = 결과 && 결과.response !== undefined ? 결과.response : 결과;
  let 구조 = 객체로(원시) || {};
  // 추천·분석·자소서의 멈추는 지점은 위에서 코드가 이미 확인했다. 그런데도 되물으면 한 번만 다시 부른다.
  if (구조.status === "ask" && ["추천", "분석", "자소서"].includes(이름)) {
    try {
      const 다시 = await env.AI.run(모델, {
        messages: [...메시지, { role: "assistant", content: JSON.stringify(구조) },
          { role: "user", content: "필요한 정보는 위에 모두 있습니다. 되묻지 말고 status 를 answer 로 두고 해야 할 일을 하세요." }],
        max_tokens: 토큰, temperature: 온도, response_format: { type: "json_schema", json_schema: 스키마 },
      });
      const r = 다시 && 다시.response !== undefined ? 다시.response : 다시;
      if (객체로(r)) { 원시 = r; 구조 = 객체로(r); }
    } catch { /* 첫 답을 그대로 쓴다 */ }
  }
  const 내용 = typeof 구조.text === "string" ? 구조.text.trim() : typeof 원시 === "string" ? 원시.trim() : "";
  const 본문 = { 상태: 구조.status === "ask" ? "물음" : "답", 내용: 내용 || "답을 만들지 못했어요. 다시 시도해 주세요." };
  if (이름 === "분석" && 본문.상태 === "답") {
    const 배열 = (v) => (Array.isArray(v) ? v.slice(0, 3) : []);
    Object.assign(본문, {
      맞는점: 배열(구조.맞는점), 부족한점: 배열(구조.부족한점), 할일: 배열(구조.할일), 확인필요: 배열(구조.확인필요),
    });
  }
  if (디버그) 본문._원문 = (typeof 원시 === "string" ? 원시 : JSON.stringify(원시)).slice(0, 1500);
  return Response.json(본문);
}
