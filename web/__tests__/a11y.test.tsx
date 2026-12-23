import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import * as axeMatchers from "vitest-axe/matchers";
import type { AxeResults } from "axe-core";

vi.mock("next/font/google", () => ({
  DM_Sans: () => ({ variable: "font-sans" }),
  Instrument_Serif: () => ({ variable: "font-display" }),
}));
vi.mock("next/navigation", () => ({ useParams: () => ({ token: "test-token" }) }));
vi.mock("../lib/readPot", () => ({
  readTokenBalance: vi.fn(),
  readCaps: vi.fn(async () => ({
    perTx: BigInt(100000000),
    perPeriod: BigInt(300000000),
    periodS: BigInt(86400),
    ledger: 6266000,
  })),
  readPotState: vi.fn(),
  readKeySlots: vi.fn(),
}));

import Home from "../app/page";
import MyPotsPage from "../app/app/page";
import NewPotPage from "../app/app/new/page";
import InvitePage from "../app/invite/[token]/page";
import { Button, Card, Field, StatusBanner } from "../components/app/primitives";

expect.extend(axeMatchers);

// jsdom has no layout engine, so colour contrast cannot be computed here. The
// colour pairs are checked in tests/presentation.test.ts instead.
const AXE_OPTIONS = { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } };

function violations(results: AxeResults): string[] {
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} node${v.nodes.length === 1 ? "" : "s"})`);
}

describe("accessibility (axe)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("landing page has no violations", async () => {
    const { container } = render(<Home />);
    expect(violations(await axe(container, AXE_OPTIONS))).toEqual([]);
  });

  it("My pots (empty) has no violations", async () => {
    const { container } = render(<MyPotsPage />);
    await screen.findByRole("heading", { level: 1 });
    expect(violations(await axe(container, AXE_OPTIONS))).toEqual([]);
  });

  it("Create a pot, first step, has no violations", async () => {
    const { container } = render(<NewPotPage />);
    await screen.findByLabelText("Pot name");
    expect(violations(await axe(container, AXE_OPTIONS))).toEqual([]);
  });

  it("guardian invite has no violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          status: "waiting",
          role: "guardian",
          expiresAt: "2026-12-30T12:00:00.000Z",
          pot: { pot_id: "CDA6BJFF4VCCINVDPTZM7TBPPN7JS3APY4CVIPU2JZCGFTZKOX5X2SYZ", name: "School fees", token: "USDC", owner_public_key: "GA5O3WVZJSKKLJJ2K32E4UA4VCT5A7QIMLKH4WP4L6IKUEUVFDY4HCAM" },
        }),
      }) as unknown as Response),
    );
    const { container } = render(<InvitePage />);
    await waitFor(() => expect(screen.getByLabelText("Your name")).toBeTruthy());
    expect(violations(await axe(container, AXE_OPTIONS))).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("the shared primitives have no violations, including the error states", async () => {
    const { container } = render(
      <Card>
        <Field id="pot-name" label="Pot name" hint="2 to 40 characters" error="Give this pot a name." />
        <StatusBanner tone="error" label="Could not save">Try again.</StatusBanner>
        <Button variant="primary">Continue</Button>
      </Card>,
    );
    expect(violations(await axe(container, AXE_OPTIONS))).toEqual([]);
  });
});
