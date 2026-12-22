import { loadSnapshot } from "@/lib/runs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const snapshot = await loadSnapshot((await params).id);
  return snapshot ? Response.json(snapshot) : Response.json({ error: "Run not found" }, { status: 404 });
}
