import { getPhotoData } from "@/server/venues/photos";

// Foto of logo van een zaak tonen. Elke nieuwe foto krijgt een nieuwe id, dus lang cachen kan.
export async function GET(_req: Request, ctx: RouteContext<"/api/img/[id]">) {
  const { id } = await ctx.params;
  const p = await getPhotoData(id);
  if (!p) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(p.data), {
    headers: {
      "content-type": p.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
