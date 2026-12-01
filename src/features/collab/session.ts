import { realtimeCollab } from '../../lib/realtimeCollab';
import type { CollabSession } from './types';
import { logActivity } from './activity';

let currentSessionPageId: string | null = null;

export async function joinCollabSession(pageId: string, userId: string): Promise<CollabSession | null> {
  if (currentSessionPageId === pageId) return null;

  if (currentSessionPageId) {
    await leaveCollabSession(currentSessionPageId, userId);
  }

  const user = realtimeCollab.getUser();
  currentSessionPageId = pageId;
  realtimeCollab.joinPage(pageId);
  void realtimeCollab.updateStatus(pageId, 'viewing');
  logActivity(pageId, userId, user.userName, 'collaborator_joined');

  const nowIso = new Date().toISOString();
  return {
    id: `${pageId}:${userId}`,
    page_id: pageId,
    user_id: userId,
    user_name: user.userName,
    user_avatar: user.userAvatar,
    user_color: user.userColor,
    status: 'active',
    current_block_id: null,
    last_activity: nowIso,
    started_at: nowIso,
    updated_at: nowIso,
  } as unknown as CollabSession;
}

export async function leaveCollabSession(pageId: string, userId: string): Promise<void> {
  realtimeCollab.leavePage(pageId);
  const user = realtimeCollab.getUser();
  if (currentSessionPageId === pageId) {
    currentSessionPageId = null;
  }
  logActivity(pageId, userId, user.userName, 'collaborator_left');
}

export async function updateSessionStatus(
  pageId: string,
  _userId: string,
  status: string,
  blockId?: string,
): Promise<void> {
  await realtimeCollab.updateStatus(pageId, status, blockId ?? null);
}

export async function getActiveSessions(pageId: string): Promise<CollabSession[]> {
  const users = realtimeCollab.getPresenceUsers(pageId);
  const nowIso = new Date().toISOString();
  return users.map((u) => {
    const uid = String(u.userId ?? u.id ?? '');
    const onlineAt = typeof u.onlineAt === 'number' ? new Date(u.onlineAt).toISOString() : nowIso;
    return {
      id: `${pageId}:${uid}`,
      page_id: pageId,
      user_id: uid,
      user_name: String(u.userName ?? 'Collaborator'),
      user_avatar: String(u.userAvatar ?? '👤'),
      user_color: String(u.userColor ?? '#6366f1'),
      status: String(u.status ?? 'viewing'),
      current_block_id: (u.currentBlockId as string | null) ?? null,
      last_activity: onlineAt,
      started_at: onlineAt,
      updated_at: onlineAt,
    } as unknown as CollabSession;
  });
}

export function getCurrentSessionPageId(): string | null {
  return currentSessionPageId;
}
