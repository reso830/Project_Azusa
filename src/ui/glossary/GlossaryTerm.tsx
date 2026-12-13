'use client';

import Link from 'next/link';
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { getTermById } from '@/domain/glossary';
import { KumikoIcon } from '../icons/KumikoIcon';
import { GlossaryFormula } from './GlossaryFormula';
import styles from './glossary.module.css';

export interface GlossaryTermProps {
  termId: string;
  children?: ReactNode;
  surface?: 'light' | 'dark';
  contextNote?: string;
  className?: string;
}

export function GlossaryTerm({
  termId,
  children,
  surface = 'light',
  contextNote,
  className,
}: GlossaryTermProps) {
  const term = getTermById(termId);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const timer = useRef<number>(undefined);
  const openAtPress = useRef(false);
  const [host, setHost] = useState<HTMLElement | null>(null);

  function cancel() {
    window.clearTimeout(timer.current);
  }
  const close = useCallback(() => {
    cancel();
    setHost(null);
  }, []);
  function open() {
    cancel();
    const button = trigger.current;
    if (!button || host) return;
    document.dispatchEvent(new Event('azusa:glossary-open'));
    setHost(button.closest('dialog') ?? document.body);
  }
  function leave() {
    cancel();
    timer.current = window.setTimeout(() => {
      if (
        !card.current?.contains(document.activeElement) &&
        document.activeElement !== trigger.current
      )
        close();
    }, 150);
  }
  useLayoutEffect(() => cancel, []);
  useLayoutEffect(() => {
    const button = trigger.current;
    const panel = card.current;
    if (!host || !button || !panel) return;
    function position() {
      if (!button || !panel) return;
      const rect = button.getBoundingClientRect();
      const { width, height } = panel.getBoundingClientRect();
      const clamp = (value: number, max: number) =>
        Math.max(8, Math.min(value, max - 8));
      const top =
        rect.bottom + 8 + height <= window.innerHeight - 8
          ? rect.bottom + 8
          : rect.top - height - 8;
      panel.style.left = clamp(rect.left, window.innerWidth - width) + 'px';
      panel.style.top = clamp(top, window.innerHeight - height) + 'px';
    }
    function outside(event: Event) {
      const node = event.target as Node;
      if (!button?.contains(node) && !panel?.contains(node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      button?.focus({ preventScroll: true });
      close();
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(button);
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('keydown', escape, true);
    document.addEventListener('azusa:glossary-open', close);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('keydown', escape, true);
      document.removeEventListener('azusa:glossary-open', close);
    };
  }, [host, close]);

  if (!term) {
    if (process.env.NODE_ENV !== 'production')
      throw new Error('Unknown glossary term: ' + termId);
    return <>{children}</>;
  }
  const note = contextNote ?? term.examples[0];
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={[styles.trigger, className].filter(Boolean).join(' ')}
        data-surface={surface}
        aria-expanded={!!host}
        aria-controls={host ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === 'touch') return;
          cancel();
          timer.current = window.setTimeout(open, 120);
        }}
        onPointerLeave={leave}
        onPointerDown={() => {
          // Touch can focus the button after pointerup but before click.
          openAtPress.current = !!host;
          cancel();
        }}
        onFocus={open}
        onBlur={(e) => {
          if (!card.current?.contains(e.relatedTarget)) close();
        }}
        onClick={(e) => {
          if (e.detail && openAtPress.current) close();
          else open();
        }}
        onKeyDown={(e) => {
          if (host && e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault();
            link.current?.focus();
          }
        }}
      >
        {children ?? term.name}
      </button>
      {host &&
        createPortal(
          <div
            id={id}
            ref={card}
            className={styles.card}
            role="region"
            aria-label={term.name + ' glossary definition'}
            onPointerEnter={cancel}
            onPointerLeave={leave}
            onMouseDown={(e) => {
              if (!link.current?.contains(e.target as Node)) e.preventDefault();
            }}
          >
            <b>
              {term.name}
              {term.abbr && ' · ' + term.abbr}
            </b>
            <span>{term.shortDef ?? term.def}</span>
            {term.tex ? (
              <GlossaryFormula termId={term.id} variant="compact" />
            ) : (
              note && <span className={styles.context}>{note}</span>
            )}
            <Link
              ref={link}
              href={'/glossary#' + term.id}
              prefetch={false}
              onBlur={(e) => {
                if (e.relatedTarget !== trigger.current) close();
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Tab') return;
                // Resume the document tab order at the trigger, not the end of the portal.
                if (e.shiftKey) e.preventDefault();
                trigger.current?.focus({ preventScroll: true });
                if (!e.shiftKey) close();
              }}
            >
              Open in Glossary
              <KumikoIcon name="arrow-right" size={14} />
            </Link>
          </div>,
          host,
        )}
    </>
  );
}
