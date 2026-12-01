-- ============================================================
-- Migration: Starter Kits (DB-backed) + Owner Block List + Widget Catalog Realtime
-- ============================================================

-- 1. Declarative Starter Kits Gallery
CREATE TABLE IF NOT EXISTS public.starter_kits (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  what_you_get text NOT NULL,
  category text NOT NULL DEFAULT 'Core',
  icon text NOT NULL DEFAULT 'sparkles',
  version integer NOT NULL DEFAULT 1,
  author_id text,
  author_name text NOT NULL DEFAULT 'Noska',
  is_published boolean NOT NULL DEFAULT true,
  manifest jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.starter_kits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "starter_kits_public_read" ON public.starter_kits;
CREATE POLICY "starter_kits_public_read" ON public.starter_kits
  FOR SELECT TO anon, authenticated
  USING (is_published = true OR author_id = coalesce(auth.jwt()->>'sub', auth.uid()::text));

DROP POLICY IF EXISTS "starter_kits_owner_insert" ON public.starter_kits;
CREATE POLICY "starter_kits_owner_insert" ON public.starter_kits
  FOR INSERT TO authenticated
  WITH CHECK (author_id = coalesce(auth.jwt()->>'sub', auth.uid()::text));

DROP POLICY IF EXISTS "starter_kits_owner_update" ON public.starter_kits;
CREATE POLICY "starter_kits_owner_update" ON public.starter_kits
  FOR UPDATE TO authenticated
  USING (author_id = coalesce(auth.jwt()->>'sub', auth.uid()::text));

DROP POLICY IF EXISTS "starter_kits_owner_delete" ON public.starter_kits;
CREATE POLICY "starter_kits_owner_delete" ON public.starter_kits
  FOR DELETE TO authenticated
  USING (author_id = coalesce(auth.jwt()->>'sub', auth.uid()::text));

-- Seed 9 declarative starter kits (pages + blocks + databases + [[links]])
INSERT INTO public.starter_kits (id, slug, name, description, what_you_get, category, icon, version, author_name, is_published, manifest)
VALUES
(
  'getting-started', 'getting-started', 'Getting Started',
  'Guided tour, keyboard shortcuts, and first-week checklist.',
  '1 overview page + 1 quick-tasks database', 'Core', 'sparkles', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "home", "title": "Getting Started", "icon": "✦", "blocks": [
        { "type": "h1", "text": "Getting Started with Noska" },
        { "type": "text", "text": "Type / anywhere to insert blocks, press Ctrl+K to jump anywhere, and link notes with [[Quick Tasks]]." },
        { "type": "todo", "text": "Explore your sidebar and Space widgets", "checked": false },
        { "type": "todo", "text": "Add your BYOK AI key in Settings → AI", "checked": false },
        { "type": "todo", "text": "Open Graph view to see connected pages", "checked": false }
      ]}
    ],
    "databases": [
      { "key": "tasks", "title": "Quick Tasks", "icon": "✅", "template": "Task", "parentKey": "home" }
    ]
  }'::jsonb
),
(
  'project', 'project', 'Project Tracker',
  'Goals, milestones, sprint status, and deliverables.',
  '2 linked pages + 1 Project & Tasks database', 'Management', 'kanban', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Project Tracker", "icon": "📋", "blocks": [
        { "type": "h1", "text": "Project Tracker" },
        { "type": "text", "text": "Central hub for scope, milestones, and execution. See [[Project Tasks]] and [[Launch Checklist]]." },
        { "type": "h2", "text": "Goals" },
        { "type": "bullet", "text": "Ship milestone 1 on schedule" },
        { "type": "bullet", "text": "Keep blockers visible to the whole team" }
      ]},
      { "key": "launch", "title": "Launch Checklist", "icon": "🚀", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Launch Checklist" },
        { "type": "todo", "text": "Design sign-off", "checked": false },
        { "type": "todo", "text": "QA on preview build", "checked": false }
      ]}
    ],
    "databases": [
      { "key": "proj_db", "title": "Project Tasks", "icon": "📊", "template": "Project", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'notes', 'notes', 'Meeting Notes',
  'Structured agendas, decisions, and action items.',
  '1 hub page + 1 Meetings database', 'Docs', 'notebook', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Meeting Notes", "icon": "📝", "blocks": [
        { "type": "h1", "text": "Meeting Notes" },
        { "type": "text", "text": "Capture every agenda, decision, and follow-up in [[Meetings Log]]." }
      ]}
    ],
    "databases": [
      { "key": "mtg_db", "title": "Meetings Log", "icon": "🗓️", "template": "Meeting", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'wiki', 'wiki', 'Team Wiki',
  'Company handbook, rituals, engineering playbooks, and onboarding.',
  '3 interlinked wiki pages', 'Knowledge', 'book-open', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Team Wiki", "icon": "📚", "blocks": [
        { "type": "h1", "text": "Team Wiki" },
        { "type": "text", "text": "Central source of truth. Start with [[Engineering Playbook]] or [[Team Rituals]]." }
      ]},
      { "key": "eng", "title": "Engineering Playbook", "icon": "⚙️", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Engineering Playbook" },
        { "type": "bullet", "text": "Every PR ships through preview before stable" },
        { "type": "bullet", "text": "Run tsc and tests before merging" }
      ]},
      { "key": "rituals", "title": "Team Rituals", "icon": "🤝", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Team Rituals" },
        { "type": "bullet", "text": "Monday: Weekly goals" },
        { "type": "bullet", "text": "Friday: Demo & async retro" }
      ]}
    ],
    "databases": []
  }'::jsonb
),
(
  'roadmap', 'roadmap', 'Product Roadmap',
  'Quarterly themes, Now/Next/Later priorities, and release gates.',
  '1 roadmap page + 1 Roadmap database', 'Management', 'map', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Product Roadmap", "icon": "🗺️", "blocks": [
        { "type": "h1", "text": "Product Roadmap" },
        { "type": "h2", "text": "Now" },
        { "type": "todo", "text": "Core reliability & speed pass", "checked": false },
        { "type": "h2", "text": "Next" },
        { "type": "todo", "text": "Community starter kits & offline sync", "checked": false }
      ]}
    ],
    "databases": [
      { "key": "rm_db", "title": "Roadmap Items", "icon": "🎯", "template": "Project", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'student', 'student', 'Student Hub',
  'Courses, lecture notes, exam prep, and assignment tracker.',
  '2 pages + 1 Assignments database', 'Personal', 'research', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Student Hub", "icon": "🎓", "blocks": [
        { "type": "h1", "text": "Student Hub" },
        { "type": "text", "text": "Organize courses, [[Exam Prep]], and [[Assignments]]." }
      ]},
      { "key": "exams", "title": "Exam Prep", "icon": "📖", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Exam Prep" },
        { "type": "todo", "text": "Review week 1-4 lecture summaries", "checked": false }
      ]}
    ],
    "databases": [
      { "key": "assign_db", "title": "Assignments", "icon": "📝", "template": "Task", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'startup-os', 'startup-os', 'Startup OS',
  'Company OKRs, weekly metrics, all-hands, and hiring pipeline.',
  '2 pages + 1 OKRs & Initiatives database', 'Management', 'briefcase', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Startup OS", "icon": "💼", "blocks": [
        { "type": "h1", "text": "Startup Operating System" },
        { "type": "text", "text": "Run OKRs, [[Weekly All-Hands]], and [[Company Initiatives]] in one place." }
      ]},
      { "key": "allhands", "title": "Weekly All-Hands", "icon": "📣", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Weekly All-Hands" },
        { "type": "bullet", "text": "Wins & customer feedback" },
        { "type": "bullet", "text": "Key metrics & blockers" }
      ]}
    ],
    "databases": [
      { "key": "init_db", "title": "Company Initiatives", "icon": "🚀", "template": "Project", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'meeting-os', 'meeting-os', 'Meeting OS',
  'Recurring 1:1s, standups, decision logs, and action-item rollup.',
  '2 pages + 1 Meeting Archive database', 'Docs', 'notebook', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Meeting OS", "icon": "🎙️", "blocks": [
        { "type": "h1", "text": "Meeting OS" },
        { "type": "text", "text": "Keep 1:1s, [[Decision Log]], and [[Meeting Archive]] searchable." }
      ]},
      { "key": "decisions", "title": "Decision Log", "icon": "⚖️", "parentKey": "hub", "blocks": [
        { "type": "h1", "text": "Decision Log" },
        { "type": "bullet", "text": "Record date, owner, context, and final call." }
      ]}
    ],
    "databases": [
      { "key": "arch_db", "title": "Meeting Archive", "icon": "🗂️", "template": "Meeting", "parentKey": "hub" }
    ]
  }'::jsonb
),
(
  'personal-crm', 'personal-crm', 'Personal CRM',
  'Track contacts, follow-ups, intros, and relationship notes.',
  '1 CRM home page + 1 Contacts database', 'Personal', 'users', 1, 'Noska', true,
  '{
    "pages": [
      { "key": "hub", "title": "Personal CRM", "icon": "🤝", "blocks": [
        { "type": "h1", "text": "Personal CRM" },
        { "type": "text", "text": "Never drop a follow-up. Manage relationships in [[Contacts]]." }
      ]}
    ],
    "databases": [
      { "key": "crm_db", "title": "Contacts", "icon": "📇", "template": "CRM", "parentKey": "hub" }
    ]
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2. Decision reason on page_access_requests + Owner Block List
ALTER TABLE public.page_access_requests
  ADD COLUMN IF NOT EXISTS decision_reason text;

CREATE TABLE IF NOT EXISTS public.owner_blocked_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  blocked_user_id text NOT NULL,
  blocked_username text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, blocked_user_id)
);

CREATE INDEX IF NOT EXISTS idx_owner_blocked_users_owner ON public.owner_blocked_users(owner_id);
ALTER TABLE public.owner_blocked_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_blocked_users_owner_all" ON public.owner_blocked_users;
CREATE POLICY "owner_blocked_users_owner_all" ON public.owner_blocked_users
  FOR ALL TO authenticated
  USING (owner_id = coalesce(auth.jwt()->>'sub', auth.uid()::text))
  WITH CHECK (owner_id = coalesce(auth.jwt()->>'sub', auth.uid()::text));

-- Prevent blocked users from inserting new access requests
CREATE OR REPLACE FUNCTION public.enforce_owner_block_on_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.owner_blocked_users b
    WHERE b.owner_id = new.owner_user_id
      AND b.blocked_user_id = new.requester_user_id
  ) THEN
    RAISE EXCEPTION 'ACCESS_REQUEST_BLOCKED' USING errcode = '42501';
  END IF;
  RETURN new;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_owner_block_on_request ON public.page_access_requests;
CREATE TRIGGER trg_enforce_owner_block_on_request
  BEFORE INSERT ON public.page_access_requests
  FOR EACH ROW EXECUTE FUNCTION public.enforce_owner_block_on_request();

-- RPCs to block / unblock a user per owner
CREATE OR REPLACE FUNCTION public.block_workspace_user(
  p_blocked_user_id text,
  p_blocked_username text DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me text := coalesce(auth.jwt()->>'sub', auth.uid()::text);
BEGIN
  IF me IS NULL OR p_blocked_user_id IS NULL OR p_blocked_user_id = me THEN
    RAISE EXCEPTION 'INVALID_BLOCK_TARGET' USING errcode = '22023';
  END IF;

  INSERT INTO public.owner_blocked_users (owner_id, blocked_user_id, blocked_username, reason)
  VALUES (me, p_blocked_user_id, p_blocked_username, p_reason)
  ON CONFLICT (owner_id, blocked_user_id) DO UPDATE
    SET reason = COALESCE(EXCLUDED.reason, owner_blocked_users.reason),
        blocked_username = COALESCE(EXCLUDED.blocked_username, owner_blocked_users.blocked_username);

  -- Auto-decline any pending requests from this user on the owner's pages
  UPDATE public.page_access_requests
  SET status = 'declined',
      decision_reason = COALESCE(p_reason, 'Blocked by page owner'),
      responded_at = now(),
      responded_by = me
  WHERE owner_user_id = me
    AND requester_user_id = p_blocked_user_id
    AND status = 'pending';

  -- Revoke existing permissions on owner's pages
  DELETE FROM public.page_permissions pp
  USING public.pages pg
  WHERE pp.page_id = pg.id
    AND pg.owner_id = me
    AND pp.user_id = p_blocked_user_id;
END $$;

CREATE OR REPLACE FUNCTION public.unblock_workspace_user(p_blocked_user_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me text := coalesce(auth.jwt()->>'sub', auth.uid()::text);
BEGIN
  IF me IS NULL OR p_blocked_user_id IS NULL THEN
    RETURN;
  END IF;
  DELETE FROM public.owner_blocked_users
  WHERE owner_id = me AND blocked_user_id = p_blocked_user_id;
END $$;

-- 3. Add widget_catalog to supabase_realtime so newly published widgets appear live on Home
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'widget_catalog'
  ) THEN
    ALTER PUBLICATION supabase_realtime add table public.widget_catalog;
  END IF;
END $$;
