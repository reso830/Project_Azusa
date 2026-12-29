import { listRiskLinkCandidates } from '@/application/pi-brief/risk-service';
import { queryHandler } from '@/app/api/work-items/http';
import { RiskLinkCandidatesQuerySchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const GET = queryHandler(
  RiskLinkCandidatesQuerySchema,
  listRiskLinkCandidates,
);
