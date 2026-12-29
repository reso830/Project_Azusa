import {
  deleteTeamRisk,
  updateTeamRisk,
} from '@/application/pi-brief/risk-service';
import { itemBodyHandler } from '@/app/api/work-items/http';
import { DeleteRiskSchema, UpdateRiskSchema } from '@/domain/pi-brief';

export const dynamic = 'force-dynamic';

export const PATCH = itemBodyHandler(UpdateRiskSchema, updateTeamRisk, {
  sprintClock: true,
});
export const DELETE = itemBodyHandler(DeleteRiskSchema, deleteTeamRisk);
