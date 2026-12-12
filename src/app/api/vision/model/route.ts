import { NextResponse } from "next/server";
import { connection } from "next/server";
import { isDatabaseConfigured } from "@/server/db";
import { getModel } from "@/server/vision/samples";

// Geleerde kenmerken voor de gratis herkenning op de telefoon (geen foto's, geen persoonsgegevens).
export async function GET() {
  await connection();
  if (!isDatabaseConfigured()) return NextResponse.json({ version: 1, examples: [], fakes: 0 });
  return NextResponse.json(await getModel(), { headers: { "cache-control": "public, max-age=300" } });
}
