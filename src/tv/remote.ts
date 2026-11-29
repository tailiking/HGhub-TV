import { useEffect } from "react";
import { isTV } from "../environment";

type Direction = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";
const directions = new Set<string>(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const selector = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]';

function available(el: HTMLElement): boolean {
  if (!el.isConnected || el.matches(':disabled,[aria-disabled="true"]') ||
      el.closest('[hidden],[inert],[aria-hidden="true"],.invisible,.is-hidden')) return false;
  if (getComputedStyle(el).pointerEvents === "none") return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const s = getComputedStyle(node);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) return false;
  }
  return true;
}
function scope(): ParentNode {
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>("dialog[open],[role=dialog]")).filter(available);
  return dialogs[dialogs.length - 1] || document.querySelector(".win-root") || document;
}
function candidates(): HTMLElement[] {
  return Array.from(scope().querySelectorAll<HTMLElement>(selector)).filter(el => el.tabIndex >= 0 && available(el));
}
function focus(el: HTMLElement) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
}
function pickInitial(items: HTMLElement[]) {
  return items.find(el => el.closest("main") && el.matches("button, a[href], summary")) ||
    items.find(el => el.matches("button, a[href], summary")) || items[0];
}
export function directionalScore(from: DOMRect, to: DOMRect, direction: Direction): number {
  const horizontal = direction === "ArrowLeft" || direction === "ArrowRight";
  const sign = direction === "ArrowLeft" || direction === "ArrowUp" ? -1 : 1;
  const dx = to.left + to.width / 2 - from.left - from.width / 2;
  const dy = to.top + to.height / 2 - from.top - from.height / 2;
  const forward = (horizontal ? dx : dy) * sign;
  if (forward <= 1) return Infinity;
  const cross = Math.abs(horizontal ? dy : dx);
  const gap = horizontal
    ? Math.max(0, to.top - from.bottom, from.top - to.bottom)
    : Math.max(0, to.left - from.right, from.left - to.right);
  return forward + cross * 0.6 + gap * 3;
}

export function useTVRemote(route: string, back: () => void) {
  useEffect(() => {
    if (!isTV) return;
    document.documentElement.classList.add("hg-tv");
    return () => document.documentElement.classList.remove("hg-tv");
  }, []);
  useEffect(() => {
    if (!isTV) return;
    let frame = 0;
    const remembered = focusMemory.get(route);
    const restore = (initial = false) => {
      const items = candidates(), current = document.activeElement;
      if (!initial && current instanceof HTMLElement && items.includes(current)) return;
      const next = remembered && items.includes(remembered) ? remembered : pickInitial(items);
      if (next) focus(next);
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; restore(); });
    };
    frame = requestAnimationFrame(() => { frame = 0; restore(true); });
    const observer = new MutationObserver(schedule);
    observer.observe(document.getElementById("root") || document.body, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ["hidden", "inert", "class", "open", "disabled", "aria-hidden"],
    });
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && available(event.target)) {
        focusMemory.set(route, event.target);
        if (focusMemory.size > 40) focusMemory.delete(focusMemory.keys().next().value!);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      const active = document.activeElement;
      const editing = active instanceof HTMLElement && active.matches("input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=true]");
      const range = active instanceof HTMLElement && active.matches("input[type=range]");
      if (event.key === "Escape" || event.key === "BrowserBack" || event.key === "GoBack") {
        if (editing && active instanceof HTMLElement) { active.blur(); const next = pickInitial(candidates().filter(el => !el.matches("input, textarea, select, [contenteditable=true]"))); if (next) focus(next); }
        else back();
        event.preventDefault(); event.stopImmediatePropagation(); return;
      }
      if (editing) return;
      if ((event.key === "Select" || event.key === "Accept") && active instanceof HTMLElement && candidates().includes(active) && !event.repeat) {
        active.click(); event.preventDefault(); event.stopImmediatePropagation(); return;
      }
      if (range && (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
      if (!directions.has(event.key)) return;
      const items = candidates();
      const current = active instanceof HTMLElement && items.includes(active) ? active : undefined;
      event.preventDefault(); event.stopImmediatePropagation();
      if (!current) { const next = pickInitial(items); if (next) focus(next); return; }
      let best: HTMLElement | undefined, score = Infinity;
      const rect = current.getBoundingClientRect();
      for (const item of items) {
        if (item === current) continue;
        const value = directionalScore(rect, item.getBoundingClientRect(), event.key as Direction);
        if (value < score) { score = value; best = item; }
      }
      if (best) focus(best);
    };
    document.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", onKey, true);
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [route, back]);
}
const focusMemory = new Map<string, HTMLElement>();
