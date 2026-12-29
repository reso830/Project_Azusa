import type { ReactNode } from 'react';
import { hintAnchor, HintPanel, useHint } from '../hint/Hint';
import s from './pi-brief.module.css';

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
  const { panel, anchor } = useHint();
  return (
    <span
      role={tone ? 'note' : 'img'}
      tabIndex={0}
      aria-label={label}
      data-tone={tone}
      className={`${hintAnchor} ${s.tooltip} ${className ?? ''}`}
      {...anchor}
    >
      {children}
      <HintPanel panel={panel}>{tip}</HintPanel>
    </span>
  );
}
