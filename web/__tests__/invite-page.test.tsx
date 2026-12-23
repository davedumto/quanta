import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useParams: () => ({ token: "test-token" }),
}));

import InvitePage from "../app/invite/[token]/page";

const PREVIEW = {
  status: "waiting",
  role: "guardian",
  expiresAt: "2026-12-22T12:00:00.000Z",
  pot: {
    pot_id: "CDA6BJFF4VCCINVDPTZM7TBPPN7JS3APY4CVIPU2JZCGFTZKOX5X2SYZ",
    name: "School fees",
    token: "USDC",
    token_sac_id: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    owner_public_key: "GA5O3WVZJSKKLJJ2K32E4UA4VCT5A7QIMLKH4WP4L6IKUEUVFDY4HCAM",
  },
};

describe("/invite/[token]", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("shows the pot name and a name field for a waiting invite", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => PREVIEW }) as unknown as Response),
    );
    render(<InvitePage />);
    expect(await screen.findByRole("heading", { name: "School fees" })).toBeTruthy();
    expect(screen.getByText(/invited to be a guardian/i)).toBeTruthy();
    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Ada" } });
    expect((nameInput as HTMLInputElement).value).toBe("Ada");
    expect(screen.getByRole("button", { name: "Accept invite" })).toBeTruthy();
    await waitFor(() => expect(window.localStorage.length).toBe(0));
    vi.unstubAllGlobals();
  });

  it("renders inside the dark app frame, not the legacy light page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => PREVIEW }) as unknown as Response),
    );
    const { container } = render(<InvitePage />);
    await screen.findByRole("heading", { name: "School fees" });
    expect(container.querySelector(".qv-app.qv-solo")).not.toBeNull();
    expect(container.querySelector(".demo-site, .app-site, .testnet-banner")).toBeNull();
    expect(screen.getByText("Testnet only")).toBeTruthy();
    expect(screen.getByText(/no real funds held/i)).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("shows an expired message instead of the name field for an expired invite", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ...PREVIEW, status: "expired" }) }) as unknown as Response),
    );
    render(<InvitePage />);
    expect(await screen.findByText(/invite has expired/i)).toBeTruthy();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    vi.unstubAllGlobals();
  });
});
