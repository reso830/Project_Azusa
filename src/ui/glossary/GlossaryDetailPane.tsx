import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  GLOSSARY_CATEGORIES,
  getDestination,
  getTermById,
  joinListOr,
  type GlossaryHashResolution,
  type GlossaryTerm,
} from '@/domain/glossary';
import { KumikoIcon } from '../icons/KumikoIcon';
import { GlossaryFormula } from './GlossaryFormula';
import styles from './glossary.module.css';

const origins = {
  azusa: 'Azusa term',
  scrum: 'Scrum Guide term',
  safe: 'SAFe term',
  practice: 'Common Agile practice',
};
const badges = { scrum: 'Scrum', safe: 'SAFe', practice: 'Agile practice' };

export function TermBadges({ term }: { term: GlossaryTerm }) {
  return (
    <>
      {term.abbr && <abbr aria-description={term.name}>{term.abbr}</abbr>}
      {term.origin !== 'azusa' && (
        <span className={styles.origin} aria-description={origins[term.origin]}>
          {badges[term.origin]}
        </span>
      )}
      {term.status === 'provisional' && (
        <span className={styles.provisional}>Provisional</span>
      )}
      {term.status === 'future' && (
        <span className={styles.future}>Future</span>
      )}
    </>
  );
}

function CopyLink({ id }: { id: string }) {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [message]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        window.location.origin + '/glossary#' + id,
      );
      setMessage('Link copied');
    } catch {
      setMessage('Copy unavailable. Copy the link from the address bar.');
    }
  }
  return (
    <>
      <button
        className={styles.copy}
        aria-label="Copy link to this term"
        onClick={copy}
      >
        <KumikoIcon name="copy-link" />
      </button>
      <span role="status" className={styles.feedback}>
        {message}
      </span>
    </>
  );
}

export function GlossaryDetailPane({
  target,
  outside,
  navigate,
}: {
  target: GlossaryHashResolution;
  outside: boolean;
  navigate: (id?: string) => void;
}) {
  if (target.kind === 'welcome')
    return (
      <>
        <h2 id="term-title">Welcome to the Glossary</h2>
        <p>
          Explore Azusa&apos;s terminology, planning concepts, and calculations.
          Search or select a term to get started.
        </p>
      </>
    );
  if (target.kind === 'not-found')
    return (
      <>
        <h2 id="term-title">Term not found</h2>
        <p>
          The requested glossary term doesn&apos;t exist or is no longer
          available.
        </p>
        <button className={styles.action} onClick={() => navigate()}>
          Back to Glossary
        </button>
      </>
    );
  const { term } = target;
  const category = GLOSSARY_CATEGORIES.find((c) => c.id === term.category);
  return (
    <>
      {outside && (
        <p className={styles.notice} role="status">
          This term is outside your current search or filters.
        </p>
      )}
      <header>
        <div>
          <p>
            {category?.label} · {origins[term.origin]}
          </p>
          <div className={styles.title}>
            {term.icon && <KumikoIcon name={term.icon} size={28} />}
            <h2 id="term-title">{term.name}</h2>
            <TermBadges term={term} />
          </div>
          {!!term.also.length && (
            <span>Also called {joinListOr(term.also)}</span>
          )}
        </div>
        <CopyLink id={term.id} />
      </header>
      <p>{term.def}</p>
      {term.status === 'provisional' && (
        <div className={styles.warning}>
          <KumikoIcon name="warning" size={18} />
          <span>
            <b>Provisional.</b> {term.note}
          </span>
        </div>
      )}
      {term.status === 'future' && (
        <div className={styles.futureNote}>
          <b>Future term.</b> This belongs to functionality that isn’t specified
          yet. The definition states intent. Details may change.
        </div>
      )}
      {term.tex && (
        <section>
          <h3>Formula</h3>
          <GlossaryFormula termId={term.id} />
        </section>
      )}
      {!!term.rules.length && (
        <section>
          <h3>How it’s worked out</h3>
          <ol>
            {term.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </section>
      )}
      {!!term.examples.length && (
        <section>
          <h3>Examples</h3>
          <div className={styles.examples}>
            {term.examples.map((example) => (
              <p key={example}>{example}</p>
            ))}
          </div>
        </section>
      )}
      {term.differs && (
        <section>
          <h3>Compared with Scrum and SAFe</h3>
          <div className={styles.notice}>
            <KumikoIcon name="info" size={18} />
            <span>{term.differs}</span>
          </div>
        </section>
      )}
      {!!term.confuse.length && (
        <section>
          <h3>Don’t confuse with</h3>
          <div className={styles.confuse}>
            {term.confuse.map((c) => (
              <div key={c.name}>
                {c.targetId ? (
                  <button onClick={() => navigate(c.targetId)}>{c.name}</button>
                ) : (
                  <strong>{c.name}</strong>
                )}
                <span>{c.text}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {!!term.where.length && (
        <section>
          <h3>Where you’ll see it</h3>
          <div className={styles.chips}>
            {term.where.map(getDestination).map((d) =>
              d.implemented ? (
                <Link key={d.id} href={d.route} prefetch={false}>
                  {d.label}
                  <code>{d.route}</code>
                  <KumikoIcon name="arrow-right" size={14} />
                </Link>
              ) : (
                <span key={d.id}>{d.label} · Future</span>
              ),
            )}
          </div>
        </section>
      )}
      {!!term.related.length && (
        <section>
          <h3>Related</h3>
          <div className={styles.chips}>
            {term.related.map((id) => (
              <button key={id} onClick={() => navigate(id)}>
                {getTermById(id)?.name}
              </button>
            ))}
          </div>
        </section>
      )}
      {!!term.legacy.length && (
        <footer>
          Older documents may call this{' '}
          {joinListOr(term.legacy.map((text) => '“' + text + '”'))}.
        </footer>
      )}
    </>
  );
}
