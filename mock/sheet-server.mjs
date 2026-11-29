// 개발용 가짜 구글 시트 서버.
// apps-script/Code.gs 를 그대로 불러 가짜 Apps Script 환경(gas-fake.mjs) 위에서 돌린다. 실제 스크립트와 같은 코드가 움직인다.
//   실행: npm run mock   → 앱의 시트 주소에 http://localhost:8787 , 비밀번호 1234
//   브라우저에서 http://localhost:8787 을 열면 현재 시트 내용을 표로 볼 수 있다. (흐린 칸 = 접혀 있는 특이사항·사진 칸)
import http from 'node:http';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeGas } from './gas-fake.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
// 승인 비밀번호: 개발용 기본값 0000 (승인 비밀번호 입력 흐름을 시험하려고). 비우려면  ADMIN_PIN= npm run mock
const PIN = process.env.ADMIN_PIN ?? '0000';
const photoDir = path.join(dir, 'photos');
fs.rmSync(photoDir, { recursive: true, force: true });
fs.mkdirSync(photoDir, { recursive: true });

const { ss, globals } = makeGas({ photoDir, base: `http://localhost:${PORT}` });
const ctx = vm.createContext({ ...globals, console });
vm.runInContext(fs.readFileSync(path.join(dir, '../apps-script/Code.gs'), 'utf8'), ctx);
vm.runInContext(`ADMIN_PIN = ${JSON.stringify(PIN)};`, ctx);
const TOKEN = ctx.TOKEN;

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/* ───── 처음 내용: 새 양식(두 줄 제목) 월별 탭 + 예전 한 줄 양식 탭 ───── */

const ITEMS = [
  // 번호, 점검사항, 단위, 기준, 필수값 지정, 사진 필수, 값 만들기(i: 날짜 순번)
  [1, '밸브', '', 'on/off', 'Y', 'N', (i) => (i === 6 ? 'off' : 'on')],
  [2, '오일', 'ml', '100~150', 'Y', 'N', (i) => 115 + ((i * 7) % 30) + (i === 4 ? 45 : 0)],
  [3, '헬륨', 'kg', '40 이상', 'N', 'N', (i) => 50 - Math.floor(i / 2)],
  [4, '온도', '℃', '95 이하', 'Y', 'Y', (i) => 84 + (i % 5) + (i === 8 ? 10 : 0)],
  [5, '레버', '', 'up/down', 'Y', 'N', () => 'up'],
  [6, '가스 사용량', '㎥', '', 'N', 'N', (i) => 120 + i * 2],
  [7, '특이사항', '', '', 'N', 'N', () => ''],
  // 입력 방식 예시 (기준 칸 문법)
  [8, '바닥 청결', '', '1~5점, 3 이상', 'N', 'N', (i) => 3 + (i % 3)],
  [9, '배관 상태', '', '양호/주의/위험/해당없음', 'Y', 'N', (i) => (i === 5 ? '주의' : i === 2 ? '해당없음' : '양호')],
  [10, '결함 유형', '', '복수: 누수/파손/오염/소음/작동불량', 'N', 'N', (i) => (i === 7 ? '누수, 소음' : '이상 없음')],
  [11, '소화기 수량', '개', '2 이상', 'Y', 'N', () => 3],
  [12, '소화기 충압기한', '', '기한 30일', 'Y', 'N', () => '2027-03-31'],
  [13, '전력량계', 'kWh', '누적, 사용량 500 이하', 'Y', 'N', (i) => 12000 + i * 420 + (i === 9 ? 400 : 0)],
  [14, '펌프 QR 확인', '', 'QR: PUMP-01', 'N', 'N', () => 'PUMP-01'],
  [15, '점검자 서명', '', '서명', 'N', 'N', () => ''],
];

function newLayoutTab(name) {
  const sh = ss.insertSheet(name);
  sh.getRange(2, 1, 1, 6).setValues([['번호', '점검사항', '단위', '기준', '필수값 지정', '사진 필수']]);
  sh.getRange(3, 1, ITEMS.length, 6).setValues(ITEMS.map((r) => r.slice(0, 6)));
  return sh;
}

function seed() {
  const now = new Date();
  const thisM = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  newLayoutTab(`설비점검 ${ym(prevM)}`);
  newLayoutTab(`설비점검 ${ym(thisM)}`);
  let i = 0;
  for (let k = 12; k >= 1; k--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - k);
    if (d.getDay() === 0) continue;
    const tab = `설비점검 ${ym(d)}`;
    const entries = ITEMS.map((r) => ({ label: r[1], value: r[6](i), note: r[1] === '오일' && i === 4 ? '오일 과다 투입, 재교육' : '' }));
    ctx.submit_({ tab, date: ymd(d), inspector: i % 2 ? '김점검' : '박현장', time: '08:3' + (i % 10), entries });
    i++;
  }
  // 예전 한 줄 양식 (점검사항 │ 기준 │ 날짜…): 지금도 그대로 읽히는지 확인용
  const old = ss.insertSheet('보일러실');
  old.getRange(1, 1, 1, 2).setValues([['점검사항', '기준']]);
  old.getRange(2, 1, 3, 2).setValues([['밸브', 'on/off'], ['오일 (ml)', '100~150'], ['온도 (℃)', '95 이하, 사진']]);
  for (let k = 3; k >= 1; k--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - k);
    ctx.submit_({ tab: '보일러실', date: ymd(d), inspector: '박현장', time: '09:00', entries: [{ label: '밸브', value: 'on' }, { label: '오일 (ml)', value: 120 + k }, { label: '온도 (℃)', value: 85 + k }] });
  }
}
seed();

/* ───── 개발용: 누군가 시트를 직접 고치는 상황 흉내 (실제 스크립트에는 없음) ───── */

function dev(b) {
  if (b.op === 'removeTab') {
    ss.deleteSheet(ss.getSheetByName(b.tab));
    return { ok: true };
  }
  if (b.op === 'log') {
    const sh = ss.getSheetByName(ctx.LOG_TAB);
    return { ok: true, log: sh ? sh.getDataRange().getValues() : [] };
  }
  const sh = ss.getSheetByName(b.tab);
  if (!sh) throw new Error('탭 없음');
  const { grid, L } = ctx.readSheet_(sh);
  const labels = ctx.dc_labels(grid, L);
  const row = (label) => {
    const r = ctx.dc_findRow(labels, label, L.hr + 1);
    if (r < 0) throw new Error('항목 없음: ' + label);
    return r + 1;
  };
  if (b.op === 'setCell') {
    const blk = ctx.dc_block(L, b.date);
    if (!blk) throw new Error('날짜 칸 없음');
    sh.getRange(row(b.label), blk.v + 1).setValue(b.value);
  } else if (b.op === 'addRow') {
    const at = row('점검자');
    sh.insertRowBefore(at);
    sh.getRange(at, L.lc + 1).setValue(b.label);
    if (L.cols.crit >= 0) sh.getRange(at, L.cols.crit + 1).setValue(b.criteria ?? '');
  } else if (b.op === 'removeRow') {
    const r = row(b.label);
    for (const k of ['v', 'n', 'l', 'bg', 'f']) sh[k].splice(r - 1, 1);
  } else if (b.op === 'rename') {
    sh.getRange(row(b.from), L.lc + 1).setValue(b.to);
  } else if (b.op === 'criteria') {
    sh.getRange(row(b.label), L.cols.crit + 1).setValue(b.value);
  } else if (b.op === 'required') {
    sh.getRange(row(b.label), L.cols.req + 1).setValue(b.value);
  } else throw new Error('알 수 없는 op');
  return { ok: true };
}

/* ───── 보기 화면 ───── */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function show(v) {
  if (v instanceof Date) return `${v.getMonth() + 1}/${v.getDate()}`;
  return v === undefined || v === null ? '' : String(v);
}
function tableOf(sh) {
  const R = sh.getLastRow(), C = sh.getLastColumn();
  const covered = new Set();
  const span = {};
  for (const [r, c, nr, nc] of sh.merges) {
    span[`${r},${c}`] = nc;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (i || j) covered.add(`${r + i},${c + j}`);
  }
  let out = '<table>';
  for (let r = 1; r <= R; r++) {
    out += '<tr>';
    for (let c = 1; c <= C; c++) {
      if (covered.has(`${r},${c}`)) continue;
      const v = show(sh.cell(sh.v, r, c));
      const note = sh.cell(sh.n, r, c);
      const link = sh.cell(sh.l, r, c);
      const bg = sh.cell(sh.bg, r, c);
      const fc = sh.cell(sh.fc, r, c);
      const cls = [sh.hiddenCols.has(c) ? 'h' : '', note ? 'n' : ''].filter(Boolean).join(' ');
      const body = link ? `<a href="${esc(link)}" target=_blank>${esc(v)}</a>` : esc(v);
      out += `<td${span[`${r},${c}`] ? ` colspan=${span[`${r},${c}`]}` : ''}${cls ? ` class="${cls}"` : ''}${note ? ` title="${esc(note)}"` : ''}${bg || fc ? ` style="${bg ? 'background:' + bg + ';' : ''}${fc ? 'color:' + fc + ';font-weight:700' : ''}"` : ''}>${body}</td>`;
    }
    out += '</tr>';
  }
  return out + '</table>';
}
function html() {
  const tabs = ss.getSheets().map((sh) => `<h2>${esc(sh.getName())}${sh.isSheetHidden() ? ' (숨김)' : ''}</h2>${tableOf(sh)}`).join('');
  return `<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=5><title>가짜 시트</title>
<style>body{font:14px sans-serif;margin:16px}table{border-collapse:collapse}td{border:1px solid #ccc;padding:4px 8px;white-space:nowrap}td.h{color:#aaa;background:#f6f6f6;font-size:11px}td.n{box-shadow:inset -6px 6px 0 -3px #f4b400}</style>
<p>개발용 가짜 구글 시트 · 5초마다 새로고침 · 흐린 칸 = 접혀 있는 칸 · 오른쪽 위 노란 표시 = 메모(마우스를 올리면 보임)</p>${tabs}`;
}

function photoPage(rel) {
  const p = path.join(photoDir, rel);
  if (!p.startsWith(photoDir) || !fs.existsSync(p)) return null;
  if (fs.statSync(p).isFile()) return { type: 'image/jpeg', body: fs.readFileSync(p) };
  const imgs = fs.readdirSync(p).sort().map((f) => `<a href="${encodeURIComponent(f)}"><img src="${encodeURIComponent(f)}" height=200></a>`).join(' ');
  return { type: 'text/html; charset=utf-8', body: `<!doctype html><meta charset=utf-8><h3>${esc(rel)}</h3>${imgs}` };
}

http
  .createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'GET' && req.url.startsWith('/photos/')) {
      const out = photoPage(decodeURIComponent(req.url.slice('/photos/'.length)));
      return out ? res.writeHead(200, { 'Content-Type': out.type }).end(out.body) : res.writeHead(404).end();
    }
    if (req.method === 'GET') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html());
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      let out;
      try {
        const b = JSON.parse(body);
        if (b.action === '_dev') {
          if (TOKEN && b.token !== TOKEN) throw new Error('비밀번호가 맞지 않습니다');
          out = JSON.stringify(dev(b));
        } else {
          out = ctx.doPost({ postData: { contents: body } }).content;
        }
      } catch (e) {
        out = JSON.stringify({ ok: false, error: String(e.message || e) });
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(out);
    });
  })
  .listen(PORT, () => console.log(`가짜 시트 서버: http://localhost:${PORT}  (비밀번호 ${TOKEN}, 승인 비밀번호 ${PIN || '없음'})`));
