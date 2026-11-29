import { NA_OPTIONS, type CheckItem, type ItemValue } from './types';

export const uid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

const pad = (n: number) => String(n).padStart(2, '0');

/** 현지 시간 기준 YYYY-MM-DD */
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateStr(new Date());
export const thisMonth = () => today().slice(0, 7);

export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const prettyDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  const w = WEEK[new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${w})`;
};

/** 판정에 필요한 주변 정보: 누적(계량기)은 지난 값, 기한은 점검 날짜 */
export interface JudgeCtx {
  /** 이 날짜 바로 전에 기록된 값 (누적 항목) */
  prev?: number;
  /** 점검 날짜 yyyy-MM-dd (기한 항목) */
  date?: string;
}

/** 누적(계량기) 항목의 사용량 = 이번 값 − 지난 값 */
export function usageOf(item: CheckItem, v: ItemValue | undefined, ctx?: JudgeCtx): number | undefined {
  if (!item.cumulative || ctx?.prev === undefined) return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return isNaN(n) ? undefined : Math.round((n - ctx.prev) * 100) / 100;
}

const outOfRange = (item: CheckItem, n: number) => (item.min !== undefined && n < item.min) || (item.max !== undefined && n > item.max);

/** 입력값이 기준을 벗어났는지 (시트 스크립트 Code.gs 의 dc_isBadAt 과 같은 규칙) */
export function isAbnormal(item: CheckItem, v: ItemValue | undefined, ctx?: JudgeCtx): boolean {
  if (v === null || v === undefined || v === '') return false;
  switch (item.type) {
    case 'yesno':
      return v !== (item.okAnswer ?? 'yes');
    case 'number':
    case 'scale': {
      if (item.cumulative) {
        const u = usageOf(item, v, ctx);
        return u !== undefined && outOfRange(item, u);
      }
      if (typeof v === 'string') v = parseFloat(v);
      if (typeof v !== 'number' || isNaN(v)) return false;
      return outOfRange(item, v);
    }
    case 'choice': {
      const sv = String(v).toLowerCase();
      return (item.badOptions ?? []).some((b) => b.toLowerCase() === sv);
    }
    case 'multi':
      return String(v).trim() !== '' && !NA_OPTIONS.includes(String(v).trim().toLowerCase());
    case 'qr':
      return !!item.qrCode && String(v).trim() !== item.qrCode;
    case 'date': {
      if (item.dueDays === undefined || !ctx?.date) return false;
      const exp = Date.parse(String(v).slice(0, 10) + 'T00:00:00');
      const at = Date.parse(ctx.date + 'T00:00:00');
      return !isNaN(exp) && !isNaN(at) && exp <= at + item.dueDays * 86400000;
    }
    default:
      return false;
  }
}

export function isEmpty(item: CheckItem, v: ItemValue | undefined) {
  if (v === null || v === undefined || v === '') return true;
  if (item.type === 'photo') return !Array.isArray(v) || v.length === 0;
  return false;
}

/** 항목 번호: 시트의 «번호» 칸 값, 없으면 목록 안 순서 (01, 02 …) */
export function itemNo(item: CheckItem, list: CheckItem[]): string {
  if (item.no) return item.no;
  const i = list.findIndex((x) => x.id === item.id);
  return i < 0 ? '' : String(i + 1).padStart(2, '0');
}

/** «01 밸브» 처럼 번호를 붙인 항목 이름 */
export function numbered(item: CheckItem, list: CheckItem[]): string {
  const n = itemNo(item, list);
  return n ? `${n} ${item.label}` : item.label;
}

export function criteriaText(item: CheckItem): string {
  const u = item.unit ?? '';
  const range = () =>
    item.min !== undefined && item.max !== undefined ? `${item.min}~${item.max}${u}`
    : item.min !== undefined ? `${item.min}${u} 이상`
    : item.max !== undefined ? `${item.max}${u} 이하` : '';
  if (item.type === 'yesno') return `정상: ${(item.okAnswer ?? 'yes') === 'yes' ? '예' : '아니오'}`;
  if (item.type === 'number') {
    if (item.cumulative) return range() ? `누적 · 사용량 기준 ${range()}` : '누적 (사용량 자동 계산)';
    if (range()) return `기준 ${range()}`;
    return item.integer ? '수량' : '';
  }
  if (item.type === 'scale') {
    const r = item.min !== undefined && item.max !== undefined ? `${item.min}~${item.max}점` : item.min !== undefined ? `${item.min}점 이상` : item.max !== undefined ? `${item.max}점 이하` : '';
    return `${item.scaleFrom}~${item.scaleTo}점${r ? ` · 기준 ${r}` : ''}`;
  }
  if (item.type === 'date') return item.dueDays !== undefined ? (item.dueDays ? `기한 · ${item.dueDays}일 전부터 경고` : '기한 · 지나면 경고') : '날짜';
  if (item.type === 'multi') return '해당하는 것을 모두 고르세요';
  if (item.type === 'sign') return '서명';
  if (item.type === 'qr') return item.qrCode ? `QR «${item.qrCode}» 스캔` : 'QR 스캔';
  if (item.type === 'choice' && item.badOptions?.length) {
    const ok = (item.options ?? []).filter((o) => !item.badOptions!.includes(o) && !NA_OPTIONS.includes(o.toLowerCase()));
    return ok.length ? `정상: ${ok.join('/')}` : '';
  }
  return '';
}

export function formatValue(item: CheckItem, v: ItemValue | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  if (item.type === 'yesno') return v === 'yes' ? '예' : '아니오';
  if (item.type === 'number') return `${v}${item.unit ?? ''}`;
  if (item.type === 'scale') return `${v}점`;
  if (item.type === 'date') return String(v).slice(0, 10);
  if (item.type === 'sign') return '서명함';
  if (item.type === 'photo') return Array.isArray(v) ? `사진 ${v.length}장` : '';
  return String(v);
}

/** 사진을 긴 변 1280px JPEG로 줄이고, 아래쪽에 날짜·시간 워터마크를 찍는다 */
export async function compressImage(file: File, stampLines: string[] = [], maxSide = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  if (stampLines.length) {
    const fs = Math.max(16, Math.round(Math.min(canvas.width, canvas.height) / 26));
    ctx.font = `bold ${fs}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    ctx.textBaseline = 'bottom';
    const pad = Math.round(fs * 0.5);
    const lh = Math.round(fs * 1.3);
    const w = Math.max(...stampLines.map((l) => ctx.measureText(l).width)) + pad * 2;
    const h = lh * stampLines.length + pad * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, canvas.height - h, Math.min(w, canvas.width), h);
    ctx.fillStyle = '#fff';
    stampLines.forEach((l, i) => ctx.fillText(l, pad, canvas.height - h + pad + lh * (i + 1)));
  }
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('사진 변환 실패'))), 'image/jpeg', 0.8),
  );
}

/** 2026-11-25 14:32:05 (워터마크용) */
export const stampNow = () => {
  const d = new Date();
  return `${toDateStr(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
export const hhmm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** CSV 파일 내려받기 (엑셀·구글 시트에서 한글이 깨지지 않도록 BOM 포함) */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (c: string | number) => {
    const s = String(c ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fmtNum = (n: number) =>
  Number.isInteger(n) ? n.toLocaleString('ko-KR') : n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
