// 화면에 들어갈 글과 AI 설계(누가 쓰는가 · 기능별 기준 · 멈추는 지점)를 _config.js 에서 그대로 내보냅니다.
// 덕분에 고칠 파일이 _config.js 하나로 유지되고, '안내' 화면이 언제나 실제 설정과 같습니다.
import { 화면, 대상, 기능, 모델 } from "../_config.js";

export function onRequestGet() {
  const 설계 = Object.fromEntries(
    Object.entries(기능).map(([k, f]) => [k, { 이름: f.이름, 기준: f.기준, 멈춤: f.멈춤.trim() }]),
  );
  return Response.json({ ...화면, 대상: 대상.trim(), 기능: 설계, 모델 });
}
