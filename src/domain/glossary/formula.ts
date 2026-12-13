import formulas from './data/rendered-formulas.json';
export function getRenderedFormulaHtml(termId: string): string | undefined {
  return Object.hasOwn(formulas, termId)
    ? formulas[termId as keyof typeof formulas]
    : undefined;
}
