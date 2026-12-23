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
    expect(screen.getByRole("heading", { level: 1, name: /treasuries outlive their keys\./i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^open the app$/i }).getAttribute("href")).toBe("/app");
    expect(screen.getByRole("link", { name: /cross the deadline/i }).getAttribute("href")).toBe("#vault");
  });

  it("renders core sections", () => {
    render(<Home />);
    const headings = screen.getAllByRole("heading").map((h) => h.textContent ?? "");
    expect(headings.some((t) => /every g-address is a public key/i.test(t))).toBe(true);
    expect(screen.getByRole("heading", { name: /try to open the vault/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /we ran it on testnet/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /ready before q-day\?/i })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /evidence file/i }).length).toBeGreaterThan(0);
  });

  it("contains no em dash characters in copy", () => {
    const { container } = render(<Home />);
    const text = container.textContent || "";
    expect(text).not.toContain("\u2014");
    expect(text).not.toContain("\u2013");
  });
});
