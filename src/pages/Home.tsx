import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { ACTION_OPEN } from '../types';
import { go } from '../App';
import { prettyDate, today } from '../util';
import { getConfig, syncNow, useSyncState } from '../sheet/sync';

export default function Home() {
  const d = today();
  const lists = useLiveQuery(() => db.checklists.toArray().then((l) => l.sort(byOrder)), []);
  const recs = useLiveQuery(() => db.records.where('date').equals(d).toArray(), [d]);
  const sheetIds = new Set(lists?.filter((c) => c.sheetTab).map((c) => c.id));
  const unsent = useLiveQuery(() => db.records.filter((r) => !r.synced && r.checklistId.startsWith('sheet:')).count(), []);
  const sync = useSyncState();
  const cfg = getConfig();
  // 기준을 벗어났는데 아직 조치하지 않은 칸
  const openActions = useLiveQuery(
    () => db.records.toArray().then((rs) => rs.reduce((n, r) => n + Object.values(r.actionInfo ?? {}).filter((a) => a.status === ACTION_OPEN).length, 0)),
    [],
  );

  if (!lists || !recs) return null;
  // 입력 화면: 시트가 연결되면 시트 점검표만 보인다 (설정·앱 전용 점검표는 «설정» 탭)
  const shown = cfg && sheetIds.size ? lists.filter((c) => sheetIds.has(c.id)) : lists;

  return (
    <div className="page">
      <header className="top">
        <div className="muted">{prettyDate(d)}</div>
        <h1>오늘의 점검</h1>
      </header>

      {!cfg && (
        <button className="card list-card hint" onClick={() => go('checklists')}>
          <div className="grow">
            <div className="title">먼저 구글 시트를 연결하세요</div>
            <div className="muted small">아래 «설정» 탭에서 연결하면, 시트에 적은 점검항목이 여기에 나타납니다</div>
          </div>
          ›
        </button>
      )}

      {!!openActions && (
        <button className="card list-card alert" onClick={() => go('actions')}>
          <div className="grow">
            <div className="title">⚠ 조치가 필요한 항목 {openActions}건</div>
            <div className="muted small">기준을 벗어난 값입니다. 눌러서 조치 내용을 입력하세요</div>
          </div>
          <span className="badge bad">조치 ›</span>
        </button>
      )}

      {shown.length === 0 && <div className="card empty">아직 점검표가 없습니다.</div>}

      {shown.map((c) => {
        const rec = recs.find((r) => r.checklistId === c.id);
        return (
          <button key={c.id} className={'card list-card ' + (rec ? 'done' : '')} onClick={() => (rec ? go('inspect', c.id, rec.id) : go('inspect', c.id))}>
            <div className="grow">
              <div className="title">{c.name}</div>
              <div className="muted">
                항목 {c.items.length}개
                {rec && ` · ${rec.inspector || '이름 없음'}${rec.time ? ' ' + rec.time : ''}`}
              </div>
            </div>
            {rec ? (
              rec.abnormal.length > 0 ? <span className="badge bad">이상 {rec.abnormal.length}</span> : <span className="badge ok">완료</span>
            ) : (
              <span className="badge todo">점검하기 ›</span>
            )}
          </button>
        );
      })}

      {cfg && (
        <div className={'sync-box ' + (sync.error ? 'err' : '')}>
          <div className="small">
            {sync.busy
              ? '⟳ 구글 시트에 보내는 중…'
              : sync.error
                ? '⚠ 구글 시트에 보내지 못했습니다 · 다시 눌러 주세요'
                : unsent
                  ? `⏳ 보낼 기록 ${unsent}건 · 인터넷이 연결되면 자동으로 보냅니다`
                  : `✓ 구글 시트와 맞춰짐${sync.lastSync ? ' · ' + new Date(sync.lastSync).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''}`}
          </div>
          <button className="btn primary big" disabled={sync.busy} onClick={() => syncNow()}>
            {sync.busy ? '보내는 중…' : '⟳ 구글 시트 동기화'}
          </button>
        </div>
      )}
    </div>
  );
}

/** 시트 점검표 먼저, 그다음 이름순 */
export const byOrder = (a: { sheetTab?: string; name: string }, b: { sheetTab?: string; name: string }) =>
  Number(!a.sheetTab) - Number(!b.sheetTab) || a.name.localeCompare(b.name, 'ko');
