import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/**
 * Small building blocks for the /app pages. They emit the existing `app-*`
 * and `btn` class names (styled by app/app/qv.css under `.qv-app`), so a page
 * that adopts them looks the same and shares one markup contract, which the
 * a11y tests can rely on.
 */

function join(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** A bordered panel. Pass `as="div"` when it should not be a landmark-ish section. */
export function Card({ as: Tag = "section", className, children, ...rest }: {
  as?: "section" | "div";
  className?: string;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "className" | "children">) {
  return (
    <Tag className={join("app-card", className)} {...rest}>
      {children}
    </Tag>
  );
}

/** A labelled text input with optional hint and error, wired with aria-describedby. */
export function Field({ id, label, hint, error, ...input }: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="app-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
      />
      {hint ? <p className="app-field-hint" id={hintId}>{hint}</p> : null}
      {error ? (
        <p className="app-field-hint" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type StatusTone = "info" | "success" | "error";

/** A status message. Errors are announced at once (role="alert"); the rest politely. */
export function StatusBanner({ tone = "info", label, children, className }: {
  tone?: StatusTone;
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={join("app-status", tone === "error" && "app-error", tone === "success" && "app-success", className)}
      role={tone === "error" ? "alert" : "status"}
    >
      {label ? <p className="app-status-label">{label}</p> : null}
      <div className="app-status-text">{children}</div>
    </div>
  );
}

/** A labelled figure, such as a balance. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="qv-stat">
      <p className="app-kicker">{label}</p>
      <p className="qv-stat-value">{value}</p>
      {note ? <p className="muted">{note}</p> : null}
    </div>
  );
}

/** A button. Defaults to type="button" so it never submits a form by accident. */
export function Button({ variant = "default", type = "button", className, ...rest }: {
  variant?: "default" | "primary" | "ghost";
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={join("btn", variant === "primary" && "btn-primary", variant === "ghost" && "btn-ghost", className)}
      {...rest}
    />
  );
}

/** A small status chip. */
export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "warn" | "pass"; children: ReactNode }) {
  return <span className={join("qv-pill", tone !== "neutral" && `qv-pill-${tone}`)}>{children}</span>;
}
