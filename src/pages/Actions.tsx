import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { go } from '../App';
import { ACTION_OPEN, type CheckItem, type InspectionRecord } from '../types';
import { compressImage, criteriaText, formatValue, numbered, stampNow } from '../util';
import { sheetAct } from '../sheet/sync';
import { PhraseChips } from '../components/FieldTools';

const INSPECTOR_KEY = 'dc:inspector';

/** 조치가 필요한 항목 하나 (기준을 벗어났는데 아직 조치하지 않은 칸) */
interface OpenAction {
  rec: InspectionRecord;
  item: CheckItem;
}

/** 조치 필요 목록: 기준을 벗어난 값마다 조치 내용(+사진)을 입력하면 시트의 그 칸이 초록으로 바뀐다 */
export default function Actions() {
  const open = useLiveQuery(async () => {
    const recs = await db.records.filter((r) => !!r.actionInfo && Object.values(r.actionInfo).some((a) => a.status === ACTION_OPEN)).toArray();
    const out: OpenAction[] = [];
    for (const rec of recs) {
      for (const [itemId, info] of Object.entries(rec.actionInfo ?? {})) {
        if (info.status !== ACTION_OPEN) continue;
        const item = rec.itemsSnapshot.find((i) => i.id === itemId);
        if (item) out.push({ rec, item });
      }
    }
    return out.sort((a, b) => b.rec.date.localeCompare(a.rec.date));
  }, []);

  if (!open) return null;
  return (
    <div className="page">
      <header className="top">
        <button className="link" onClick={() => go('')}>‹ 오늘</button>
        <h1>조치 필요</h1>
      </header>
      <p className="muted small" style={{ margin: '0 2px 12px' }}>
        기준을 벗어난 값입니다. 조치한 내용을 적고 «조치 완료»를 누르면 구글 시트의 그 칸이 초록으로 바뀌고 «_조치기록»에 남습니다.
      </p>
      {open.length === 0 && <div className="card empty">조치가 필요한 항목이 없습니다. ✔</div>}
      {open.map((o) => (
        <ActionCard key={o.rec.id + o.item.id} {...o} />
      ))}
    </div>
  );
}

function ActionCard({ rec, item }: OpenAction) {
  const [text, setText] = useState('');
  const [by, setBy] = useState(() => localStorage.getItem(INSPECTOR_KEY) ?? '');
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const name = numbered(item, rec.itemsSnapshot);
  const remark = rec.photoNotes?.[item.id];

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const out: Blob[] = [];
    for (const f of Array.from(files)) out.push(await compressImage(f, [stampNow(), rec.checklistName, '조치 · ' + name]));
    setPhotos((p) => [...p, ...out]);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function done() {
    setBusy(true);
    setErr('');
    try {
      if (!text.trim()) throw new Error('조치 내용을 적어 주세요');
      if (!rec.tab) throw new Error('이 기록의 시트 탭을 알 수 없습니다. 동기화한 뒤 다시 시도하세요.');
      if (by.trim()) localStorage.setItem(INSPECTOR_KEY, by.trim());
      await sheetAct({ tab: rec.tab, date: rec.date, label: item.sheetLabel ?? item.label, text: text.trim(), inspector: by.trim(), photos });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card action-card">
      <div className="small muted">
        {Number(rec.date.slice(5, 7))}/{Number(rec.date.slice(8))} · {rec.checklistName} · 점검자 {rec.inspector || '—'}
      </div>
      <div className="action-title">
        {name} <b className="bad-text">{formatValue(item, rec.values[item.id])}</b>
      </div>
      {criteriaText(item) && <div className="small muted">{criteriaText(item)}</div>}
      {remark && <div className="small">💬 {remark}</div>}
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="조치 내용 (예: 오일 130ml로 보충, 호스 연결부 조임)" />
      <PhraseChips kind="조치" value={text} onPick={setText} />
      <div className="row2">
        <input value={by} onChange={(e) => setBy(e.target.value)} placeholder="조치자 이름" />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addPhotos(e.target.files)} />
        <button className="btn" onClick={() => fileRef.current?.click()}>📷 사진{photos.length ? ` ${photos.length}장` : ''}</button>
      </div>
      {err && <div className="bad-text small">⚠ {err}</div>}
      <button className="btn primary big" disabled={busy} onClick={done}>{busy ? '시트에 기록하는 중…' : '✔ 조치 완료'}</button>
    </div>
  );
}
