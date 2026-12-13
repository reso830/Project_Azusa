import data from './data/glossary-data.json';
import type { GlossaryAlias, GlossaryCategory, GlossaryTerm } from './types';

export const GLOSSARY_CATEGORIES = data.categories as GlossaryCategory[];
export const GLOSSARY_TERMS = data.terms as GlossaryTerm[];
export const GLOSSARY_ALIASES = data.aliases as GlossaryAlias[];
export const GLOSSARY_TERM_BY_ID = new Map(
  GLOSSARY_TERMS.map((t) => [t.id, t]),
);
export const GLOSSARY_ALIAS_BY_ID = new Map(
  GLOSSARY_ALIASES.map((a) => [a.id, a]),
);
export const GLOSSARY_ALIAS_BY_SLUG = new Map(
  GLOSSARY_ALIASES.map((a) => [
    a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    a,
  ]),
);
