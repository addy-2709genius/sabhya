import Image from "next/image";
import { mediaUrl } from "@/lib/media";

/** One private photo, filling its box. It is never sent through a public image service. */
export function Photo({ id, alt, full, className = "object-cover" }: { id: string; alt: string; full?: boolean; className?: string }) {
  // The small copy shows at once while the full photo loads over it.
  const soon = full ? { backgroundImage: `url(${mediaUrl(id, "thumb")})`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" } : undefined;
  return <Image src={mediaUrl(id, full ? undefined : "thumb")} alt={alt} fill unoptimized sizes="33vw" className={className} style={soon} />;
}
export const altOf = (m: { label: string; name: string }) => m.label || m.name;
