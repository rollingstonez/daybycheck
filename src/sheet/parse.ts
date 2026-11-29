import { NA_OPTIONS, type CheckItem } from '../types';

/** 시트 한 행 (Code.gs 의 dc_read 결과) */
export interface SheetItem {
  row: number;
  label: string;
  criteria: string;
  values: Record<string, string | number>;
  /** 사진 링크 (날짜별). 새 양식은 «사진저장» 칸의 링크 하나 (1장이면 사진, 2장 이상이면 폴더) */
  photos: Record<string, string[]>;
  /** 특이사항 (날짜별). 새 양식은 «특이사항» 칸, 예전 양식은 사진 메모의 설명 */
  memos?: Record<string, string>;
  /** «단위» 칸 (새 양식). 없으면 점검사항 글자의 괄호에서 읽는다: "오일 (ml)" */
  unit?: string;
  /** «번호» 칸 (예: 01) */
  no?: string;
}

/** 사진·메모를 모으는 행 이름. 시트에 없으면 첫 «이상 발견» 저장 때 자동으로 생긴다 */
export const REMARK_LABEL = '특이사항';

export interface SheetTab {
  tab: string;
  /** 탭 이름에서 읽은 월 «yyyy-MM» (월이 없으면 '') */
  ym?: string;
  /** 오래된 월별 탭: 이름만 받음 (내용은 필요할 때 따로 불러온다) */
  lite?: boolean;
  hasCriteria: boolean;
  dates: string[];
  items: SheetItem[];
  inspector: Record<string, string>;
  time: Record<string, string>;
}

/** "오일 (ml)" → { name: "오일", unit: "ml" } */
export function splitUnit(label: string) {
  const m = label.match(/^(.*?)\s*[(（]\s*([^()（）]+?)\s*[)）]\s*$/);
  return m && m[1] ? { name: m[1].trim(), unit: m[2] } : { name: label.trim(), unit: undefined };
}

// 흔한 2지선다: 앞이 정상. NORMAL_KNOWN 에 있는 쌍은 기준이 없어도 뒤쪽을 이상으로 본다.
const KNOWN_PAIRS = [
  ['on', 'off'], ['up', 'down'], ['yes', 'no'], ['예', '아니오'], ['o', 'x'], ['정상', '이상'],
  ['양호', '불량'], ['ok', 'ng'], ['합격', '불합격'], ['적합', '부적합'], ['유', '무'],
];
const NORMAL_KNOWN = new Set(['o', '정상', '양호', 'ok', '합격', '적합']);

const num = (s: string) => {
  const n = parseFloat(s.replace(/,/g, ''));
  return isNaN(n) ? undefined : n;
};

/** "100~150", "40 이상", "95 이하", "≥40", "40이상 50이하" → min/max */
export function parseRange(c: string): { min?: number; max?: number } | null {
  const s = c.replace(/\s+/g, ' ').trim();
  let m = s.match(/^(-?[\d.,]+)\s*[~∼〜]\s*(-?[\d.,]+)$/);
  if (m) return { min: num(m[1]), max: num(m[2]) };
  const out: { min?: number; max?: number } = {};
  for (const mm of s.matchAll(/(-?[\d.,]+)\s*(이상|초과|이하|미만)|(>=|≥|>|<=|≤|<)\s*(-?[\d.,]+)/g)) {
    const v = num(mm[1] ?? mm[4]);
    const op = mm[2] ?? mm[3];
    if (v === undefined) continue;
    if (['이상', '초과', '>=', '≥', '>'].includes(op)) out.min = v;
    else out.max = v;
  }
  return out.min !== undefined || out.max !== undefined ? out : null;
}

const isNumeric = (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^-?[\d,]*\.?\d+$/.test(v.trim()));

export const sheetItemId = (tab: string, label: string) => `s:${tab}:${label}`;

/** 시트 한 행 → 앱 입력 항목 */
const trimSep = (s: string) => s.replace(/^[\s,·/]+|[\s,·/]+$/g, '').trim();

/**
 * 시트 한 행 → 앱 입력 항목.
 * criteria 는 «기준, 필수, 사진» 묶음 글 (시트 스크립트가 기준·필수값 지정·사진 필수 칸을 합쳐 보낸다)
 */
export function toCheckItem(tab: string, si: SheetItem): CheckItem {
  const split = splitUnit(si.label);
  const name = si.unit !== undefined ? si.label.trim() : split.name;
  const unit = si.unit !== undefined ? si.unit.trim() || undefined : split.unit;
  const rawCrit = si.criteria ?? '';
  const photo = /사진|📷/.test(rawCrit);
  const crit = trimSep(rawCrit.replace(/사진|📷/g, ''));
  const base: CheckItem = {
    id: sheetItemId(tab, si.label),
    label: name,
    unit,
    type: 'memo',
    required: /필수/.test(crit),
    photo,
    no: si.no || undefined,
    sheetLabel: si.label,
    sheetCriteria: rawCrit,
  };
  const c = trimSep(crit.replace(/필수/g, '').replace(/\s*,\s*,\s*/g, ', '));
  if (/^(특이사항|비고|메모)$/.test(si.label.trim())) return base;
  const isNA = (o: string) => NA_OPTIONS.includes(o.trim().toLowerCase());
  const integer = !!unit && /^(개|ea|건|대|명|회|병|통)$/i.test(unit.trim());

  // 0) 시트 «기준» 칸의 입력 방식 표시 (Code.gs 의 dc_kind 와 같은 규칙)
  if (/^서명$/.test(c)) return { ...base, type: 'sign' };
  const qm = c.match(/^qr\s*(?:[:：]\s*(.+))?$/i);
  if (qm) return { ...base, type: 'qr', qrCode: qm[1]?.trim() || undefined };
  let m = c.match(/^(복수|여러\s*개|다중)\s*[:：]\s*(.+)$/);
  if (m) return { ...base, type: 'multi', options: m[2].split(/[/,]/).map((s) => s.trim()).filter(Boolean) };
  m = c.match(/(\d+)\s*[~∼〜]\s*(\d+)\s*점/);
  if (m) {
    const r = parseRange(trimSep(c.replace(m[0], '')));
    return { ...base, type: 'scale', scaleFrom: +m[1], scaleTo: +m[2], ...(r ?? {}) };
  }
  if (/기한|유효/.test(c)) {
    const dm = c.match(/(\d+)\s*일/);
    return { ...base, type: 'date', dueDays: dm ? +dm[1] : 0 };
  }
  if (/^날짜$/.test(c)) return { ...base, type: 'date' };
  if (/누적/.test(c)) {
    const r = parseRange(c.replace(/누적|사용량|[,·]/g, ' ').trim());
    return { ...base, type: 'number', cumulative: true, ...(r ?? {}) };
  }

  // 0-1) 선택지 + 정상 여러 개: «양호/보통/불량; 정상: 양호, 보통»
  const nm = c.match(/^(.+?)\s*[;；]\s*정상\s*[:：]\s*(.+)$/);
  if (nm) {
    const options = nm[1].split('/').map((s) => s.trim()).filter(Boolean);
    const ok = nm[2].split(/[,/·]/).map((s) => s.trim()).filter(Boolean);
    return { ...base, type: 'choice', options, badOptions: options.filter((o) => !ok.includes(o) && !isNA(o)) };
  }
  // 1) 기준에 선택지 (on/off, up/down, 양호/보통/불량)
  if (c && c.includes('/') && !parseRange(c)) {
    const options = c.split('/').map((s) => s.trim()).filter(Boolean);
    if (options.length >= 2) return { ...base, type: 'choice', options, badOptions: options.slice(1).filter((o) => !isNA(o)) };
  }
  // 2) 숫자 기준
  const range = c ? parseRange(c) : null;
  if (range) return { ...base, type: 'number', integer, ...range };
  if (/숫자|수치|수량|개수/.test(c) || unit) return { ...base, type: 'number', integer };
  if (/메모|글|텍스트/.test(c)) return base;

  // 3) 기준이 없으면 지금까지 적힌 값으로 추측
  const vals = Object.values(si.values).filter((v) => v !== '' && v !== null && v !== undefined);
  if (vals.length && vals.every(isNumeric)) return { ...base, type: 'number' };
  const strs = vals.map((v) => String(v).trim());
  const distinct = [...new Set(strs.map((s) => s.toLowerCase()))];
  const pair = KNOWN_PAIRS.find((p) => distinct.length > 0 && distinct.every((d) => p.includes(d)));
  if (pair) {
    // 시트에 적힌 대소문자 그대로 사용 (예: ON/OFF)
    const cased = pair.map((p) => strs.find((s) => s.toLowerCase() === p) ?? p);
    return { ...base, type: 'choice', options: cased, badOptions: NORMAL_KNOWN.has(pair[0]) ? [cased[1]] : [] };
  }
  if (distinct.length >= 2 && distinct.length <= 4 && strs.every((s) => s.length <= 6)) {
    const freq = new Map<string, number>();
    strs.forEach((s) => freq.set(s, (freq.get(s) ?? 0) + 1));
    return { ...base, type: 'choice', options: [...freq.keys()].sort((a, b) => freq.get(b)! - freq.get(a)!), badOptions: [] };
  }
  return base;
}

export function describeItem(i: CheckItem): string {
  if (i.type === 'choice') return `버튼: ${(i.options ?? []).join(' / ')}`;
  if (i.type === 'number') return '숫자';
  if (i.type === 'yesno') return '예 / 아니오';
  if (i.type === 'photo') return '사진';
  return '메모';
}
