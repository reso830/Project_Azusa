type WorkItemScope = {
  teamId: string;
  piId: string | null;
  featurePiId: string | null;
  isRemoved: boolean;
};
export function isWorkItemRetainedInTeamPi(
  item: Omit<WorkItemScope, 'isRemoved'>,
  teamId: string,
  piId: string,
) {
  return item.teamId === teamId && (item.piId ?? item.featurePiId) === piId;
}
export function isWorkItemInTeamPi(
  item: WorkItemScope,
  teamId: string,
  piId: string,
) {
  return !item.isRemoved && isWorkItemRetainedInTeamPi(item, teamId, piId);
}
