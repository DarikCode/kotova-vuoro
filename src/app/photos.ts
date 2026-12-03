/**
 * Profile photos: who in the company has one, short-lived links to show
 * them, and adding or removing your own. The bucket is private; the database
 * decides who may open which photo (migrations/*_profile_photos.sql).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PHOTO_SIZE, photoPath, squareCrop } from "@/lib/photo";
import { requireSupabase } from "@/lib/supabase";

const BUCKET = "avatars";
/** Links last an hour; they are fetched again a little before that. */
const LINK_SECONDS = 60 * 60;
const REFRESH_MS = 50 * 60 * 1000;

const key = (companyId: string) => ["team-photos", companyId] as const;

/** Photo links for everyone in the company, by user id. One request for the whole team. */
export function useTeamPhotos(companyId: string) {
  return useQuery({
    queryKey: key(companyId),
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
    queryFn: async (): Promise<Map<string, string>> => {
      const supabase = requireSupabase();
      const { data, error } = await supabase
        .from("memberships")
        .select("user_id, profiles(avatar_path)")
        .eq("company_id", companyId);
      if (error) throw error;
      const paths = new Map<string, string>();
      for (const row of data ?? []) {
        const p = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as { avatar_path: string | null } | null;
        if (p?.avatar_path) paths.set(row.user_id as string, p.avatar_path);
      }
      if (paths.size === 0) return new Map();
      const { data: links, error: linkError } = await supabase.storage.from(BUCKET).createSignedUrls([...paths.values()], LINK_SECONDS);
      if (linkError) throw linkError;
      const byPath = new Map((links ?? []).filter((l) => l.signedUrl && !l.error).map((l) => [l.path, l.signedUrl]));
      const out = new Map<string, string>();
      for (const [userId, path] of paths) {
        const url = byPath.get(path);
        if (url) out.set(userId, url);
      }
      return out;
    },
  });
}

/** Turns any picture the browser can read into a square JPEG of PHOTO_SIZE pixels. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height);
    const size = Math.min(PHOTO_SIZE, side);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("photo could not be made"))), "image/jpeg", 0.86),
    );
  } finally {
    bitmap.close();
  }
}

/** Your photo's current place in the bucket, if you have one. */
async function currentPath(userId: string): Promise<string | null> {
  const { data, error } = await requireSupabase().from("profiles").select("avatar_path").eq("id", userId).maybeSingle();
  if (error) throw error;
  return (data?.avatar_path as string | null | undefined) ?? null;
}

/** Adds or replaces your own photo, then removes the old file. */
export function useSetPhoto(userId: string, companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const supabase = requireSupabase();
      const blob = await shrink(file);
      const path = photoPath(userId, crypto.randomUUID());
      const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw up.error;
      const before = await currentPath(userId);
      const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
      if (error) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw error;
      }
      if (before && before !== path) await supabase.storage.from(BUCKET).remove([before]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(companyId) }),
  });
}

/** Removes your own photo; your initials show again. */
export function useRemovePhoto(userId: string, companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const supabase = requireSupabase();
      const before = await currentPath(userId);
      const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", userId);
      if (error) throw error;
      if (before) await supabase.storage.from(BUCKET).remove([before]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(companyId) }),
  });
}

