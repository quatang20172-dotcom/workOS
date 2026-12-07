import { useState, type ReactNode } from 'react'
import { Modal } from '../ui'
import { Button } from './Button'

/**
 * Confirmation for risky or irreversible actions. With `acknowledge`, the confirm button stays disabled
 * until the person ticks the consequence checkbox.
 */
export function ConfirmDialog({ title, children, confirmLabel, cancelLabel = 'Hủy', danger = false, acknowledge, busy = false, confirmDisabled = false, error, onConfirm, onClose }: {
  title: ReactNode; children?: ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; acknowledge?: string
  busy?: boolean; confirmDisabled?: boolean; error?: ReactNode; onConfirm: () => void | Promise<unknown>; onClose: () => void
}) {
  const [checked, setChecked] = useState(false)
  const blocked = busy || confirmDisabled || Boolean(acknowledge && !checked)
  return <Modal title={title} onClose={() => { if (!busy) onClose() }}>
    {children && <div className="grid gap-2 text-ui text-ink-2">{children}</div>}
    {acknowledge && <label className="flex items-start gap-2 text-ui"><input type="checkbox" className="mt-1" checked={checked} onChange={e => setChecked(e.target.checked)} />{acknowledge}</label>}
    {error && <p role="alert" className="text-xs text-danger-ink">{error}</p>}
    <div className="flex gap-2 justify-end flex-wrap">
      <Button disabled={busy} onClick={onClose}>{cancelLabel}</Button>
      <Button variant={danger ? 'danger' : 'primary'} className={danger ? '!bg-danger !text-white !border-danger hover:!bg-danger-ink' : ''} disabled={blocked} onClick={() => void onConfirm()}>{busy ? 'Đang xử lý…' : confirmLabel}</Button>
    </div>
  </Modal>
}
