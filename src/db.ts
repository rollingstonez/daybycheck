import Dexie, { type Table } from 'dexie';
import type { Checklist, InspectionRecord, Photo } from './types';
import { TEMPLATES } from './templates';
import { uid } from './util';

/** 기기 안(IndexedDB)에 저장 → 인터넷이 없어도 입력·조회 가능 */
class DayByCheckDB extends Dexie {
  checklists!: Table<Checklist, string>;
  records!: Table<InspectionRecord, string>;
  photos!: Table<Photo, string>;

  constructor() {
    super('dailycheck'); // 기존 기기에 저장된 기록을 유지하려고 DB 이름은 그대로 둠
    this.version(1).stores({
      checklists: 'id, name, updatedAt',
      records: 'id, checklistId, date, [checklistId+date], synced',
      photos: 'id, recordId',
    });
  }
}

export const db = new DayByCheckDB();

/** 앱 안에서만 쓰는 예시 점검표의 이름 (시트 점검표와 헷갈리지 않게 «예시»를 붙인다) */
export const EXAMPLE_PREFIX = '예시 · ';

/** 처음 실행 시 예시 점검표를 하나 넣어 둔다 */
export async function seedIfEmpty() {
  const n = await db.checklists.count();
  if (n > 0) {
    // 예전에 «설비 일일점검» 이름으로 넣어 둔 예시는 이름 앞에 «예시 · »를 붙인다
    const t0 = TEMPLATES[0];
    await db.checklists
      .filter((c) => !c.sheetTab && c.name === t0.name && c.description === t0.description)
      .modify((c) => { c.name = EXAMPLE_PREFIX + c.name; });
    return;
  }
  const now = Date.now();
  const t = TEMPLATES[0];
  await db.checklists.add({
    id: uid(),
    name: EXAMPLE_PREFIX + t.name,
    description: t.description,
    items: t.items.map((i) => ({ ...i, id: uid() })),
    createdAt: now,
    updatedAt: now,
  });
}
