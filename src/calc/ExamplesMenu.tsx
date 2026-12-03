import { useEffect, useRef, useState } from 'react';
import { createLpModel, templates, type LpModel } from '@caculater/lp-core';

/** "插入範例": every template's examples, loaded into the calculator as an ordinary model. */
export function ExamplesMenu({ onPick }: { onPick: (m: LpModel) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button type="button" className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        插入範例 <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="menu-panel" role="menu">
          {templates.map(t => (
            <div key={t.id} className="menu-group">
              <p className="menu-label">{t.title}</p>
              {t.examples.map(e => (
                <button
                  key={e.id}
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    onPick(createLpModel(t.toModel(structuredClone(e.params))));
                    setOpen(false);
                  }}
                >
                  <span>{e.title}</span>
                  {e.note && <span className="menu-note">{e.note}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
