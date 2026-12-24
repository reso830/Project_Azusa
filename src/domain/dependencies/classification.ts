export function formatDependencyDisplayName(
  customName: string | null | undefined,
  predKey: string,
  predTitle: string,
) {
  return customName?.trim() || predKey + ' ' + predTitle;
}
type Scope = {
  trainId: string;
  teamId: string;
  projectId: string;
  featureId: string | null;
};
export function classifyInternalDependency(pred: Scope, succ: Scope) {
  if (pred.trainId !== succ.trainId) return 'cross_art';
  if (pred.teamId !== succ.teamId) return 'cross_team';
  if (pred.projectId !== succ.projectId) return 'cross_project';
  return pred.featureId !== null && pred.featureId === succ.featureId
    ? 'same_feature'
    : 'cross_feature';
}

type Endpoint = { featureId: string | null; isRemoved: boolean };
export function classifyFeatureDependency(
  featureId: string,
  edge: { from: Endpoint; to: Endpoint } | { consumingWorkItem: Endpoint },
) {
  if ('consumingWorkItem' in edge) {
    const item = edge.consumingWorkItem;
    return !item.isRemoved && item.featureId === featureId ? 'external' : null;
  }
  if (edge.from.isRemoved || edge.to.isRemoved) return null;
  const from = edge.from.featureId === featureId,
    to = edge.to.featureId === featureId;
  if (from) return to ? 'internal' : 'outgoing';
  return to ? 'incoming' : null;
}
