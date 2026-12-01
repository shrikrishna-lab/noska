import { useState, useEffect, useCallback } from 'react';
import { supabaseAnon } from '../lib/supabase';
import { renderEmailShell, escEmail } from '../../supabase/functions/_shared/email/system';

export interface RoadmapItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  progress: number;
  eta: string | null;
  owner: string | null;
  labels: string | null;
  category: string | null;
  target_version: string | null;
  created_at: string | null;
}

export function useRoadmap() {
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!supabaseAnon) { setLoading(false); return; }

    const { data: itemsData } = await supabaseAnon
      .from('roadmap_items' as never)
      .select('id,title,description,status,priority,progress,eta,owner,labels,category,target_version,created_at,sort_order')
      .order('sort_order')
      .order('created_at', { ascending: false }) as { data: RoadmapItem[] | null };

    if (itemsData) setItems(itemsData);

    const { data: votesData } = await supabaseAnon
      .from('roadmap_votes' as never)
      .select('roadmap_item_id') as { data: { roadmap_item_id: string }[] | null };

    if (votesData) {
      const counts: Record<string, number> = {};
      for (const v of votesData) {
        counts[v.roadmap_item_id] = (counts[v.roadmap_item_id] || 0) + 1;
      }
      setVoteCounts(counts);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const submitVote = useCallback(async (roadmapItemId: string, email: string): Promise<{ success: boolean; error?: string }> => {
    if (!supabaseAnon) return { success: false, error: 'No database connection' };
    try {
      const { error } = await supabaseAnon
        .from('roadmap_votes' as never)
        .insert({ roadmap_item_id: roadmapItemId, email } as never);
      if (error) {
        if (error.message?.includes('duplicate') || error.message?.includes('violates unique constraint')) {
          return { success: false, error: 'You have already voted for this feature.' };
        }
        return { success: false, error: error.message };
      }
      await fetchData();
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to vote' };
    }
  }, [fetchData]);

  const submitFeatureRequest = useCallback(async (data: { user_name: string; email: string; message: string }): Promise<{ success: boolean; error?: string }> => {
    if (!supabaseAnon) return { success: false, error: 'No database connection' };
    try {
      const { error: fbError } = await supabaseAnon
        .from('feedback' as never)
        .insert({
          user_name: data.user_name,
          email: data.email,
          message: data.message,
          category: 'feature',
          status: 'new',
        } as never);
      if (fbError) return { success: false, error: fbError.message };

      await supabaseAnon
        .from('email_queue' as never)
        .insert({
          recipient: data.email,
          subject: 'We received your feature request!',
          html_content: renderEmailShell({
            preview: 'Your feature request has been received.',
            eyebrow: 'Roadmap',
            headline: 'Feature request received',
            bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(data.user_name)}, thank you for sharing your suggestion. Our product team reviews every request for the roadmap.</p>
              <div class="noska-surface-alt" style="margin:16px 0;padding:14px 16px;border-left:3px solid #111110;background-color:#faf9f5;border-radius:0 10px 10px 0;font-size:14px;line-height:1.6;">
                ${escEmail(data.message)}
              </div>`,
            ctaLabel: 'View roadmap',
            ctaUrl: 'https://www.noska.me/roadmap',
            footerReason: 'You submitted a feature request on the Noska roadmap.',
          }),
          status: 'pending',
        } as never);

      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to submit' };
    }
  }, []);

  const subscribeToNewsletter = useCallback(async (email: string, name?: string): Promise<{ success: boolean; error?: string }> => {
    if (!supabaseAnon) return { success: false, error: 'No database connection' };
    try {
      const { data: existing } = await supabaseAnon
        .from('newsletter_subscribers' as never)
        .select('id')
        .eq('email' as never, email)
        .maybeSingle() as { data: { id: string } | null };

      if (existing) return { success: false, error: 'This email is already subscribed.' };

      const displayName = name || email.split('@')[0];

      const { error } = await supabaseAnon
        .from('newsletter_subscribers' as never)
        .insert({
          email,
          name: displayName,
          source: 'signup',
          status: 'active',
          tags: ['roadmap'],
          metadata: { subscribed_from: 'roadmap_page' },
        } as never);
      if (error) return { success: false, error: error.message };

      await supabaseAnon
        .from('email_queue' as never)
        .insert({
          recipient: email,
          subject: 'You\'re subscribed to Noska updates!',
          html_content: renderEmailShell({
            preview: 'Subscribed to Noska product updates.',
            eyebrow: 'Updates',
            headline: 'You are subscribed to Noska updates',
            bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(displayName)}, you will receive release notes and roadmap updates from Noska.</p>`,
            ctaLabel: 'Explore roadmap',
            ctaUrl: 'https://www.noska.me/roadmap',
            footerReason: 'You subscribed from the Noska roadmap page.',
          }),
          status: 'pending',
        } as never);

      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to subscribe' };
    }
  }, []);

  return { items, voteCounts, loading, submitVote, submitFeatureRequest, subscribeToNewsletter, refetch: fetchData };
}
