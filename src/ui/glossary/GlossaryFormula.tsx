import { getRenderedFormulaHtml, getTermById } from '@/domain/glossary';
import styles from './glossary.module.css';

export function GlossaryFormula({
  termId,
  variant = 'detail',
}: {
  termId: string;
  variant?: 'compact' | 'detail';
}) {
  const html = getRenderedFormulaHtml(termId);
  if (!html) return null;
  const term = getTermById(termId);
  return (
    <div
      role="figure"
      aria-label={term?.formula ?? term?.name + ' formula'}
      className={styles.formula}
      data-variant={variant}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
