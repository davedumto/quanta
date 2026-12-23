import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button, Card, Field, Pill, Stat, StatusBanner } from "../components/app/primitives";

describe("app primitives", () => {
  it("Button defaults to type=button and maps variants to the existing classes", () => {
    const onClick = vi.fn();
    render(
      <>
        <Button onClick={onClick}>Plain</Button>
        <Button variant="primary">Main</Button>
        <Button variant="ghost">Quiet</Button>
      </>,
    );
    const plain = screen.getByRole("button", { name: "Plain" });
    expect(plain.getAttribute("type")).toBe("button");
    expect(plain.className).toBe("btn");
    expect(screen.getByRole("button", { name: "Main" }).className).toBe("btn btn-primary");
    expect(screen.getByRole("button", { name: "Quiet" }).className).toBe("btn btn-ghost");
    fireEvent.click(plain);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("Field labels its input and wires the hint and error with aria-describedby", () => {
    render(<Field id="name" label="Pot name" hint="2 to 40 characters" error="Too short" defaultValue="A" />);
    const input = screen.getByLabelText("Pot name");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = (input.getAttribute("aria-describedby") ?? "").split(" ");
    expect(described).toEqual(["name-hint", "name-error"]);
    expect(document.getElementById("name-hint")?.textContent).toBe("2 to 40 characters");
    expect(screen.getByRole("alert").textContent).toBe("Too short");
  });

  it("Field without hint or error sets neither aria attribute", () => {
    render(<Field id="plain" label="Plain" />);
    const input = screen.getByLabelText("Plain");
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("StatusBanner announces errors at once and everything else politely", () => {
    render(
      <>
        <StatusBanner tone="error" label="Failed">Boom</StatusBanner>
        <StatusBanner tone="success">Fine</StatusBanner>
      </>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.className).toContain("app-error");
    expect(alert.textContent).toContain("Boom");
    const status = screen.getByRole("status");
    expect(status.className).toContain("app-success");
  });

  it("Card, Stat and Pill render their content", () => {
    render(
      <Card aria-label="Balance card">
        <Stat label="Total balance" value="12.00 XLM" note="Updated just now" />
        <Pill tone="warn">Testnet</Pill>
      </Card>,
    );
    expect(screen.getByLabelText("Balance card").className).toBe("app-card");
    expect(screen.getByText("Total balance")).toBeTruthy();
    expect(screen.getByText("12.00 XLM")).toBeTruthy();
    expect(screen.getByText("Testnet").className).toContain("qv-pill-warn");
  });
});
