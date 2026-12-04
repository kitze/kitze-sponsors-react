import type {
  ComponentType,
  CSSProperties,
  MouseEventHandler,
  ReactNode,
} from "react";

/** Props passed to a custom router `LinkComponent` (e.g. Inertia, React Router, TanStack Router). */
export interface SponsorLinkComponentProps {
  href: string;
  className?: string;
  style?: CSSProperties;
  target?: string;
  rel?: string;
  "aria-label"?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  children?: ReactNode;
  [key: string]: unknown;
}

export type SponsorLinkComponent = ComponentType<SponsorLinkComponentProps>;

/** Tiny zero-dependency className joiner. */
export function cx(
  ...parts: readonly (string | false | null | undefined)[]
): string {
  let result = "";
  for (const part of parts) {
    if (part) {
      result = result ? `${result} ${part}` : part;
    }
  }
  return result;
}
