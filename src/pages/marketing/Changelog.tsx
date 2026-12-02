import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  ChevronDown,
  Search,
  Monitor,
  Apple,
  Terminal,
  Globe,
  Download,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import { Reveal } from './components/Reveal';
import { supabaseAnon } from '../../lib/supabase';
import { getCachedOrFetch } from '../../lib/staticContentCache';
import { EgressMonitor } from '../../lib/egressMonitor';
import './Changelog.css';

interface ChangelogEntry {
  id: string;
  title: string;
  description: string | null;
  tag: string;
  version: string | null;
  published_at: string | null;
  created_at: string;
}

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubReleaseRecord {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  draft: boolean;
  prerelease: boolean;
  assets: ReleaseAsset[];
}

export type DeviceFilter = 'All' | 'Windows' | 'macOS' | 'Linux' | 'Web & Core';
export type CategoryFilter = 'All' | 'Beta' | 'Major Release' | 'Feature' | 'Fixes' | 'Performance' | 'AI Engine' | 'Core';

interface UnifiedReleaseItem {
  id: string;
  source: 'desktop' | 'platform';
  version: string;
  title: string;
  category: Exclude<CategoryFilter, 'All'>;
  devices: Exclude<DeviceFilter, 'All'>[];
  publishedAt: string;
  notes: string;
  releaseUrl?: string;
  assets?: { name: string; url: string; sizeLabel: string }[];
}

const GH_LATEST_RELEASE_API =
  'https://api.github.com/repos/shrikrishna-lab/noska-desktop-releases/releases/latest';
const GH_RELEASES_LIST_API =
  'https://api.github.com/repos/shrikrishna-lab/noska-desktop-releases/releases?per_page=50';

export const DEFAULT_CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: 'release-mcp-v6-0-0',
    title: 'Noska MCP v6.0.0: Public Endpoint (mcp.noska.me) & MCP 2.0 (2026-07-28) Dual-Era Support',
    tag: 'Major Release',
    version: 'v6.0.0',
    published_at: '2026-12-02T00:00:00Z',
    created_at: '2026-12-02T00:00:00Z',
    description: `### Branded Public MCP Endpoint & SDK v2 Migration
- **Canonical Endpoint**: Noska MCP now lives at \`https://mcp.noska.me/mcp\` (with the legacy Supabase Functions URL preserved for backward compatibility).
- **MCP 2.0 (2026-07-28) + Legacy Dual-Era**: Migrated the transport and protocol layer onto \`@modelcontextprotocol/server@2.4.0\`, supporting stateless \`2026-07-28\` (\`server/discover\`, \`subscriptions/listen\`, \`_meta\` envelopes, \`ttlMs\`/\`cacheScope\`) alongside \`2025-11-25\` through \`2024-11-05\` clients.
- **Zero-Regression Security & Tools**: Preserved all 107 tools, GREEN/YELLOW/RED risk gates, per-key scope visibility, hourly execution budgets, \`confirm: true\` destructive checks, and post-mutation verification.`,
  },
  {
    id: 'release-v1-2-1',
    title: 'Spatial Canvas 2.0: AI Spatial Synthesis, Smart Connectors, 2D Kanban Dual-View & Interactive Presentation Mode',
    tag: 'Major Release',
    version: 'v1.2.1',
    published_at: '2026-09-12T00:00:00Z',
    created_at: '2026-09-12T00:00:00Z',
    description: `### Infinite Spatial Canvas & Whiteboards Suite
- **AI Spatial Synthesis & Auto-Clustering**: Natural language prompt-driven card generation, 1-click thematic card clustering, and visual executive summaries across any canvas region.
- **Dynamic Magnetic Connectors**: Smooth curved (Bezier), orthogonal, and straight smart connectors with magnetic snap ports, directional arrows, and relationship labels.
- **Interactive Presentation Mode**: Turn canvas nodes and sections into a smooth step-by-step presentation deck with fluid camera panning, zooming, and full-screen presenter controls.
- **2D Canvas Kanban Dual View Switcher**: Effortlessly switch between non-linear 2D spatial arrangement and structured Kanban columns by category or status.
- **Multiplayer Real-time Collaboration**: Live multiplayer cursors, presence tags, simultaneous card dragging, and instant cross-client synchronization.`,
  },
  {
    id: 'release-v1-2-0',
    title: 'Dynamic Island Fluid Voice, Visual Settings Studio & Developer API Keys Suite',
    tag: 'Major Release',
    version: 'v1.2.0',
    published_at: '2026-09-01T00:00:00Z',
    created_at: '2026-09-01T00:00:00Z',
    description: `### Dynamic Island Voice Capsule
- **Fluid Droplet Spring Physics**: Engineered viscous liquid spring curves with organic droplet morphing and blur dissipation.
- **3-Piece Droplet Detachment**: Language selector, Center Recording Capsule, and AI Agent button glide apart smoothly.
### Voice & Dictation Customization Studio
- **Live Interactive Sandbox**: Real-time microphone testing sandbox that previews selected capsule styles live.
### Developer Section & API Key Management
- **1-Click Permission Scope Presets**: Quick preset pill bar (Full Access, Read-Only, Agents & Tasks, Pages & DB) with one-time secret key reveal.`,
  },
  {
    id: 'release-v1-1-9',
    title: 'Multi-Tab Document Workspaces, Live Tab Previews & Presentation Canvas',
    tag: 'Feature',
    version: 'v1.1.9',
    published_at: '2026-08-30T00:00:00Z',
    created_at: '2026-08-30T00:00:00Z',
    description: `### Multi-Tab Document Workspaces
- **Browser-Grade Tab Navigation**: Open, reorder, split, and switch between multiple document tabs with zero reload lag.
- **Live Hover Previews**: Hover over background tabs to see instant live document previews.
- **Preserved Tab State**: Scroll positions, cursor focus, and unsaved edits stay intact across tab switches.`,
  },
  {
    id: 'release-v1-1-8',
    title: 'Universal Multi-Provider AI Architecture, Dynamic Catalog & Local-First Storage',
    tag: 'AI Engine',
    version: 'v1.1.8',
    published_at: '2026-08-29T00:00:00Z',
    created_at: '2026-08-29T00:00:00Z',
    description: `### Universal 13-Provider Model Engine
- **Dynamic Catalog Discovery**: Integrated live model discovery across Claude, OpenAI, Gemini, DeepSeek, Groq, Mistral, Together, and OpenRouter.
- **Adaptive Reasoning Streaming**: Full streaming token chunking with real-time reasoning trace visualization and automatic model fallback routing.
- **Local-First Resilient Storage**: Offline-first conversation indexing and local storage fallback against network outages.`,
  },
  {
    id: 'release-v1-1-5',
    title: 'Bandwidth Optimization, Dirty Tracking & MCP One-Link Ecosystem',
    tag: 'Performance',
    version: 'v1.1.5',
    published_at: '2026-08-25T00:00:00Z',
    created_at: '2026-08-25T00:00:00Z',
    description: `### Bandwidth & Realtime Egress Optimization
- **Intelligent Dirty Tracking**: Coalesced batch autosaves eliminating redundant mutations and reducing egress by up to 65%.
- **Multiplexed Realtime Channels**: Sub-millisecond document sync without connection limits.
### Model Context Protocol (MCP) One-Link Connect
- **Instant IDE Pairing**: 1-Click setup flows with deep-links for Cursor, VS Code, and custom connector manifests.`,
  },
  {
    id: 'release-v1-1-0',
    title: 'Desktop Shell Pairing v4, Native Windowing & Spaced Repetition',
    tag: 'Core',
    version: 'v1.1.0',
    published_at: '2026-08-15T00:00:00Z',
    created_at: '2026-08-15T00:00:00Z',
    description: `### Native Desktop Pairing v4
- **Clerk-Subject Pairing**: Cryptographically signed native session token handoff with automated token refresh.
- **Borderless Edge-to-Edge Shell**: Streamlined native titlebar with custom traffic lights and window snapping.
### Spaced Repetition Flashcards
- **SuperMemo SM-2 Study Cards**: Embedded flashcard blocks directly within notes and study pages with daily review queues.`,
  },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatReleaseVersion(tagName: string, name?: string): string {
  const raw = tagName.replace(/^desktop-v|^v/, '').trim();
  const isBeta = /beta/i.test(tagName) || /beta/i.test(name || '');
  const clean = raw.replace(/-beta$/i, '');
  return isBeta ? `BETA v${clean}` : `v${clean}`;
}

function detectDevicesFromAssets(assets: ReleaseAsset[]): Exclude<DeviceFilter, 'All'>[] {
  const devices: Exclude<DeviceFilter, 'All'>[] = [];
  const names = assets.map((a) => a.name.toLowerCase()).filter((n) => !n.endsWith('.sig'));
  if (names.some((n) => n.endsWith('.exe') || n.endsWith('.msi'))) devices.push('Windows');
  if (names.some((n) => n.endsWith('.dmg') || n.endsWith('.app.tar.gz') || n.endsWith('.tar.gz'))) devices.push('macOS');
  if (names.some((n) => n.endsWith('.appimage') || n.endsWith('.deb') || n.endsWith('.rpm'))) devices.push('Linux');
  return devices.length > 0 ? devices : ['Web & Core'];
}

function detectReleaseCategory(tagName: string, title: string, body: string): Exclude<CategoryFilter, 'All'> {
  const combined = `${tagName} ${title} ${body}`;
  if (/beta|preview|rc/i.test(tagName) || /beta/i.test(title)) return 'Beta';
  if (/fix|hotfix|bug|patch|repair/i.test(title)) return 'Fixes';
  if (/perf|speed|optimiz|faster/i.test(title)) return 'Performance';
  if (/ai\b|agent|intelligence|model/i.test(title)) return 'AI Engine';
  if (/major|1\.0\.0|2\.0\.0|redesign/i.test(combined)) return 'Major Release';
  return 'Feature';
}

function normalizePlatformCategory(tag: string): Exclude<CategoryFilter, 'All'> {
  const t = tag.toLowerCase();
  if (t.includes('beta')) return 'Beta';
  if (t.includes('major')) return 'Major Release';
  if (t.includes('fix')) return 'Fixes';
  if (t.includes('perf')) return 'Performance';
  if (t.includes('ai')) return 'AI Engine';
  if (t.includes('core') || t.includes('desktop')) return 'Core';
  return 'Feature';
}

function renderInlineText(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function StructuredNotes({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="cl-notes-list">
        {bulletBuffer.map((item, idx) => (
          <li key={idx}>{renderInlineText(item)}</li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line === '---') {
      flushBullets(`line-${idx}`);
      return;
    }
    if (/^#{1,4}\s+/.test(line)) {
      flushBullets(`line-${idx}`);
      const headingText = line.replace(/^#{1,4}\s+/, '');
      blocks.push(
        <h4 key={`h-${idx}`} className="cl-notes-heading">
          {headingText}
        </h4>
      );
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      bulletBuffer.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }
    flushBullets(`line-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="cl-notes-para">
        {renderInlineText(line)}
      </p>
    );
  });

  flushBullets('end');

  if (blocks.length === 0) {
    return <p className="cl-notes-para">Maintenance and stability improvements for this release.</p>;
  }
  return <div className="cl-notes-body">{blocks}</div>;
}

function DeviceChipIcon({ device }: { device: Exclude<DeviceFilter, 'All'> }) {
  if (device === 'Windows') return <Monitor size={11} />;
  if (device === 'macOS') return <Apple size={11} />;
  if (device === 'Linux') return <Terminal size={11} />;
  return <Globe size={11} />;
}

const DEVICE_FILTERS: DeviceFilter[] = ['All', 'Windows', 'macOS', 'Linux', 'Web & Core'];
const CATEGORY_FILTERS: CategoryFilter[] = ['All', 'Beta', 'Major Release', 'Feature', 'Fixes', 'Performance', 'AI Engine', 'Core'];

export default function Changelog() {
  const [platformEntries, setPlatformEntries] = useState<ChangelogEntry[]>([]);
  const [desktopReleases, setDesktopReleases] = useState<GitHubReleaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [selectedDevice, setSelectedDevice] = useState<DeviceFilter>('All');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function loadAll() {
      setLoading(true);
      try {
        const [supabaseResult, latestGh, listGh] = await Promise.all([
          getCachedOrFetch<ChangelogEntry[]>(
            'marketing_changelog',
            async () => {
              EgressMonitor.logEvent('query', 'changelog_entries');
              const { data: result, error } = await (supabaseAnon as any)
                .from('changelog_entries')
                .select('id,title,description,tag,version,published_at,created_at')
                .eq('published', true)
                .order('created_at', { ascending: false });
              if (error) throw error;
              return (result ?? []) as ChangelogEntry[];
            },
            10 * 60 * 1000
          ).catch(() => DEFAULT_CHANGELOG_ENTRIES),
          fetch(GH_LATEST_RELEASE_API, {
            headers: { accept: 'application/vnd.github+json' },
            cache: 'no-store',
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch(GH_RELEASES_LIST_API, {
            headers: { accept: 'application/vnd.github+json' },
            cache: 'no-store',
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        if (!isMounted) return;

        setPlatformEntries(
          supabaseResult && supabaseResult.length > 0 ? supabaseResult : DEFAULT_CHANGELOG_ENTRIES
        );

        const merged = new Map<number, GitHubReleaseRecord>();
        if (latestGh && typeof latestGh === 'object' && latestGh.id) {
          merged.set(latestGh.id, latestGh as GitHubReleaseRecord);
        }
        if (Array.isArray(listGh)) {
          listGh.forEach((rel: GitHubReleaseRecord) => {
            if (rel?.id) merged.set(rel.id, rel);
          });
        }
        const cleanDesktop = Array.from(merged.values())
          .filter((r) => !r.draft && !r.prerelease)
          .sort(
            (a, b) =>
              new Date(b.published_at || 0).getTime() - new Date(a.published_at || 0).getTime()
          );

        setDesktopReleases(cleanDesktop);
      } catch {
        if (isMounted) setPlatformEntries(DEFAULT_CHANGELOG_ENTRIES);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadAll();
    return () => {
      isMounted = false;
    };
  }, []);

  const unifiedItems = useMemo<UnifiedReleaseItem[]>(() => {
    const desktopItems: UnifiedReleaseItem[] = desktopReleases.map((rel) => {
      const version = formatReleaseVersion(rel.tag_name, rel.name);
      const devices = detectDevicesFromAssets(rel.assets || []);
      const title = rel.name?.trim() || `Noska Desktop ${version}`;
      const category = detectReleaseCategory(rel.tag_name, title, rel.body || '');
      const installerAssets = (rel.assets || [])
        .filter((a) => {
          const n = a.name.toLowerCase();
          return !n.endsWith('.sig') && n !== 'latest.json';
        })
        .map((a) => ({
          name: a.name,
          url: a.browser_download_url,
          sizeLabel: formatBytes(a.size),
        }));

      return {
        id: `gh-${rel.id}`,
        source: 'desktop',
        version,
        title,
        category,
        devices,
        publishedAt: rel.published_at,
        notes: (rel.body || '').trim(),
        releaseUrl: rel.html_url,
        assets: installerAssets,
      };
    });

    const webItems: UnifiedReleaseItem[] = platformEntries.map((entry) => {
      const devices: Exclude<DeviceFilter, 'All'>[] = ['Web & Core'];
      if (entry.tag?.toLowerCase().includes('desktop')) {
        devices.push('Windows', 'macOS', 'Linux');
      }
      return {
        id: `db-${entry.id}`,
        source: 'platform',
        version: entry.version || 'Platform',
        title: entry.title,
        category: normalizePlatformCategory(entry.tag || ''),
        devices,
        publishedAt: entry.published_at || entry.created_at,
        notes: (entry.description || '').trim(),
      };
    });

    return [...desktopItems, ...webItems].sort(
      (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
    );
  }, [desktopReleases, platformEntries]);

  // Expand the top 2 releases automatically once data loads
  useEffect(() => {
    if (unifiedItems.length > 0 && Object.keys(openIds).length === 0) {
      const initial: Record<string, boolean> = {};
      unifiedItems.slice(0, 2).forEach((item) => {
        initial[item.id] = true;
      });
      setOpenIds(initial);
    }
  }, [unifiedItems, openIds]);

  const latestByDevice = useMemo(() => {
    const findLatest = (dev: Exclude<DeviceFilter, 'All'>) =>
      unifiedItems.find((item) => item.devices.includes(dev));
    return {
      Windows: findLatest('Windows'),
      macOS: findLatest('macOS'),
      Linux: findLatest('Linux'),
    };
  }, [unifiedItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unifiedItems.filter((item) => {
      if (selectedDevice !== 'All' && !item.devices.includes(selectedDevice)) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.version.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.devices.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [unifiedItems, selectedDevice, selectedCategory, query]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="changelog-wrapper font-sans">
      <section className="changelog-hero mkt-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="changelog-eyebrow">
            <Sparkles size={13} /> Release Notes &amp; Patch History
          </span>
          <h1>Every release, documented.</h1>
          <p>
            Live desktop builds and platform updates — organized by release channel,
            target device, and what actually changed.
          </p>

          {(latestByDevice.Windows || latestByDevice.macOS || latestByDevice.Linux) && (
            <div className="cl-device-strip">
              {(['Windows', 'macOS', 'Linux'] as const).map((dev) => {
                const rel = latestByDevice[dev];
                return (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => setSelectedDevice(selectedDevice === dev ? 'All' : dev)}
                    className={`cl-device-stat ${selectedDevice === dev ? 'active' : ''}`}
                  >
                    <span className="cl-device-stat-label">
                      <DeviceChipIcon device={dev} />
                      {dev}
                    </span>
                    <strong>{rel ? rel.version : '—'}</strong>
                  </button>
                );
              })}
              <Link to="/download" className="cl-device-download">
                <Download size={13} />
                Get builds
                <ArrowUpRight size={12} />
              </Link>
            </div>
          )}
        </motion.div>
      </section>

      <section className="cl-controls mkt-container">
        <div className="cl-filter-card">
          <div className="cl-filter-row">
            <div className="cl-filter-group" role="tablist" aria-label="Filter by device">
              <span className="cl-filter-label">Device</span>
              <div className="cl-pill-row">
                {DEVICE_FILTERS.map((dev) => (
                  <button
                    key={dev}
                    type="button"
                    role="tab"
                    aria-selected={selectedDevice === dev}
                    onClick={() => setSelectedDevice(dev)}
                    className={`cl-pill ${selectedDevice === dev ? 'on' : ''}`}
                  >
                    {dev !== 'All' && <DeviceChipIcon device={dev} />}
                    {dev === 'All' ? 'All Devices' : dev}
                  </button>
                ))}
              </div>
            </div>

            <div className="cl-search-wrap">
              <Search size={14} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search version, feature, or fix..."
                aria-label="Search changelog"
              />
            </div>
          </div>

          <div className="cl-filter-row secondary">
            <div className="cl-filter-group" role="tablist" aria-label="Filter by category">
              <span className="cl-filter-label">Category</span>
              <div className="cl-pill-row">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`cl-pill subtle ${selectedCategory === cat ? 'on' : ''}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <span className="cl-result-count">
              {filteredItems.length} {filteredItems.length === 1 ? 'release' : 'releases'}
            </span>
          </div>
        </div>
      </section>

      <section className="changelog-list mkt-container">
        {loading ? (
          <div className="cl-loading">
            <div className="cl-spinner" />
            <span>Loading release history…</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="cl-empty">
            <Layers size={20} />
            <p>No releases match the current device or category filter.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedDevice('All');
                setSelectedCategory('All');
                setQuery('');
              }}
              className="cl-reset-btn"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredItems.map((item, i) => {
            const isOpen = !!openIds[item.id];
            const dateLabel = item.publishedAt
              ? new Date(item.publishedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Recent';

            return (
              <Reveal
                key={item.id}
                delay={Math.min(i * 0.04, 0.25)}
                className={`cl-timeline-row ${isOpen ? 'open' : ''}`}
              >
                <div className="cl-rail">
                  <span className="cl-rail-date">{dateLabel}</span>
                  <span className={`cl-rail-version ${item.category === 'Beta' ? 'beta' : ''}`}>
                    {item.version}
                  </span>
                  <span className="cl-rail-source">
                    {item.source === 'desktop' ? 'Desktop Release' : 'Platform Update'}
                  </span>
                </div>

                <div className={`changelog-entry ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="changelog-entry-header"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={isOpen}
                  >
                    <div className="changelog-entry-header-text">
                      <div className="changelog-meta">
                        <span
                          className={`changelog-tag tag-${item.category
                            .toLowerCase()
                            .replace(/\s+/g, '-')}`}
                        >
                          {item.category}
                        </span>
                        <div className="cl-device-chips">
                          {item.devices.map((dev) => (
                            <span key={dev} className="cl-device-chip">
                              <DeviceChipIcon device={dev} />
                              {dev}
                            </span>
                          ))}
                        </div>
                      </div>
                      <h3>{item.title}</h3>
                    </div>
                    <ChevronDown
                      size={16}
                      className={`changelog-chevron ${isOpen ? 'open' : ''}`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        className="changelog-entry-body"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <div className="cl-entry-inner">
                          <StructuredNotes markdown={item.notes} />

                          {item.assets && item.assets.length > 0 && (
                            <div className="cl-assets-bar">
                              <span className="cl-assets-label">Installers</span>
                              <div className="cl-assets-list">
                                {item.assets.map((asset) => (
                                  <a
                                    key={asset.name}
                                    href={asset.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="cl-asset-pill"
                                  >
                                    <Download size={11} />
                                    <span>{asset.name}</span>
                                    {asset.sizeLabel && (
                                      <em className="cl-asset-size">{asset.sizeLabel}</em>
                                    )}
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            );
          })
        )}
      </section>
    </div>
  );
}
