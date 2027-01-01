export function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel, danger = false }: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <section className="interaction-dialog confirm-dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <span className="eyebrow">ARE YOU SURE?</span>
        <h2>{title}</h2>
        <p className="action-help">{message}</p>
        <div className="confirm-actions">
          <button className="secondary-button" onClick={onCancel}>{cancelLabel}</button>
          <button className={danger ? 'primary-button danger-button' : 'primary-button'} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
