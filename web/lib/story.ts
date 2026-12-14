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
  keys?: {
    ops?: string;
    owner?: string;
    guardian?: string;
  };
  play_pot?: boolean;
};

declare global {
  interface Window {
    STORY?: StoryData;
    SESSION?: SessionData;
  }
}

export {};
