// 개발용 가짜 구글 Apps Script 환경.
// apps-script/Code.gs 를 고치지 않고 그대로 돌리려고, Code.gs 가 쓰는 SpreadsheetApp·DriveApp 등을 메모리 안에서 흉내 낸다.
// (서식·그래프·보호처럼 화면에만 영향을 주는 기능은 받기만 하고 무시한다)
import fs from 'node:fs';
import path from 'node:path';

const pad = (n) => String(n).padStart(2, '0');

/** 어떤 메서드를 불러도 자기 자신을 돌려주는 빈 객체 (차트 만들기 같은 연쇄 호출용) */
function chain(extra = {}) {
  const p = new Proxy(extra, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'then') return undefined;
      return () => p;
    },
  });
  return p;
}

/** Sheets 가 칸에 넣을 때 하는 일: '2026-11-28' → 날짜, "'08:30" → 글자, '120' → 숫자 */
function coerce(v, format) {
  if (typeof v !== 'string' || format === '@') return v;
  if (v.startsWith("'")) return v.slice(1);
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  if (/^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return v;
}

const rich = (text, url) => ({ getText: () => text, getLinkUrl: () => url || null });

class Sheet {
  constructor(ss, name) {
    this.ss = ss;
    this.name = name;
    this.id = ++ss.seq;
    this.hidden = false;
    this.rows = 1000;
    this.cols = 26;
    this.v = []; // 값
    this.n = []; // 메모
    this.l = []; // 링크
    this.bg = []; // 배경
    this.fc = []; // 글자색
    this.f = []; // 숫자 형식
    this.merges = []; // [r, c, nr, nc] (1부터)
    this.depth = []; // 열 그룹 깊이 (열 번호 1부터)
    this.hiddenCols = new Set();
    this.protections = [];
  }
  cell(arr, r, c) {
    return arr[r - 1]?.[c - 1];
  }
  put(arr, r, c, val) {
    (arr[r - 1] ??= [])[c - 1] = val;
  }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  isSheetHidden() { return this.hidden; }
  hideSheet() { this.hidden = true; return this; }
  getSheetId() { return this.id; }
  getIndex() { return this.ss.list.indexOf(this) + 1; }
  getMaxRows() { return this.rows; }
  getMaxColumns() { return this.cols; }
  getLastRow() {
    for (let r = this.v.length; r >= 1; r--) if ((this.v[r - 1] ?? []).some((x) => x !== '' && x !== undefined && x !== null)) return r;
    return 0;
  }
  getLastColumn() {
    let w = 0;
    this.v.forEach((row) => row?.forEach((x, i) => { if (x !== '' && x !== undefined && x !== null && i + 1 > w) w = i + 1; }));
    return w;
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getRange(r, c, nr = 1, nc = 1) { return rangeOf(this, r, c, nr, nc); }
  appendRow(vals) {
    const r = this.getLastRow() + 1;
    vals.forEach((x, i) => this.put(this.v, r, i + 1, coerce(x)));
    return this;
  }
  shiftCols(at, n) {
    // at(1부터) 열 앞에 n칸을 끼운다
    for (const arr of [this.v, this.n, this.l, this.bg, this.f, this.fc]) arr.forEach((row) => row && row.length >= at && row.splice(at - 1, 0, ...Array(n).fill(undefined)));
    this.depth.splice(at, 0, ...Array(n).fill(0));
    this.hiddenCols = new Set([...this.hiddenCols].map((c) => (c >= at ? c + n : c)));
    this.merges = this.merges.map(([r, c, nr, nc]) => (c >= at ? [r, c + n, nr, nc] : [r, c, nr, nc]));
    this.cols += n;
  }
  insertColumnsAfter(c, n) { this.shiftCols(c + 1, n); return this; }
  insertColumnAfter(c) { return this.insertColumnsAfter(c, 1); }
  insertColumnBefore(c) { this.shiftCols(c, 1); return this; }
  deleteColumn(c) { return this.deleteColumns(c, 1); }
  insertRowAfter(r) { return this.insertRowBefore(r + 1); }
  setActiveRange(rg) { this.activeRange = rg; this.ss.active = this; return rg; }
  getActiveRange() { return this.activeRange ?? this.getRange(1, 1); }
  deleteColumns(c, n) {
    for (const arr of [this.v, this.n, this.l, this.bg, this.f, this.fc]) arr.forEach((row) => row && row.splice(c - 1, n));
    this.depth.splice(c, n);
    this.hiddenCols = new Set([...this.hiddenCols].filter((x) => x < c || x >= c + n).map((x) => (x >= c + n ? x - n : x)));
    this.merges = this.merges.filter(([, mc, , mn]) => mc + mn - 1 < c || mc >= c + n).map(([r, mc, nr, mn]) => (mc >= c + n ? [r, mc - n, nr, mn] : [r, mc, nr, mn]));
    this.cols -= n;
    return this;
  }
  insertRowBefore(r) {
    for (const arr of [this.v, this.n, this.l, this.bg, this.f, this.fc]) {
      while (arr.length < r - 1) arr.push([]);
      arr.splice(r - 1, 0, []);
    }
    this.merges = this.merges.map(([mr, c, nr, nc]) => (mr >= r ? [mr + 1, c, nr, nc] : [mr, c, nr, nc]));
    this.rows++;
    return this;
  }
  showColumns(c, n = 1) { for (let i = c; i < c + n; i++) this.hiddenCols.delete(i); return this; }
  getColumnGroupDepth(c) { return this.depth[c] ?? 0; }
  getColumnGroup(c, d) {
    if ((this.depth[c] ?? 0) < d) throw new Error('열 그룹 없음');
    let a = c, b = c;
    while ((this.depth[a - 1] ?? 0) >= d) a--;
    while ((this.depth[b + 1] ?? 0) >= d) b++;
    const sh = this;
    return {
      collapse() { for (let i = a; i <= b; i++) sh.hiddenCols.add(i); return this; },
      expand() { for (let i = a; i <= b; i++) sh.hiddenCols.delete(i); return this; },
    };
  }
  getProtections() { return this.protections; }
  protect() { return protection(this, null); }
  copyTo(ss) {
    const s = ss.insertSheet('사본 ' + this.name);
    for (const k of ['v', 'n', 'l', 'bg', 'f', 'fc']) s[k] = this[k].map((row) => (row ? row.slice() : row));
    Object.assign(s, { rows: this.rows, cols: this.cols, merges: this.merges.map((m) => m.slice()), depth: this.depth.slice(), hiddenCols: new Set(this.hiddenCols) });
    return s;
  }
  clearContents() { this.v = []; this.l = []; return this; }
  clear() { this.v = []; this.n = []; this.l = []; this.bg = []; this.f = []; this.merges = []; return this; }
  getCharts() { return []; }
  newChart() { return chain({ build: () => ({}) }); }
}

function protection(sh, range) {
  const p = {
    desc: '',
    setDescription(d) { p.desc = d; return p; },
    getDescription: () => p.desc,
    setWarningOnly: () => p,
    getRange: () => range,
    remove() { sh.protections = sh.protections.filter((x) => x !== p); },
    addEditor: () => p,
    removeEditors: () => p,
    getEditors: () => [],
    canDomainEdit: () => false,
    setDomainEdit: () => p,
  };
  sh.protections.push(p);
  return p;
}

function rangeOf(sh, r, c, nr, nc) {
  const each = (f) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) f(r + i, c + j, i, j); };
  const grid = (arr, map = (x) => x) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => map(sh.cell(arr, r + i, c + j))));
  const impl = {
    getRow: () => r,
    getColumn: () => c,
    getNumRows: () => nr,
    getNumColumns: () => nc,
    getValues: () => grid(sh.v, (x) => (x === undefined || x === null ? '' : x)),
    getNotes: () => grid(sh.n, (x) => x ?? ''),
    getRichTextValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
      const v = sh.cell(sh.v, r + i, c + j);
      return rich(v === undefined || v === null ? '' : String(v), sh.cell(sh.l, r + i, c + j));
    })),
    getNote: () => sh.cell(sh.n, r, c) ?? '',
    getValue: () => sh.cell(sh.v, r, c) ?? '',
    getSheet: () => sh,
    setValue(x) {
      if (x && x.__image) { sh.put(sh.v, r, c, '[사진]'); return proxy; }
      each((rr, cc) => { sh.put(sh.v, rr, cc, coerce(x, sh.cell(sh.f, rr, cc))); sh.put(sh.l, rr, cc, undefined); });
      return proxy;
    },
    setValues(vals) { each((rr, cc, i, j) => sh.put(sh.v, rr, cc, coerce(vals[i][j], sh.cell(sh.f, rr, cc)))); return proxy; },
    setNote(t) { each((rr, cc) => sh.put(sh.n, rr, cc, t)); return proxy; },
    clearNote() { each((rr, cc) => sh.put(sh.n, rr, cc, undefined)); return proxy; },
    clearContent() { each((rr, cc) => { sh.put(sh.v, rr, cc, undefined); sh.put(sh.l, rr, cc, undefined); }); return proxy; },
    clear() { each((rr, cc) => { for (const arr of [sh.v, sh.l, sh.bg, sh.f, sh.fc]) sh.put(arr, rr, cc, undefined); }); return proxy; },
    clearFormat() { each((rr, cc) => { for (const arr of [sh.bg, sh.f, sh.fc]) sh.put(arr, rr, cc, undefined); }); return proxy; },
    setFontColor(c) { each((rr, cc) => sh.put(sh.fc, rr, cc, c ?? undefined)); return proxy; },
    setNumberFormat(f) { each((rr, cc) => sh.put(sh.f, rr, cc, f)); return proxy; },
    getBackgrounds: () => grid(sh.bg, (x) => x ?? '#ffffff'),
    setBackgrounds(vals) { each((rr, cc, i, j) => sh.put(sh.bg, rr, cc, vals[i][j])); return proxy; },
    setBackground(b) { each((rr, cc) => sh.put(sh.bg, rr, cc, b ?? undefined)); return proxy; },
    setRichTextValue(t) { sh.put(sh.v, r, c, t.getText()); sh.put(sh.l, r, c, t.getLinkUrl()); return proxy; },
    merge() { sh.merges.push([r, c, nr, nc]); return proxy; },
    breakApart() { sh.merges = sh.merges.filter(([mr, mc]) => !(mr >= r && mr < r + nr && mc >= c && mc < c + nc)); return proxy; },
    shiftColumnGroupDepth(d) { for (let j = 0; j < nc; j++) sh.depth[c + j] = Math.max(0, (sh.depth[c + j] ?? 0) + d); return proxy; },
    protect: () => protection(sh, proxy),
  };
  const proxy = chain(impl);
  return proxy;
}

class Spreadsheet {
  constructor(name) {
    this.name = name;
    this.seq = 0;
    this.list = [];
  }
  getName() { return this.name; }
  getUrl() { return 'http://localhost/fake-sheet'; }
  getSpreadsheetTimeZone() { return 'Asia/Seoul'; }
  getSheets() { return this.list.slice(); }
  getSheetByName(n) { return this.list.find((s) => s.name === n) ?? null; }
  getNumSheets() { return this.list.length; }
  insertSheet(name, idx) {
    if (this.getSheetByName(name)) throw new Error('같은 이름의 탭이 있습니다: ' + name);
    const s = chain(new Sheet(this, name)); // 서식 같은 나머지 메서드는 받기만 한다
    if (idx === undefined || idx >= this.list.length) this.list.push(s);
    else this.list.splice(idx, 0, s);
    return s;
  }
  deleteSheet(s) { this.list = this.list.filter((x) => x !== s); }
  toast() {}
  getActiveSheet() { return this.active ?? this.list[0]; }
  setActiveSheet(s) { this.active = s; return s; }
  moveActiveSheet(pos) {
    if (!this.active) return;
    this.list = this.list.filter((x) => x !== this.active);
    this.list.splice(pos - 1, 0, this.active);
  }
}

/** 드라이브: 폴더는 디스크의 폴더로 (사진을 브라우저로 열어 볼 수 있게) */
function makeDrive(photoDir, base) {
  const folder = (rel) => ({
    rel,
    getFoldersByName(n) {
      const p = path.join(photoDir, rel, n);
      const has = fs.existsSync(p);
      return { hasNext: () => has, next: () => folder(path.join(rel, n)) };
    },
    createFolder(n) { fs.mkdirSync(path.join(photoDir, rel, n), { recursive: true }); return folder(path.join(rel, n)); },
    createFile(blob) {
      fs.mkdirSync(path.join(photoDir, rel), { recursive: true });
      fs.writeFileSync(path.join(photoDir, rel, blob.name), blob.bytes);
      return file(path.join(rel, blob.name));
    },
    getFiles() {
      const names = fs.existsSync(path.join(photoDir, rel)) ? fs.readdirSync(path.join(photoDir, rel)).filter((f) => fs.statSync(path.join(photoDir, rel, f)).isFile()).sort() : [];
      let i = 0;
      return { hasNext: () => i < names.length, next: () => file(path.join(rel, names[i++])) };
    },
    getUrl: () => `${base}/photos/${rel.split(path.sep).map(encodeURIComponent).join('/')}/`,
  });
  const file = (rel) => ({ getUrl: () => `${base}/photos/${rel.split(path.sep).map(encodeURIComponent).join('/')}` });
  return { getRootFolder: () => folder('') };
}

function formatDate(d, _tz, pattern) {
  const map = { yyyy: d.getFullYear(), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()), HH: pad(d.getHours()), mm: pad(d.getMinutes()), d: d.getDate() };
  return pattern.replace(/yyyy|MM|dd|HH|mm|d/g, (k) => String(map[k]));
}

/** Code.gs 를 돌릴 전역 객체들 */
export function makeGas({ photoDir, base, name = '가짜 시트 (개발용)' }) {
  const ss = new Spreadsheet(name);
  const props = {};
  const globals = {
    SpreadsheetApp: {
      getActive: () => ss,
      getActiveSpreadsheet: () => ss,
      getActiveSheet: () => ss.getActiveSheet(),
      ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' },
      GroupControlTogglePosition: { BEFORE: 'BEFORE', AFTER: 'AFTER' },
      newRichTextValue() {
        let text = '', url = null;
        const b = { setText(t) { text = t; return b; }, setLinkUrl(u) { url = u; return b; }, build: () => rich(text, url) };
        return b;
      },
      newCellImage: () => chain({ build: () => ({ __image: true }) }),
      newDataValidation: () => chain({ build: () => ({}) }),
      getUi: () => chain({ alert: () => undefined }),
    },
    LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate,
      base64Decode: (s) => Buffer.from(s, 'base64'),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
    },
    DriveApp: makeDrive(photoDir, base),
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ setMimeType: () => ({ content: s }) }),
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => chain(), deleteTrigger() {} },
    Charts: { ChartType: { LINE: 'LINE' } },
    PropertiesService: { getDocumentProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
  };
  return { ss, globals };
}
