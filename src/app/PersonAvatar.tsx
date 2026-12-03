import { useTeamPhotos } from "@/app/photos";
import { useReadySession } from "@/app/session";
import { Avatar } from "@/components/ui/avatar";

/**
 * A company member's avatar: their photo when they have added one, their
 * initials until then (and while the photo links load).
 */
export function PersonAvatar({ userId, name, size, className }: { userId: string | null | undefined; name: string; size?: number; className?: string }) {
  const s = useReadySession();
  const photos = useTeamPhotos(s.current.company.id);
  const src = userId ? photos.data?.get(userId) : undefined;
  return <Avatar name={name} src={src} size={size} className={className} />;
}
