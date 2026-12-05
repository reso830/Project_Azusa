import { getBackupAndDataView } from '@/application/settings/backup-data-service';
import { localApiResponse, requireNoQuery } from '@/app/api/organization/http';

export function GET(request: Request) {
  return localApiResponse(async () => {
    requireNoQuery(request);
    return getBackupAndDataView();
  });
}
