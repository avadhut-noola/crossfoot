import {
  CircleCheck,
  CircleQuestionMark,
  CircleX,
  type LucideIcon,
  TriangleAlert,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Issue } from "./review.ts";

type Look = "mark" | "primary" | "secondary" | "quiet";
interface ButtonLook {
  look?: Look;
  icon?: LucideIcon;
}

const buttonClass = (look: Look, extra = "") => `button ${look} ${extra}`.trim();

export function Button({
  look = "secondary",
  icon: Icon,
  className,
  children,
  ...rest
}: ComponentProps<"button"> & ButtonLook) {
  return (
    <button type="button" className={buttonClass(look, className)} {...rest}>
      {Icon && <Icon className="icon" />}
      {children}
    </button>
  );
}

/** Goes to another screen, but looks like a button. */
export function ButtonLink({
  look = "secondary",
  icon: Icon,
  className,
  children,
  ...rest
}: ComponentProps<"a"> & ButtonLook) {
  return (
    <a className={buttonClass(look, className)} {...rest}>
      {Icon && <Icon className="icon" />}
      {children}
    </a>
  );
}

export type Status = Issue["severity"] | "pass";
const STATUS_ICONS: Record<Status, LucideIcon> = {
  pass: CircleCheck,
  error: CircleX,
  warning: TriangleAlert,
  unchecked: CircleQuestionMark,
};

/** Text with its status icon, so colour is never the only sign. */
export function StatusText({ status, children }: { status: Status; children: ReactNode }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span className={`status ${status}`}>
      <Icon className="icon" />
      <span>{children}</span>
    </span>
  );
}

export function Checkbox({ children, ...rest }: ComponentProps<"input">) {
  return (
    <label className="checkbox">
      <input type="checkbox" {...rest} />
      {children}
    </label>
  );
}

/** One message on its own screen, such as uploading or a problem. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <h1>{title}</h1>
      {children}
    </section>
  );
}

/** How many samples were exported in this tab. */
export function SampleProgress({ finished, total }: { finished: number; total: number }) {
  return (
    <p className="progress">
      <progress value={finished} max={total} aria-label="Samples finished" />
      {finished} of {total} samples finished
    </p>
  );
}
