'use client';

import { useEffect, useState } from 'react';
import { permissions, type Permission } from '../../server/stock-input';
import { at, stockApi } from './hang-ton/stock-browser';

type State = { managers: { id: string; display_name: string; granted: Permission[] }[];
  history: { happened_at: string; display_name: string; manager: string; after_data: { key: Permission; enabled: boolean } }[] };

export function StockSettings() {
  const [state, setState] = useState<State | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    stockApi<State>({ op: 'settings' }).then(data => { if (alive) setState(data); })
      .catch(error => { if (alive) setNote(error.message); });
    return () => { alive = false; };
  }, []);
  async function save(user: string, permission: Permission, enabled: boolean) {
    setBusy(true);
    setNote('');
    try {
      await stockApi({}, { op: 'grant', user, permission, enabled });
      setState(await stockApi<State>({ op: 'settings' }));
      setNote('Đã lưu quyền quản lý.');
    } catch (error) { setNote((error as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="panel stock-detail">
    <h2>Quyền người quản lý</h2>
    <p className="muted">Quyền chỉ có hiệu lực sau khi Kiệt cấp. Thay đổi được lưu ngay và ghi lịch sử.</p>
    {note && <p className="notice" role="status">{note}</p>}
    {state?.managers.map(manager => <fieldset className="stock-permissions" key={manager.id}>
      <legend>{manager.display_name}</legend>
      {(Object.keys(permissions) as Permission[]).map(key => <label className="check" key={key}>
        <input type="checkbox" checked={manager.granted.includes(key)} disabled={busy} onChange={event => void save(manager.id, key, event.target.checked)}/>
        {permissions[key]}
      </label>)}
    </fieldset>)}
    {state && state.managers.length === 0 && <p className="muted">Chưa có tài khoản quản lý.</p>}
    {state && <details><summary>Lịch sử cấp và thu hồi quyền</summary>
      <ul>{state.history.map((entry, index) => <li key={index}>{at(entry.happened_at)} · {entry.display_name} · {entry.after_data.enabled ? 'Cấp' : 'Thu hồi'} {permissions[entry.after_data.key]} · {entry.manager}</li>)}</ul>
    </details>}
  </section>;
}
