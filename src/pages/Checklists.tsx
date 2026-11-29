import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { go } from '../App';
import { TEMPLATES } from '../templates';
import { uid } from '../util';
import { connect, disconnect, geoEnabled, getConfig, setGeoEnabled, syncNow, useSyncState } from '../sheet/sync';
import { byOrder } from './Home';
import { countChanges } from '../sheet/changes';
import { useIntegrity } from '../sheet/integrity';

export default function Checklists() {
  const lists = useLiveQuery(() => db.checklists.toArray().then((l) => l.sort(byOrder)), []);
  const [picking, setPicking] = useState(false);

  async function create(ti: number) {
    const t = TEMPLATES[ti];
    const now = Date.now();
    const id = uid();
    await db.checklists.add({
      id,
      name: t.items.length ? t.name : '새 점검표',
      description: t.items.length ? t.description : '',
      items: t.items.map((i) => ({ ...i, id: uid() })),
      createdAt: now,
      updatedAt: now,
    });
    go('checklists', id);
  }

  const cfg = getConfig();
  const sync = useSyncState();
  const integrity = useIntegrity();
  const sheetLists = (lists ?? []).filter((c) => c.sheetTab);
  const appLists = (lists ?? []).filter((c) => !c.sheetTab);
  const [showApp, setShowApp] = useState(!cfg);

  const card = (c: (typeof sheetLists)[number]) => (
    <button key={c.id} className="card list-card" onClick={() => go('checklists', c.id)}>
      <div className="grow">
        <div className="title">{c.name}</div>
        <div className="muted">
          {c.monthly ? `📄 월별 탭 ${c.tabs?.length ?? 0}개 · ` : c.sheetTab ? '📄 구글 시트 탭 · ' : '📱 앱 전용 · '}항목 {c.items.length}개
        </div>
      </div>
      <span className="muted">{c.sheetTab ? '보기 ›' : '편집 ›'}</span>
    </button>
  );

  return (
    <div className="page">
      <header className="top">
        <h1>설정</h1>
      </header>

      <h3 className="sec">구글 시트</h3>
      <SheetConnect />

      {cfg && countChanges(sync.changes) > 0 && (
        <button className="card list-card alert" onClick={() => go('changes')}>
          <div className="grow">
            <div className="title">⚠ 시트의 점검항목이 바뀌었습니다</div>
            <div className="muted small">변경 {countChanges(sync.changes)}건 · 확인하고 승인하면 입력 화면에 반영됩니다</div>
          </div>
          <span className="badge todo">확인 ›</span>
        </button>
      )}
      {cfg && integrity.findings.length > 0 && (
        <button className="card list-card alert" onClick={() => go('integrity')}>
          <div className="grow">
            <div className="title">⚠ 시트에서 직접 바뀐 기록이 있습니다</div>
            <div className="muted small">{integrity.findings.length}건 · 장부와 다릅니다. 확인하고 되돌리거나 인정하세요</div>
          </div>
          <span className="badge todo">확인 ›</span>
        </button>
      )}

      {cfg && <GeoToggle />}

      {cfg && (
        <>
          <h3 className="sec">시트의 점검표</h3>
          {sheetLists.length ? sheetLists.map(card) : <div className="card empty muted small">시트에서 읽은 점검표가 아직 없습니다.</div>}
        </>
      )}

      <h3 className="sec">
        {cfg ? (
          <button className="link" onClick={() => setShowApp(!showApp)}>
            {showApp ? '▾' : '▸'} 시트 없이 앱에서만 쓰는 점검표{appLists.length ? ` (${appLists.length})` : ''}
          </button>
        ) : (
          '점검표'
        )}
      </h3>
      {showApp && (
        <>
          {cfg && <div className="muted small">여기 점검표는 이 기기에만 저장되고 구글 시트로 보내지지 않습니다.</div>}
          {appLists.map(card)}
          {!picking ? (
            <button className="btn" onClick={() => setPicking(true)}>+ 앱에서 점검표 만들기</button>
          ) : (
            <div className="card">
              <h3>어떤 서식으로 시작할까요?</h3>
              {TEMPLATES.map((t, i) => (
                <button key={t.name} className="card list-card inner" onClick={() => create(i)}>
                  <div className="grow">
                    <div className="title">{t.name}</div>
                    <div className="muted small">{t.description}{t.items.length ? ` · 항목 ${t.items.length}개` : ''}</div>
                  </div>
                  ›
                </button>
              ))}
              <button className="link" onClick={() => setPicking(false)}>취소</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SheetConnect() {
  const cfg = getConfig();
  const sync = useSyncState();
  const [url, setUrl] = useState(cfg?.url ?? '');
  const [token, setToken] = useState(cfg?.token ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(!cfg);

  async function doConnect() {
    setBusy(true);
    setErr('');
    try {
      await connect(url, token);
      setEditing(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doDisconnect() {
    if (!confirm('시트 연결을 끊을까요?\n이 기기에 받아 둔 점검표와 기록은 남아 있습니다.')) return;
    await disconnect();
    setEditing(true);
  }

  if (cfg && !editing) {
    return (
      <div className="card">
        <div className="row-head">
          <div className="grow">
            <div className="title">📄 {cfg.name ?? '구글 시트'}</div>
            <div className="muted small">
              연결됨{sync.lastSync ? ` · 마지막 동기화 ${new Date(sync.lastSync).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
            </div>
            {sync.error && <div className="bad-text small">⚠ {sync.error}</div>}
          </div>
        </div>
        <div className="row-btns">
          <button className="btn primary" disabled={sync.busy} onClick={() => syncNow()}>{sync.busy ? '동기화 중…' : '⟳ 지금 동기화'}</button>
          <button className="btn" onClick={() => setEditing(true)}>설정</button>
        </div>
        <a className="btn center-btn" href="#/integrity">🔍 기록 검사 · 시트 보호</a>
      </div>
    );
  }

  return (
    <div className="card">
      <h3>구글 시트 연결</h3>
      <p className="muted small" style={{ margin: 0 }}>
        시트에 연결 스크립트를 설치하고 나온 <b>웹 앱 URL</b>과 스크립트에 정한 <b>비밀번호</b>를 넣으세요.
        (설치 방법: 프로젝트의 apps-script/설치방법.md)
      </p>
      <label>
        웹 앱 URL
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="여기에 웹 앱 URL 붙여 넣기 (https://script.google.com/…/exec)" inputMode="url" autoCapitalize="off" autoCorrect="off" />
      </label>
      <label>
        비밀번호
        <input value={token} onChange={(e) => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" />
      </label>
      {err && <div className="bad-text small">⚠ {err}</div>}
      {!url.trim() && <div className="muted small">웹 앱 URL을 넣으면 «연결»을 누를 수 있습니다.</div>}
      <div className="row-btns">
        <button className="btn primary" disabled={busy || !url.trim()} onClick={doConnect}>{busy ? '연결 중…' : '연결'}</button>
        {cfg && <button className="btn" onClick={() => setEditing(false)}>취소</button>}
      </div>
      {cfg && <button className="link" style={{ color: 'var(--bad)' }} onClick={doDisconnect}>연결 끊기</button>}
    </div>
  );
}

/** 위치 기록: 켜면 저장할 때 위치를 시트 «점검위치» 줄에 남긴다 (이 기기에서만 켜고 끔) */
function GeoToggle() {
  const [on, setOn] = useState(geoEnabled());
  async function toggle(v: boolean) {
    if (v && navigator.geolocation) {
      // 처음 켤 때 위치 권한을 묻는다
      const ok = await new Promise<boolean>((res) => navigator.geolocation.getCurrentPosition(() => res(true), () => res(false), { timeout: 8000 }));
      if (!ok) return alert('위치 권한이 없어 켤 수 없습니다. 브라우저(또는 휴대폰) 설정에서 위치를 허용해 주세요.');
    }
    setGeoEnabled(v);
    setOn(v);
  }
  return (
    <label className="card toggle-row">
      <div className="grow">
        <div className="title">📍 점검 위치 기록</div>
        <div className="muted small">저장할 때 위치를 시트 «점검위치» 줄에 남깁니다 (누르면 지도). 이 기기에서만 켜고 끕니다.</div>
      </div>
      <input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} />
    </label>
  );
}
