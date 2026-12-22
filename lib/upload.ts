import { LIMITS, refuse, sniff, type Album, type Media } from "./media";

/** Browser side of an upload: checks the file, makes big photos smaller, then sends it and reports progress. */

async function shrink(file: File, type: string): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, LIMITS.side / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= 1_500_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const make = (t: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, t, 0.88));
  const webp = await make("image/webp");
  // Some browsers cannot make WebP. A PNG may be see-through, which a JPG cannot keep.
  const out = webp?.type === "image/webp" ? webp : await make(type === "image/png" ? "image/png" : "image/jpeg");
  return out && out.size < file.size ? out : file;
}

export async function upload(file: File, album: Album, onProgress: (percent: number) => void): Promise<Media> {
  const type = sniff(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  const problem = refuse(type, file.size);
  if (problem) throw new Error(problem);
  let body: Blob = file;
  if (type !== "application/pdf") {
    try {
      body = await shrink(file, type!);
    } catch {
      throw new Error("This photo could not be opened. It may be damaged.");
    }
  }
  const form = new FormData();
  form.set("file", body, file.name);
  form.set("album", type === "application/pdf" ? "documents" : album);
  form.set("rights", "yes");
  return new Promise((done, stop) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/media");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 95));
    x.onload = () => {
      let reply: { error?: string } | null = null;
      try {
        reply = JSON.parse(x.responseText);
      } catch {}
      if (x.status === 200 && reply) done(reply as Media);
      else stop(new Error(reply?.error ?? "The upload did not finish. Try again."));
    };
    x.onerror = () => stop(new Error("The connection dropped. Try again."));
    x.send(form);
  });
}
