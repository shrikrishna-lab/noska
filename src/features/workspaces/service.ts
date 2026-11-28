import { supabase, getAuthUserId } from '../../lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

type Client = Pick<SupabaseClient, 'from'>;

export interface WorkspaceRow {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
  icon?: string;
  color?: string;
}

export class WorkspaceLimitError extends Error {
  code: string;
  upgradeRequired: boolean;
  constructor(message: string, code = 'WORKSPACE_LIMIT_REACHED') {
    super(message || 'Workspace limit reached for your plan.');
    this.name = 'WorkspaceLimitError';
    this.code = code;
    this.upgradeRequired = true;
  }
}

export interface CreateWorkspaceOptions {
  icon?: string | null;
  color?: string | null;
  client?: Client;
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const WORKSPACES_CACHE_KEY = 'noska_workspaces_cache';

function getLocalWorkspaces(): WorkspaceRow[] {
  try {
    const raw = localStorage.getItem(WORKSPACES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string') : [];
  } catch {
    return [];
  }
}

function saveLocalWorkspaces(rows: WorkspaceRow[]): void {
  try {
    localStorage.setItem(WORKSPACES_CACHE_KEY, JSON.stringify(rows));
  } catch {}
}

export function isLimitError(error: unknown): boolean {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  return message.includes('WORKSPACE_LIMIT_REACHED') || code === 'LIMIT_EXCEEDED';
}

export async function listWorkspaces(client: Client = supabase): Promise<WorkspaceRow[]> {
  const localRows = getLocalWorkspaces();
  try {
    const userId = await getAuthUserId();
    if (userId) {
      const { data, error } = await client.from('workspaces')
        .select('id,name,owner_id,icon,color,created_at')
        .is('deleted_at', null)
        .order('created_at', { ascending: true });
      if (!error && data) {
        const remoteRows = (data as WorkspaceRow[]).filter(row => row && isUuid(row.id));
        // Authoritative server list when online + authenticated (prevents deleted ghosts)
        const localById = new Map(localRows.map(r => [r.id, r]));
        const synced = remoteRows.map(r => {
          const cached = localById.get(r.id);
          return {
            ...r,
            icon: r.icon ?? cached?.icon,
            color: r.color ?? cached?.color,
          };
        }).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        saveLocalWorkspaces(synced);
        return synced;
      }
    }
  } catch {
    // Graceful fallback to local cache when offline
  }

  // Fallback: If local cache is empty, check if there is an active workspace name to initialize default
  if (localRows.length === 0) {
    try {
      const defaultName = localStorage.getItem("workspaceName") || "My Workspace";
      const defaultId = localStorage.getItem("activeWorkspaceId") || "00000000-0000-0000-0000-000000000001";
      const initial: WorkspaceRow = {
        id: defaultId,
        name: defaultName,
        owner_id: "local_user",
        created_at: new Date().toISOString()
      };
      saveLocalWorkspaces([initial]);
      return [initial];
    } catch {
      return [];
    }
  }

  return localRows;
}

export async function createWorkspaceRow(
  name: string,
  options?: { icon?: string; color?: string },
  client: Client = supabase
): Promise<WorkspaceRow> {
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) throw new Error('Workspace name is required.');
  
  const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const localRow: WorkspaceRow = {
    id: newId,
    name: trimmed,
    owner_id: 'local_user',
    created_at: new Date().toISOString(),
    icon: options?.icon,
    color: options?.color,
  };

  const userId = await getAuthUserId().catch(() => null);
  if (userId) {
    localRow.owner_id = userId;
    const { data, error } = await client.from('workspaces')
      .insert({ name: trimmed, owner_id: userId, icon: options?.icon ?? null, color: options?.color ?? null })
      .select('id,name,owner_id,icon,color,created_at')
      .single();
    if (error) {
      if (isLimitError(error)) throw new WorkspaceLimitError(error.message);
      throw new Error(error.message || 'Could not create workspace.');
    }
    if (data) {
      localRow.id = data.id;
      localRow.created_at = data.created_at;
      localRow.icon = (data as WorkspaceRow).icon ?? localRow.icon;
      localRow.color = (data as WorkspaceRow).color ?? localRow.color;
    }
  }

  // Save to local cache so it immediately shows up in workspace switcher
  const current = getLocalWorkspaces().filter(r => r.id !== localRow.id);
  current.push(localRow);
  saveLocalWorkspaces(current);

  return localRow;
}

export interface WorkspaceMember {
  workspace_id: string;
  user_id: string;
  created_at?: string | null;
  user_name?: string | null;
  username?: string | null;
}

export async function listWorkspaceMembers(workspaceId: string, client: Client = supabase): Promise<WorkspaceMember[]> {
  if (!isUuid(workspaceId)) throw new Error('Invalid workspace.');
  const { data: members, error } = await client.from('workspace_members')
    .select('workspace_id,user_id,created_at')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const rows = (members || []) as WorkspaceMember[];
  try {
    const ids = [...new Set(rows.map(r => r.user_id).filter(Boolean))];
    if (ids.length) {
      const { data: profiles } = await client.from('user_profiles')
        .select('user_id,user_name,username')
        .in('user_id', ids);
      const byId = new Map(((profiles || []) as Array<{ user_id: string; user_name?: string | null; username?: string | null }>).map(p => [p.user_id, p]));
      for (const row of rows) {
        const profile = byId.get(row.user_id);
        if (profile) {
          row.user_name = profile.user_name ?? null;
          row.username = profile.username ?? null;
        }
      }
    }
  } catch {
    // Names are a convenience; membership itself is authoritative.
  }
  return rows;
}

export async function inviteWorkspaceMember(workspaceId: string, userId: string, client: Client = supabase): Promise<void> {
  if (!isUuid(workspaceId)) throw new Error('Invalid workspace.');
  const target = userId.trim();
  if (!target) throw new Error('Member is required.');
  const me = await getAuthUserId();
  if (!me) throw new Error('Sign in to invite members.');
  if (target === me) throw new Error('You already belong to this workspace.');
  const { error } = await client.from('workspace_members')
    .upsert({ workspace_id: workspaceId, user_id: target }, { onConflict: 'workspace_id,user_id' });
  if (error) throw error;
}

export async function removeWorkspaceMember(workspaceId: string, userId: string, client: Client = supabase): Promise<void> {
  if (!isUuid(workspaceId)) throw new Error('Invalid workspace.');
  const { error } = await client.from('workspace_members')
    .delete()
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function renameWorkspace(id: string, name: string, client: Client = supabase): Promise<void> {
  if (!isUuid(id)) throw new Error('Invalid workspace.');
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) throw new Error('Workspace name is required.');

  // Update local cache
  const current = getLocalWorkspaces();
  const target = current.find(r => r.id === id);
  if (target) {
    target.name = trimmed;
    saveLocalWorkspaces(current);
  }

  // Try updating in Supabase
  const { error } = await client.from('workspaces').update({ name: trimmed }).eq('id', id);
  if (error) throw error;
}

export async function updateWorkspace(
  id: string,
  patch: { name?: string; icon?: string | null; color?: string | null },
  client: Client = supabase
): Promise<void> {
  if (!isUuid(id)) throw new Error('Invalid workspace.');
  const payload: { name?: string; icon?: string | null; color?: string | null } = {};
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim().slice(0, 80);
    if (!trimmed) throw new Error('Workspace name is required.');
    payload.name = trimmed;
  }
  if (patch.icon !== undefined) payload.icon = patch.icon;
  if (patch.color !== undefined) payload.color = patch.color;
  if (Object.keys(payload).length === 0) return;

  const userId = await getAuthUserId().catch(() => null);
  if (userId) {
    const { error } = await client.from('workspaces').update(payload).eq('id', id);
    if (error) throw error;
  }

  // Update local cache after authoritative write succeeds
  const current = getLocalWorkspaces();
  const target = current.find(r => r.id === id);
  if (target) {
    if (payload.name !== undefined) target.name = payload.name;
    if (payload.icon !== undefined) target.icon = payload.icon ?? undefined;
    if (payload.color !== undefined) target.color = payload.color ?? undefined;
    saveLocalWorkspaces(current);
  }
}

export async function deleteWorkspace(id: string, client: Client = supabase): Promise<void> {
  if (!isUuid(id)) throw new Error('Invalid workspace.');
  const current = getLocalWorkspaces();

  const userId = await getAuthUserId().catch(() => null);
  if (userId) {
    // Check live DB workspace count rather than stale localStorage cache
    const { data: liveRows } = await client
      .from('workspaces')
      .select('id')
      .is('deleted_at', null);
    if (Array.isArray(liveRows) && liveRows.length <= 1 && liveRows.some((r) => r.id === id)) {
      throw new Error('You cannot delete your only workspace.');
    }

    // Clean up workspace pages & AI chats (best-effort)
    try { await client.from('pages').delete().eq('workspace_id', id).eq('user_id', userId); } catch {}
    try { await client.from('ai_chats').delete().eq('workspace_id', id).eq('user_id', userId); } catch {}

    // Soft-delete so Admin Universal Trash & Restore can recover if needed;
    // fall back to hard delete if soft-delete update is rejected.
    const { error } = await client
      .from('workspaces')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      const { error: hardErr } = await client
        .from('workspaces')
        .delete()
        .eq('id', id);
      if (hardErr) throw hardErr;
    }
  } else if (current.length <= 1) {
    throw new Error('You cannot delete your only workspace.');
  }

  const next = current.filter(r => r.id !== id);
  saveLocalWorkspaces(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('noska:workspace-deleted', { detail: { workspaceId: id } }));
  }
}

