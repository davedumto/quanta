import { render, screen, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

vi.mock("next/font/google", () => ({
  DM_Sans: () => ({ variable: "font-sans" }),
  Chakra_Petch: () => ({ variable: "font-display" }),
}));

vi.mock("next/script", () => ({
  default: () => null,
}));

import DemoPage from "@/app/demo/page";
import { formatDeadlineState } from "@/lib/story";

const STORY = {
  network: "testnet",
  network_passphrase: "Test SDF Network ; September 2015",
  banner: "TESTNET ONLY",
  contract_id: "CDEMO",
  deadline: { armed_at_s: 100, activates_at_s: 200, mode: "strict" },
  scenes: [
    { id: "scene-1", title: "The pot", narration: "Rules card, keys, and address for the demo vault.", result: "none", step_ref: "Step 1" },
    { id: "scene-2", title: "Money in", narration: "Fund the vault.", result: "success", step_ref: "Step 2", tx_hash: "abc", explorer_url: "https://stellar.expert/explorer/testnet/tx/abc" },
    { id: "scene-3", title: "The drain attempt", narration: "TRAP Unauthorized", result: "rejected", step_ref: "Step 3" },
    { id: "scene-4", title: "The raise", narration: "TRAP guardian auth missing", result: "rejected", step_ref: "Step 4" },
    { id: "scene-5", title: "The rotation", narration: "Guardian canceled rotation", result: "canceled", step_ref: "Step 5" },
    { id: "scene-6", title: "School fees", narration: "Hybrid spend success", result: "success", step_ref: "Step 6", tx_hash: "def", explorer_url: "https://stellar.expert/explorer/testnet/tx/def" },
    { id: "scene-7", title: "Graduation", narration: "Strict rejection then ML-DSA success", result: "rejected", step_ref: "Step 7", tx_hash: "ghi", explorer_url: "https://stellar.expert/explorer/testnet/tx/ghi" },
  ],
};

describe("Demo app", () => {
  afterEach(() => {
    delete window.STORY;
    delete window.SESSION;
  });

  it("shows missing story message when story data is absent", async () => {
    vi.useFakeTimers();
    render(<DemoPage />);
    await act(async () => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByText(/run make demo first/i)).toBeTruthy();
    vi.useRealTimers();
  });

  it("renders shell and all seven scenes when story data is present", async () => {
    window.STORY = STORY as any;
    render(<DemoPage />);

    expect(screen.getAllByText(/Powered by QuantaVault/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/demo key · testnet · throwaway/i)).toBeTruthy();
    expect(screen.getAllByText(/Testnet only\. Not audited\. No real funds held\./i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Running on the Quanta protocol\./i).length).toBeGreaterThan(0);

    const sceneTitles = ["The pot", "Money in", "The drain attempt", "The raise", "The rotation", "School fees", "Graduation"];
    for (const title of sceneTitles) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }

    expect(screen.getAllByText(/Recorded from terminal run/i).length).toBeGreaterThan(0);
    // action label appears on action scenes
    expect(screen.getAllByText(/No live action for this step|Recorded simulation|Live testnet attempt|Try drain|Try spend/i).length).toBeGreaterThan(0);
  });
});

describe("deadline state formatting", () => {
  it("formats armed (future deadline)", () => {
    const r = formatDeadlineState(1797268148, 1797268148 - 100);
    expect(r.passed).toBe(false);
    expect(r.text).toBe("Armed. Expires in 100 seconds (unix 1797268148).");
  });

  it("formats passed (past deadline)", () => {
    const r = formatDeadlineState(1797268148, 1797296223);
    expect(r.passed).toBe(true);
    expect(r.text).toBe("Passed. Expired 28075 seconds ago (unix 1797268148).");
  });

  it("formats not armed", () => {
    expect(formatDeadlineState(0, 1797296223).text).toBe("Not armed.");
    expect(formatDeadlineState(0, 1797296223).passed).toBe(false);
  });
});
