import { z } from 'zod';

export const RoamStatusSchema = z.enum([
  'unroamed',
  'resolved',
  'owned',
  'accepted',
  'mitigated',
]);
export const RiskOutcomeSchema = z.enum(['avoided', 'happened']);

export const ROAM_METADATA = {
  unroamed: {
    label: 'Not ROAMed',
    color: '#FFFFFF',
    background: '#B42318',
    planLabel: 'Mitigation plan',
  },
  resolved: {
    label: 'Resolved',
    color: '#244FA3',
    background: '#E6EEFB',
    planLabel: 'Resolution',
  },
  owned: {
    label: 'Owned',
    color: '#8A4F05',
    background: '#FDF3E1',
    planLabel: 'Mitigation plan',
  },
  accepted: {
    label: 'Accepted',
    color: '#3F3C37',
    background: '#F4F1EC',
    planLabel: 'Rationale',
  },
  mitigated: {
    label: 'Mitigated',
    color: '#256B3B',
    background: '#E7F3EA',
    planLabel: 'Mitigation plan',
  },
} as const satisfies Record<
  z.infer<typeof RoamStatusSchema>,
  { label: string; color: string; background: string; planLabel: string }
>;

export function formatRiskKey(n: number) {
  if (!Number.isSafeInteger(n) || n < 1)
    throw new RangeError('Expected a positive risk number.');
  return 'R-' + String(n).padStart(2, '0');
}
