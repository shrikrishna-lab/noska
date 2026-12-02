import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, ArrowRight, Search, Clock, Sparkles, Mail, Check, X } from 'lucide-react';
import { supabaseAnon } from '../../lib/supabase';
import { getCachedOrFetch } from '../../lib/staticContentCache';
import { EgressMonitor } from '../../lib/egressMonitor';

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  author: string;
  cover_image: string | null;
  tags: string[];
  published_at: string | null;
  read_time?: string;
  featured?: boolean;
}

const fallbackPosts: BlogPost[] = [
  {
    id: 'f1',
    title: 'Designing Spatial Note-Taking Systems for Complex Thinking',
    slug: 'spatial-note-taking-systems',
    excerpt: 'How spatial positioning, infinite canvas boards, and contextual backlinks transform raw ideas into structured mental models.',
    author: 'Krishna H.',
    cover_image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
    tags: ['Engineering', 'Design', 'Canvas'],
    published_at: '2026-07-20T10:00:00Z',
    read_time: '6 min read',
    featured: true,
  },
  {
    id: 'f2',
    title: 'How We Built Instant Local-First Sync with SQLite & WebSockets',
    slug: 'local-first-sync-architecture',
    excerpt: 'A deep dive into our CRDT sync engine, offline storage layers, and how we achieve under 15ms latency across devices.',
    author: 'Noska Engineering',
    cover_image: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=800&q=80',
    tags: ['Architecture', 'Performance'],
    published_at: '2026-07-15T14:30:00Z',
    read_time: '9 min read',
  },
  {
    id: 'f3',
    title: 'Introducing Co-Thinking AI Nodes on Canvas',
    slug: 'co-thinking-ai-canvas-nodes',
    excerpt: 'Generate dynamic flowcharts, summarize nested note trees, and brainstorm visually right inside your workspace.',
    author: 'AI Research Team',
    cover_image: 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?auto=format&fit=crop&w=800&q=80',
    tags: ['AI', 'Product', 'Feature'],
    published_at: '2026-07-10T09:15:00Z',
    read_time: '4 min read',
  },
  {
    id: 'f4',
    title: 'Zero-Knowledge End-to-End Encryption for Personal Workspaces',
    slug: 'zero-knowledge-encryption',
    excerpt: 'Why client-side key derivation and WebCrypto API ensure your private notes never leak to servers or third-parties.',
    author: 'Security Lab',
    cover_image: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=800&q=80',
    tags: ['Security', 'Privacy'],
    published_at: '2026-07-04T16:00:00Z',
    read_time: '7 min read',
  },
  {
    id: 'f5',
    title: 'Optimizing Infinite Canvas Rendering to 120 FPS in React',
    slug: 'optimizing-canvas-rendering-120fps',
    excerpt: 'Techniques for viewport virtualization, spatial index quad-trees, and WebGL hardware acceleration in browser environments.',
    author: 'Frontend Team',
    cover_image: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=800&q=80',
    tags: ['Performance', 'Frontend'],
    published_at: '2026-06-28T11:20:00Z',
    read_time: '8 min read',
  },
  {
    id: 'f6',
    title: 'The Psychology of Visual Knowledge Graphs & Memory Retrieval',
    slug: 'psychology-visual-knowledge-graphs',
    excerpt: 'Exploring active recall, spatial memory palaces, and why networked notes outperform linear hierarchies.',
    author: 'Product Research',
    cover_image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
    tags: ['Design', 'Productivity'],
    published_at: '2026-06-20T08:45:00Z',
    read_time: '5 min read',
  },
];

function fmtDate(d: string | null) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function Blog() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function fetchPosts() {
      setLoading(true);
      try {
        const postsData = await getCachedOrFetch<BlogPost[]>(
          'marketing_blog_posts',
          async () => {
            EgressMonitor.logEvent('query', 'blog_posts (summary)');
            const { data, error } = await (supabaseAnon as any)
              .from('blog_posts')
              .select('id, title, slug, excerpt, author, cover_image, tags, published_at, read_time, featured')
              .eq('published', true)
              .order('published_at', { ascending: false });
            if (!error && data && data.length > 0) return data as BlogPost[];
            return fallbackPosts;
          },
          5 * 60 * 1000
        );
        if (isMounted) setPosts(postsData);
      } catch {
        if (isMounted) setPosts(fallbackPosts);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchPosts();
    return () => { isMounted = false; };
  }, []);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => (p.tags ?? []).forEach((t) => set.add(t)));
    return ['All', ...Array.from(set).sort()];
  }, [posts]);

  const featuredPost = useMemo(() => posts.find((p) => p.featured) || posts[0], [posts]);
  const nonFeaturedPosts = useMemo(
    () => (featuredPost ? posts.filter((p) => p.id !== featuredPost.id) : posts),
    [posts, featuredPost]
  );

  const filteredPosts = useMemo(() => {
    return nonFeaturedPosts.filter((post) => {
      const matchesTag = activeTag === 'All' || post.tags?.includes(activeTag);
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        post.title.toLowerCase().includes(q) ||
        (post.excerpt && post.excerpt.toLowerCase().includes(q));
      return matchesTag && matchesSearch;
    });
  }, [nonFeaturedPosts, activeTag, searchQuery]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    try {
      await (supabaseAnon as any).from('newsletter_subscribers').insert({
        email: newsletterEmail.trim(),
        source: 'blog',
      });
    } catch {
      // keep friendly UI feedback even if duplicate
    }
    setNewsletterSubscribed(true);
    setNewsletterEmail('');
    setTimeout(() => setNewsletterSubscribed(false), 4000);
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[var(--text)] font-sans selection:bg-[#E3CFB3]">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24 space-y-14">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center space-y-4"
        >
          <h1 className="font-serif text-4xl sm:text-6xl font-normal tracking-tight text-[var(--text)] leading-[1.06]">
            Notes on thinking, craft, and AI.
          </h1>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Engineering notes, spatial design essays, and dispatches from the team building Noska.
          </p>
        </motion.section>

        {/* Search & Tag Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-y border-[var(--border)] py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  activeTag === tag
                    ? 'bg-[var(--text)] text-[var(--bg)]'
                    : 'bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                }`}
                style={activeTag === tag ? { color: '#ffffff' } : undefined}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-3 py-2 md:w-64">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles..."
              className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Featured Story */}
        {!loading && featuredPost && activeTag === 'All' && !searchQuery.trim() && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] shadow-xs"
          >
            <Link to={`/blog/${featuredPost.slug}`} className="grid md:grid-cols-2 group">
              <div className="aspect-[16/10] md:aspect-auto overflow-hidden bg-[var(--surface-2)]">
                {featuredPost.cover_image && (
                  <img
                    src={featuredPost.cover_image}
                    alt={featuredPost.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                )}
              </div>
              <div className="flex flex-col justify-between p-7 sm:p-10 space-y-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#E3CFB3]/60 border border-[#dcd0bc] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--text)]">
                      Featured
                    </span>
                    {featuredPost.tags?.slice(0, 2).map((t) => (
                      <span key={t} className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {t}
                      </span>
                    ))}
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[var(--text)] group-hover:underline decoration-[#dcd0bc] underline-offset-4">
                    {featuredPost.title}
                  </h2>
                  {featuredPost.excerpt && (
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {featuredPost.excerpt}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-[var(--border)] text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-[var(--text)]">{featuredPost.author}</span>
                    {featuredPost.published_at && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {fmtDate(featuredPost.published_at)}
                      </span>
                    )}
                    {featuredPost.read_time && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {featuredPost.read_time}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                    Read <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </Link>
          </motion.section>
        )}

        {/* Articles Grid */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] animate-pulse" />
            ))}
          </div>
        ) : filteredPosts.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPosts.map((post, i) => (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: Math.min(i * 0.05, 0.25) }}
              >
                <Link
                  to={`/blog/${post.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-white transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-[var(--surface-1)]">
                    {post.cover_image && (
                      <img
                        src={post.cover_image}
                        alt={post.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {post.tags?.slice(0, 2).map((t) => (
                          <span key={t} className="rounded-full bg-[var(--surface-1)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            {t}
                          </span>
                        ))}
                      </div>
                      <h3 className="font-serif text-lg font-normal text-[var(--text)] leading-snug group-hover:underline decoration-[#dcd0bc] underline-offset-4">
                        {post.title}
                      </h3>
                      {post.excerpt && (
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {post.excerpt}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                      <span>{post.author}</span>
                      <span>{post.read_time || fmtDate(post.published_at)}</span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-12 text-center space-y-2">
            <p className="font-serif text-xl text-[var(--text)]">No matching articles</p>
            <p className="text-xs text-[var(--text-secondary)]">Try clearing your search or selecting another topic.</p>
          </div>
        )}

        {/* Newsletter */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-md">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
              <Mail className="h-3.5 w-3.5" /> Stay in the loop
            </div>
            <h3 className="font-serif text-2xl font-normal text-[var(--text)]">Get new essays & releases</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Occasional dispatches on spatial software, local-first engineering, and Noska updates.
            </p>
          </div>

          <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="you@company.com"
              className="rounded-xl border border-[#dcd0bc] bg-white px-4 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#1c1b18] sm:w-64"
            />
            <button
              type="submit"
              style={{ color: '#ffffff' }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--text)] hover:bg-black px-5 py-2.5 text-xs font-semibold text-white transition cursor-pointer shrink-0"
            >
              {newsletterSubscribed ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Subscribed
                </>
              ) : (
                <>
                  Subscribe <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
