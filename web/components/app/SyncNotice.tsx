"use client";

type SyncNoticeProps = {
  /** The failure message, or null when there is nothing to show. */
  failure: string | null;
  syncing: boolean;
  onRetry: () => void;
};

/** Tells the user a pot is saved on-chain but has not reached the shared index. */
export function SyncNotice({ failure, syncing, onRetry }: SyncNoticeProps) {
  if (!failure) return null;
  return (
    <div className="app-status app-error" role="alert" style={{ marginTop: 14 }}>
      <p className="app-status-label">Saved on-chain, not synced</p>
      <p className="app-status-text">
        This pot exists on the network and is saved in this browser, but it was not added to the shared list, so other
        members will not see it yet. {failure}
      </p>
      <div className="app-actions">
        <button className="btn" type="button" disabled={syncing} onClick={onRetry}>
          {syncing ? "Retrying…" : "Retry sync"}
        </button>
      </div>
    </div>
  );
}
