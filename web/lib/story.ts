export type StoryScene = {
  id: string;
  title: string;
  narration: string;
  tx_hash?: string;
  explorer_url?: string;
  result?: "success" | "rejected" | "canceled" | "none";
  amount?: string;
  asset?: string;
  ts_s?: number;
  step_ref?: string;
};

export type StoryData = {
  network?: string;
  network_passphrase?: string;
  banner?: string;
  contract_id?: string;
  deadline?: {
    armed_at_s?: number;
    activates_at_s?: number;
    mode?: string;
  };
  passport?: {
    json_url?: string;
    sha256?: string;
    anchor_tx?: string;
  };
  sizes?: {
    ed25519_bytes?: number;
    mldsa65_bytes?: number;
  };
  scenes?: StoryScene[];
};

export type SessionData = {
  contract_id?: string;
  network_passphrase?: string;
  guardian_ml_slot_id?: number;
  keys?: {
    ops?: string;
    owner?: string;
    guardian?: string;
    ops_ed_seed_hex?: string;
    guardian_ml_dsa65_seed_hex?: string;
  };
  rpc_url?: string;
  play_pot?: boolean;
};

declare global {
  interface Window {
    STORY?: StoryData;
    SESSION?: SessionData;
  }
}

export {};


export function formatDeadlineState(deadlineS: number, closeTime: number): { text: string; passed: boolean } {
  if (!deadlineS || deadlineS <= 0) {
    return { text: "Not armed.", passed: false };
  }
  if (closeTime >= deadlineS) {
    const ago = closeTime - deadlineS;
    return { text: `Passed. Expired ${ago} seconds ago (unix ${deadlineS}).`, passed: true };
  }
  const inSec = deadlineS - closeTime;
  return { text: `Armed. Expires in ${inSec} seconds (unix ${deadlineS}).`, passed: false };
}
