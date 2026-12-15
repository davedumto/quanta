import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PotScene, {
  clampFillFraction,
  fillFraction,
  hasWebGLSupport,
  sceneMotionSettings,
} from "../components/PotScene";

describe("pot 3D viewer helpers", () => {
  it("clamps the fill fraction between 0 and 1", () => {
    expect(clampFillFraction(-0.5)).toBe(0);
    expect(clampFillFraction(0)).toBe(0);
    expect(clampFillFraction(0.5)).toBe(0.5);
    expect(clampFillFraction(1)).toBe(1);
    expect(clampFillFraction(2.5)).toBe(1);
  });

  it("keeps an unknown fill unknown instead of inventing a value", () => {
    expect(clampFillFraction(null)).toBeNull();
    expect(clampFillFraction(undefined)).toBeNull();
    expect(clampFillFraction(Number.NaN)).toBeNull();
    expect(fillFraction(null, BigInt(300000000))).toBeNull();
    expect(fillFraction(BigInt(100), null)).toBeNull();
    expect(fillFraction(BigInt(100), BigInt(0))).toBeNull();
  });

  it("derives the fill from balance over the monthly limit, clamped", () => {
    expect(fillFraction(BigInt(0), BigInt(300000000))).toBe(0);
    expect(fillFraction(BigInt(150000000), BigInt(300000000))).toBe(0.5);
    expect(fillFraction(BigInt(300000000), BigInt(300000000))).toBe(1);
    expect(fillFraction(BigInt(900000000), BigInt(300000000))).toBe(1);
  });

  it("turns off auto-rotate and float for reduced motion, keeping drag", () => {
    expect(sceneMotionSettings(false)).toEqual({ autoRotate: true, float: true, drag: true });
    expect(sceneMotionSettings(true)).toEqual({ autoRotate: false, float: false, drag: true });
  });
});

describe("pot 3D viewer fallback", () => {
  beforeEach(() => {
    // jsdom has no WebGL context.
    expect(hasWebGLSupport()).toBe(false);
  });

  it("shows the plain fallback card with name and balance when WebGL is absent", () => {
    render(<PotScene name="School fees" balanceLabel="20 USDC" fillFraction={0.5} />);
    expect(screen.getByTestId("pot-scene-fallback")).toBeTruthy();
    expect(screen.getByText("School fees")).toBeTruthy();
    expect(screen.getByText("20 USDC")).toBeTruthy();
    expect(screen.queryByTestId("pot-scene")).toBeNull();
  });

  it("shows the fallback instead of inventing a fill level when the balance is unknown", () => {
    render(<PotScene name="School fees" balanceLabel="Updating balance…" fillFraction={null} />);
    expect(screen.getByTestId("pot-scene-fallback")).toBeTruthy();
    expect(screen.getByText("Updating balance…")).toBeTruthy();
  });
});
