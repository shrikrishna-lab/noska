import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { supabase, SUPABASE_ENABLED } from "@/lib/supabase";
import { adminApi } from "@/lib/admin-api";
import { HardDrive, Folder, File, Trash2, Upload, ArrowLeft, RefreshCw, Download, Plus } from "lucide-react";

interface BucketInfo {
  id: string;
  name: string;
  public: boolean;
  created_at: string;
  objects?: number;
  bytes?: number;
}
interface FileItem {
  name: string;
  id: string;
  metadata?: { size?: number; mimetype?: string } | null;
  created_at?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

export function ContentFiles() {
  const qc = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [creatingBucket, setCreatingBucket] = useState(false);
  const [newBucketName, setNewBucketName] = useState("");
  const [newBucketPublic, setNewBucketPublic] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: bucketData, isLoading: bucketsLoading, error: bucketsError, refetch: refetchBuckets } = useQuery({
    queryKey: ["admin", "storage", "buckets"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED) return { buckets: [], totalObjects: 0, totalBytes: 0 };
      try {
        return await adminApi.storage.listBuckets();
      } catch {
        // Fallback to live `monitor.storage` RPC if `admin-api` storage service isn't deployed yet
        const mon = await adminApi.monitor.storage();
        return {
          buckets: (mon.buckets ?? []).map((b) => ({
            id: b.name,
            name: b.name,
            public: false,
            created_at: "",
            objects: Number(b.objects ?? 0),
            bytes: Number(b.bytes ?? 0),
          })),
          totalObjects: Number(mon.storageObjects ?? 0),
          totalBytes: Number(mon.storageBytes ?? 0),
        };
      }
    },
  });

  const buckets = bucketData?.buckets ?? [];

  const { data: files, isLoading: filesLoading, error: filesError, refetch: refetchFiles } = useQuery({
    queryKey: ["admin", "storage", "files", selectedBucket, currentPath],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !selectedBucket) return [];
      try {
        const res = await adminApi.storage.listFiles(selectedBucket, currentPath, 200);
        return (res.files ?? []) as FileItem[];
      } catch {
        if (!supabase) return [];
        const { data, error } = await supabase.storage.from(selectedBucket).list(currentPath || undefined, { limit: 100 });
        if (error) throw error;
        return (data ?? []) as FileItem[];
      }
    },
    enabled: !!selectedBucket,
  });

  const createBucketMutation = useMutation({
    mutationFn: async () => {
      setActionError(null);
      return await adminApi.storage.createBucket(newBucketName.trim(), newBucketPublic);
    },
    onSuccess: () => {
      setCreatingBucket(false);
      setNewBucketName("");
      setNewBucketPublic(false);
      qc.invalidateQueries({ queryKey: ["admin", "storage", "buckets"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Failed to create bucket"),
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ bucket, path }: { bucket: string; path: string }) => {
      setActionError(null);
      return await adminApi.storage.deleteFile(bucket, path);
    },
    onSuccess: () => {
      refetchFiles();
      qc.invalidateQueries({ queryKey: ["admin", "storage", "buckets"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Failed to delete file"),
  });

  const uploadMutation = useMutation({
    mutationFn: async ({ bucket, path, file }: { bucket: string; path: string; file: File }) => {
      setActionError(null);
      if (!supabase) throw new Error("Supabase client unavailable");
      const { token } = await adminApi.storage.createUploadUrl(bucket, path);
      const { error } = await supabase.storage.from(bucket).uploadToSignedUrl(path, token, file);
      if (error) throw error;
    },
    onSuccess: () => {
      setUploadFile(null);
      refetchFiles();
      qc.invalidateQueries({ queryKey: ["admin", "storage", "buckets"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Failed to upload file"),
  });

  const handleNavigate = (item: FileItem) => {
    const isFolder = item.metadata?.size === undefined && !item.name.includes(".");
    if (isFolder) {
      setCurrentPath(currentPath ? `${currentPath}/${item.name}` : item.name);
    }
  };

  const handleGoBack = () => {
    const parts = currentPath.split("/");
    parts.pop();
    setCurrentPath(parts.join("/"));
  };

  const handleUpload = () => {
    if (!uploadFile || !selectedBucket) return;
    const path = currentPath ? `${currentPath}/${uploadFile.name}` : uploadFile.name;
    uploadMutation.mutate({ bucket: selectedBucket, path, file: uploadFile });
  };

  const handleDeleteFile = (fileName: string) => {
    if (!selectedBucket) return;
    const path = currentPath ? `${currentPath}/${fileName}` : fileName;
    deleteMutation.mutate({ bucket: selectedBucket, path });
  };

  const handleDownloadFile = async (fileName: string) => {
    if (!selectedBucket) return;
    try {
      setActionError(null);
      const path = currentPath ? `${currentPath}/${fileName}` : fileName;
      const { signedUrl } = await adminApi.storage.getFileUrl(selectedBucket, path);
      window.open(signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to generate download link");
    }
  };

  const visibleError =
    actionError ||
    (bucketsError instanceof Error ? bucketsError.message : null) ||
    (filesError instanceof Error ? filesError.message : null);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Storage Inventory</h1>
          <p className="mt-1 text-sm text-muted-foreground">Storage buckets and uploaded object management</p>
        </div>
        {!selectedBucket && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetchBuckets()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh
            </Button>
            <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={() => setCreatingBucket((v) => !v)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />New Bucket
            </Button>
          </div>
        )}
      </div>

      {visibleError && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {visibleError}
        </div>
      )}

      {creatingBucket && !selectedBucket && (
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardContent className="pt-4 flex flex-wrap items-center gap-3">
            <Input
              placeholder="bucket-name (lowercase, hyphens)"
              value={newBucketName}
              onChange={(e) => setNewBucketName(e.target.value)}
              className="max-w-xs"
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={newBucketPublic}
                onChange={(e) => setNewBucketPublic(e.target.checked)}
              />
              Public bucket
            </label>
            <Button
              size="sm"
              className="rounded-full"
              onClick={() => createBucketMutation.mutate()}
              disabled={!newBucketName.trim() || createBucketMutation.isPending}
            >
              {createBucketMutation.isPending ? "Creating..." : "Create"}
            </Button>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setCreatingBucket(false)}>Cancel</Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Buckets</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{buckets.length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Configured storage containers.</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Current Bucket</p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-foreground">{selectedBucket || "All"}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Active scope.</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">{selectedBucket ? "Files in View" : "Stored Objects"}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
            {selectedBucket ? (files?.length ?? 0) : (bucketData?.totalObjects ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Indexed files.</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Storage Used</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
            {bucketData?.totalBytes ? formatBytes(bucketData.totalBytes) : "0 B"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Total bucket footprint.</p>
        </div>
      </div>

      {selectedBucket ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              {currentPath && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleGoBack}><ArrowLeft className="h-4 w-4" /></Button>}
              <CardTitle className="text-sm font-medium">
                {selectedBucket}/{currentPath || ""}
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => refetchFiles()}><RefreshCw className="h-3.5 w-3.5 mr-1" />Refresh</Button>
              <label>
                <Button size="sm" asChild>
                  <span><Upload className="h-3.5 w-3.5 mr-1" />Upload</span>
                </Button>
                <input type="file" className="hidden" onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} />
              </label>
              <Button variant="ghost" size="sm" onClick={() => { setSelectedBucket(null); setCurrentPath(""); }}>Back to Buckets</Button>
            </div>
          </CardHeader>
          <CardContent>
            {uploadFile && (
              <div className="mb-4 flex items-center gap-3 rounded-lg border p-3 bg-muted/30">
                <File className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm flex-1">{uploadFile.name} ({formatBytes(uploadFile.size)})</span>
                <Button size="sm" onClick={handleUpload} disabled={uploadMutation.isPending}>
                  {uploadMutation.isPending ? "Uploading..." : "Upload Now"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setUploadFile(null)}>Cancel</Button>
              </div>
            )}

            {filesLoading ? (
              <LoadingState count={3} />
            ) : files && files.length > 0 ? (
              <div className="space-y-1">
                {files.map((item) => {
                  const isFolder = item.metadata?.size === undefined && !item.name.includes(".");
                  return (
                    <div key={item.id || item.name} className="flex items-center justify-between rounded-lg border p-2.5 hover:bg-muted/30 transition group">
                      <div className="flex items-center gap-3 cursor-pointer flex-1 min-w-0" onClick={() => handleNavigate(item)}>
                        {isFolder ? <Folder className="h-4 w-4 text-amber-500 shrink-0" /> : <File className="h-4 w-4 text-muted-foreground shrink-0" />}
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{item.name}</p>
                          {item.metadata?.size !== undefined && (
                            <p className="text-[11px] text-muted-foreground">{formatBytes(item.metadata.size)} · {item.metadata.mimetype || "unknown"}</p>
                          )}
                        </div>
                      </div>
                      {!isFolder && (
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDownloadFile(item.name)} title="Download / Open">
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteFile(item.name)} disabled={deleteMutation.isPending} title="Delete">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">This bucket is empty.</p>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {bucketsLoading ? (
            <LoadingState count={3} />
          ) : buckets.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {buckets.map((bucket) => (
                <Card key={bucket.id} className="cursor-pointer hover:bg-muted/30 transition" onClick={() => setSelectedBucket(bucket.name)}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-sm font-medium">{bucket.name}</CardTitle>
                      </div>
                      <Badge variant={bucket.public ? "success" : "secondary"}>{bucket.public ? "Public" : "Private"}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-muted-foreground">
                      {bucket.objects ?? 0} object{(bucket.objects ?? 0) === 1 ? "" : "s"} · {formatBytes(bucket.bytes ?? 0)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                <HardDrive className="h-8 w-8 mx-auto mb-3 text-muted-foreground opacity-30" />
                <p className="text-sm text-muted-foreground">No storage buckets found.</p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
