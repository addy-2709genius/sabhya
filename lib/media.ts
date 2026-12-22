/** Rules for uploads, shared by the browser and the server. */
export const ALBUMS = { logo: "Logo", rooms: "Rooms", food: "Food", outside: "Outside", products: "Products", team: "Team", events: "Events", documents: "Documents" } as const;
export type Album = keyof typeof ALBUMS;
export const isAlbum = (s: unknown): s is Album => typeof s === "string" && s in ALBUMS;

export type Media = {
  id: string; kind: "image" | "pdf"; album: Album; name: string; label: string; favourite: boolean; mime: string; bytes: number;
  width: number | null; height: number | null; read_at: string | null; created_at: string;
};
export const MEDIA_FIELDS = "id, kind, album, name, label, favourite, mime, bytes, width, height, read_at, created_at";
export const mediaUrl = (id: string, size?: "thumb") => `/api/media/${id}${size ? "?size=thumb" : ""}`;

const MB = 1024 * 1024;
export const LIMITS = { sourceImage: 25 * MB, image: 4 * MB, pdf: 4 * MB, files: 300, total: 200 * MB, side: 2400, thumb: 480, minSide: 200 };
export const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
export const size = (bytes: number) => (bytes >= MB ? `${Number((bytes / MB).toFixed(1))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Reads the real type from the first bytes. A file's name and stated type can both be wrong. */
export function sniff(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  const at = (i: number, s: string) => [...s].every((c, n) => b[i + n] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(0, "%PDF-")) return "application/pdf";
  return null;
}

/** Says why a file cannot be used, or null. Checked in the browser before anything is sent. */
export function refuse(type: string | null, bytes: number): string | null {
  if (!type) return "This is not a JPG, PNG, WebP or PDF file.";
  if (type === "application/pdf") return bytes > LIMITS.pdf ? `PDFs can be up to ${size(LIMITS.pdf)}. This one is ${size(bytes)}.` : null;
  return bytes > LIMITS.sourceImage ? `Photos can be up to ${size(LIMITS.sourceImage)}. This one is ${size(bytes)}.` : null;
}

export function filterMedia<T extends Pick<Media, "album" | "name" | "label" | "favourite">>(all: T[], f: { q: string; album: string; favourite: boolean }) {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((m) => (!f.album || m.album === f.album) && (!f.favourite || m.favourite) && words.every((w) => `${m.name} ${m.label} ${ALBUMS[m.album]}`.toLowerCase().includes(w)));
}
