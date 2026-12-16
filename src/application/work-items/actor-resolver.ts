import { eq, sql } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '@/domain/audit/actor';
import { appMetadata, members } from '@/persistence/schema';

type ActorMember = Pick<
  typeof members.$inferSelect,
  'fullName' | 'recordStatus'
>;

export async function resolveWorkItemActor(
  db: PgliteDatabase,
): Promise<string> {
  const [member] = await db
    .select({ id: members.id })
    .from(appMetadata)
    .innerJoin(members, eq(members.id, sql`${appMetadata.value}->>'memberId'`))
    .where(
      sql`${appMetadata.key} = 'local_operator_member_id' and ${members.recordStatus} = 'active'`,
    );
  return member ? `member:${member.id}` : resolveActor();
}

export function formatActorDisplay(
  actorId: string,
  memberMap: ReadonlyMap<string, ActorMember>,
): string {
  if (actorId === 'local:sm') return 'Local Scrum Master';
  if (!actorId.startsWith('member:')) return actorId;
  const member = memberMap.get(actorId.slice('member:'.length));
  if (!member) return 'Former member';
  return member.recordStatus === 'archived'
    ? `${member.fullName} (Archived)`
    : member.fullName;
}
