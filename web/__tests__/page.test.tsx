import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import React from "react";

vi.mock("next/font/google", () => ({
  DM_Sans: () => ({ variable: "font-sans" }),
  Instrument_Serif: () => ({ variable: "font-display" }),
}));

import Home from "@/app/page";

describe("Landing page", () => {
  it("renders the hero and primary calls to action", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1, name: /keys leak\./i })).toBeTruthy();
    expect(screen.getByText(/policies don't\./i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /see how it works/i })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /view proof/i }).length).toBeGreaterThan(0);
  });

  it("renders core sections", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: /quantum risk is real\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /a policy engine/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /built for the day/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /real transactions\./i })).toBeTruthy();
    expect(screen.getAllByText(/make demo/i).length).toBeGreaterThan(0);
  });

  it("contains no em dash characters in copy", () => {
    const { container } = render(<Home />);
    const text = container.textContent || "";
    expect(text).not.toContain("\u2014");
    expect(text).not.toContain("\u2013");
  });
});
