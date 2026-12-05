export interface ApproveButtonProps {
  sessionExpired: boolean;
  pending?: boolean;
  error?: string | null;
  onApprove?: () => void;
}

/** "Setujui kirim" — disabled with an explanation once the 24h WhatsApp session has expired. */
export function ApproveButton({ sessionExpired, pending = false, error, onApprove }: ApproveButtonProps) {
  const disabled = sessionExpired || pending;
  return (
    <div>
      <button type="button" data-testid="approve-send" disabled={disabled} onClick={onApprove}>
        {pending ? "Mengirim…" : "Setujui kirim"}
      </button>
      {sessionExpired && (
        <p role="alert" data-testid="session-expired">
          Sesi WhatsApp 24 jam sudah berakhir — pesan tidak dapat dikirim.
        </p>
      )}
      {error && !sessionExpired && (
        <p role="alert" data-testid="approve-error">
          {error}
        </p>
      )}
    </div>
  );
}
