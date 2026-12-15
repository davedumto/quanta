import { NextResponse } from "next/server";
import { getDb, runMigration } from "../../../../lib/server/db";
import { getInviteByHash, getPot } from "../../../../lib/server/store";
import { hashInviteToken, inviteStatus } from "../../../../lib/server/invite";

export const runtime = "nodejs";

/** Preview for the invite page: pot name/token and invite state, nothing else. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = getDb();
  await runMigration(client);
  const invite = await getInviteByHash(client, hashInviteToken(token));
  if (!invite) return NextResponse.json({ error: "Invite not found." }, { status: 404 });
  const pot = await getPot(client, invite.pot_id);
  if (!pot) return NextResponse.json({ error: "Pot not found." }, { status: 404 });
  return NextResponse.json({
    status: inviteStatus(invite),
    role: invite.role,
    expiresAt: invite.expires_at,
    pot: {
      pot_id: pot.pot_id,
      name: pot.name,
      token: pot.token,
      token_sac_id: pot.token_sac_id,
      owner_public_key: pot.owner_public_key,
    },
  });
}
