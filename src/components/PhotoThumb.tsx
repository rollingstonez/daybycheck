import { useEffect, useState } from 'react';
import { db } from '../db';
import { MarkupDialog } from './FieldTools';

/** 사진(또는 음성 메모) 한 장. editable 이면 사진 위에 표시(마킹)할 수 있다 */
export default function PhotoThumb({ id, onRemove, editable }: { id: string; onRemove?: () => void; editable?: boolean }) {
  const [url, setUrl] = useState<string>();
  const [audio, setAudio] = useState(false);
  const [marking, setMarking] = useState(false);
  const [ver, setVer] = useState(0);
  useEffect(() => {
    let u: string | undefined;
    db.photos.get(id).then((p) => {
      if (p) {
        u = URL.createObjectURL(p.blob);
        setAudio(p.blob.type.startsWith('audio/'));
        setUrl(u);
      }
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [id, ver]);
  if (audio) {
    return (
      <div className="thumb audio">
        {url && <audio src={url} controls preload="metadata" />}
        {onRemove && <button className="x" aria-label="음성 메모 삭제" onClick={onRemove}>×</button>}
      </div>
    );
  }
  return (
    <div className="thumb">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt="점검 사진" />
        </a>
      ) : (
        <div className="ph" />
      )}
      {onRemove && (
        <button className="x" aria-label="사진 삭제" onClick={onRemove}>
          ×
        </button>
      )}
      {editable && url && (
        <button className="mark" aria-label="사진에 표시하기" onClick={() => setMarking(true)}>✏️</button>
      )}
      {marking && <MarkupDialog photoId={id} onClose={() => { setMarking(false); setVer((v) => v + 1); }} />}
    </div>
  );
}
