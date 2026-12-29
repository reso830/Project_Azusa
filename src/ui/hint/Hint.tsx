import {
  useId,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import s from './hint.module.css';

/** Shows a hint while its anchor is hovered or focused. */
export function useHint() {
  const panel = useRef<HTMLSpanElement>(null);
  const show = () => panel.current?.showPopover();
  const hide = () => panel.current?.hidePopover();
  return {
    panel,
    anchor: {
      onFocus: show,
      onMouseEnter: show,
      onBlur: hide,
      onMouseLeave: ({ currentTarget }: MouseEvent) => {
        if (document.activeElement !== currentTarget) hide();
      },
    },
  };
}
export const hintAnchor = s.anchor;

// A hint popover escapes scrolling and clipped parents and handles Escape
// natively, including when the pointer opened it and focus is elsewhere.
export function HintPanel({
  panel,
  id,
  children,
}: {
  panel: RefObject<HTMLSpanElement | null>;
  id?: string;
  children: ReactNode;
}) {
  return (
    <span
      ref={panel}
      id={id}
      popover="hint"
      aria-hidden="true"
      className={s.panel}
    >
      {children}
    </span>
  );
}

/** Stays focusable while blocked, so the keyboard can reach the reason. */
export function BlockedButton({
  blocked,
  waiting,
  className,
  onClick,
  children,
  ...props
}: Omit<ComponentProps<'button'>, 'disabled' | 'title'> & {
  blocked?: string | null;
  /** Unavailable for a moment, without a reason to show. */
  waiting?: boolean;
}) {
  const id = useId();
  const { panel, anchor } = useHint();
  const off = !!blocked || !!waiting;
  return (
    <button
      {...props}
      {...anchor}
      className={`${s.anchor} ${className ?? ''}`}
      aria-disabled={off || undefined}
      aria-describedby={blocked ? id : undefined}
      onClick={(event) => {
        // Also stops Enter in a field from submitting the form.
        if (off) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {children}
      {blocked && (
        <HintPanel panel={panel} id={id}>
          {blocked}
        </HintPanel>
      )}
    </button>
  );
}
