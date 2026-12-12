import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { exportSamples } from "@/server/vision/samples";

// Alle gelabelde foto's als één JSON-bestand (voor training of reservekopie). Alleen platformbeheer.
export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isPlatformAdmin) return NextResponse.json({ error: "accessDenied" }, { status: 403 });
  const rows = await exportSamples();
  return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), samples: rows }), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="oqtime-leerdata.json"', "cache-control": "no-store" },
  });
}
