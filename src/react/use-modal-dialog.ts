import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(", ");

const IGNORED_INERT_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "LINK",
  "META",
  "NOSCRIPT",
  "TEMPLATE",
]);

const openModalStack: symbol[] = [];
let scrollLockCount = 0;
let savedBodyOverflow = "";
const inertStateMap = new WeakMap<
  Element,
  { count: number; hadInert: boolean }
>();

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  );
  return candidates.filter((el) => {
    if (
      el.hasAttribute("disabled") ||
      el.hasAttribute("hidden") ||
      el.getAttribute("aria-hidden") === "true" ||
      el.closest("[inert]") !== null
    ) {
      return false;
    }
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") {
        return false;
      }
    }
    return true;
  });
}

function collectBackgroundSiblings(rootEl: HTMLElement): Element[] {
  const siblings: Element[] = [];
  let current: Element | null = rootEl;
  while (current && current !== document.body && current.parentElement) {
    const parent: HTMLElement = current.parentElement;
    for (const child of Array.from(parent.children)) {
      if (child !== current && !IGNORED_INERT_TAGS.has(child.tagName)) {
        siblings.push(child);
      }
    }
    if (parent === document.body) {
      break;
    }
    current = parent;
  }
  return siblings;
}

function applyInertToElements(elements: readonly Element[]): () => void {
  for (const el of elements) {
    const existing = inertStateMap.get(el);
    if (existing) {
      existing.count += 1;
    } else {
      const hadInert =
        el.hasAttribute("inert") || Boolean((el as HTMLElement).inert);
      inertStateMap.set(el, { count: 1, hadInert });
      el.setAttribute("inert", "");
      (el as HTMLElement).inert = true;
    }
  }

  return () => {
    for (const el of elements) {
      const entry = inertStateMap.get(el);
      if (!entry) continue;
      entry.count -= 1;
      if (entry.count <= 0) {
        inertStateMap.delete(el);
        if (!entry.hadInert) {
          el.removeAttribute("inert");
          (el as HTMLElement).inert = false;
        }
      }
    }
  };
}

export interface UseModalDialogOptions {
  open: boolean;
  onClose: () => void;
  panelRef: RefObject<HTMLElement | null>;
  backdropRef?: RefObject<HTMLElement | null>;
}

/**
 * Shared accessible modal behavior:
 * - Moves focus into the dialog on open and restores focus on close.
 * - Traps Tab / Shift+Tab inside the dialog panel.
 * - Makes background sibling subtrees inert while open (ref-counted for nested dialogs).
 * - Ref-counts `document.body.style.overflow = "hidden"` across stacked dialogs.
 * - Dismisses only the topmost open dialog on Escape.
 * - Keeps `onClose` in a ref so parent callback identity changes never churn dialog state.
 */
export function useModalDialog({
  open,
  onClose,
  panelRef,
  backdropRef,
}: UseModalDialogOptions): void {
  const onCloseRef = useRef(onClose);

  useIsomorphicLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || typeof document === "undefined" || typeof window === "undefined") {
      return;
    }

    const modalId = Symbol("ksr-modal");
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    openModalStack.push(modalId);

    if (scrollLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    scrollLockCount += 1;

    const rootEl = backdropRef?.current ?? panelRef.current;
    const releaseInert = rootEl
      ? applyInertToElements(collectBackgroundSiblings(rootEl))
      : () => {};

    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      const focusables = getFocusableElements(panel);
      const target = focusables[0] ?? panel;
      target.focus({ preventScroll: true });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== modalId) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        const currentPanel = panelRef.current;
        if (!currentPanel) return;

        const focusables = getFocusableElements(currentPanel);
        if (focusables.length === 0) {
          event.preventDefault();
          currentPanel.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;

        if (event.shiftKey) {
          if (
            !active ||
            !currentPanel.contains(active) ||
            active === first ||
            active === currentPanel
          ) {
            event.preventDefault();
            last.focus();
          }
        } else if (
          !active ||
          !currentPanel.contains(active) ||
          active === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);

      const stackIdx = openModalStack.lastIndexOf(modalId);
      if (stackIdx !== -1) {
        openModalStack.splice(stackIdx, 1);
      }

      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }

      releaseInert();

      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open, panelRef, backdropRef]);
}
