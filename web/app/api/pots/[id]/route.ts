import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../../lib/server/db";
import { getPotDetails } from "../../../../lib/server/store";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = getDb();
  await runMigration(client);
  const details = await getPotDetails(client, id);
  if (!details) return NextResponse.json({ error: "Pot not found." }, { status: 404 });
  return NextResponse.json(details);
}
