import { currentUser, getDb } from "@/lib/server";
import { getApplication, getPhoto } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const db = await getDb();
  const bytes = user && (await getApplication(db, user, id)) ? await getPhoto(db, id) : null;
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(bytes, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}
