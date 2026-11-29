// 현장 입력 도구: 상용구 버튼, 음성 메모, 사진 위 표시(마킹), 서명, QR 스캔
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { db } from '../db';
import { uid } from '../util';
import { usePhrases } from '../sheet/sync';

/* ───── 상용구: 누르면 입력칸에 문구가 들어간다 (시트 «_상용구» 탭) ───── */

export function PhraseChips({ kind, value, onPick }: { kind: '특이사항' | '조치'; value: string; onPick: (t: string) => void }) {
  const list = usePhrases(kind);
  if (!list.length) return null;
  return (
    <div className="phrases" role="group" aria-label="자주 쓰는 문구">
      {list.map((t) => (
        <button key={t} type="button" onClick={() => onPick(value.trim() ? (value.includes(t) ? value : `${value.trim()}, ${t}`) : t)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/* ───── 음성 메모: 누르고 말한 뒤 다시 누르면 저장 (사진과 함께 시트 «사진저장» 폴더로) ───── */

export function VoiceButton({ recordId, onAdd }: { recordId: string; onAdd: (id: string) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? '';
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' });
        if (blob.size) {
          const id = uid();
          await db.photos.add({ id, recordId, blob, createdAt: Date.now() });
          onAdd(id);
        }
        setRec(null);
      };
      r.start();
      setSec(0);
      setRec(r);
    } catch {
      alert('마이크를 쓸 수 없습니다. 브라우저 설정에서 마이크를 허용해 주세요.');
    }
  }

  return (
    <button type="button" className={'voice-btn ' + (rec ? 'on' : '')} onClick={() => (rec ? rec.stop() : start())} aria-label={rec ? '녹음 멈추고 저장' : '음성 메모 녹음'}>
      {rec ? `■ ${sec}초 · 저장` : '🎤 음성'}
    </button>
  );
}

/* ───── 캔버스에 그리기 (마킹·서명 공용) ───── */

function useDraw(canvas: React.RefObject<HTMLCanvasElement | null>, color: string, width: number) {
  const strokes = useRef<{ x: number; y: number }[][]>([]);
  const drawing = useRef(false);
  const redrawBase = useRef<() => void>(() => undefined);

  const pos = (e: PointerEvent | React.PointerEvent) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const paint = () => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    redrawBase.current();
    g.strokeStyle = color;
    g.lineWidth = width * (c.width / 600);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of strokes.current) {
      g.beginPath();
      s.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.stroke();
    }
  };
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drawing.current = true;
      strokes.current.push([pos(e)]);
      paint();
    },
    onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawing.current) return;
      strokes.current[strokes.current.length - 1].push(pos(e));
      paint();
    },
    onPointerUp: () => {
      drawing.current = false;
    },
  };
  return {
    handlers,
    undo: () => {
      strokes.current.pop();
      paint();
    },
    clear: () => {
      strokes.current = [];
      paint();
    },
    empty: () => strokes.current.length === 0,
    setBase: (f: () => void) => {
      redrawBase.current = f;
      paint();
    },
  };
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('그림을 저장하지 못했습니다'))), type, q));

/* ───── 사진 위 표시: 빨간 펜으로 결함 위치에 동그라미·화살표 ───── */

export function MarkupDialog({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useDraw(ref, '#e53935', 6);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let url = '';
    db.photos.get(photoId).then(async (p) => {
      if (!p || !ref.current) return;
      url = URL.createObjectURL(p.blob);
      const img = new Image();
      img.onload = () => {
        const c = ref.current!;
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        draw.setBase(() => c.getContext('2d')!.drawImage(img, 0, 0));
        setReady(true);
      };
      img.src = url;
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoId]);

  async function save() {
    if (!draw.empty()) await db.photos.update(photoId, { blob: await toBlob(ref.current!, 'image/jpeg', 0.85) });
    onClose();
  }

  return (
    <div className="overlay">
      <div className="sheet">
        <h3>사진에 표시하기</h3>
        <div className="small muted">손가락으로 결함 위치에 동그라미나 화살표를 그리세요. 저장하면 표시된 사진으로 바뀝니다.</div>
        <canvas ref={ref} className="draw-canvas photo" {...draw.handlers} />
        <div className="row-btns">
          <button className="btn" onClick={draw.undo} disabled={!ready}>되돌리기</button>
          <button className="btn" onClick={onClose}>취소</button>
          <button className="btn primary" onClick={save} disabled={!ready}>저장</button>
        </div>
      </div>
    </div>
  );
}

/* ───── 서명 ───── */

export function SignatureDialog({ title, onSave, onClose }: { title: string; onSave: (b: Blob) => void; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useDraw(ref, '#111', 5);
  useEffect(() => {
    const c = ref.current!;
    c.width = 900;
    c.height = 360;
    draw.setBase(() => {
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = '#ccc';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(40, c.height - 70);
      g.lineTo(c.width - 40, c.height - 70);
      g.stroke();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function save() {
    if (draw.empty()) return alert('서명을 그려 주세요');
    onSave(await toBlob(ref.current!, 'image/png'));
  }
  return (
    <div className="overlay">
      <div className="sheet">
        <h3>{title}</h3>
        <canvas ref={ref} className="draw-canvas sign" {...draw.handlers} />
        <div className="row-btns">
          <button className="btn" onClick={draw.clear}>지우기</button>
          <button className="btn" onClick={onClose}>취소</button>
          <button className="btn primary" onClick={save}>서명 저장</button>
        </div>
      </div>
    </div>
  );
}

/* ───── QR 스캔: 카메라로 설비 QR을 읽는다 (안 되면 직접 입력) ───── */

export function QrScanDialog({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    let stream: MediaStream | undefined;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const tick = () => {
          if (stopped) return;
          if (v.readyState >= 2 && v.videoWidth) {
            const s = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * s);
            canvas.height = Math.round(v.videoHeight * s);
            const g = canvas.getContext('2d', { willReadFrequently: true })!;
            g.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = g.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              stopped = true;
              onResult(code.data.trim());
              return;
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setErr('카메라를 쓸 수 없습니다. 아래에 QR 아래 적힌 글자를 직접 입력하세요.');
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="overlay">
      <div className="sheet">
        <h3>QR 스캔</h3>
        {!err ? <video ref={video} className="qr-video" playsInline muted /> : <div className="bad-text small">{err}</div>}
        <div className="small muted">설비에 붙은 QR을 화면 가운데에 맞추면 자동으로 읽습니다.</div>
        <div className="row2">
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="직접 입력 (QR 아래 글자)" />
          <button className="btn" disabled={!manual.trim()} onClick={() => onResult(manual.trim())}>입력</button>
        </div>
        <button className="btn" onClick={onClose}>닫기</button>
      </div>
    </div>
  );
}
