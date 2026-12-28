import { useRef, type ReactNode } from 'react';
import s from './pi-brief.module.css';

// A hint popover escapes the scrolling rows and handles Escape natively,
// including when the pointer opened it and focus is elsewhere.
export function BriefTooltip({
  label,
  className,
  children,
  tip,
  tone,
}: {
  label: string;
  className?: string;
  children: ReactNode;
  tip: ReactNode;
  tone?: string;
}) {
  const panel = useRef<HTMLSpanElement>(null);
  const show = () => panel.current?.showPopover();
  const hide = () => panel.current?.hidePopover();
  return (
    <span
      role={tone ? 'note' : 'img'}
      tabIndex={0}
      aria-label={label}
      data-tone={tone}
      className={`${s.tooltip} ${className ?? ''}`}
      onFocus={show}
      onMouseEnter={show}
      onBlur={hide}
      onMouseLeave={({ currentTarget }) => {
        if (document.activeElement !== currentTarget) hide();
      }}
    >
      {children}
      <span ref={panel} popover="hint" aria-hidden="true">
        {tip}
      </span>
    </span>
  );
}
