
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const canPreview = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const unavailable = () => new Response("Resource unavailable.", { status: 404, headers });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return unavailable();

  const db = await createClient();
  const { data: file } = await db.from("resources").select("storage_path,file_name,mime_type").eq("id", id.data).maybeSingle();
  if (!file) return unavailable();

  const preview = new URL(request.url).searchParams.has("preview") && canPreview.has(file.mime_type);
  const { data } = await db.storage.from("lesson-files").createSignedUrl(
    file.storage_path, 30, preview ? undefined : { download: file.file_name },
  );
  if (!data) return unavailable();
  return new Response(null, { status: 302, headers: { ...headers, Location: data.signedUrl } });
}
