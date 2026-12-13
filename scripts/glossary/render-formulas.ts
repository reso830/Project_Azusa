import { writeFileSync } from 'node:fs';
import katex from 'katex';
import { GLOSSARY_TERMS } from '../../src/domain/glossary/dataset';

const formulas: Record<string, string> = {};
for (const { id, tex } of GLOSSARY_TERMS) {
  if (tex)
    formulas[id] = katex.renderToString(tex, {
      displayMode: true,
      throwOnError: true,
      strict: 'error',
      output: 'htmlAndMathml',
    });
}
writeFileSync(
  'src/domain/glossary/data/rendered-formulas.json',
  JSON.stringify(formulas, null, 2) + '\n',
);
