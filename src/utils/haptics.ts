export type HapticCue =
  | 'tick'
  | 'tap'
  | 'snap'
  | 'confirm'
  | 'success'
  | 'warning'
  | 'error'
  | 'dismiss';

export const HAPTIC_PATTERNS: Record<HapticCue, number | readonly number[]> = {
  tick: 6,
  tap: 8,
  snap: 12,
  confirm: 16,
  success: [10, 34, 16],
  warning: [14, 42, 14],
  error: [14, 42, 14],
  dismiss: 7,
};

const VALID_CUES = new Set<string>(Object.keys(HAPTIC_PATTERNS));
const TICK_THROTTLE_MS = 24;
const IOS_DEBOUNCE_MS = 24;
const AUTO_SUPPRESS_MS = 80;

const INTERACTIVE_SELECTOR = [
  '[data-haptic]',
  'button',
  'a[href]',
  'summary',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'select',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="option"]',
  '[role="menuitem"]',
].join(',');

const SNAP_ROLES = new Set(['tab', 'radio', 'switch', 'checkbox', 'option', 'menuitem']);
const DELETE_RE = /\b(delete|remove|clear|trash|discard)\b/i;
const DISMISS_RE = /\b(close|cancel|dismiss|back|previous|prev)\b/i;
const CONFIRM_RE = /\b(submit|confirm|download|save|export|send|checkout|place order|buy|book now|subscribe|apply)\b/i;

declare global {
  interface Window {
    __kuberHapticsInstalled?: boolean;
  }
}

let lastTickAt = 0;
let lastIosPulseAt = 0;
let lastManualAt = 0;
let lastPointerType = '';
let lastPointerAt = 0;
let iosSwitchLabel: HTMLLabelElement | null = null;

function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return coarsePointer || (navigator.maxTouchPoints ?? 0) > 0;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
}

function ensureIosSwitchLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (iosSwitchLabel && iosSwitchLabel.isConnected) {
    return iosSwitchLabel;
  }

  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.setAttribute('data-haptic', 'none');
  label.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;margin:0;padding:0;border:0;';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');
  input.setAttribute('data-haptic', 'none');
  input.tabIndex = -1;

  label.appendChild(input);
  const host = document.body || document.documentElement;
  if (!host) return null;
  host.appendChild(label);
  iosSwitchLabel = label;
  return label;
}

function pulseIosSwitch(now: number): boolean {
  if (now - lastIosPulseAt < IOS_DEBOUNCE_MS) {
    return false;
  }
  const label = ensureIosSwitchLabel();
  if (!label) return false;
  lastIosPulseAt = now;
  try {
    label.click();
    return true;
  } catch {
    return false;
  }
}

function fireCue(cue: HapticCue, isAuto: boolean): boolean {
  if (!isTouchDevice() || prefersReducedMotion()) {
    return false;
  }

  const now = Date.now();
  if (isAuto && now - lastManualAt < AUTO_SUPPRESS_MS) {
    return false;
  }

  if (cue === 'tick' && now - lastTickAt < TICK_THROTTLE_MS) {
    return false;
  }

  if (!isAuto) {
    lastManualAt = now;
  }
  if (cue === 'tick') {
    lastTickAt = now;
  }

  const pattern = HAPTIC_PATTERNS[cue];
  if (typeof navigator.vibrate === 'function') {
    try {
      const value = typeof pattern === 'number' ? pattern : [...pattern];
      return navigator.vibrate(value);
    } catch {
      return false;
    }
  }

  if (isIosTouchDevice()) {
    return pulseIosSwitch(now);
  }

  return false;
}

function isDisabled(el: Element): boolean {
  if (el.closest('[disabled], [aria-disabled="true"]')) {
    return true;
  }
  try {
    return el.matches(':disabled');
  } catch {
    return false;
  }
}

function resolveCue(el: Element, target: Element): HapticCue | null {
  if (target.closest('[data-haptic="none"]')) {
    return null;
  }

  if (isDisabled(el)) {
    return null;
  }

  const explicit = el.getAttribute('data-haptic')?.trim().toLowerCase();
  if (explicit === 'none') {
    return null;
  }
  if (explicit && VALID_CUES.has(explicit)) {
    return explicit as HapticCue;
  }

  const role = (el.getAttribute('role') || '').toLowerCase();
  if (SNAP_ROLES.has(role)) {
    return 'snap';
  }

  if (el instanceof HTMLInputElement) {
    const type = el.type.toLowerCase();
    if (type === 'checkbox' || type === 'radio') return 'snap';
    if (type === 'submit') return 'confirm';
    if (type === 'reset') return 'warning';
  }

  const label = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.trim();
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  const hint = text.length <= 40 ? `${label} ${text}`.trim() : label;

  if (hint && DELETE_RE.test(hint)) {
    return 'warning';
  }

  if (hint && DISMISS_RE.test(hint)) {
    return 'dismiss';
  }

  if (
    (el instanceof HTMLButtonElement && el.type === 'submit') ||
    el.hasAttribute('download') ||
    el.classList.contains('primary') ||
    el.classList.contains('btn-primary') ||
    el.getAttribute('data-variant') === 'primary' ||
    (hint && CONFIRM_RE.test(hint))
  ) {
    return 'confirm';
  }

  return 'tap';
}

export function triggerHaptic(cue: HapticCue = 'tap'): boolean {
  return fireCue(cue, false);
}

export const haptic = {
  tick: () => triggerHaptic('tick'),
  tap: () => triggerHaptic('tap'),
  snap: () => triggerHaptic('snap'),
  confirm: () => triggerHaptic('confirm'),
  success: () => triggerHaptic('success'),
  warning: () => triggerHaptic('warning'),
  error: () => triggerHaptic('error'),
  dismiss: () => triggerHaptic('dismiss'),
  trigger: triggerHaptic,
} as const;

export function installGlobalTouchHaptics(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  if (window.__kuberHapticsInstalled) {
    return () => {};
  }
  window.__kuberHapticsInstalled = true;

  const onPointerDown = (event: PointerEvent) => {
    lastPointerType = event.pointerType || '';
    lastPointerAt = Date.now();
  };

  const onClick = (event: MouseEvent) => {
    if (!event.isTrusted) return;

    const pointerType =
      'pointerType' in event && typeof event.pointerType === 'string'
        ? event.pointerType
        : lastPointerType && Date.now() - lastPointerAt < 1000
          ? lastPointerType
          : '';
    if (pointerType === 'mouse') return;

    const rawTarget = event.target;
    const target =
      rawTarget instanceof Element
        ? rawTarget
        : rawTarget instanceof Node
          ? rawTarget.parentElement
          : null;
    if (!target) return;

    const interactive = target.closest(INTERACTIVE_SELECTOR);
    if (!interactive) return;

    const cue = resolveCue(interactive, target);
    if (cue) {
      fireCue(cue, true);
    }
  };

  window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  window.addEventListener('click', onClick, { capture: true, passive: true });

  return () => {
    window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    window.removeEventListener('click', onClick, { capture: true });
    window.__kuberHapticsInstalled = false;
  };
}
