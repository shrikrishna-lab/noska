import { useState, useEffect } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useSEOSettings, useUpdateSEOSettings, useRealtimeInvalidate } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { LoadingState } from "@/components/ui/LoadingState";
import { Search, Save } from "lucide-react";
import toast from "react-hot-toast";

const PAGES = [
  { path: "/", label: "Home" },
  { path: "/pricing", label: "Pricing" },
  { path: "/product", label: "Product" },
  { path: "/launch", label: "Launch" },
  { path: "/blog", label: "Blog" },
  { path: "/changelog", label: "Changelog" },
  { path: "/docs", label: "Docs" },
  { path: "/enterprise", label: "Enterprise" },
];

export function SEOSettingsPage() {
  const { user } = useAuth();
  const [activePage, setActivePage] = useState("/");
  const { data: seo, isLoading } = useSEOSettings(activePage);
  const updateSEO = useUpdateSEOSettings();
  useRealtimeInvalidate(["admin", "seo"], "seo_settings");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ogImage, setOgImage] = useState("");
  const [ogTitle, setOgTitle] = useState("");
  const [ogDescription, setOgDescription] = useState("");
  const [twitterCard, setTwitterCard] = useState("summary_large_image");
  const [twitterSite, setTwitterSite] = useState("");
  const [keywords, setKeywords] = useState("");
  const [robots, setRobots] = useState("index, follow");
  const [canonical, setCanonical] = useState("");

  useEffect(() => {
    if (seo) {
      setTitle(seo.title ?? "");
      setDescription(seo.description ?? "");
      setOgImage(seo.og_image ?? "");
      setOgTitle(seo.og_title ?? "");
      setOgDescription(seo.og_description ?? "");
      setTwitterCard(seo.twitter_card ?? "summary_large_image");
      setTwitterSite(seo.twitter_site ?? "");
      setKeywords(seo.keywords ?? "");
      setRobots(seo.robots ?? "index, follow");
      setCanonical(seo.canonical_url ?? "");
    }
  }, [seo]);

  const handleSave = async () => {
    try {
      await updateSEO.mutateAsync({
        page_path: activePage,
        title: title || null, description: description || null,
        og_image: ogImage || null, og_title: ogTitle || null,
        og_description: ogDescription || null, twitter_card: twitterCard,
        twitter_site: twitterSite || null, keywords: keywords || "",
        robots: robots || "index, follow", canonical_url: canonical || null,
        admin_name: user?.name ?? "Unknown",
      });
      toast.success(`SEO settings for "${activePage}" saved`);
    } catch { toast.error("Failed to save"); }
  };

  if (isLoading) return <div className="p-6"><PageHeader title="SEO Settings" description="Manage search engine optimization" /><LoadingState count={1} /></div>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-amber-50/80 via-card to-stone-50 dark:from-amber-950/25 dark:via-card dark:to-card p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">SEO Settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">Edit meta tags, descriptions, and search indexing rules per page</p>
          </div>
          <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={handleSave} disabled={updateSEO.isPending}>
            <Save className="mr-1.5 h-3.5 w-3.5" /> Save
          </Button>
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {PAGES.map((p) => (
            <Button key={p.path} variant={activePage === p.path ? "default" : "outline"} size="sm" className="h-8 rounded-full text-xs" onClick={() => setActivePage(p.path)}>
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardContent className="p-6 space-y-4">
          <div className="space-y-2">
            <Label>Title Tag</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Page title for search results" />
            <p className="text-xs text-muted-foreground">{title.length} characters · Recommended: 50-60</p>
          </div>
          <div className="space-y-2">
            <Label>Meta Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Page description for search results" />
            <p className="text-xs text-muted-foreground">{description.length} characters · Recommended: 150-160</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Keywords</Label>
              <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="keyword1, keyword2" />
            </div>
            <div className="space-y-2">
              <Label>Robots</Label>
              <Select value={robots} onValueChange={setRobots}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="index, follow">Index, Follow</SelectItem>
                  <SelectItem value="noindex, follow">No Index, Follow</SelectItem>
                  <SelectItem value="index, nofollow">Index, No Follow</SelectItem>
                  <SelectItem value="noindex, nofollow">No Index, No Follow</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Canonical URL</Label>
            <Input value={canonical} onChange={(e) => setCanonical(e.target.value)} placeholder="https://noska.me/page" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-4">
          <p className="font-medium">Open Graph</p>
          <div className="space-y-2">
            <Label>OG Title</Label>
            <Input value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} placeholder="Title for social sharing" />
          </div>
          <div className="space-y-2">
            <Label>OG Description</Label>
            <Textarea value={ogDescription} onChange={(e) => setOgDescription(e.target.value)} rows={2} placeholder="Description for social sharing" />
          </div>
          <div className="space-y-2">
            <Label>OG Image URL</Label>
            <Input value={ogImage} onChange={(e) => setOgImage(e.target.value)} placeholder="https://noska.me/og-image.png" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-4">
          <p className="font-medium">Twitter Card</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Card Type</Label>
              <Select value={twitterCard} onValueChange={setTwitterCard}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="summary">Summary</SelectItem>
                  <SelectItem value="summary_large_image">Summary Large Image</SelectItem>
                  <SelectItem value="app">App</SelectItem>
                  <SelectItem value="player">Player</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Twitter Site</Label>
              <Input value={twitterSite} onChange={(e) => setTwitterSite(e.target.value)} placeholder="@noska" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
