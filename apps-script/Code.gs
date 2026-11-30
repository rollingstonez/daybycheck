/**
 * DayByCheck ↔ 구글 시트 연결 스크립트
 *
 * 시트 모양 (탭 하나 = 점검표 하나, 칸은 이름으로 찾으므로 순서는 바꿔도 됩니다)
 *   2행 제목: 번호 │ 점검사항 │ 단위 │ 기준 │ 필수값 지정 │ (사진 필수) │ 입력값 │ 특이사항 │ 사진저장 │ 입력값 …
 *   1행: 날짜 (날짜마다 입력값·특이사항·사진저장 3칸을 합친 칸) — 앱에서 처음 저장할 때 자동으로 만들어짐
 *     기준 예) on/off, 100~150, 40 이상, 95 이하 / 필수값 지정·사진 필수: Y 또는 N
 *   특이사항·사진저장 칸은 접혀 있고, 날짜 위 [+] 를 누르면 펼쳐집니다.
 *   맨 아래 "점검자", "점검시각" 행은 앱이 자동으로 만듭니다.
 *   (예전 한 줄 양식 «점검사항 │ 기준 │ 날짜 …» 도 그대로 읽습니다)
 *
 * 설치 방법은 같은 폴더의 설치방법.md 를 보세요.
 */

// ▼ 앱의 "비밀번호" 칸에 넣을 값과 똑같이 바꾸세요. ('' 로 두면 비밀번호 없이 연결됨)
var TOKEN = '1234';

// ▼ 승인 비밀번호 (선택). 시트의 점검항목을 고치면 앱의 «변경 확인»에서 승인해야 현장 화면에 반영됩니다.
//   '' 로 두면 비밀번호 없이 «승인» 버튼만 누르면 됩니다. 혼자 쓰신다면 비워 두거나 TOKEN 과 같게 하세요.
var ADMIN_PIN = '';

var APPROVED_TAB = '_승인본'; // 승인된 점검항목 목록 (숨김 탭, 지우면 현재 시트가 새 기준으로 다시 확정됨)
var LOG_TAB = '_기록';   // 입력·정정 장부 (덧붙이기만 함, 숨김 탭 — 지우지 마세요)
var CORR_TAB = '_정정'; // 정정 내역만 따로 (앱이 읽어서 «정정됨»으로 표시)
var LOG_HEADER = ['시각', '구분', '탭', '날짜', '항목', '값', '이전값', '사유', '점검자'];
var CORR_HEADER = ['시각', '탭', '날짜', '항목', '이전값', '정정값', '사유', '정정자'];
var PROTECT_DESC = 'DayByCheck 기록 보호';
var PROTECT_STRICT = 'DayByCheck 기록 잠금 (주인만 수정)'; // 주인 외에는 고칠 수 없는 잠금 (주인에게는 PROTECT_DESC 경고창)
var ACTION_LOCKED = ['날짜', '점검표', '번호', '항목', '값', '기준', '특이사항', '조치 시각', '점검자', '발견 시각']; // _조치기록 에서 고칠 수 없는 칸
var PROTECT_VERSION = '4'; // 잠금 방식이 바뀌면 올린다 (한 번 모든 탭에 다시 건다) // 스크립트가 거는 시트 보호의 이름 (이 이름으로 보호를 찾으므로 연결 후에는 바꾸지 마세요)
var PHOTO_FOLDER = 'DayByCheck 사진'; // 드라이브 사진 폴더 (사진 폴더 / 탭 / 날짜 항목)
var SPECIAL_INSPECTOR = '점검자';
var SPECIAL_TIME = '점검시각';
var SPECIAL_LOC = '점검위치';   // 저장할 때의 위치 (앱 설정에서 켠 경우에만, 누르면 지도)
var PHRASE_TAB = '_상용구';     // 특이사항·조치에 자주 쓰는 문구 (이 탭을 고치면 앱 버튼이 바뀐다)
var PHRASE_DEFAULT = [
  ['특이사항', '이상 없음'], ['특이사항', '소음 있음'], ['특이사항', '누유 의심'], ['특이사항', '청소 필요'], ['특이사항', '부품 마모'],
  ['조치', '청소 완료'], ['조치', '오일 보충'], ['조치', '조임 확인'], ['조치', '부품 교체'], ['조치', '담당자에게 보고'], ['조치', '다음 점검 때 재확인'],
];
var SPECIAL_REMARK = '특이사항'; // 점검표에 없는 이상을 적는 행 (없으면 첫 저장 때 자동으로 만든다)
var PHOTO_LOG = '_사진기록';    // 사진 한 장 = 한 줄 (칸 안 미리보기 + 원본 링크)
var PHOTO_COLOR = '#fce8b2';   // 사진이 있는 칸 배경 (연한 주황)
var BAD_COLOR = '#f4c7c3';     // 기준을 벗어나 조치가 필요한 칸 (빨강)
var BAD_FONT = '#b3261e';
var DONE_COLOR = '#d9ead3';    // 조치를 마친 칸 (연한 초록)
var LOCKED_MAIN = '#efefef';   // 점검표 탭의 기록 칸 (연한 회색 — 앱이 채우는 칸). 빨강·초록·주황 칸은 그 색 그대로
var LOCKED_COLOR = '#fff4c2';  // 잠긴 칸 (연한 노랑 — 입력하지 마세요). 적어야 하는 칸은 흰색
var ACTION_TAB = '_조치기록';   // 기준 벗어남 한 건 = 한 줄 (조치 필요 → 조치 완료)
var ACTION_HEADER = ['상태', '날짜', '점검표', '번호', '항목', '값', '기준', '특이사항', '조치 내용', '조치 후 값', '조치자', '조치 시각', '점검자', '발견 시각'];
var ST_OPEN = '조치 필요';
var ST_DONE = '조치 완료';
var ST_CLEARED = '해소(정정)';

/* ───────────── 구글 시트에서 실행되는 부분 ───────────── */

function doGet() {
  return json_({ ok: true, message: 'DayByCheck 연결 스크립트가 작동 중입니다. 이 주소를 앱에 넣으세요.' });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (TOKEN && body.token !== TOKEN) throw new Error('비밀번호가 맞지 않습니다');
    if (body.action === 'read') return json_(read_(body));
    if (body.action === 'readTabs') return json_(readTabsNamed_(body));
    if (body.action === 'submit') return json_(submit_(body));
    if (body.action === 'approve') return json_(approve_(body));
    if (body.action === 'correct') return json_(correct_(body));
    if (body.action === 'act') return json_(act_(body));
    if (body.action === 'verify') return json_(verify_(body));
    if (body.action === 'resolve') return json_(resolve_(body));
    if (body.action === 'protect') return json_(protect_());
    if (body.action === 'report') {
      var rep = makeReport_(body.tab, body.month);
      rep.ok = true;
      return json_(rep);
    }
    throw new Error('알 수 없는 요청: ' + body.action);
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function tz_() {
  return SpreadsheetApp.getActive().getSpreadsheetTimeZone();
}

function fmt_() {
  var tz = tz_();
  return function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
}

/** 칸마다 걸린 링크 주소 (사진저장 칸) */
function links_(rng) {
  try {
    return rng.getRichTextValues().map(function (row) {
      return row.map(function (t) { return (t && t.getLinkUrl()) || ''; });
    });
  } catch (e) {
    return null;
  }
}

/** 탭 하나 읽기 → { grid, L(모양), data(dc_read 결과) } */
function readSheet_(sh, year) {
  var rng = sh.getDataRange();
  var grid = rng.getValues();
  var y = year || new Date().getFullYear();
  var fmt = fmt_();
  return { grid: grid, L: dc_layout(grid, fmt, y), data: dc_read(grid, rng.getNotes(), fmt, y, links_(rng)) };
}

/**
 * 시트의 탭들을 읽는다. recentFrom('yyyy-MM')을 주면 그보다 오래된 월별 탭은 이름만(lite) 돌려준다.
 * (월별 탭이 해마다 쌓여도 동기화가 느려지지 않도록)
 */
function readTabs_(ss, recentFrom) {
  var now = new Date();
  var ny = now.getFullYear(), nm = now.getMonth() + 1;
  return ss.getSheets()
    .filter(function (s) { return !s.isSheetHidden() && s.getName().charAt(0) !== '_'; })
    .map(function (sh) {
      var name = sh.getName();
      var ym = dc_tabYM(dc_parseTab(name), ny, nm);
      if (recentFrom && ym && ym < recentFrom) return { tab: name, lite: true, ym: ym };
      // «11/5» 처럼 연도 없는 날짜는 탭의 연도로 읽는다 (1월에 지난해 12월 탭을 읽어도 맞게)
      var r = readSheet_(sh, ym ? Number(ym.slice(0, 4)) : ny).data;
      r.tab = name;
      r.ym = ym;
      return r;
    });
}

/** 지난 달 탭을 필요할 때 읽는다 (보고서·기록에서 오래된 달을 볼 때) */
function readTabsNamed_(b) {
  var ss = SpreadsheetApp.getActive();
  var want = {};
  (b.tabs || []).forEach(function (n) { want[n] = true; });
  var tabs = readTabs_(ss, null).filter(function (t) { return want[t.tab]; });
  return { ok: true, tabs: tabs };
}

function read_(b) {
  var ss = SpreadsheetApp.getActive();
  var firstTime = !ss.getSheetByName(APPROVED_TAB); // 처음 연결할 때는 전체를 읽어 확정본을 만든다
  var tabs = readTabs_(ss, firstTime ? null : (b && b.recent) || null);
  try { flagMissing_(ss, tabs); } catch (e) { /* 표시는 보조 — 읽기는 계속 */ }
  try { ensureEditTrigger_(); } catch (e) { /* 시트에서 «조치 완료»를 고를 때만 필요 */ }
  try {
    var props = PropertiesService.getDocumentProperties();
    if (!firstTime && props.getProperty('guard') !== PROTECT_VERSION) { protectAll_(ss); props.setProperty('guard', PROTECT_VERSION); }
  } catch (e) { /* 잠금을 걸지 못해도 읽기는 계속 */ }
  return { ok: true, name: ss.getName(), tabs: tabs, approved: approved_(ss, tabs), pinRequired: !!ADMIN_PIN, corrections: readCorrections_(ss), actions: readActions_(ss), phrases: readPhrases_(ss) };
}

/** _상용구 탭: [{ kind: 특이사항|조치|공통, text }]. 없으면 기본 문구로 만든다 */
function readPhrases_(ss) {
  try {
    var sh = ss.getSheetByName(PHRASE_TAB);
    if (!sh) {
      sh = ss.insertSheet(PHRASE_TAB, ss.getNumSheets());
      sh.getRange(1, 1, 1, 2).setValues([['구분 (특이사항/조치/공통)', '문구']]).setFontWeight('bold').setBackground('#f1f3f4');
      sh.getRange(2, 1, PHRASE_DEFAULT.length, 2).setValues(PHRASE_DEFAULT);
      sh.setFrozenRows(1);
      sh.setColumnWidth(1, 170);
      sh.setColumnWidth(2, 260);
      sh.setTabColor('#9334e6');
    }
    if (sh.getLastRow() < 2) return [];
    return sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues()
      .map(function (r) { return { kind: dc_str(r[0]) || '공통', text: dc_str(r[1]) }; })
      .filter(function (p) { return p.text; });
  } catch (e) {
    return [];
  }
}

function stamp_() {
  return Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm');
}

function writeApproved_(sh, rows) {
  var all = [['탭', '점검사항', '기준', '승인시각']].concat(rows);
  sh.clearContents();
  sh.getRange(1, 1, all.length, 4).setNumberFormat('@').setValues(all); // 글자로 저장 (예: 1/2 가 날짜로 바뀌지 않게)
}

function readApprovedRows_(sh) {
  var n = sh.getLastRow();
  return n > 1 ? sh.getRange(2, 1, n - 1, 4).getValues() : [];
}

/** 승인된 항목 목록. 처음 연결할 때는 지금 시트를 기준으로 자동 확정한다. */
function approved_(ss, tabs) {
  var sh = ss.getSheetByName(APPROVED_TAB);
  if (!sh) {
    var lock = LockService.getDocumentLock();
    lock.waitLock(20000);
    try {
      sh = ss.getSheetByName(APPROVED_TAB);
      if (!sh) {
        sh = ss.insertSheet(APPROVED_TAB);
        writeApproved_(sh, dc_initApproved(tabs, stamp_()));
        try { sh.hideSheet(); } catch (e) { /* 숨기지 못해도 «_»로 시작하는 탭은 앱이 무시합니다 */ }
        try { lockSheet_(sh); protectAll_(ss); } catch (e) { /* 보호를 걸지 못해도 입력·동기화는 계속됩니다 */ }
      }
    } finally {
      lock.releaseLock();
    }
  }
  return dc_groupApproved(readApprovedRows_(sh));
}

function approve_(b) {
  // auto: 새 달 탭이 이미 확정된 다른 탭과 똑같은 모양일 때만 비밀번호 없이 확정 (바뀐 것이 없으므로)
  var auto = b.auto === true;
  if (!auto && ADMIN_PIN && String(b.pin || '') !== ADMIN_PIN) throw new Error('승인 비밀번호가 맞지 않습니다');
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName(APPROVED_TAB);
    if (!sh) throw new Error('먼저 앱에서 동기화하세요');
    var rows = readApprovedRows_(sh);
    if (auto) (b.tabs || []).forEach(function (t) { if (!dc_sameStructure(rows, t.tab, t.items)) throw new Error('자동으로 확정할 수 없는 변경입니다'); });
    writeApproved_(sh, dc_applyApproval(rows, b.tabs || [], b.removed || [], stamp_()));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 새 달 탭 만들기: 지난달 탭을 복사하고 날짜 칸들을 지운다.
 * 점검사항·단위·기준·필수·서식은 그대로 이어지고, 확정본(_승인본)도 지난달 것을 이어받아 다시 승인을 묻지 않는다.
 */
function createMonthTab_(ss, from, name) {
  var src = ss.getSheetByName(from);
  if (!src) throw new Error('새 달 탭을 만들 기준 탭 "' + from + '" 이 없습니다');
  var sh = src.copyTo(ss);
  sh.setName(name);
  var L = readSheet_(sh).L;
  var extra = sh.getMaxColumns() - L.def;
  if (extra > 0) sh.deleteColumns(L.def + 1, extra); // 점검자·점검시각 값도 날짜 칸과 함께 지워진다
  try { ss.setActiveSheet(sh); ss.moveActiveSheet(src.getIndex() + 1); } catch (e) { /* 위치를 못 옮겨도 계속 */ }
  var ap = ss.getSheetByName(APPROVED_TAB);
  if (ap) writeApproved_(ap, dc_copyApproved(readApprovedRows_(ap), from, name, stamp_()));
  try { ensureProtection_(sh); } catch (e) { /* 보호를 걸지 못해도 계속 */ }
  return sh;
}

/** 숨김 탭을 만들거나 가져온다 */
function hiddenSheet_(name, header) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, header.length).setNumberFormat('@').setValues([header]);
    try { sh.hideSheet(); } catch (e) { /* 숨기지 못해도 «_»로 시작하는 탭은 앱이 무시합니다 */ }
    try { lockSheet_(sh); } catch (e) { /* 보호를 걸지 못해도 계속 */ }
  }
  return sh;
}

/** 장부 맨 아래에 줄을 덧붙인다 (글자로 저장해 값이 바뀌지 않게) */
function appendRows_(sh, rows) {
  if (!rows.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
}

function readCorrections_(ss) {
  var sh = ss.getSheetByName(CORR_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return dc_groupCorrections(sh.getRange(2, 1, sh.getLastRow() - 1, CORR_HEADER.length).getValues());
}

/** 정정: 이미 기록된 값을 고친다. 사유 필수, 원본은 장부에 남고, 칸 메모에도 표시된다. */
function correct_(b) {
  if (ADMIN_PIN && String(b.pin || '') !== ADMIN_PIN) throw new Error('승인 비밀번호가 맞지 않습니다');
  var reason = String(b.reason || '').trim();
  if (!reason) throw new Error('정정 사유를 입력하세요');
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName(b.tab);
    if (!sh) throw new Error('시트에 "' + b.tab + '" 탭이 없습니다');
    var rs = readSheet_(sh, Number(String(b.date).slice(0, 4)));
    var grid = rs.grid, L = rs.L;
    var blk = dc_block(L, b.date);
    if (!blk) throw new Error('그 날짜의 기록이 없습니다');
    var r = dc_findRow(dc_labels(grid, L), b.label, L.hr + 1);
    if (r < 0) throw new Error('시트에 "' + b.label + '" 항목이 없습니다');
    var cur = grid[r][blk.v];
    if (dc_decide(cur, b.value) !== 'locked') throw new Error('정정할 값이 비어 있거나 기존 값과 같습니다');

    var stamp = stamp_();
    var cell = sh.getRange(r + 1, blk.v + 1);
    cell.setValue(b.value);
    var line = '✎ 정정 ' + stamp + ': ' + cur + ' → ' + b.value + ' (사유: ' + reason + ')' + (b.inspector ? ' · ' + b.inspector : '');
    var note = cell.getNote();
    cell.setNote(note ? note + '\n' + line : line);
    appendRows_(hiddenSheet_(LOG_TAB, LOG_HEADER), [[stamp, '정정', b.tab, b.date, b.label, b.value, cur, reason, b.inspector || '']]);
    appendRows_(hiddenSheet_(CORR_TAB, CORR_HEADER), [[stamp, b.tab, b.date, b.label, cur, b.value, reason, b.inspector || '']]);
    // 정정한 값으로 기준 벗어남을 다시 판단: 이제 정상이면 «해소(정정)», 새로 벗어났으면 «조치 필요»
    try {
      var it = null;
      rs.data.items.forEach(function (x) { if (x.label === dc_str(b.label)) it = x; });
      if (it) {
        var k = dc_itemKind(it);
        var hasPhoto = blk.ph >= 0 && Number(grid[r][blk.ph]) > 0;
        var ash = SpreadsheetApp.getActive().getSheetByName(ACTION_TAB);
        var f = ash ? findAction_(ash, b.tab, b.date, b.label) : { row: -1, status: '' };
        if (dc_isBadAt(k, it.values, b.date, b.value)) {
          var st = recordBad_({ tab: b.tab, date: b.date, no: it.no, label: dc_str(b.label), value: b.value, crit: k.crit, by: b.inspector || '', inspector: b.inspector || '', stamp: stamp });
          if (f.row >= 0) ash.getRange(f.row, actionCols_(ash)['값']).setNumberFormat('@').setValue(String(b.value));
          paintValue_(cell, st, hasPhoto);
        } else {
          if (f.row >= 0 && f.status === ST_OPEN) paintStatus_(ash, f.row, ST_CLEARED);
          paintValue_(cell, 'ok', hasPhoto);
          cell.setNote(String(cell.getNote() || '').split('\n').filter(function (l) { return l.charAt(0) !== '⚠'; }).join('\n'));
        }
      }
    } catch (e) { /* 색·조치기록은 보조 — 정정은 이미 저장됨 */ }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function submit_(b) {
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000); // 여러 명이 동시에 저장해도 섞이지 않도록
  try {
    var ss0 = SpreadsheetApp.getActive();
    var sh = ss0.getSheetByName(b.tab);
    if (!sh && b.createFrom) sh = createMonthTab_(ss0, b.createFrom, b.tab); // 새 달의 첫 입력: 지난달 탭을 복사해 새 탭을 만든다
    if (!sh) throw new Error('시트에 "' + b.tab + '" 탭이 없습니다');
    var year = Number(String(b.date).slice(0, 4));
    var rs = readSheet_(sh, year);
    var grid = rs.grid, L = rs.L;
    var blk = dc_block(L, b.date);
    var fresh = !blk; // 방금 새로 만든 날짜 칸이면 읽어 둔 값이 없다
    if (fresh) {
      insertBlock_(sh, L, b.date);
      rs = readSheet_(sh, year);
      grid = rs.grid; L = rs.L;
      blk = dc_block(L, b.date);
      if (!blk) throw new Error('시트에 ' + b.date + ' 날짜 칸을 만들지 못했습니다');
    }

    // 점검자·점검시각 행이 없으면 맨 아래에 추가
    var labels = dc_labels(grid, L);
    var first = L.hr + 1;
    [SPECIAL_INSPECTOR, SPECIAL_TIME].concat(b.location ? [SPECIAL_LOC] : []).forEach(function (s) {
      if (dc_findRow(labels, s, first) < 0) {
        var last = sh.getLastRow() + 1;
        sh.getRange(last, L.lc + 1).setValue(s);
        labels[last - 1] = s;
      }
    });
    // «이상 발견» 사진·메모용 특이사항 행: 없으면 점검자 행 바로 위에 만든다 (labels 의 n번째 = 시트 n+1행)
    var wantsRemark = (b.entries || []).some(function (en) { return dc_str(en.label) === SPECIAL_REMARK; });
    if (wantsRemark && dc_findRow(labels, SPECIAL_REMARK, first) < 0) {
      var at = dc_findRow(labels, SPECIAL_INSPECTOR, first);
      sh.insertRowBefore(at + 1);
      sh.getRange(at + 1, L.lc + 1).setValue(SPECIAL_REMARK);
      labels.splice(at, 0, SPECIAL_REMARK);
      grid.splice(at, 0, []);
    }

    var noOf = {}; // 항목 → 번호 (사진 폴더·사진 기록에 번호를 붙여 번호만으로도 찾을 수 있게)
    var itemOf = {}; // 항목 → 시트에서 읽은 항목 (기준 벗어남 판단용)
    rs.data.items.forEach(function (it) { itemOf[it.label] = it; if (it.no) noOf[it.label] = it.no; });
    var missing = [];
    var uploaded = [];
    var locked = [];   // 이미 다른 값이 기록되어 있어 건너뛴 항목
    var logRows = [];
    var photoRows = []; // _사진기록 탭에 줄 한 장씩
    var stamp = stamp_();
    var old = function (r, c) { return !fresh && c >= 0 && grid[r] && grid[r][c] !== undefined && grid[r][c] !== null ? grid[r][c] : ''; };
    var entries = (b.entries || []).concat([
      { label: SPECIAL_INSPECTOR, value: b.inspector || '' },
      // 점검시각: 실제로 입력한 날짜와 시각 (지난 날짜를 나중에 입력해도 언제 입력했는지 남는다)
      { label: SPECIAL_TIME, value: b.inputAt ? "'" + b.inputAt : b.time ? "'" + b.time : '' },
    ]).concat(b.location ? [{ label: SPECIAL_LOC, value: b.location }] : []);
    entries.forEach(function (en) {
      var r = dc_findRow(labels, en.label, first);
      if (r < 0) { missing.push(en.label); return; }
      var cell = sh.getRange(r + 1, blk.v + 1);
      var cur = old(r, blk.v);
      var val = en.value === null || en.value === undefined ? '' : en.value;
      if (en.label === SPECIAL_INSPECTOR) {
        // 점검자: 비어 있으면 기록, 다른 사람이 이어서 입력하면 이름을 덧붙임
        if (val !== '' && cur === '') cell.setValue(val);
        else if (val !== '' && String(cur).indexOf(String(val)) < 0) cell.setValue(cur + ', ' + val);
        return;
      }
      if (en.label === SPECIAL_LOC) {
        // 위치: «37.56650, 126.97800 (±20m)» 를 누르면 구글 지도. 처음 저장한 위치를 유지
        var lp = String(val).split(',');
        if (cur === '' && lp.length >= 2) {
          var lat = Number(lp[0]), lng = Number(lp[1]), acc = Number(lp[2]);
          var txt = lat.toFixed(5) + ', ' + lng.toFixed(5) + (isNaN(acc) ? '' : ' (±' + Math.round(acc) + 'm)');
          cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(txt).setLinkUrl('https://maps.google.com/?q=' + lat + ',' + lng).build());
        }
        return;
      }
      if (en.label === SPECIAL_TIME) {
        if (val !== '' && cur === '') cell.setValue(val); // 점검시각은 처음 것을 유지
        return;
      }
      // 이미 기록된 칸은 덮어쓰지 않는다 (고치려면 «정정»)
      var d = dc_decide(cur, val);
      if (d === 'write') {
        cell.setValue(val);
        logRows.push([stamp, '입력', b.tab, b.date, en.label, val, '', '', b.inspector || '']);
      } else if (d === 'locked') {
        locked.push(en.label);
      }

      // 특이사항: 날짜마다 있는 «특이사항» 칸에 (이미 적힌 글이 있으면 덧붙인다)
      var note = dc_str(en.note);
      var remark = dc_str(old(r, blk.rm));
      var remarkChanged = false;
      if (blk.rm >= 0 && note && remark.indexOf(note) < 0) {
        remark = remark ? remark + ' / ' + note : note;
        sh.getRange(r + 1, blk.rm + 1).setValue(remark);
        logRows.push([stamp, '특이사항', b.tab, b.date, en.label, note, '', '', b.inspector || '']);
        remarkChanged = true;
      }

      var photoCount = Number(old(r, blk.ph)) || 0;
      if (en.photos && en.photos.length) {
        var numbered = (noOf[dc_str(en.label)] ? noOf[dc_str(en.label)] + ' ' : '') + dc_str(en.label);
        var res = savePhotos_(b.tab, b.date, numbered, en.photos);
        uploaded = uploaded.concat(res.saved);
        cell.setBackground(PHOTO_COLOR); // 사진이 있는 칸은 연한 주황 (값은 그대로)
        if (blk.ph >= 0) {
          // 사진저장 칸: 장수(1, 2 …)를 누르면 사진(1장) 또는 그 날·그 항목의 사진 폴더(2장 이상)가 열린다
          photoCount = res.count;
          sh.getRange(r + 1, blk.ph + 1)
            .setRichTextValue(SpreadsheetApp.newRichTextValue().setText(String(res.count)).setLinkUrl(res.link).build())
            .setHorizontalAlignment('center');
        } else {
          var n0 = cell.getNote();
          var add = dc_photoNote(res.saved.length, b.inspector, b.time, en.note, res.saved.map(function (p) { return p.url; }));
          cell.setNote(n0 ? n0 + '\n\n' + add : add);
        }
        en.photos.forEach(function (p, i) {
          photoRows.push({ date: b.date, time: b.time || '', tab: b.tab, label: numbered, value: val, note: en.note || '', inspector: b.inspector || '', url: res.saved[i].url, thumb: p.thumb });
        });
      }
      // 기준을 벗어난 값: 칸을 빨갛게 하고 _조치기록 에 «조치 필요»로 올린다. 바로 조치했으면(조치 내용) 초록 + «조치 완료»
      var it = itemOf[dc_str(en.label)];
      var k = it ? dc_itemKind(it) : null;
      var now = d === 'write' ? val : cur; // 이미 기록된 칸이면 그 값으로 판단
      var bad = !!(k && dc_isBadAt(k, it.values, b.date, now));
      var action = dc_str(en.action);
      var state = '';
      if (bad) {
        state = recordBad_({ tab: b.tab, date: b.date, no: it.no, label: dc_str(en.label), value: now, crit: k.crit, remark: remark, action: action, by: b.inspector || '', inspector: b.inspector || '', stamp: stamp });
        paintValue_(cell, state, photoCount > 0);
        if (action) logRows.push([stamp, '조치', b.tab, b.date, en.label, action, '', '', b.inspector || '']);
      }
      // 접어 둔 칸을 펼치지 않아도 보이게 입력값 칸 메모에 기준 벗어남·특이사항·사진 장수·조치를 적는다
      if (blk.rm >= 0 && (remarkChanged || (en.photos && en.photos.length) || bad)) {
        cell.setNote(dc_cellNote(remark, photoCount, cell.getNote(), bad ? k.crit || true : '', action ? '조치: ' + action + ' · ' + (b.inspector ? b.inspector + ' ' : '') + stamp : ''));
      }
    });
    appendRows_(hiddenSheet_(LOG_TAB, LOG_HEADER), logRows);
    if (photoRows.length) { try { logPhotos_(photoRows); } catch (e) { /* 사진 기록 탭은 보조 — 입력은 이미 저장됨 */ } }
    try { ensureProtection_(sh); } catch (e) { /* 보호를 걸지 못해도 입력은 저장됨 */ }
    return { ok: true, tab: b.tab, column: blk.v + 1, missing: missing, photos: uploaded, locked: locked };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 새 날짜 칸 넣기 (날짜 순서에 맞는 자리)
 *  두 줄 제목: 날짜 칸 3개(입력값·특이사항·사진저장, 지난 날짜 칸과 같은 이름)를 넣고 날짜 칸을 합친 뒤,
 *             특이사항·사진저장은 열 그룹으로 묶어 접어 둔다 (날짜 위 [+] 를 누르면 펼쳐짐)
 *  한 줄 제목: 날짜 칸 1개
 */
function insertBlock_(sh, L, date) {
  var after = dc_insertAfter(L, date); // 0부터: 이 열 뒤에 넣는다
  var n = L.two ? Math.max(1, L.sub.length) : 1;
  var c1 = after + 2; // 새 칸의 첫 열 (1부터)
  sh.insertColumnsAfter(after + 1, n);
  try { sh.showColumns(c1, n); } catch (e) { /* 접힌 칸 옆에 넣으면 같이 숨겨질 수 있어 펼쳐 둔다 */ }
  var body = sh.getRange(1, c1, sh.getMaxRows(), n);
  try { body.breakApart(); } catch (e) { /* 합친 칸이 없으면 그대로 */ }
  body.clear().clearNote(); // 옆 칸(사진저장)의 링크·가운데 정렬·색 같은 서식이 따라오지 않게 내용과 서식을 모두 지운다
  sh.getRange(L.dr + 1, c1).setValue(date).setNumberFormat('M/d');
  if (!L.two) return;
  sh.getRange(L.hr + 1, c1, 1, n).setValues([L.sub.length ? L.sub : DC_SUB_DEFAULT.slice(0, n)]);
  if (n > 1) {
    sh.getRange(L.dr + 1, c1, 1, n).merge().setHorizontalAlignment('center');
    groupBlock_(sh, c1, n);
  }
}

/** 날짜 칸 묶음 중 입력값 칸만 보이게: 나머지 칸을 열 그룹으로 묶고 접는다 */
function groupBlock_(sh, c1, n) {
  try {
    var d0 = sh.getColumnGroupDepth(c1);
    if (d0 > 0) sh.getRange(1, c1, 1, 1).shiftColumnGroupDepth(-d0); // 옆 날짜의 묶음에 딸려 들어갔으면 빼낸다
    for (var c = c1 + 1; c < c1 + n; c++) {
      var d = sh.getColumnGroupDepth(c);
      if (d !== 1) sh.getRange(1, c, 1, 1).shiftColumnGroupDepth(1 - d);
    }
    sh.setColumnGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); // [+] 단추가 입력값 칸 위에
    sh.getColumnGroup(c1 + 1, 1).collapse();
  } catch (e) {
    /* 묶지 못해도 입력은 계속된다 (칸이 펼쳐진 채로 보일 뿐) */
  }
}

/* ───────────── 기준 벗어남 · 조치 기록 ───────────── */

/**
 * _조치기록 탭 (보이는 탭, 없으면 만든다). 칸은 제목으로 찾는다.
 * 예전 모양이면 빠진 칸(맨 앞 «확인» 체크박스, «조치 후 값» 등)을 채워 넣는다.
 */
function actionSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(ACTION_TAB);
  var changed = false;
  if (!sh) {
    sh = ss.insertSheet(ACTION_TAB, ss.getNumSheets());
    sh.getRange(1, 1, 1, ACTION_HEADER.length).setValues([ACTION_HEADER]).setFontWeight('bold').setBackground('#f1f3f4');
    sh.setFrozenRows(1);
    sh.setTabColor('#d93025');
    changed = true;
  } else {
    var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(dc_str);
    var ci = head.indexOf('확인');
    if (ci >= 0) { sh.deleteColumn(ci + 1); head.splice(ci, 1); changed = true; } // 체크박스 대신 «상태» 선택 목록을 쓴다
    ACTION_HEADER.forEach(function (name) {
      if (head.indexOf(name) >= 0) return;
      sh.getRange(1, head.length + 1).setValue(name).setFontWeight('bold').setBackground('#f1f3f4');
      head.push(name);
      changed = true;
    });
  }
  var props = PropertiesService.getDocumentProperties();
  if (changed || props.getProperty('actionGuard') !== PROTECT_VERSION) {
    try { statusDropdown_(sh); guardActionSheet_(sh); props.setProperty('actionGuard', PROTECT_VERSION); } catch (e) { /* 잠금·선택 목록은 보조 */ }
  }
  return sh;
}

/** _조치기록 칸 이름 → 열 번호 (1부터) */
function actionCols_(sh) {
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var cols = {};
  head.forEach(function (h, i) { var k = dc_str(h); if (k && !cols[k]) cols[k] = i + 1; });
  return cols;
}

function readActions_(ss) {
  var sh = ss.getSheetByName(ACTION_TAB);
  if (!sh) return [];
  sh = actionSheet_(); // 예전 모양이면 «확인» 체크박스 등 빠진 칸을 채운다
  if (sh.getLastRow() < 2) return [];
  return dc_groupActions(sh.getRange(1, 1, sh.getLastRow(), Math.max(1, sh.getLastColumn())).getValues());
}

/** 그 칸의 조치 기록 행 (시트 행 번호, 없으면 -1) 과 상태 */
function findAction_(sh, tab, date, label) {
  var n = sh.getLastRow();
  if (n < 2) return { row: -1, status: '' };
  var c = actionCols_(sh);
  var rows = sh.getRange(2, 1, n - 1, Math.max(1, sh.getLastColumn())).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (dc_str(r[c['점검표'] - 1]) === tab && dc_dateStr(r[c['날짜'] - 1]) === date && dc_str(r[c['항목'] - 1]) === dc_str(label)) return { row: i + 2, status: dc_str(r[c['상태'] - 1]) };
  }
  return { row: -1, status: '' };
}

/** 상태 칸 색: 조치 필요 = 빨강, 조치 완료 = 초록 */
function paintStatus_(sh, row, status) {
  var c = actionCols_(sh);
  sh.getRange(row, c['상태']).setValue(status).setFontWeight('bold')
    .setBackground(status === ST_OPEN ? BAD_COLOR : status === ST_DONE ? DONE_COLOR : null)
    .setFontColor(status === ST_OPEN ? BAD_FONT : null);
}

/** 입력값 칸 색: bad = 조치 필요(빨강), done = 조치 완료(초록), 그 밖에는 사진이 있으면 주황 */
function paintValue_(cell, state, hasPhoto) {
  if (state === 'bad') cell.setBackground(BAD_COLOR).setFontColor(BAD_FONT).setFontWeight('bold');
  else if (state === 'done') cell.setBackground(DONE_COLOR).setFontColor(null).setFontWeight('normal');
  else cell.setBackground(hasPhoto ? PHOTO_COLOR : LOCKED_MAIN).setFontColor(null).setFontWeight('normal');
}

/**
 * 기준을 벗어난 값을 조치 기록에 올리거나(조치 필요), 조치 내용이 있으면 완료로 바꾼다.
 * 돌려주는 값: 'bad' | 'done'
 */
function recordBad_(info) {
  var sh = actionSheet_();
  var c = actionCols_(sh);
  var f = findAction_(sh, info.tab, info.date, info.label);
  var action = dc_str(info.action);
  var setText = function (row, name, v) { if (c[name]) sh.getRange(row, c[name]).setNumberFormat('@').setValue(String(v === null || v === undefined ? '' : v)); };
  if (f.row < 0) {
    var st = action ? ST_DONE : ST_OPEN;
    var row = Math.max(2, sh.getLastRow() + 1);
    setText(row, '날짜', info.date);
    setText(row, '점검표', info.tab);
    setText(row, '번호', info.no || '');
    setText(row, '항목', info.label);
    setText(row, '값', info.value);
    setText(row, '기준', info.crit || '');
    setText(row, '특이사항', info.remark || '');
    setText(row, '조치 내용', action);
    setText(row, '조치자', action ? info.by || '' : '');
    setText(row, '조치 시각', action ? info.stamp : '');
    setText(row, '점검자', info.inspector || '');
    setText(row, '발견 시각', info.stamp);
    paintStatus_(sh, row, st);
    return action ? 'done' : 'bad';
  }
  if (info.remark) setText(f.row, '특이사항', info.remark);
  if (action) {
    setText(f.row, '조치 내용', action);
    setText(f.row, '조치자', info.by || '');
    setText(f.row, '조치 시각', info.stamp);
    paintStatus_(sh, f.row, ST_DONE);
    return 'done';
  }
  return f.status === ST_DONE ? 'done' : 'bad';
}

/** 점검표 탭의 그 칸을 조치 상태에 맞게 칠하고 메모를 고친다 */
function paintMain_(tab, date, label, state, actionLine) {
  var sh = SpreadsheetApp.getActive().getSheetByName(tab);
  if (!sh) return;
  var rs = readSheet_(sh, Number(String(date).slice(0, 4)));
  var blk = dc_block(rs.L, date);
  var r = dc_findRow(dc_labels(rs.grid, rs.L), label, rs.L.hr + 1);
  if (!blk || r < 0) return;
  var it = null;
  rs.data.items.forEach(function (x) { if (x.label === dc_str(label)) it = x; });
  var crit = it ? dc_itemKind(it).crit : '';
  var cell = sh.getRange(r + 1, blk.v + 1);
  var photoCount = blk.ph >= 0 ? Number(rs.grid[r][blk.ph]) || 0 : 0;
  paintValue_(cell, state, photoCount > 0);
  if (blk.rm < 0) return;
  var remark = dc_str(rs.grid[r][blk.rm]);
  var old = String(cell.getNote() || '');
  if (state === 'bad') old = old.split('\n').filter(function (l) { return l.charAt(0) !== '✔'; }).join('\n'); // 확인을 풀면 조치 표시도 지운다
  cell.setNote(dc_cellNote(remark, photoCount, old, crit || true, actionLine || ''));
}

/**
 * «_조치기록»의 «상태» 선택: 조치 내용을 적고 «조치 완료»를 고르면 점검표 칸이 초록으로.
 * «조치 필요»로 되돌리면 다시 빨강. 조치 내용이 비어 있으면 «조치 필요»로 되돌린다.
 */
function confirmAction_(sh, row, on) {
  var c = actionCols_(sh);
  var get = function (name) { return c[name] ? dc_str(sh.getRange(row, c[name]).getValue()) : ''; };
  var tab = get('점검표'), date = c['날짜'] ? dc_dateStr(sh.getRange(row, c['날짜']).getValue()) : '', label = get('항목');
  if (!tab || !date || !label) return;
  var ss = SpreadsheetApp.getActive();
  if (on) {
    var text = get('조치 내용');
    if (!text) {
      paintStatus_(sh, row, ST_OPEN);
      ss.toast('«조치 내용»을 먼저 적고 «조치 완료»를 고르세요.', 'DayByCheck', 5);
      return;
    }
    var stamp = stamp_();
    if (!get('조치 시각') && c['조치 시각']) sh.getRange(row, c['조치 시각']).setNumberFormat('@').setValue(stamp);
    var by = get('조치자'), at = get('조치 시각') || stamp, after = get('조치 후 값');
    paintStatus_(sh, row, ST_DONE);
    paintMain_(tab, date, label, 'done', '조치: ' + text + (after ? ' (조치 후 ' + after + ')' : '') + ' · ' + (by ? by + ' ' : '') + at);
    appendRows_(hiddenSheet_(LOG_TAB, LOG_HEADER), [[stamp, '조치 확인', tab, date, label, text, '', '', by]]);
    ss.toast(label + ' 조치를 확인했습니다. 점검표 칸이 초록으로 바뀌었습니다.', 'DayByCheck', 4);
  } else {
    paintStatus_(sh, row, ST_OPEN);
    paintMain_(tab, date, label, 'bad', '');
    appendRows_(hiddenSheet_(LOG_TAB, LOG_HEADER), [[stamp_(), '조치 확인 취소', tab, date, label, '', '', '', '']]);
  }
}

/** 시트에서 «_조치기록»의 «상태»를 고칠 때 (설치형 트리거 — 주인 권한으로 실행되어 잠긴 칸도 칠할 수 있다) */
function onActionEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet();
    if (sh.getName() !== ACTION_TAB || e.range.getRow() < 2 || e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1) return;
    var c = actionCols_(sh);
    if (e.range.getColumn() !== c['상태']) return;
    var v = dc_str(e.range.getValue());
    if (v !== ST_DONE && v !== ST_OPEN) return;
    var lock = LockService.getDocumentLock();
    lock.waitLock(20000);
    try {
      confirmAction_(sh, e.range.getRow(), v === ST_DONE);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    SpreadsheetApp.getActive().toast(String((err && err.message) || err), 'DayByCheck 오류', 6);
  }
}

/**
 * 기준을 벗어났는데 아직 _조치기록 에 없는 값(이 기능 전에 저장했거나 시트에서 직접 입력한 값)을 찾아
 * «조치 필요»로 올리고 칸을 빨갛게 한다. 동기화(읽기) 때마다 확인하며, 이미 올라간 것은 건너뛴다.
 */
function flagMissing_(ss, tabs) {
  var todo = [];
  var have = {};
  readActions_(ss).forEach(function (a) { have[a.tab + dc_SEP + a.date + dc_SEP + a.label] = true; });
  tabs.forEach(function (t) {
    if (t.lite || !t.items) return;
    t.items.forEach(function (it) {
      var k = dc_itemKind(it);
      Object.keys(it.values).forEach(function (date) {
        if (!dc_isBadAt(k, it.values, date, it.values[date]) || have[t.tab + dc_SEP + date + dc_SEP + it.label]) return;
        todo.push({ tab: t.tab, date: date, it: it, k: k });
      });
    });
  });
  if (!todo.length) return;
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var stamp = stamp_();
    var byTab = {};
    todo.forEach(function (x) { (byTab[x.tab] = byTab[x.tab] || []).push(x); });
    Object.keys(byTab).forEach(function (tab) {
      var sh = ss.getSheetByName(tab);
      if (!sh) return;
      var rs = readSheet_(sh, Number(byTab[tab][0].date.slice(0, 4)));
      var labels = dc_labels(rs.grid, rs.L);
      byTab[tab].forEach(function (x) {
        var blk = dc_block(rs.L, x.date);
        var r = dc_findRow(labels, x.it.label, rs.L.hr + 1);
        if (!blk || r < 0) return;
        var remark = blk.rm >= 0 ? dc_str(rs.grid[r][blk.rm]) : (x.it.memos && x.it.memos[x.date]) || '';
        var st = recordBad_({ tab: tab, date: x.date, no: x.it.no, label: x.it.label, value: x.it.values[x.date], crit: x.k.crit, remark: remark, inspector: '', stamp: stamp });
        var cell = sh.getRange(r + 1, blk.v + 1);
        var photoCount = blk.ph >= 0 ? Number(rs.grid[r][blk.ph]) || 0 : 0;
        paintValue_(cell, st, photoCount > 0 || !!(x.it.photos && x.it.photos[x.date]));
        if (blk.rm >= 0) cell.setNote(dc_cellNote(remark, photoCount, cell.getNote(), x.k.crit || true, ''));
      });
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * 조치 입력: 기준을 벗어난 칸에 조치 내용을 남긴다 (사진 선택).
 * 시트 칸은 초록으로 바뀌고 메모에 «✔ 조치 …», _조치기록 은 «조치 완료».
 */
function act_(b) {
  var action = dc_str(b.text); // 조치 내용 (b.action 은 요청 종류 «act»)
  if (!action) throw new Error('조치 내용을 입력하세요');
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName(b.tab);
    if (!sh) throw new Error('시트에 "' + b.tab + '" 탭이 없습니다');
    var rs = readSheet_(sh, Number(String(b.date).slice(0, 4)));
    var grid = rs.grid, L = rs.L;
    var blk = dc_block(L, b.date);
    if (!blk) throw new Error('그 날짜의 기록이 없습니다');
    var r = dc_findRow(dc_labels(grid, L), b.label, L.hr + 1);
    if (r < 0) throw new Error('시트에 "' + b.label + '" 항목이 없습니다');
    var it = null;
    rs.data.items.forEach(function (x) { if (x.label === dc_str(b.label)) it = x; });
    var k = it ? dc_itemKind(it) : { crit: '' };
    var stamp = stamp_();
    var by = dc_str(b.inspector);
    var line = action + ' · ' + (by ? by + ' ' : '') + stamp;
    var cell = sh.getRange(r + 1, blk.v + 1);
    var numbered = (it && it.no ? it.no + ' ' : '') + dc_str(b.label);

    var uploaded = [];
    var photoCount = Number(grid[r][blk.ph]) || 0;
    if (b.photos && b.photos.length) {
      var res = savePhotos_(b.tab, b.date, numbered, b.photos);
      uploaded = res.saved;
      if (blk.ph >= 0) {
        photoCount = res.count;
        sh.getRange(r + 1, blk.ph + 1)
          .setRichTextValue(SpreadsheetApp.newRichTextValue().setText(String(res.count)).setLinkUrl(res.link).build())
          .setHorizontalAlignment('center');
      }
      try {
        logPhotos_(b.photos.map(function (p, i) { return { date: b.date, time: b.time || '', tab: b.tab, label: numbered, value: grid[r][blk.v], note: '조치: ' + action, inspector: by, url: res.saved[i].url, thumb: p.thumb }; }));
      } catch (e) { /* 사진 기록 탭은 보조 */ }
    }
    recordBad_({ tab: b.tab, date: b.date, no: it && it.no, label: dc_str(b.label), value: grid[r][blk.v], crit: k.crit, action: action, by: by, stamp: stamp });
    paintValue_(cell, 'done', photoCount > 0);
    var remark = blk.rm >= 0 ? dc_str(grid[r][blk.rm]) : '';
    cell.setNote(dc_cellNote(remark, photoCount, cell.getNote(), k.crit || true, '조치: ' + line));
    appendRows_(hiddenSheet_(LOG_TAB, LOG_HEADER), [[stamp, '조치', b.tab, b.date, dc_str(b.label), action, '', '', by]]);
    return { ok: true, photos: uploaded };
  } finally {
    lock.releaseLock();
  }
}

/* ───────────── 시트 보호 ───────────── */

/**
 * 기록 칸(날짜 칸 전체)을 «보호된 범위(경고)»로 건다.
 *  - 시트에서 이 칸을 고치거나 이 칸이 들어 있는 행·열을 지우려 하면 구글 시트가 경고를 띄웁니다. (주인 포함)
 *  - 점검사항·단위·기준·필수 칸과 제목 줄은 보호하지 않아서, 항목을 고치는 일은 그대로 할 수 있습니다.
 *  - 이 스크립트가 쓰는 값은 경고 없이 들어갑니다.
 */
function ensureProtection_(sh) {
  var L = readSheet_(sh).L;
  var startRow = L.hr + 2, startCol = L.def + 1;
  var rows = sh.getMaxRows() - startRow + 1;
  var cols = sh.getMaxColumns() - startCol + 1;
  if (rows < 1 || cols < 1) return;
  guardRange_(sh, startRow, startCol, rows, cols, '');
  var endCol = 0;
  L.blocks.forEach(function (b) { if (b.end + 1 > endCol) endCol = b.end + 1; });
  if (endCol >= startCol) shadeLocked_(sh, startRow, startCol, endCol);
}

/** 점검표 탭의 기록 칸(날짜 칸, 점검 항목 줄까지)을 연한 회색으로. 색이 있는 칸(조치 필요·완료·사진)은 건드리지 않는다 */
function shadeLocked_(sh, startRow, startCol, endCol) {
  var nr = sh.getLastRow() - startRow + 1, nc = endCol - startCol + 1;
  if (nr < 1 || nc < 1) return;
  var rng = sh.getRange(startRow, startCol, nr, nc);
  var bgs = rng.getBackgrounds();
  var changed = false;
  bgs = bgs.map(function (row) {
    return row.map(function (b) {
      var x = String(b || '').toLowerCase();
      if (x === '' || x === '#ffffff' || x === 'white') { changed = true; return LOCKED_MAIN; }
      return b;
    });
  });
  if (changed) rng.setBackgrounds(bgs);
}

/** 주인만 수정 가능하게 (다른 편집자·도메인 수정 권한을 뺀다) */
function ownerOnly_(p) {
  var me = Session.getEffectiveUser();
  var email = me && me.getEmail();
  if (!email) return; // 주인을 알 수 없으면 편집자를 건드리지 않는다
  p.addEditor(me);
  var others = p.getEditors().filter(function (e) { return e.getEmail() !== email; });
  if (others.length) p.removeEditors(others);
  if (p.canDomainEdit()) p.setDomainEdit(false);
}

/**
 * 범위 잠금 두 겹: ① 경고창(주인도 «수정하시겠습니까?»를 본다) ② 주인만 수정(다른 사람은 고칠 수 없다).
 * tag 로 같은 탭 안의 여러 범위를 구분한다. 이미 충분히 덮고 있으면 그대로 둔다.
 */
function guardRange_(sh, row, col, nr, nc, tag) {
  [[PROTECT_DESC + tag, true], [PROTECT_STRICT + tag, false]].forEach(function (d) {
    var prots = sh.getProtections(SpreadsheetApp.ProtectionType.RANGE);
    for (var i = 0; i < prots.length; i++) {
      if (prots[i].getDescription() !== d[0]) continue;
      var r = prots[i].getRange();
      if (r.getRow() === row && r.getColumn() === col && r.getNumRows() >= nr && r.getNumColumns() >= nc) return;
      prots[i].remove();
    }
    var p = sh.getRange(row, col, nr, nc).protect();
    p.setDescription(d[0]);
    if (d[1]) p.setWarningOnly(true);
    else ownerOnly_(p);
  });
}

/** _조치기록: 제목 줄과 고정 칸(날짜·값·기준·점검자 …)을 잠그고, 상태·조치 내용·조치 후 값·조치자만 적을 수 있게 */
function guardActionSheet_(sh) {
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(dc_str);
  var rows = sh.getMaxRows() - 1;
  guardRange_(sh, 1, 1, 1, head.length, ' · 조치기록 제목');
  if (rows < 1) return;
  var runs = [], start = -1;
  for (var c = 0; c <= head.length; c++) {
    var locked = c < head.length && ACTION_LOCKED.indexOf(head[c]) >= 0;
    if (locked && start < 0) start = c;
    if (!locked && start >= 0) { runs.push([start, c - start]); start = -1; }
  }
  runs.forEach(function (r) {
    guardRange_(sh, 2, r[0] + 1, rows, r[1], ' · 조치기록 ' + head[r[0]]);
    sh.getRange(2, r[0] + 1, rows, r[1]).setBackground(LOCKED_COLOR); // 노랑 = 입력하지 않는 칸
  });
}

/** «상태» 칸: 선택 목록 (조치 필요 / 조치 완료). 고르면 점검표 칸 색이 바뀐다 */
function statusDropdown_(sh) {
  var c = actionCols_(sh);
  if (!c['상태'] || sh.getMaxRows() < 2) return;
  var rule = SpreadsheetApp.newDataValidation().requireValueInList([ST_OPEN, ST_DONE, ST_CLEARED], true).setAllowInvalid(false)
    .setHelpText('«조치 완료»를 고르면 점검표 칸이 초록으로 바뀝니다. 먼저 «조치 내용»을 적으세요.').build();
  sh.getRange(2, c['상태'], sh.getMaxRows() - 1, 1).setDataValidation(rule);
}

/** «상태» 칸을 고치면 주인 권한으로 처리하는 트리거 (잠긴 점검표 칸도 칠할 수 있게). 없으면 만든다 */
function ensureEditTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'onActionEdit'; });
  if (!has) ScriptApp.newTrigger('onActionEdit').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
}

/** 숨김 장부 탭은 시트 주인만 고칠 수 있게 잠근다 */
function lockSheet_(sh) {
  var ps = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  for (var i = 0; i < ps.length; i++) if (ps[i].getDescription() === PROTECT_DESC) return;
  var p = sh.protect();
  p.setDescription(PROTECT_DESC);
  var me = Session.getEffectiveUser();
  p.addEditor(me);
  p.removeEditors(p.getEditors().filter(function (e) { return e.getEmail() !== me.getEmail(); }));
  if (p.canDomainEdit()) p.setDomainEdit(false);
}

function protectAll_(ss) {
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (name === ACTION_TAB) { statusDropdown_(sh); guardActionSheet_(sh); } // 상태·조치 내용은 적을 수 있어야 한다
    else if (name.charAt(0) === '_') lockSheet_(sh);
    else if (!sh.isSheetHidden()) ensureProtection_(sh);
  });
}

function protect_() {
  var ss = SpreadsheetApp.getActive();
  hiddenSheet_(LOG_TAB, LOG_HEADER);
  hiddenSheet_(CORR_TAB, CORR_HEADER);
  protectAll_(ss);
  return { ok: true };
}

/* ───────────── 기록 검사 (장부 ↔ 시트 비교) ───────────── */

function readLogRows_(sh) {
  return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADER.length).getValues() : [];
}

/** 기본은 최근 3개월 탭만 검사 (all: true 면 전체 기간) */
function verifyTabs_(ss, all) {
  var d = new Date();
  var tabs = readTabs_(ss, all ? null : dc_recentFrom(d.getFullYear(), d.getMonth() + 1));
  var skip = {};
  tabs.forEach(function (t) { if (t.lite) skip[t.tab] = true; });
  return { tabs: tabs.filter(function (t) { return !t.lite; }), skip: skip };
}

function verify_(b) {
  var ss = SpreadsheetApp.getActive();
  var rows = readLogRows_(hiddenSheet_(LOG_TAB, LOG_HEADER));
  var vt = verifyTabs_(ss, !!(b && b.all));
  var r = dc_verify(vt.tabs, rows, vt.skip);
  return { ok: true, at: stamp_(), checked: r.checked, findings: r.findings };
}

function approvedCriteria_(tab, label) {
  var sh = SpreadsheetApp.getActive().getSheetByName(APPROVED_TAB);
  if (!sh) return '';
  var rows = readApprovedRows_(sh);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === tab && String(rows[i][1]).trim() === label) return String(rows[i][2] || '');
  return '';
}

/** 되돌리기: 장부에 남은 값으로 시트를 복구한다. 성공하면 장부에 남길 줄을, 못 하면 null 을 돌려준다. */
function restoreFinding_(ss, f, rows, stamp, reason, by) {
  var sh = ss.getSheetByName(f.tab);
  if (!sh) return null;
  var year = f.date && f.date !== '*' ? Number(String(f.date).slice(0, 4)) : new Date().getFullYear();
  var rs = readSheet_(sh, year);
  var grid = rs.grid, L = rs.L;
  var labels = dc_labels(grid, L);
  var first = L.hr + 1;
  var exp = dc_expectedMap(rows);

  if (f.kind === 'changed' || f.kind === 'deleted') {
    var blk = dc_block(L, f.date);
    var r = dc_findRow(labels, f.label, first);
    if (!blk || r < 0) return null;
    sh.getRange(r + 1, blk.v + 1).setValue(dc_cast(f.expected));
    return [[stamp, '복구', f.tab, f.date, f.label, f.expected, f.actual === undefined ? '' : f.actual, reason, by]];
  }
  if (f.kind === 'rowDeleted') {
    var at = dc_findRow(labels, SPECIAL_INSPECTOR, first);
    var rowNo = at < 0 ? grid.length + 1 : at + 1; // 점검자 행 바로 위 (원래 위치는 알 수 없음)
    sh.insertRowBefore(rowNo);
    sh.getRange(rowNo, L.lc + 1).setValue(f.label);
    var sc = dc_splitCriteria(L, approvedCriteria_(f.tab, f.label));
    if (L.cols.crit >= 0) sh.getRange(rowNo, L.cols.crit + 1).setValue(sc.crit);
    if (L.cols.req >= 0) sh.getRange(rowNo, L.cols.req + 1).setValue(sc.req ? 'Y' : 'N');
    if (L.cols.photo >= 0) sh.getRange(rowNo, L.cols.photo + 1).setValue(sc.photo ? 'Y' : 'N');
    (f.dates || []).forEach(function (d) {
      var b2 = dc_block(L, d);
      var e = exp[f.tab + dc_SEP + d + dc_SEP + f.label];
      if (b2 && e && e.v !== '') sh.getRange(rowNo, b2.v + 1).setValue(dc_cast(e.v));
    });
    return [[stamp, '복구', f.tab, '*', f.label, '', '', reason, by]];
  }
  if (f.kind === 'dateDeleted') {
    if (dc_block(L, f.date)) return null;
    insertBlock_(sh, L, f.date);
    rs = readSheet_(sh, year);
    var blk2 = dc_block(rs.L, f.date);
    if (!blk2) return null;
    var labels2 = dc_labels(rs.grid, rs.L);
    (f.cells || []).forEach(function (c) {
      var rr = dc_findRow(labels2, c.label, rs.L.hr + 1);
      if (rr >= 0 && c.value !== '') sh.getRange(rr + 1, blk2.v + 1).setValue(dc_cast(c.value));
    });
    return [[stamp, '복구', f.tab, f.date, '*', '', '', reason, by]];
  }
  return null; // 삭제된 탭 등은 구글 시트의 «버전 기록»으로 복원
}

/** 검사 결과 처리: mode 'restore'(장부 값으로 되돌림) 또는 'accept'(시트 값을 인정, 사유 필수) */
function resolve_(b) {
  if (ADMIN_PIN && String(b.pin || '') !== ADMIN_PIN) throw new Error('승인 비밀번호가 맞지 않습니다');
  var mode = b.mode === 'restore' ? 'restore' : 'accept';
  var reason = String(b.reason || '').trim();
  if (mode === 'accept' && !reason) throw new Error('인정 사유를 입력하세요');
  if (!reason) reason = '시트에서 직접 바뀐 값을 장부의 값으로 되돌림';
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    var logSh = hiddenSheet_(LOG_TAB, LOG_HEADER);
    var rows = readLogRows_(logSh);
    var vt = verifyTabs_(ss, !!b.all);
    var current = dc_verify(vt.tabs, rows, vt.skip).findings;
    var stamp = stamp_(), by = b.inspector || '';
    var out = [], done = 0, skipped = 0;
    (b.items || []).forEach(function (want) {
      var f = dc_findFinding(current, want);
      var res = !f ? null : mode === 'accept' ? dc_acceptRows(f, stamp, reason, by) : restoreFinding_(ss, f, rows, stamp, reason, by);
      if (!res) { skipped++; return; }
      out = out.concat(res);
      done++;
    });
    appendRows_(logSh, out);
    return { ok: true, done: done, skipped: skipped };
  } finally {
    lock.releaseLock();
  }
}

function folder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/**
 * 사진 저장: 드라이브 «사진 폴더 / 탭 / 날짜 항목» 폴더에.
 * 돌려주는 값: { saved: [{ id, url }], count: 그 폴더의 사진 수, link: 1장이면 그 사진, 2장 이상이면 폴더 주소 }
 */
function savePhotos_(tab, date, label, photos) {
  var clean = String(label).replace(/[\\/:*?"<>|]/g, '');
  var folder = folder_(folder_(folder_(DriveApp.getRootFolder(), PHOTO_FOLDER), tab), date + ' ' + clean);
  var saved = photos.map(function (p) {
    var mime = p.mime || 'image/jpeg'; // 사진(jpeg)·서명(png)·음성 메모(webm/mp4)
    var ext = /png/.test(mime) ? '.png' : /webm/.test(mime) ? '.webm' : /mp4|m4a|aac/.test(mime) ? '.m4a' : /ogg/.test(mime) ? '.ogg' : '.jpg';
    var name = date + '_' + clean + '_' + (/^audio/.test(mime) ? '음성_' : '') + String(p.id).slice(0, 6) + ext;
    var f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(p.data), mime, name));
    return { id: p.id, url: f.getUrl() };
  });
  var files = [], it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  return { saved: saved, count: files.length, link: files.length === 1 ? files[0].getUrl() : folder.getUrl() };
}

/* ───────────── 순수 함수 (앱 개발용 가짜 서버와 공유) ───────────── */

function dc_isDate(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }

function dc_pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }

/** 날짜 칸 값 → 'yyyy-MM-dd' (날짜가 아니면 null) */
function dc_normDate(v, fmt, year) {
  if (dc_isDate(v)) return fmt(v);
  var s = String(v === null || v === undefined ? '' : v).trim();
  var m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/);
  if (m) return m[1] + '-' + dc_pad(m[2]) + '-' + dc_pad(m[3]);
  m = s.match(/^(\d{1,2})\s*[/.월-]\s*(\d{1,2})\s*[.일]?$/);
  if (m) return year + '-' + dc_pad(m[1]) + '-' + dc_pad(m[2]);
  return null;
}

function dc_str(v) { return String(v === null || v === undefined ? '' : v).trim(); }

/** 날짜 칸 값 → «yyyy-MM-dd» (시트가 날짜로 바꿔 둔 값도, 글자도) */
function dc_dateStr(v) {
  if (dc_isDate(v)) return v.getFullYear() + '-' + dc_pad(v.getMonth() + 1) + '-' + dc_pad(v.getDate());
  return dc_normDate(v, function (d) { return dc_dateStr(d); }, new Date().getFullYear()) || dc_str(v);
}

/** 제목 칸 비교용: 띄어쓰기를 뺀 글자 */
function dc_h(v) { return dc_str(v).replace(/\s+/g, ''); }

/** 필수값·사진 칸의 «예» 표시 (Y, O, 예, 필수, ✓ …) */
/** 번호 칸 → «01» 같은 글자 (숫자면 두 자리로 맞춤, 글자면 그대로. 예: 1 → 01, A-3 → A-3) */
function dc_no(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.floor(v) === v && v >= 0 && v < 10 ? '0' + v : String(v);
  var t = dc_str(v);
  return /^\d$/.test(t) ? '0' + t : t;
}

function dc_flag(v) { return /^(y|yes|o|예|필수|true|v|✓|✔|●)$/i.test(dc_str(v)); }

/** 날짜 칸 묶음의 첫 칸 제목 («입력값», 예전 시트는 «입력») */
function dc_isValueHead(v) { var h = dc_h(v); return h === '입력값' || h === '입력'; }

/** «입력방식» 칸에서 고를 수 있는 것 (시트에서 칸을 누르면 펼쳐지는 목록) */
var DC_TYPES = ['숫자', '선택', '여러 개 선택', '점수', '날짜', '누적 숫자', 'QR', '서명', '메모', '사진'];

/** 쉼표·줄바꿈·빗금으로 나눈 값들 */
function dc_list(s) { return dc_str(s).split(/[,\n\/·]/).map(dc_str).filter(function (x) { return x; }); }

/**
 * 시트의 «입력방식 · 선택값 · 정상 기준» 칸 → 기준 묶음 글 (앱·스크립트가 읽는 한 가지 글)
 *   숫자 · 100~150 → «100~150»          선택 · on, off · on → «on/off»
 *   점수 · 1,2,3,4,5 · 3 이상 → «1~5점, 3 이상»   여러 개 선택 · 누수, 파손 → «복수: 누수/파손»
 *   날짜 · 30일 전 경고 → «기한 30일»   누적 숫자 · 사용량 500 이하 → «누적, 사용량 500 이하»
 *   QR · PUMP-01 → «QR: PUMP-01»      서명 → «서명»      메모 → «»
 */
function dc_buildCrit(type, vals, crit) {
  var t = dc_h(type).toLowerCase(), v = dc_list(vals);
  if (t === '숫자') return crit;
  if (t === '누적숫자') return '누적' + (crit ? ', ' + crit : '');
  if (t === '점수') {
    var nums = v.map(dc_num).filter(function (n) { return n !== null; });
    var from = nums.length ? Math.min.apply(null, nums) : 1, to = nums.length ? Math.max.apply(null, nums) : 5;
    return from + '~' + to + '점' + (crit ? ', ' + crit : '');
  }
  if (t === '날짜') {
    var dm = crit.match(/(\d+)\s*일/);
    if (dm) return '기한 ' + dm[1] + '일';
    return /기한|경고|만료|유효/.test(crit) ? '기한' : '날짜';
  }
  if (t === '여러개선택') return '복수: ' + v.filter(function (o) { return !dc_isNA(o); }).join('/');
  if (t === 'qr') return 'QR' + ((crit || v[0]) ? ': ' + (crit || v[0]) : '');
  if (t === '서명') return '서명';
  if (t === '메모') return '';
  if (t === '사진') return '사진';
  if (t === '선택') {
    if (!v.length) return crit;
    var normal = dc_list(crit).filter(function (o) { return v.indexOf(o) >= 0; });
    if (!normal.length) normal = [v[0]];
    var real = normal.filter(function (o) { return !dc_isNA(o); });
    if (real.length <= 1) {
      var first = real[0] || v[0];
      return [first].concat(v.filter(function (o) { return o !== first; })).join('/');
    }
    return v.join('/') + '; 정상: ' + normal.join(', ');
  }
  return crit;
}

/** 새 날짜에 만드는 칸 (두 줄 제목 시트에 날짜 칸이 하나도 없을 때) */
var DC_SUB_DEFAULT = ['입력값', '특이사항', '사진저장'];

/**
 * 시트 모양 읽기 — 칸 위치가 아니라 칸 이름으로 찾는다. 열 순서를 바꾸거나 열을 더 넣어도 된다.
 *
 *  두 줄 제목 (기본 양식)
 *    1행:            │    │      │       │        │ 11/11(3칸 합침)          │ 11/12 …
 *    2행: 번호 │ 점검사항 │ 단위 │ 기준 │ 필수값 지정 │ 입력값 │ 특이사항 │ 사진저장 │ 입력값 …
 *  한 줄 제목 (예전 양식): 1행 «점검사항 │ 기준 │ 11/11 │ 11/12 …», 날짜마다 1칸
 *
 * 돌려주는 값 (행·열 번호는 0부터)
 *  { hr: 제목 행, dr: 날짜 행, lc: 점검사항 열, cols: { no, unit, crit, req, photo } (없으면 -1),
 *    def: 날짜 칸이 시작하는 열, two: 두 줄 제목인지,
 *    blocks: [{ date, start, end, v: 입력값 열, rm: 특이사항 열, ph: 사진 열 }] (열 순서), sub: 새 날짜에 만들 칸 이름 }
 */
function dc_layout(grid, fmt, year) {
  var hr = -1, lc = 0, r, c;
  for (r = 0; r < Math.min(grid.length, 6) && hr < 0; r++) {
    var row = grid[r] || [];
    for (c = 0; c < row.length; c++) {
      if (/^(점검사항|점검항목|항목)$/.test(dc_h(row[c]))) { hr = r; lc = c; break; }
    }
  }
  if (hr < 0) hr = 0; // 제목이 없으면 1행 제목, A열 점검사항으로 본다
  var W = 0;
  grid.forEach(function (row) { if (row && row.length > W) W = row.length; });
  var head = grid[hr] || [];
  var L = { hr: hr, dr: hr, lc: lc, cols: { no: -1, unit: -1, crit: -1, req: -1, photo: -1, type: -1, vals: -1 }, def: W, two: hr > 0, blocks: [], sub: [] };
  var lastHead = lc, headDates = false, headInput = false;
  for (c = lc + 1; c < W; c++) {
    if (dc_h(head[c]) !== '') lastHead = c;
    if (dc_isValueHead(head[c])) headInput = true;
    else if (dc_normDate(head[c], fmt, year)) headDates = true;
  }
  if (L.two && headDates && !headInput) L.two = false; // 맨 위에 제목 줄만 따로 있는 한 줄 제목 시트

  if (L.two) {
    // 날짜마다 «입력값»으로 시작하는 칸 묶음. 날짜는 바로 윗줄(합친 칸이면 맨 왼쪽 칸)에 있다
    L.dr = hr - 1;
    var drow = grid[L.dr] || [];
    var vcols = [];
    for (c = lc + 1; c < W; c++) if (dc_isValueHead(head[c])) vcols.push(c);
    L.def = vcols.length ? vcols[0] : lastHead + 1;
    vcols.forEach(function (v, i) {
      var bound = i + 1 < vcols.length ? vcols[i + 1] : W;
      var end = v;
      while (end + 1 < bound && dc_h(head[end + 1]) !== '') end++;
      var b = { date: null, start: v, end: end, v: v, rm: -1, ph: -1 };
      for (var k = v; k <= end; k++) {
        var h = dc_h(head[k]);
        if (k > v && b.rm < 0 && /특이|비고|메모/.test(h)) b.rm = k;
        else if (k > v && b.ph < 0 && /사진/.test(h)) b.ph = k;
        if (!b.date) b.date = dc_normDate(drow[k], fmt, year);
      }
      if (i === vcols.length - 1 || !L.sub.length) L.sub = head.slice(v, end + 1).map(dc_str);
      if (b.date) L.blocks.push(b); // 날짜가 비어 있는 칸 묶음은 건너뛴다
    });
    if (!L.sub.length) L.sub = DC_SUB_DEFAULT.slice();
  } else {
    for (c = lc + 1; c < W; c++) {
      var d = dc_normDate(head[c], fmt, year);
      if (!d) continue;
      if (L.def === W) L.def = c;
      L.blocks.push({ date: d, start: c, end: c, v: c, rm: -1, ph: -1 });
    }
    if (L.def === W) L.def = lastHead + 1;
  }

  for (c = 0; c < L.def; c++) {
    if (c === lc) continue;
    var hh = dc_h(head[c]);
    if (L.cols.no < 0 && /^(번호|순번|no\.?)$/i.test(hh)) L.cols.no = c;
    else if (L.cols.unit < 0 && /^단위/.test(hh)) L.cols.unit = c;
    else if (L.cols.type < 0 && /^(입력방식|입력형식|방식|유형)$/.test(hh)) L.cols.type = c;
    else if (L.cols.vals < 0 && /^(선택값|선택지|입력항목|보기)$/.test(hh)) L.cols.vals = c;
    else if (L.cols.crit < 0 && (/^기준/.test(hh) || /기준$/.test(hh))) L.cols.crit = c;
    else if (L.cols.photo < 0 && /^사진/.test(hh)) L.cols.photo = c;
    else if (L.cols.req < 0 && /필수/.test(hh)) L.cols.req = c;
  }
  return L;
}

/** 그 날짜의 칸 묶음 (없으면 null) */
function dc_block(L, date) {
  for (var i = 0; i < L.blocks.length; i++) if (L.blocks[i].date === date) return L.blocks[i];
  return null;
}

/** 새 날짜 칸을 넣을 자리: 이 열 바로 뒤 (날짜 순서에 맞게) */
function dc_insertAfter(L, date) {
  var after = L.def - 1;
  L.blocks.forEach(function (b) { if (b.date < date && b.end > after) after = b.end; });
  return after;
}

/** 점검사항 열의 글자들 */
function dc_labels(grid, L) {
  return grid.map(function (row) { return dc_str((row || [])[L.lc]); });
}

/** 기준 묶음 글: 기준 + «필수» + «사진» (앱·확정본이 이 글 하나로 항목 설정을 비교한다) */
function dc_criteria(L, row) {
  var parts = [];
  var crit = L.cols.crit >= 0 ? dc_str(row[L.cols.crit]) : '';
  var type = L.cols.type >= 0 ? dc_str(row[L.cols.type]) : '';
  if (type) {
    var wantPhoto = /사진|📷/.test(crit) && dc_h(type) !== '사진';
    crit = dc_buildCrit(type, L.cols.vals >= 0 ? dc_str(row[L.cols.vals]) : '', crit.replace(/,?\s*(사진|📷)\s*/g, ' ').trim());
    if (wantPhoto && !/사진/.test(crit)) crit = crit ? crit + ', 사진' : '사진';
  }
  if (crit) parts.push(crit);
  if (L.cols.req >= 0 && dc_flag(row[L.cols.req]) && !/필수/.test(crit)) parts.push('필수');
  if (L.cols.photo >= 0 && dc_flag(row[L.cols.photo]) && !/사진|📷/.test(crit)) parts.push('사진');
  return parts.join(', ');
}

/** 기준 묶음 글 → 시트 칸 값 (항목 행을 되살릴 때) */
function dc_splitCriteria(L, s) {
  var parts = dc_str(s).split(',').map(dc_str).filter(function (p) { return p; });
  var req = false, photo = false;
  var rest = parts.filter(function (p) {
    if (L.cols.req >= 0 && p === '필수') { req = true; return false; }
    if (L.cols.photo >= 0 && p === '사진') { photo = true; return false; }
    return true;
  });
  return { crit: rest.join(', '), req: req, photo: photo };
}

/**
 * 시트 전체 → 항목·날짜·값
 *   notes: 칸 메모, links: 칸 링크 (사진저장 칸의 «2» 같은 숫자에 걸린 주소). 없으면 null
 */
function dc_read(grid, notes, fmt, year, links) {
  var L = dc_layout(grid, fmt, year);
  var items = [], inspector = {}, time = {};
  for (var r = L.hr + 1; r < grid.length; r++) {
    var row = grid[r] || [];
    var label = dc_str(row[L.lc]);
    if (!label) continue;
    var vals = {}, photos = {}, memos = {};
    L.blocks.forEach(function (b) {
      var v = row[b.v];
      if (v !== '' && v !== null && v !== undefined) {
        if (dc_isDate(v)) v = label === SPECIAL_TIME ? String(v.getHours()) + ':' + dc_pad(v.getMinutes()) : fmt(v);
        vals[b.date] = v;
      }
      var n = notes && notes[r] && notes[r][b.v];
      var link = b.ph >= 0 && links && links[r] ? links[r][b.ph] : '';
      if (link) photos[b.date] = [link];
      else if (n && b.ph < 0) {
        var urls = String(n).match(/https?:\/\/\S+/g);
        if (urls) photos[b.date] = urls;
      }
      if (b.rm >= 0) {
        var t = dc_str(row[b.rm]);
        if (t) memos[b.date] = t;
      } else if (n) {
        var ms = dc_noteMemos(n);
        if (ms.length) memos[b.date] = ms.join(' / ');
      }
    });
    if (label === SPECIAL_INSPECTOR) inspector = vals;
    else if (label === SPECIAL_TIME) time = vals;
    else if (label === SPECIAL_LOC) continue; // 위치 행은 점검 항목이 아니다
    else {
      var it = { row: r + 1, label: label, criteria: dc_criteria(L, row), values: vals, photos: photos, memos: memos };
      if (L.cols.unit >= 0) it.unit = dc_str(row[L.cols.unit]);
      if (L.cols.no >= 0 && dc_no(row[L.cols.no])) it.no = dc_no(row[L.cols.no]);
      items.push(it);
    }
  }
  return { hasCriteria: L.cols.crit >= 0, dates: L.blocks.map(function (b) { return b.date; }), items: items, inspector: inspector, time: time };
}

/** 점검사항 열에서 그 항목의 행 (from 행부터 찾는다, 기본 1) */
function dc_findRow(labels, label, from) {
  var want = dc_str(label);
  for (var i = from === undefined ? 1 : from; i < labels.length; i++) if (dc_str(labels[i]) === want) return i;
  return -1;
}

/**
 * 입력값 칸의 메모 (접어 둔 특이사항·사진 칸을 펼치지 않아도 마우스를 올리면 보이게)
 * 정정 기록(✎ 로 시작하는 줄)은 지우지 않고 아래에 남긴다.
 */
function dc_cellNote(remark, photoCount, old, bad, action) {
  var keep = String(old || '').split('\n').filter(function (l) { return l.charAt(0) === '✎' || l.charAt(0) === '✔'; });
  var lines = [];
  if (bad) lines.push('⚠ 기준 벗어남' + (bad === true ? '' : ' (기준 ' + bad + ')'));
  if (remark) lines.push('💬 ' + remark);
  if (photoCount) lines.push('📷 사진 ' + photoCount + '장 (오른쪽 «사진저장» 칸)');
  if (action && keep.indexOf('✔ ' + action) < 0) keep.push('✔ ' + action);
  return lines.concat(keep).join('\n');
}

/** _조치기록 탭 (1행 제목 + 기록) → [{ status, date, tab, no, label, value, crit, remark, action, after, by, at }] (칸은 제목으로 찾는다) */
function dc_groupActions(all) {
  var head = (all[0] || []).map(dc_str);
  var col = function (n) { return head.indexOf(n); };
  var pick = function (r, n) { var i = col(n); return i >= 0 ? dc_str(r[i]) : ''; };
  return all.slice(1)
    .filter(function (r) { return pick(r, '점검표') !== '' && pick(r, '항목') !== ''; })
    .map(function (r) {
      var di = col('날짜');
      return { status: pick(r, '상태'), date: di >= 0 ? dc_dateStr(r[di]) : '', tab: pick(r, '점검표'), no: pick(r, '번호'), label: pick(r, '항목'), value: pick(r, '값'), crit: pick(r, '기준'), remark: pick(r, '특이사항'), action: pick(r, '조치 내용'), after: pick(r, '조치 후 값'), by: pick(r, '조치자'), at: pick(r, '조치 시각') };
    });
}

/** 항목의 해석 결과 (기준·숫자/선택 판단) */
function dc_itemKind(it) {
  var vals = Object.keys(it.values || {}).map(function (k) { return it.values[k]; });
  return dc_kind(it.label, it.criteria, vals, it.unit);
}

/* ── 승인 목록 (순수 함수) ── */

/** 처음 연결: 지금 시트의 모든 항목을 승인된 것으로 시작 */
function dc_initApproved(tabs, stamp) {
  var rows = [];
  tabs.forEach(function (t) {
    t.items.forEach(function (it) { rows.push([t.tab, it.label, it.criteria || '', stamp]); });
  });
  return rows;
}

/** 승인 탭 행 → [{ tab, items:[{label, criteria}] }] (순서 유지) */
function dc_groupApproved(rows) {
  var order = [], map = {};
  rows.forEach(function (r) {
    var tab = String(r[0]);
    if (!tab) return;
    if (!map[tab]) { map[tab] = []; order.push(tab); }
    map[tab].push({ label: String(r[1]), criteria: String(r[2] === null || r[2] === undefined ? '' : r[2]) });
  });
  return order.map(function (t) { return { tab: t, items: map[t] }; });
}

/** 승인: 해당 탭의 목록을 통째로 교체하고, 사라진 탭은 지운다 */
function dc_applyApproval(rows, tabs, removed, stamp) {
  var drop = {};
  tabs.forEach(function (t) { drop[t.tab] = true; });
  removed.forEach(function (t) { drop[t] = true; });
  var keep = rows.filter(function (r) { return !drop[String(r[0])]; });
  tabs.forEach(function (t) {
    t.items.forEach(function (it) { keep.push([t.tab, it.label, it.criteria || '', stamp]); });
  });
  return keep;
}

/* ── 잠금·정정 (순수 함수) ── */

/**
 * 칸에 값을 쓸 수 있는지 판단
 *   'write'  : 비어 있는 칸에 새 값 → 기록
 *   'same'   : 이미 같은 값이거나 새 값이 비어 있음 → 그대로 둠 (빈 값으로 지우지 못함)
 *   'locked' : 이미 다른 값이 기록됨 → 덮어쓰지 않음 (정정으로만 변경)
 *   'skip'   : 둘 다 비어 있음
 */
function dc_decide(cur, next) {
  var c = cur === null || cur === undefined ? '' : cur;
  var n = next === null || next === undefined ? '' : next;
  if (c === '') return n === '' ? 'skip' : 'write';
  if (n === '') return 'same';
  if (String(c).trim() === String(n).trim()) return 'same';
  var cn = Number(c), nn = Number(n); // 16.5 와 16.50 은 같은 값
  return !isNaN(cn) && !isNaN(nn) && cn === nn ? 'same' : 'locked';
}

/** 정정 탭 행 → [{ at, tab, date, label, from, to, reason, by }] */
function dc_groupCorrections(rows) {
  return rows
    .filter(function (r) { return String(r[1]) !== ''; })
    .map(function (r) {
      return { at: String(r[0]), tab: String(r[1]), date: String(r[2]), label: String(r[3]), from: String(r[4]), to: String(r[5]), reason: String(r[6]), by: String(r[7]) };
    });
}

/* ── 기록 검사 (순수 함수) ── */

var dc_SEP = '\u0001';

/** 값 비교: 글자가 같거나, 둘 다 숫자이고 값이 같으면 같은 값 */
function dc_same(a, b) {
  var x = String(a === null || a === undefined ? '' : a).trim();
  var y = String(b === null || b === undefined ? '' : b).trim();
  if (x === y) return true;
  var nx = Number(x), ny = Number(y);
  return x !== '' && y !== '' && !isNaN(nx) && !isNaN(ny) && nx === ny;
}

/** 장부(글자로 저장됨)의 숫자 모양 값은 숫자로 되돌려 시트에 쓴다 */
function dc_cast(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  return s !== '' && !isNaN(Number(s)) ? Number(s) : v;
}

/** 장부 → 칸별 «마지막으로 기록된 값» (입력·정정·직접수정 확인) */
function dc_expectedMap(rows) {
  var exp = {};
  rows.forEach(function (r) {
    var kind = String(r[1]);
    if (kind !== '입력' && kind !== '정정' && kind !== '직접수정 확인') return;
    var tab = String(r[2]), date = String(r[3]), label = String(r[4]).trim();
    if (!tab || date === '*' || label === '*' || label === '') return;
    exp[tab + dc_SEP + date + dc_SEP + label] = { v: r[5] === null || r[5] === undefined ? '' : String(r[5]) };
  });
  return exp;
}

/**
 * 장부와 시트를 비교해 «앱을 거치지 않고 시트에서 직접 바뀐 것»을 찾는다.
 *   changed     : 값이 장부와 다름
 *   deleted     : 장부에 있는 값이 시트에서 지워짐
 *   unlogged    : 장부에 없는 값이 시트에 직접 입력됨 (장부가 시작된 날짜 이후)
 *   rowDeleted  : 점검항목 행이 통째로 지워짐
 *   dateDeleted : 날짜 열이 통째로 지워짐
 *   tabDeleted  : 탭이 지워짐
 * «직접수정 확인» 으로 인정된 것은 다시 나타나지 않는다.
 */
function dc_verify(tabs, rows, skip) {
  var exp = dc_expectedMap(rows);
  var ackRow = {}, ackDate = {}, ackTab = {}, logStart = {};
  rows.forEach(function (r) {
    var kind = String(r[1]), tab = String(r[2]), date = String(r[3]), label = String(r[4]).trim();
    if (!tab) return;
    if (kind === '직접수정 확인') {
      if (date === '*' && label === '') ackTab[tab] = true;
      else if (date === '*') ackRow[tab + dc_SEP + label] = true;
      else if (label === '*') ackDate[tab + dc_SEP + date] = true;
    }
    if ((kind === '입력' || kind === '정정') && date !== '*' && (!logStart[tab] || date < logStart[tab])) logStart[tab] = date;
  });

  var byTab = {};
  tabs.forEach(function (t) { byTab[t.tab] = t; });
  var findings = [], checked = 0, tabGone = {}, rowGone = {}, dateGone = {};

  Object.keys(exp).forEach(function (k) {
    var p = k.split(dc_SEP), tab = p[0], date = p[1], label = p[2], v = exp[k].v;
    if (ackTab[tab] || (skip && skip[tab])) return; // 읽지 않은(오래된) 탭은 검사하지 않음
    var t = byTab[tab];
    if (!t) { tabGone[tab] = (tabGone[tab] || 0) + 1; return; }
    if (t.dates.indexOf(date) < 0) {
      if (v !== '' && !ackDate[tab + dc_SEP + date]) {
        var dg = dateGone[tab + dc_SEP + date] || (dateGone[tab + dc_SEP + date] = { tab: tab, date: date, cells: [] });
        dg.cells.push({ label: label, value: v });
      }
      return;
    }
    var item = null;
    for (var i = 0; i < t.items.length; i++) if (String(t.items[i].label).trim() === label) { item = t.items[i]; break; }
    if (!item) {
      if (v !== '' && !ackRow[tab + dc_SEP + label]) {
        var rg = rowGone[tab + dc_SEP + label] || (rowGone[tab + dc_SEP + label] = { tab: tab, label: label, dates: [] });
        rg.dates.push(date);
      }
      return;
    }
    if (ackRow[tab + dc_SEP + label]) return;
    checked++;
    var cell = item.values[date];
    var has = cell !== undefined && cell !== null && String(cell).trim() !== '';
    if (v === '') {
      if (has) findings.push({ kind: 'unlogged', tab: tab, date: date, label: label, actual: cell });
    } else if (!has) {
      findings.push({ kind: 'deleted', tab: tab, date: date, label: label, expected: v });
    } else if (!dc_same(cell, v)) {
      findings.push({ kind: 'changed', tab: tab, date: date, label: label, expected: v, actual: cell });
    }
  });

  tabs.forEach(function (t) {
    var start = logStart[t.tab];
    if (!start || ackTab[t.tab]) return;
    t.items.forEach(function (it) {
      var label = String(it.label).trim();
      if (ackRow[t.tab + dc_SEP + label]) return;
      Object.keys(it.values).forEach(function (date) {
        if (date < start || exp[t.tab + dc_SEP + date + dc_SEP + label] !== undefined) return;
        if (ackDate[t.tab + dc_SEP + date]) return;
        if (String(it.values[date]).trim() === '') return;
        findings.push({ kind: 'unlogged', tab: t.tab, date: date, label: label, actual: it.values[date] });
      });
    });
  });

  Object.keys(rowGone).forEach(function (k) { rowGone[k].kind = 'rowDeleted'; rowGone[k].dates.sort(); findings.push(rowGone[k]); });
  Object.keys(dateGone).forEach(function (k) { dateGone[k].kind = 'dateDeleted'; findings.push(dateGone[k]); });
  Object.keys(tabGone).forEach(function (tab) { findings.push({ kind: 'tabDeleted', tab: tab, count: tabGone[tab] }); });
  findings.sort(function (a, b) { return (a.tab + (a.date || '') + (a.label || '')).localeCompare(b.tab + (b.date || '') + (b.label || '')); });
  return { checked: checked, findings: findings.slice(0, 300) };
}

/** 요청한 항목과 같은 검사 결과를 찾는다 */
function dc_findFinding(findings, want) {
  for (var i = 0; i < findings.length; i++) {
    var f = findings[i];
    if (f.kind === want.kind && f.tab === want.tab && (f.date || '') === (want.date || '') && (f.label || '') === (want.label || '')) return f;
  }
  return null;
}

/** «시트 값 인정»: 장부에 남길 줄. 이후 검사에서 같은 건은 나타나지 않는다. */
function dc_acceptRows(f, stamp, reason, by) {
  var k = '직접수정 확인';
  if (f.kind === 'changed' || f.kind === 'deleted' || f.kind === 'unlogged') {
    return [[stamp, k, f.tab, f.date, f.label, f.actual === undefined || f.actual === null ? '' : f.actual, f.expected || '', reason, by]];
  }
  if (f.kind === 'rowDeleted') return [[stamp, k, f.tab, '*', f.label, '', '', reason, by]];
  if (f.kind === 'dateDeleted') return [[stamp, k, f.tab, f.date, '*', '', '', reason, by]];
  if (f.kind === 'tabDeleted') return [[stamp, k, f.tab, '*', '', '', '', reason, by]];
  return null;
}

/* ── 월별 탭 (순수 함수) ── */

/**
 * 탭 이름에서 월을 읽는다.  «설비 2026-11», «설비 2026.11», «2026년 11월», «26년 11월», «설비 11월» ...
 * 돌려주는 값: { series: 월을 뺀 이름, y: 연도(모르면 0), m: 월(없으면 0), token: 이름 속 월 표기 }
 * 월이 없는 이름은 series 가 이름 그대로이고 m 이 0 이다. (이 함수는 앱의 src/sheet/series.ts parseTab 과 같은 규칙)
 */
function dc_parseTab(name) {
  var s = String(name === null || name === undefined ? '' : name).trim();
  var m, y = 0, mo = 0, token = '';
  m = s.match(/(\d{4})\s*([-./년])\s*(\d{1,2})\s*(월)?/);
  if (m && +m[3] >= 1 && +m[3] <= 12) { y = +m[1]; mo = +m[3]; token = m[0]; }
  else {
    m = s.match(/(\d{2})\s*년\s*(\d{1,2})\s*월/);
    if (m && +m[2] >= 1 && +m[2] <= 12) { y = 2000 + +m[1]; mo = +m[2]; token = m[0]; }
    else {
      m = s.match(/(\d{1,2})\s*월/);
      if (m && +m[1] >= 1 && +m[1] <= 12) { mo = +m[1]; token = m[0]; }
    }
  }
  if (!mo) return { series: s, y: 0, m: 0, token: '' };
  var rest = s.replace(token, ' ').replace(/\s+/g, ' ').replace(/^[\s_\-·.,\/]+|[\s_\-·.,\/]+$/g, '');
  return { series: rest, y: y, m: mo, token: token };
}

/** 월 («yyyy-MM»). 연도가 없는 이름(«11월»)은 지금 기준으로 가장 그럴듯한 해를 고른다: 과거는 11개월, 미래는 1개월까지 */
function dc_tabYM(p, nowY, nowM) {
  if (!p.m) return '';
  var y = p.y || (p.m > nowM + 1 ? nowY - 1 : nowY);
  return y + '-' + dc_pad(p.m);
}

/** 최근 3개월(이번 달 포함)의 시작 월 */
function dc_recentFrom(y, m) {
  m -= 2;
  if (m < 1) { m += 12; y -= 1; }
  return y + '-' + dc_pad(m);
}

/** 확정본 행에서 fromTab 의 항목을 toTab 으로 복사 (toTab 이 이미 있으면 그대로) */
function dc_copyApproved(rows, fromTab, toTab, stamp) {
  var has = rows.some(function (r) { return String(r[0]) === toTab; });
  if (has) return rows;
  var add = rows.filter(function (r) { return String(r[0]) === fromTab; }).map(function (r) { return [toTab, r[1], r[2], stamp]; });
  return rows.concat(add);
}

/** tab 이 아닌 다른 확정 탭 중에 items 와 점검사항·기준이 똑같은 것이 있는가 */
function dc_sameStructure(rows, tab, items) {
  if (!items || !items.length) return false;
  return dc_groupApproved(rows).some(function (g) {
    if (g.tab === tab || g.items.length !== items.length) return false;
    for (var i = 0; i < items.length; i++) {
      if (String(g.items[i].label).trim() !== String(items[i].label).trim()) return false;
      if (String(g.items[i].criteria || '').trim() !== String(items[i].criteria || '').trim()) return false;
    }
    return true;
  });
}

/* ───────────── 항목 설정 (시트 메뉴 › DayByCheck › 항목 설정) ───────────── */

/** 정상 기준 범위 글: 최소·최대 → «100~150», «40 이상», «95 이하» */
function dc_rangeText(min, max) {
  var a = dc_str(min), b = dc_str(max);
  if (a !== '' && b !== '') return a + '~' + b;
  if (a !== '') return a + ' 이상';
  if (b !== '') return b + ' 이하';
  return '';
}

/**
 * 예전 «기준» 한 칸 → 새 칸 (입력방식 · 선택값 · 정상 기준). 바꿀 것이 없으면 null
 *  crit: 그 줄의 기준 칸 글, k: dc_kind 결과
 */
function dc_splitToColumns(label, crit, k) {
  crit = dc_str(crit);
  var plain = crit.replace(/필수/g, '').replace(/^[\s,·]+|[\s,·]+$/g, '').trim();
  if (/^(특이사항|비고|메모)$/.test(dc_str(label))) return { type: '메모', vals: '', crit: '' };
  if (k.type === 'sign') return { type: '서명', vals: '', crit: '' };
  if (k.type === 'qr') return { type: 'QR', vals: k.opts[0] || '', crit: k.opts[0] || '' };
  if (k.type === 'multi') return { type: '여러 개 선택', vals: k.opts.join(', '), crit: '' };
  if (k.type === 'scale') {
    var all = [];
    for (var n = k.from; n <= k.to; n++) all.push(n);
    return { type: '점수', vals: all.join(', '), crit: dc_rangeText(k.min === null ? '' : k.min, k.max === null ? '' : k.max) };
  }
  if (k.type === 'date') return { type: '날짜', vals: '', crit: k.due === null ? '' : k.due ? k.due + '일 전 경고' : '기한 지나면 경고' };
  if (k.type === 'number' && k.cum) return { type: '누적 숫자', vals: '', crit: plain.replace(/누적/, '').replace(/^[\s,·]+/, '').trim() };
  if (k.type === 'number') return { type: '숫자', vals: '', crit: plain };
  if (k.type === 'choice' && k.opts.length) {
    var ok = k.opts.filter(function (o) { return k.bad.indexOf(o) < 0 && !dc_isNA(o); });
    return { type: '선택', vals: k.opts.join(', '), crit: ok.join(', ') };
  }
  if (!plain) return { type: '메모', vals: '', crit: '' };
  return null; // 알 수 없는 기준은 그대로 둔다
}

/**
 * 점검표 탭에 «입력방식»·«선택값» 칸을 만들고, 예전 «기준» 칸의 글을 새 칸으로 옮긴다.
 * 옮긴 뒤에도 앱이 읽는 기준 묶음 글은 같으므로 «변경 확인»이 다시 뜨지 않는다.
 * 돌려주는 값: { moved, kept: 그대로 둔 항목 이름들 }
 */
function setupColumns_(sh) {
  var rs = readSheet_(sh);
  var L = rs.L;
  var moved = 0, kept = [];
  if (L.cols.type < 0 || L.cols.vals < 0) {
    var after = (L.cols.unit >= 0 ? L.cols.unit : L.lc) + 1; // 1부터: 단위 칸 뒤
    var before = rs.grid.map(function (row) { return dc_criteria(L, row || []); });
    sh.insertColumnsAfter(after, 2);
    sh.getRange(L.hr + 1, after + 1, 1, 2).setValues([['입력방식', '선택값']]).setFontWeight('bold');
    rs = readSheet_(sh);
    L = rs.L;
    if (L.cols.crit >= 0) sh.getRange(L.hr + 1, L.cols.crit + 1).setValue('정상 기준').setFontWeight('bold');
    for (var r = L.hr + 1; r < rs.grid.length; r++) {
      var row = rs.grid[r] || [];
      var label = dc_str(row[L.lc]);
      if (!label || label === SPECIAL_INSPECTOR || label === SPECIAL_TIME || label === SPECIAL_LOC) continue;
      var crit = L.cols.crit >= 0 ? dc_str(row[L.cols.crit]) : '';
      var it = null;
      rs.data.items.forEach(function (x) { if (x.row === r + 1) it = x; });
      var k = dc_kind(label, crit, it ? Object.keys(it.values).map(function (d) { return it.values[d]; }) : [], L.cols.unit >= 0 ? row[L.cols.unit] : '');
      var nc = dc_splitToColumns(label, crit, k);
      if (!nc) { kept.push(label); continue; }
      var test = row.slice();
      test[L.cols.type] = nc.type; test[L.cols.vals] = nc.vals;
      if (L.cols.crit >= 0) test[L.cols.crit] = nc.crit;
      if (dc_criteria(L, test) !== before[r]) { kept.push(label); continue; } // 옮기면 뜻이 달라지는 것은 그대로
      sh.getRange(r + 1, L.cols.type + 1, 1, 2).setValues([[nc.type, nc.vals]]);
      if (L.cols.crit >= 0) sh.getRange(r + 1, L.cols.crit + 1).setNumberFormat('@').setValue(nc.crit);
      moved++;
    }
  }
  typeDropdown_(sh, L);
  return { moved: moved, kept: kept };
}

/** «입력방식» 칸: 누르면 펼쳐지는 목록 */
function typeDropdown_(sh, L) {
  if (L.cols.type < 0 || sh.getMaxRows() <= L.hr + 1) return;
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(DC_TYPES, true).setAllowInvalid(false)
    .setHelpText('입력 방식을 고르세요. 자세한 설정은 메뉴 DayByCheck › 항목 설정').build();
  sh.getRange(L.hr + 2, L.cols.type + 1, sh.getMaxRows() - L.hr - 1, 1).setDataValidation(rule);
}

function menuSetupColumns() {
  var sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName().charAt(0) === '_') return SpreadsheetApp.getUi().alert('점검표 탭을 연 뒤 다시 실행하세요.');
  var res = setupColumns_(sh);
  SpreadsheetApp.getUi().alert('«입력방식»·«선택값» 칸을 준비했습니다.\n옮긴 항목 ' + res.moved + '개' + (res.kept.length ? '\n그대로 둔 항목: ' + res.kept.join(', ') + ' (항목 설정에서 직접 정하세요)' : ''));
}

function menuItemPanel() {
  var html = HtmlService.createHtmlOutput(ITEM_PANEL_HTML).setTitle('DayByCheck · 항목 설정');
  SpreadsheetApp.getUi().showSidebar(html);
}

/** 항목 설정 창: 지금 선택한 줄(또는 row 줄)의 설정 */
function panelLoad(row) {
  var sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName().charAt(0) === '_') return { error: '점검표 탭(예: 설비점검 2026-11)을 열고 항목 줄을 선택하세요.' };
  var rs = readSheet_(sh);
  if (rs.L.cols.type < 0 || rs.L.cols.vals < 0) { setupColumns_(sh); rs = readSheet_(sh); }
  var L = rs.L;
  var r = row || sh.getActiveRange().getRow();
  var first = L.hr + 2;
  var labels = dc_labels(rs.grid, L);
  var specialAt = dc_findRow(labels, SPECIAL_INSPECTOR, L.hr + 1);
  var last = specialAt >= 0 ? specialAt : rs.grid.length; // 점검자 행 앞까지가 항목
  if (r < first || r > last) r = first;
  var g = rs.grid[r - 1] || [];
  var get = function (c) { return c >= 0 ? dc_str(g[c]) : ''; };
  return {
    tab: sh.getName(), row: r, first: first, last: last,
    no: L.cols.no >= 0 ? dc_no(g[L.cols.no]) : '', label: get(L.lc), unit: get(L.cols.unit),
    type: get(L.cols.type), vals: get(L.cols.vals), crit: get(L.cols.crit),
    req: L.cols.req >= 0 && dc_flag(g[L.cols.req]),
    photo: L.cols.photo >= 0 ? dc_flag(g[L.cols.photo]) : /사진|📷/.test(get(L.cols.crit)), // «사진 필수» 칸이 없으면 기준 글의 «사진»
    hasPhoto: true, hasReq: L.cols.req >= 0, types: DC_TYPES,
  };
}

/** 항목 설정 저장 (o.row 줄). o.insert 면 그 줄 아래에 새 줄을 만든다 */
function panelSave(o) {
  var sh = SpreadsheetApp.getActive().getSheetByName(o.tab);
  if (!sh) throw new Error('탭을 찾을 수 없습니다: ' + o.tab);
  var rs = readSheet_(sh);
  var L = rs.L;
  var r = Number(o.row);
  if (o.insert) {
    sh.insertRowAfter(r);
    r = r + 1;
  }
  if (!dc_str(o.label)) throw new Error('점검사항(항목 이름)을 적어 주세요');
  var set = function (c, v) { if (c >= 0) sh.getRange(r, c + 1).setNumberFormat('@').setValue(v === undefined || v === null ? '' : v); };
  if (L.cols.no >= 0) sh.getRange(r, L.cols.no + 1).setValue(o.no === '' ? '' : isNaN(Number(o.no)) ? o.no : Number(o.no));
  set(L.lc, dc_str(o.label));
  set(L.cols.unit, dc_str(o.unit));
  if (L.cols.type >= 0) sh.getRange(r, L.cols.type + 1).setValue(o.type || '');
  set(L.cols.vals, dc_str(o.vals));
  var crit = dc_str(o.crit).replace(/,?\s*사진\s*$/, '');
  if (L.cols.photo < 0 && o.photo && o.type !== '사진') crit = crit ? crit + ', 사진' : '사진'; // «사진 필수» 칸이 없는 시트
  set(L.cols.crit, crit);
  set(L.cols.req, o.req ? 'Y' : 'N');
  set(L.cols.photo, o.photo ? 'Y' : 'N');
  sh.setActiveRange(sh.getRange(r, L.lc + 1));
  return panelLoad(r);
}

/** 앞뒤 항목으로 옮기기 */
function panelMove(row, delta) {
  var sh = SpreadsheetApp.getActiveSheet();
  var cur = panelLoad(row);
  if (cur.error) return cur;
  var r = Math.min(cur.last, Math.max(cur.first, Number(row) + delta));
  sh.setActiveRange(sh.getRange(r, 1));
  return panelLoad(r);
}

var ITEM_PANEL_HTML = `<!doctype html><html><head><base target="_top"><meta charset="utf-8">
<style>
body{font:14px/1.45 -apple-system,'Malgun Gothic',sans-serif;margin:0;padding:12px;color:#202124}
h3{margin:4px 0 6px;font-size:15px}.muted{color:#5f6368;font-size:12px}
.steps{background:#e8f0fe;border-radius:8px;padding:8px 10px;margin-bottom:10px;font-size:12px}
.steps ol{margin:4px 0 0 18px;padding:0}
label{display:block;margin:9px 0 3px;font-weight:600}
input[type=text],select,textarea{width:100%;box-sizing:border-box;padding:7px;border:1px solid #dadce0;border-radius:6px;font:inherit}
textarea{min-height:54px}.row{display:flex;gap:8px}.row>*{flex:1}
.chips label{display:inline-flex;align-items:center;gap:4px;font-weight:400;margin:3px 8px 3px 0}
.hint{background:#f8f9fa;border-left:3px solid #1a73e8;padding:6px 8px;margin-top:6px;font-size:12px;color:#3c4043}
.btns{display:flex;gap:6px;margin-top:14px}button{flex:1;padding:9px;border:1px solid #dadce0;border-radius:6px;background:#fff;font:inherit;cursor:pointer}
button.primary{background:#1a73e8;border-color:#1a73e8;color:#fff;font-weight:700}.msg{margin-top:10px;font-size:12px}
.ok{color:#137333}.err{color:#c5221f}.head{display:flex;justify-content:space-between;align-items:center}
.hide{display:none}
</style></head><body>
<div class="steps"><b>시트가 기준입니다</b><ol>
<li>여기서 항목의 <b>입력 방식·선택값·정상 기준</b>을 정하고 저장</li>
<li>앱에서 <b>동기화</b> → ⚙ 설정의 <b>«변경 확인»</b>에서 승인</li>
<li>현장에서 앱으로 입력 → 이 시트에 자동 기록</li></ol></div>
<div class="head"><h3 id="title">항목</h3><span class="muted" id="where"></span></div>
<div id="form">
<div class="row"><div style="flex:0 0 64px"><label>번호</label><input type="text" id="no"></div><div><label>점검사항</label><input type="text" id="label"></div></div>
<label>입력 방식</label><select id="type"></select>
<div class="hint" id="typeHint"></div>
<div id="valsBox"><label id="valsLabel">선택값</label><textarea id="vals" placeholder="쉼표로 구분 (예: 이상없음, 누수, 파손)"></textarea></div>
<div id="unitBox"><label>단위</label><input type="text" id="unit" placeholder="예: ml, ℃, kWh, 개"></div>
<div id="rangeBox"><label id="rangeLabel">정상 범위</label><div class="row"><input type="text" id="min" placeholder="최소 (예: 100)"><input type="text" id="max" placeholder="최대 (예: 150)"></div>
<div class="muted">비워 두면 그쪽은 제한 없음. 범위를 벗어나면 앱·시트에서 빨강(조치 필요)</div></div>
<div id="okBox"><label>정상인 값 (체크)</label><div class="chips" id="okList"></div><div class="muted">체크하지 않은 값을 고르면 빨강(조치 필요). «해당없음»은 이상으로 세지 않습니다.</div></div>
<div id="dueBox"><label>며칠 전부터 경고</label><input type="text" id="due" placeholder="예: 30 (비우면 판정 없음, 0이면 지났을 때만)"></div>
<div id="qrBox"><label>맞아야 하는 QR 내용</label><input type="text" id="qr" placeholder="예: PUMP-01 (설비에 붙일 QR의 글자)"></div>
<div class="chips" style="margin-top:10px"><label id="reqL"><input type="checkbox" id="req"> 필수 입력</label><label id="photoL"><input type="checkbox" id="photo"> 사진 필수</label></div>
<div class="btns"><button onclick="move(-1)">◀ 이전</button><button class="primary" onclick="save(false)">저장</button><button onclick="move(1)">다음 ▶</button></div>
<div class="btns"><button onclick="save(true)">＋ 이 아래에 새 항목 추가</button></div>
</div>
<div class="msg" id="msg"></div>
<script>
var cur=null;
var HINT={'숫자':'계기 숫자를 입력합니다. 정상 범위를 벗어나면 빨강.','선택':'버튼 중 하나를 고릅니다 (예: on, off / 양호, 주의, 위험, 해당없음).','여러 개 선택':'해당하는 것을 모두 고릅니다 (예: 누수, 파손, 오염). 하나라도 고르면 빨강, 앱에 «이상 없음» 버튼이 함께 나옵니다.','점수':'점수 버튼을 누릅니다 (예: 1, 2, 3, 4, 5). 정상 범위보다 낮으면 빨강.','날짜':'날짜를 고릅니다 (예: 소화기 충압기한). 경고 일수를 적으면 그 안으로 다가올 때 빨강.','누적 숫자':'계량기처럼 계속 늘어나는 숫자. 지난 값과의 차이(사용량)를 자동 계산해 범위를 벗어나면 빨강.','QR':'설비에 붙인 QR을 스캔합니다. 다른 QR이면 빨강 (현장에 갔는지 확인).','서명':'점검자·확인자가 손가락으로 서명합니다.','메모':'자유롭게 글을 적습니다.','사진':'사진을 찍습니다.'};
function el(i){return document.getElementById(i)}
function list(s){return String(s||'').split(/[,\\n\\/·]/).map(function(x){return x.trim()}).filter(Boolean)}
function show(id,on){el(id).classList.toggle('hide',!on)}
function render(){var t=el('type').value;el('typeHint').textContent=HINT[t]||'입력 방식을 고르세요.';
 show('valsBox',['선택','여러 개 선택','점수'].indexOf(t)>=0);show('unitBox',['숫자','누적 숫자'].indexOf(t)>=0);
 show('rangeBox',['숫자','누적 숫자','점수'].indexOf(t)>=0);show('okBox',t==='선택');show('dueBox',t==='날짜');show('qrBox',t==='QR');
 el('rangeLabel').textContent=t==='누적 숫자'?'정상 사용량 범위 (지난 값과의 차이)':t==='점수'?'정상 점수 범위':'정상 범위';
 el('valsLabel').textContent=t==='점수'?'점수 (쉼표로)':'선택값 (쉼표로 구분)';
 if(t==='점수'&&!el('vals').value.trim())el('vals').value='1, 2, 3, 4, 5';
 if(t==='선택')okList();}
function okList(){var vals=list(el('vals').value),ok=cur&&cur._ok?cur._ok:[];var box=el('okList');box.innerHTML='';
 vals.forEach(function(v,i){var lb=document.createElement('label');var c=document.createElement('input');c.type='checkbox';c.value=v;
 c.checked=ok.length?ok.indexOf(v)>=0:i===0;lb.appendChild(c);lb.appendChild(document.createTextNode(' '+v));box.appendChild(lb)});}
function fill(d){if(d.error){el('form').classList.add('hide');msg(d.error,true);return}el('form').classList.remove('hide');cur=d;
 el('title').textContent=(d.no?d.no+' ':'')+(d.label||'(새 항목)');el('where').textContent=d.tab+' · '+d.row+'행';
 var s=el('type');if(!s.options.length){d.types.forEach(function(t){var o=document.createElement('option');o.value=t;o.textContent=t;s.appendChild(o)})}
 el('no').value=d.no;el('label').value=d.label;el('unit').value=d.unit;s.value=d.type||'숫자';el('vals').value=d.vals;
 var crit=d.crit||'';var m=crit.replace(/사용량/,'').match(/^\\s*(-?[\\d.]+)\\s*[~∼〜]\\s*(-?[\\d.]+)/);
 el('min').value=m?m[1]:((crit.match(/(-?[\\d.]+)\\s*(이상|초과)/)||[])[1]||'');el('max').value=m?m[2]:((crit.match(/(-?[\\d.]+)\\s*(이하|미만)/)||[])[1]||'');
 el('due').value=(crit.match(/(\\d+)\\s*일/)||[])[1]||(/기한|지나/.test(crit)?'0':'');el('qr').value=s.value==='QR'?(crit||d.vals):'';
 cur._ok=s.value==='선택'?list(crit):[];el('req').checked=!!d.req;el('photo').checked=!!d.photo;show('reqL',d.hasReq);show('photoL',d.hasPhoto);render()}
function collect(){var t=el('type').value,crit='',vals=el('vals').value;
 if(t==='숫자'||t==='점수'){crit=range()}else if(t==='누적 숫자'){var r=range();crit=r?'사용량 '+r:''}
 else if(t==='선택'){crit=[].map.call(el('okList').querySelectorAll('input:checked'),function(c){return c.value}).join(', ')}
 else if(t==='날짜'){var dd=el('due').value.trim();crit=dd===''?'':dd==='0'?'기한 지나면 경고':dd+'일 전 경고'}
 else if(t==='QR'){crit=el('qr').value.trim();vals=crit}
 if(['선택','여러 개 선택','점수','QR'].indexOf(t)<0)vals='';
 return{tab:cur.tab,row:cur.row,no:el('no').value.trim(),label:el('label').value.trim(),unit:['숫자','누적 숫자'].indexOf(t)>=0?el('unit').value.trim():'',type:t,vals:vals,crit:crit,req:el('req').checked,photo:el('photo').checked}}
function range(){var a=el('min').value.trim(),b=el('max').value.trim();return a&&b?a+'~'+b:a?a+' 이상':b?b+' 이하':''}
function msg(t,err){var m=el('msg');m.textContent=t;m.className='msg '+(err?'err':'ok')}
function save(ins){var o=collect();o.insert=ins;if(ins){o.label=o.label;}
 if(ins){o={tab:cur.tab,row:cur.row,insert:true,no:String((Number(cur.no)||0)+1),label:'새 항목',unit:'',type:'숫자',vals:'',crit:'',req:false,photo:false}}
 msg('저장 중…');google.script.run.withSuccessHandler(function(d){fill(d);msg(ins?'새 줄을 만들었습니다. 이름과 입력 방식을 정하고 저장하세요.':'저장했습니다. 앱에서 동기화한 뒤 ⚙ 설정 «변경 확인»에서 승인하세요.')}).withFailureHandler(function(e){msg(e.message||e,true)}).panelSave(o)}
function move(d){google.script.run.withSuccessHandler(function(x){fill(x);msg('')}).withFailureHandler(function(e){msg(e.message||e,true)}).panelMove(cur.row,d)}
el('type').addEventListener('change',render);el('vals').addEventListener('input',function(){if(el('type').value==='선택'){cur._ok=[].map.call(el('okList').querySelectorAll('input:checked'),function(c){return c.value});okList()}});
google.script.run.withSuccessHandler(fill).withFailureHandler(function(e){msg(e.message||e,true)}).panelLoad(0);
</script></body></html>`;

/* ───────────── 시트 메뉴 · 자동 실행 · 월간 보고서 ───────────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('DayByCheck')
    .addItem('항목 설정 (선택한 줄)…', 'menuItemPanel')
    .addItem('입력방식 칸 만들기 (처음 한 번)', 'menuSetupColumns')
    .addSeparator()
    .addItem('이번 달 보고서 만들기', 'menuThisMonth')
    .addItem('지난달 보고서 만들기', 'menuLastMonth')
    .addSeparator()
    .addItem('매일 아침 보고서 자동 갱신 켜기', 'menuAutoOn')
    .addItem('자동 갱신 끄기', 'menuAutoOff')
    .addToUi();
}

function menuThisMonth() { menuReports_(monthOf_(0)); }
function menuLastMonth() { menuReports_(monthOf_(-1)); }

function menuReports_(month) {
  var made = reportAll_(month);
  SpreadsheetApp.getUi().alert(made.length ? month + ' 보고서를 만들었습니다:\n' + made.join('\n') : '보고서를 만들 점검표 탭이 없습니다.');
}

function menuAutoOn() {
  menuAutoOff_(true);
  ScriptApp.newTrigger('daybycheckAuto').timeBased().everyDays(1).atHour(6).create();
  daybycheckAuto();
  SpreadsheetApp.getUi().alert('켰습니다. 매일 아침 6시쯤 이번 달 보고서가 새로 갱신되고, 매월 1~3일에는 지난달 보고서도 마무리됩니다.');
}

function menuAutoOff() { menuAutoOff_(false); }

function menuAutoOff_(silent) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    // 이름 변경 전에 켜 둔 옛 트리거(dailycheckAuto)도 함께 지운다
    var h = t.getHandlerFunction();
    if (h === 'daybycheckAuto' || h === 'dailycheckAuto') ScriptApp.deleteTrigger(t);
  });
  if (!silent) SpreadsheetApp.getUi().alert('자동 갱신을 껐습니다.');
}

/** 매일 자동 실행: 이번 달 갱신 + 월초(1~3일)에는 지난달도 마무리 */
function daybycheckAuto() {
  reportAll_(monthOf_(0));
  var day = Number(Utilities.formatDate(new Date(), tz_(), 'd'));
  if (day <= 3) reportAll_(monthOf_(-1));
}

function monthOf_(delta) {
  var now = new Date();
  var d = new Date(now.getFullYear(), now.getMonth() + delta, 1);
  return Utilities.formatDate(d, tz_(), 'yyyy-MM');
}

/** 그 달의 보고서 만들기: 월별 탭은 그 달 탭만, 월이 없는 탭은 항상. 숨김·_ 탭 제외 */
function reportAll_(month) {
  var now = new Date();
  var names = [];
  SpreadsheetApp.getActive().getSheets().forEach(function (s) {
    var n = s.getName();
    if (s.isSheetHidden() || n.charAt(0) === '_') return;
    var p = dc_parseTab(n);
    if (p.m && dc_tabYM(p, now.getFullYear(), now.getMonth() + 1) !== month) return;
    names.push(n);
  });
  return names.map(function (n) { return makeReport_(n, month).sheet; });
}

/** _사진기록 탭에 한 장씩 한 줄 (칸 안 미리보기 + 원본 링크) */
function logPhotos_(rows) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(PHOTO_LOG);
  if (!sh) {
    sh = ss.insertSheet(PHOTO_LOG, ss.getNumSheets());
    sh.getRange(1, 1, 1, 9).setValues([['날짜', '시각', '점검표', '항목', '그때 값', '메모', '점검자', '사진', '원본']])
      .setFontWeight('bold').setBackground('#f1f3f4');
    sh.setFrozenRows(1);
    sh.setColumnWidth(6, 220);
    sh.setColumnWidth(8, 120);
    sh.setTabColor('#f4b400');
  }
  rows.forEach(function (p) {
    sh.appendRow([p.date, p.time ? "'" + p.time : '', p.tab, p.label, p.value, p.note, p.inspector, '', '']);
    var r = sh.getLastRow();
    sh.getRange(r, 1).setNumberFormat('yyyy-MM-dd');
    if (p.thumb) {
      try {
        // 사진을 공개하지 않고 칸 안에 직접 넣는다 (작은 미리보기)
        var img = SpreadsheetApp.newCellImage().setSourceUrl('data:image/jpeg;base64,' + p.thumb).setAltTextTitle(p.label).build();
        sh.getRange(r, 8).setValue(img);
        sh.setRowHeight(r, 90);
      } catch (e) {
        sh.getRange(r, 8).setValue('(미리보기 없음)');
      }
    }
    sh.getRange(r, 9).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('열기').setLinkUrl(p.url).build());
  });
}

/* ───────────── 월간 보고서 탭 ───────────── */

function makeReport_(tabName, month) {
  if (!/^\d{4}-\d{2}$/.test(String(month))) throw new Error('보고서 달이 올바르지 않습니다: ' + month);
  var ss = SpreadsheetApp.getActive();
  var src = ss.getSheetByName(tabName);
  if (!src) throw new Error('시트에 "' + tabName + '" 탭이 없습니다');
  var tz = tz_();
  var data = readSheet_(src, Number(month.slice(0, 4))).data;
  var now = new Date();
  var rep = dc_reportGrid(tabName, data, month, Utilities.formatDate(now, tz, 'yyyy-MM-dd'), Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm'), readActions_(ss));
  var m = rep.meta;

  var sh = ss.getSheetByName(rep.sheetName) || ss.insertSheet(rep.sheetName, ss.getNumSheets());
  sh.clear(); // 내용·서식만 지우고 그래프는 남겨 둔다 (슬라이드 연결 유지)
  sh.setTabColor('#4285f4');

  var rows = rep.rows.map(function (r) { return r.slice(); });
  var dl = m.daily;
  for (var i = 0; i < dl.count; i++) {
    var ds = rows[dl.first + i][0].split('-');
    rows[dl.first + i][0] = new Date(Number(ds[0]), Number(ds[1]) - 1, Number(ds[2]));
  }
  sh.getRange(1, 1, rows.length, rep.width).setValues(rows);

  sh.getRange(m.title + 1, 1).setFontSize(16).setFontWeight('bold');
  sh.getRange(m.sub + 1, 1).setFontColor('#80868b');
  m.sections.forEach(function (r) { sh.getRange(r + 1, 1, 1, rep.width).setBackground('#e8f0fe').setFontWeight('bold'); });
  m.headers.forEach(function (r) { sh.getRange(r + 1, 1, 1, rep.width).setBackground('#f1f3f4').setFontWeight('bold'); });
  m.bad.forEach(function (rc) { sh.getRange(rc[0] + 1, rc[1] + 1).setFontColor('#d93025').setFontWeight('bold'); });
  m.photo.forEach(function (rc) { sh.getRange(rc[0] + 1, rc[1] + 1).setBackground(PHOTO_COLOR); });
  m.links.forEach(function (l) {
    sh.getRange(l.r + 1, l.c + 1).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(l.text).setLinkUrl(l.url).build());
  });
  if (dl.count) sh.getRange(dl.first + 1, 1, dl.count, 1).setNumberFormat('M/d (ddd)');
  sh.setColumnWidth(1, 150);
  if (rep.width > 1) sh.autoResizeColumns(2, rep.width - 1);

  // 그래프: 숫자 항목마다 날짜별 선 그래프. 제목이 같은 그래프는 새로 만들지 않고 고쳐 쓴다.
  var old = {};
  sh.getCharts().forEach(function (c) { old[String(c.getOptions().get('title'))] = c; });
  var chartCol = rep.width + 2;
  var warnings = [];
  dl.cols.forEach(function (dc, k) {
    if (!dl.count) return;
    try {
      var prev = old[dc.label];
      delete old[dc.label];
      var b = (prev ? prev.modify() : sh.newChart())
        .setChartType(Charts.ChartType.LINE)
        .clearRanges()
        .addRange(sh.getRange(dl.header + 1, 1, dl.count + 1, 1))
        .addRange(sh.getRange(dl.header + 1, dc.col + 1, dl.count + 1, 1))
        .setNumHeaders(1)
        .setPosition(1 + k * 16, chartCol, 0, 0)
        .setOption('title', dc.label)
        .setOption('legend', { position: 'none' })
        .setOption('pointSize', 6)
        .setOption('width', 560)
        .setOption('height', 300)
        .setOption('hAxis', { format: 'M/d' })
        .setOption('vAxis', { title: dc.crit ? '기준 ' + dc.crit : '' });
      if (prev) sh.updateChart(b.build());
      else sh.insertChart(b.build());
    } catch (e) {
      warnings.push(dc.label + ' 그래프: ' + e.message);
    }
  });
  Object.keys(old).forEach(function (t) { sh.removeChart(old[t]); });

  return { sheet: rep.sheetName, url: ss.getUrl() + '#gid=' + sh.getSheetId(), warnings: warnings };
}

/** 사진 칸 메모 글: 첫 줄 요약, 둘째 줄 "설명", 그 아래 링크 */
function dc_photoNote(count, inspector, time, note, urls) {
  var head = '📷 사진 ' + count + '장' + (inspector || time ? ' · ' + [inspector, time].filter(function (x) { return x; }).join(' ') : '');
  var lines = [head];
  if (note) lines.push('"' + String(note).replace(/\s*\n\s*/g, ' ') + '"');
  return lines.concat(urls).join('\n');
}

/** 메모 글 → 사진 설명들 ("…" 줄) */
function dc_noteMemos(n) {
  var out = [];
  String(n || '').split('\n').forEach(function (line) {
    var m = line.trim().match(/^"(.*)"$/);
    if (m && m[1]) out.push(m[1]);
  });
  return out;
}

/* ── 항목 해석 (앱의 src/sheet/parse.ts 와 같은 규칙) ── */

function dc_num(s) {
  if (typeof s === 'number') return s;
  var t = String(s === null || s === undefined ? '' : s).replace(/,/g, '').trim();
  if (!/^-?\d*\.?\d+$/.test(t)) return null;
  return parseFloat(t);
}

function dc_splitUnit(label) {
  var m = String(label).match(/^(.*?)\s*[(（]\s*([^()（）]+?)\s*[)）]\s*$/);
  return m && m[1] ? { name: m[1].trim(), unit: m[2] } : { name: String(label).trim(), unit: '' };
}

function dc_range(c) {
  var s = String(c).replace(/\s+/g, ' ').trim();
  var m = s.match(/^(-?[\d.,]+)\s*[~∼〜]\s*(-?[\d.,]+)$/);
  if (m) return { min: dc_num(m[1]), max: dc_num(m[2]) };
  var out = { min: null, max: null };
  var re = /(-?[\d.,]+)\s*(이상|초과|이하|미만)|(>=|≥|>|<=|≤|<)\s*(-?[\d.,]+)/g;
  var mm;
  while ((mm = re.exec(s))) {
    var v = dc_num(mm[1] !== undefined ? mm[1] : mm[4]);
    var op = mm[2] || mm[3];
    if (v === null) continue;
    if (['이상', '초과', '>=', '≥', '>'].indexOf(op) >= 0) out.min = v;
    else out.max = v;
  }
  return out.min !== null || out.max !== null ? out : null;
}

var DC_PAIRS = [
  ['on', 'off'], ['up', 'down'], ['yes', 'no'], ['예', '아니오'], ['o', 'x'], ['정상', '이상'],
  ['양호', '불량'], ['ok', 'ng'], ['합격', '불합격'], ['적합', '부적합'], ['유', '무'],
];
var DC_NORMAL = ['o', '정상', '양호', 'ok', '합격', '적합'];

/** 고를 수 있지만 «이상»으로 세지 않는 답 */
var DC_NA = ['해당없음', '해당 없음', '미해당', 'n/a', 'na', '없음', '이상 없음', '이상없음'];
function dc_isNA(s) { return DC_NA.indexOf(dc_str(s).toLowerCase()) >= 0; }

/**
 * 한 행 → 입력 방식과 이상 판정 기준 (앱의 src/sheet/parse.ts toCheckItem 과 같은 규칙)
 *  «기준» 칸 쓰는 법
 *   on/off · 양호/주의/위험/해당없음   선택 (맨 앞이 정상, «해당없음»은 이상이 아님)
 *   복수: 누수/파손/오염/소음        여러 개 고르기 (하나라도 고르면 이상, «이상 없음» 버튼)
 *   100~150 · 40 이상 · 95 이하        숫자
 *   1~5점 (, 3 이상)                  점수 버튼 (뒤의 범위를 벗어나면 이상)
 *   누적 (, 사용량 500 이하)           계량기: 지난 값과의 차이(사용량)를 자동 계산해 판정
 *   기한 (30일)                        날짜: 기한이 지났거나 30일 안에 다가오면 이상
 *   날짜                               날짜 (판정 없음)
 *  단위가 «개·EA·건·대·명»이면 정수 수량
 * 돌려주는 값: { type: number|choice|multi|scale|date|memo, unit, min, max, bad[], opts[], from, to, cum, due, crit }
 */
function dc_kind(label, criteria, values, unitCol) {
  var unit = dc_str(unitCol) || dc_splitUnit(label).unit;
  var c = String(criteria || '').replace(/사진|📷/g, '').replace(/필수/g, '').replace(/^[\s,·/]+|[\s,·/]+$/g, '').trim();
  var k = { type: 'memo', unit: unit, min: null, max: null, bad: [], opts: [], from: null, to: null, cum: false, due: null, crit: c };
  if (/^(특이사항|비고|메모)$/.test(String(label).trim())) return k;
  if (/^서명$/.test(c)) { k.type = 'sign'; return k; }
  var qm = c.match(/^qr\s*(?:[:：]\s*(.+))?$/i);
  if (qm) { k.type = 'qr'; k.opts = qm[1] ? [qm[1].trim()] : []; return k; }
  var m = c.match(/^(복수|여러\s*개|다중)\s*[:：]\s*(.+)$/);
  if (m) {
    k.type = 'multi';
    k.opts = m[2].split(/[\/,]/).map(function (s) { return s.trim(); }).filter(function (s) { return s; });
    return k;
  }
  m = c.match(/(\d+)\s*[~∼〜]\s*(\d+)\s*점/);
  if (m) {
    k.type = 'scale'; k.from = +m[1]; k.to = +m[2];
    var sr = dc_range(c.replace(m[0], '').replace(/^[\s,·]+|[\s,·]+$/g, ''));
    if (sr) { k.min = sr.min; k.max = sr.max; }
    return k;
  }
  if (/기한|유효/.test(c)) {
    k.type = 'date';
    var dm = c.match(/(\d+)\s*일/);
    k.due = dm ? +dm[1] : 0;
    return k;
  }
  if (/^날짜$/.test(c)) { k.type = 'date'; return k; }
  if (/누적/.test(c)) {
    k.type = 'number'; k.cum = true;
    var cr = dc_range(c.replace(/누적|사용량|[,·]/g, ' ').trim());
    if (cr) { k.min = cr.min; k.max = cr.max; }
    return k;
  }
  var nm = c.match(/^(.+?)\s*[;；]\s*정상\s*[:：]\s*(.+)$/);
  if (nm) {
    var o2 = nm[1].split('/').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
    var ok2 = dc_list(nm[2]);
    k.type = 'choice'; k.opts = o2;
    k.bad = o2.filter(function (o) { return ok2.indexOf(o) < 0 && !dc_isNA(o); });
    return k;
  }
  if (c && c.indexOf('/') >= 0 && !dc_range(c)) {
    var opts = c.split('/').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
    if (opts.length >= 2) {
      k.type = 'choice'; k.opts = opts;
      k.bad = opts.slice(1).filter(function (o) { return !dc_isNA(o); });
      return k;
    }
  }
  var r = c ? dc_range(c) : null;
  if (r) { k.type = 'number'; k.min = r.min; k.max = r.max; return k; }
  if (/숫자|수치|수량|개수/.test(c) || unit) { k.type = 'number'; return k; }
  if (/메모|글|텍스트/.test(c)) return k;
  var vals = values.filter(function (v) { return v !== '' && v !== null && v !== undefined; });
  if (vals.length && vals.every(function (v) { return dc_num(v) !== null; })) { k.type = 'number'; return k; }
  var low = vals.map(function (v) { return String(v).trim().toLowerCase(); });
  var pair = null;
  DC_PAIRS.forEach(function (p) {
    if (!pair && low.length && low.every(function (d) { return p.indexOf(d) >= 0; })) pair = p;
  });
  if (pair) {
    k.type = 'choice';
    if (DC_NORMAL.indexOf(pair[0]) >= 0) { k.bad = [pair[1]]; k.crit = '정상: ' + pair[0]; }
  }
  return k;
}

/** 값 하나만 보고 판정 (누적·기한처럼 다른 값이 필요한 것은 dc_isBadAt) */
function dc_isBad(k, v) {
  if (v === '' || v === null || v === undefined) return false;
  if (k.type === 'number' || k.type === 'scale') {
    var n = dc_num(v);
    if (n === null) return false;
    return (k.min !== null && n < k.min) || (k.max !== null && n > k.max);
  }
  if (k.type === 'choice') {
    var s = String(v).trim().toLowerCase();
    return k.bad.some(function (b) { return b.toLowerCase() === s; });
  }
  if (k.type === 'multi') return dc_str(v) !== '' && !dc_isNA(v);
  if (k.type === 'qr') return k.opts.length > 0 && dc_str(v) !== k.opts[0]; // 다른 설비의 QR
  return false;
}

/** 누적(계량기): 이 날짜 바로 전에 기록된 값 */
function dc_prevValue(values, date) {
  var best = null, bestDate = '';
  Object.keys(values || {}).forEach(function (d) {
    if (d < date && d > bestDate && dc_num(values[d]) !== null) { best = dc_num(values[d]); bestDate = d; }
  });
  return best;
}

/** 누적이면 사용량(지난 값과의 차이), 아니면 null */
function dc_usage(k, values, date, v) {
  if (!k.cum) return null;
  var n = dc_num(v), p = dc_prevValue(values, date);
  return n === null || p === null ? null : dc_round(n - p);
}

/** 날짜 «yyyy-MM-dd» → 그 날 0시의 시각(ms) */
function dc_dayMs(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null;
}

/** 칸 하나 판정: 점검 날짜(date)와 그 항목의 다른 날 값(values)까지 본다 */
function dc_isBadAt(k, values, date, v) {
  if (v === '' || v === null || v === undefined) return false;
  if (k.cum) {
    var u = dc_usage(k, values, date, v);
    return u !== null && ((k.min !== null && u < k.min) || (k.max !== null && u > k.max));
  }
  if (k.type === 'date') {
    if (k.due === null) return false;
    var exp = dc_dayMs(dc_isDate(v) ? dc_dateStr(v) : v), at = dc_dayMs(date);
    return exp !== null && at !== null && exp <= at + k.due * 86400000;
  }
  return dc_isBad(k, v);
}

function dc_round(n) { return Math.round(n * 100) / 100; }

var DC_WEEK = ['일', '월', '화', '수', '목', '금', '토'];
function dc_dayText(ds) {
  var p = ds.split('-');
  var w = DC_WEEK[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()];
  return Number(p[1]) + '/' + Number(p[2]) + ' (' + w + ')';
}

/**
 * 월간 보고서 표 만들기 → { sheetName, width, rows[][], meta }
 * meta 의 행·열 번호는 0부터. 시트에 쓰는 쪽(makeReport_)과 가짜 서버가 함께 쓴다.
 */
function dc_reportGrid(tab, data, month, todayStr, nowText, actions) {
  var y = Number(month.slice(0, 4)), mo = Number(month.slice(5, 7));
  var dates = data.dates.filter(function (d) { return d.slice(0, 7) === month; }).sort();
  var items = data.items.map(function (it) {
    var vals = dates.map(function (d) { return it.values[d]; });
    var k = dc_kind(it.label, it.criteria, vals, it.unit);
    var name = (it.no ? it.no + ' ' : '') + it.label;
    if (k.cum) {
      // 계량기(누적): 보고서는 읽은 값 대신 날마다의 사용량(전날 값과의 차이)으로
      var use = {};
      Object.keys(it.values).forEach(function (d) { var u = dc_usage(k, it.values, d, it.values[d]); if (u !== null) use[d] = u; });
      it = { row: it.row, label: it.label, criteria: it.criteria, unit: it.unit, no: it.no, values: use, photos: it.photos, memos: it.memos };
      k = { type: 'number', unit: k.unit, min: k.min, max: k.max, bad: [], opts: [], cum: false, due: null, crit: k.crit };
      name += ' 사용량';
    }
    return { it: it, k: k, name: name };
  });

  var rows = [], meta = { title: 0, sub: 1, sections: [], headers: [], bad: [], photo: [], links: [], daily: { header: 0, first: 0, count: 0, cols: [] } };
  var push = function (r) { rows.push(r); return rows.length - 1; };

  // 점검한 날 · 평일 수
  var checked = dates.filter(function (d) {
    return data.inspector[d] || items.some(function (x) { var v = x.it.values[d]; return v !== '' && v !== undefined && v !== null; });
  });
  var dim = new Date(y, mo, 0).getDate();
  var thisMonth = todayStr.slice(0, 7);
  var lastDay = month < thisMonth ? dim : month === thisMonth ? Number(todayStr.slice(8, 10)) : 0;
  var weekdays = [], missed = [];
  for (var d = 1; d <= lastDay; d++) {
    var wd = new Date(y, mo - 1, d).getDay();
    if (wd === 0 || wd === 6) continue;
    var ds = month + '-' + dc_pad(d);
    if (ds === todayStr && checked.indexOf(ds) < 0) continue; // 오늘은 아직 점검 전일 수 있음
    weekdays.push(ds);
    if (checked.indexOf(ds) < 0) missed.push(ds);
  }

  // 이상 · 사진 사건
  var events = [];
  items.forEach(function (x) {
    dates.forEach(function (d) {
      var v = x.it.values[d];
      var bad = dc_isBadAt(x.k, x.it.values, d, v);
      var ph = x.it.photos[d] || [];
      if (bad || ph.length) events.push({ date: d, x: x, value: v === undefined ? '' : v, bad: bad, photos: ph, memo: (x.it.memos && x.it.memos[d]) || '' });
    });
  });
  var badCount = {};
  events.forEach(function (e) { if (e.bad) badCount[e.x.name] = (badCount[e.x.name] || 0) + 1; });
  var badTotal = events.filter(function (e) { return e.bad; }).length;
  var photoTotal = events.reduce(function (s, e) { return s + e.photos.length; }, 0);

  push([tab + ' 월간 점검 보고서 — ' + y + '년 ' + mo + '월']);
  push(['만든 시각 ' + nowText + ' · 이 탭은 자동으로 만들어지며, 다시 만들면 내용이 새로 바뀝니다.']);
  push([]);

  meta.sections.push(push(['요약']));
  var rate = weekdays.length ? Math.round((checked.filter(function (d) { return weekdays.indexOf(d) >= 0; }).length / weekdays.length) * 100) : 0;
  push(['• 점검한 날 ' + checked.length + '일 · 평일 ' + weekdays.length + '일 중 점검률 ' + rate + '%']);
  if (missed.length) push(['• 점검이 빠진 평일: ' + missed.map(dc_dayText).join(', ')]);
  var top = Object.keys(badCount).sort(function (a, b) { return badCount[b] - badCount[a]; }).slice(0, 3);
  var lineBad = push([badTotal ? '• 기준을 벗어난 경우 ' + badTotal + '건 — ' + top.map(function (l) { return l + ' ' + badCount[l] + '회'; }).join(', ') : '• 기준을 벗어난 항목은 없었습니다.']);
  if (badTotal) meta.bad.push([lineBad, 0]);
  var acts = (actions || []).filter(function (a) { return a.tab === tab && String(a.date).slice(0, 7) === month; });
  if (acts.length) {
    var open = acts.filter(function (a) { return a.status === ST_OPEN; }).length;
    var done = acts.filter(function (a) { return a.status === ST_DONE; }).length;
    var lineAct = push(['• 조치: 완료 ' + done + '건' + (open ? ' · 아직 조치가 필요한 것 ' + open + '건 («' + ACTION_TAB + '» 탭)' : ' · 남은 조치 없음')]);
    if (open) meta.bad.push([lineAct, 0]);
  }
  if (photoTotal) push(['• 현장 사진 ' + photoTotal + '장 (아래 «이상 · 사진 목록», 전체는 «' + PHOTO_LOG + '» 탭)']);
  items.forEach(function (x) {
    if (x.k.type !== 'number') return;
    var nums = dates.map(function (d) { return dc_num(x.it.values[d]); }).filter(function (n) { return n !== null; });
    if (nums.length < 4) return;
    var h = Math.floor(nums.length / 2);
    var a = nums.slice(0, h).reduce(function (s, n) { return s + n; }, 0) / h;
    var b = nums.slice(h).reduce(function (s, n) { return s + n; }, 0) / (nums.length - h);
    var ch = a !== 0 ? ((b - a) / Math.abs(a)) * 100 : 0;
    if (Math.abs(ch) >= 10) push(['• ' + x.name + ': 달 후반 평균이 전반보다 ' + Math.abs(Math.round(ch)) + '% ' + (ch > 0 ? '높습니다' : '낮습니다')]);
  });
  var who = [];
  dates.forEach(function (d) { var w = data.inspector[d]; if (w && who.indexOf(String(w)) < 0) who.push(String(w)); });
  if (who.length) push(['• 점검자: ' + who.join(', ')]);
  push([]);

  meta.sections.push(push(['항목별 요약']));
  meta.headers.push(push(['항목', '단위', '기준', '입력', '합계', '평균', '최소', '최대', '결과 분포', '이상', '이상 날짜']));
  items.forEach(function (x) {
    var vals = dates.map(function (d) { return x.it.values[d]; }).filter(function (v) { return v !== '' && v !== undefined && v !== null; });
    var badDates = dates.filter(function (d) { return dc_isBadAt(x.k, x.it.values, d, x.it.values[d]); });
    var row = [x.name, x.k.unit, x.k.crit, vals.length, '', '', '', '', '', badDates.length || '', badDates.map(dc_dayText).join(', ')];
    if (x.k.type === 'number' || x.k.type === 'scale') {
      var nums = vals.map(dc_num).filter(function (n) { return n !== null; });
      if (nums.length) {
        var sum = nums.reduce(function (s, n) { return s + n; }, 0);
        row[4] = dc_round(sum); row[5] = dc_round(sum / nums.length);
        row[6] = Math.min.apply(null, nums); row[7] = Math.max.apply(null, nums);
      }
    } else if (x.k.type === 'choice' || x.k.type === 'multi') {
      var cnt = {}, order = [];
      vals.forEach(function (v) {
        (x.k.type === 'multi' ? String(v).split(/\s*,\s*/) : [String(v)]).forEach(function (s) { if (!s) return; if (!(s in cnt)) { cnt[s] = 0; order.push(s); } cnt[s]++; });
      });
      row[8] = order.map(function (s) { return s + ' ' + cnt[s]; }).join(' · ');
    }
    var r = push(row);
    if (badDates.length) { meta.bad.push([r, 9]); meta.bad.push([r, 10]); }
  });
  push([]);

  meta.sections.push(push(['이상 · 사진 목록']));
  if (!events.length) push(['이 달에는 기준을 벗어난 값이나 현장 사진이 없습니다.']);
  else {
    meta.headers.push(push(['날짜', '항목', '값', '기준', '구분', '점검자', '설명', '사진']));
    events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.x.it.row - b.x.it.row; });
    events.forEach(function (e) {
      var kind = e.bad && e.photos.length ? '기준 벗어남 · 사진' : e.bad ? '기준 벗어남' : '사진';
      var r = push([dc_dayText(e.date), e.x.name, e.value, e.x.k.crit, kind, String(data.inspector[e.date] || ''), e.memo, '']);
      if (e.bad) { meta.bad.push([r, 2]); meta.bad.push([r, 4]); }
      if (e.photos.length) {
        meta.photo.push([r, 7]);
        meta.links.push({ r: r, c: 7, text: '사진 ' + e.photos.length + '장', url: e.photos[0] });
      }
    });
  }
  push([]);

  // 그래프 자료: 날짜별 숫자 값
  var numeric = items.filter(function (x) { return x.k.type === 'number' || x.k.type === 'scale'; });
  meta.sections.push(push(['날짜별 값 (그래프 자료)']));
  var hdr = ['날짜'].concat(numeric.map(function (x) { return x.name; })).concat(['점검자']);
  meta.daily.header = push(hdr);
  meta.headers.push(meta.daily.header);
  meta.daily.first = rows.length;
  dates.forEach(function (d) {
    var r = push([d].concat(numeric.map(function (x) { var n = dc_num(x.it.values[d]); return n === null ? '' : n; })).concat([String(data.inspector[d] || '')]));
    numeric.forEach(function (x, i) { if (dc_isBadAt(x.k, x.it.values, d, x.it.values[d])) meta.bad.push([r, i + 1]); });
  });
  meta.daily.count = dates.length;
  meta.daily.cols = numeric.map(function (x, i) { return { col: i + 1, label: x.name, crit: x.k.crit }; });
  if (!dates.length) push(['이 달에는 기록이 없습니다.']);

  var width = Math.max(11, hdr.length);
  rows = rows.map(function (r) { var o = r.slice(); while (o.length < width) o.push(''); return o; });
  return { sheetName: '_월간 ' + month + ' ' + tab, width: width, rows: rows, meta: meta };
}
