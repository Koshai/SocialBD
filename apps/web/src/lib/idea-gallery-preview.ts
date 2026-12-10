export function resolveSelectedWorkspacePreview<T extends { id: string }>(
  workspaceId: string | null,
  fromList: T | null | undefined,
  cached: T | null | undefined,
): T | null {
  if (!workspaceId) return null;
  if (fromList?.id === workspaceId) return fromList;
  if (cached?.id === workspaceId) return cached;
  return null;
}
