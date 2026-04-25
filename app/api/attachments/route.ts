import { NextResponse } from "next/server";
import { assertGoogleConfigured, getGoogleRuntimeConfig } from "@/lib/google";

export async function POST() {
  const google = assertGoogleConfigured(getGoogleRuntimeConfig());

  if (!google.configured) {
    return NextResponse.json(
      {
        ok: false,
        reason: "Google Drive upload requires env vars before production use.",
        missing: google.missing,
      },
      { status: 501 },
    );
  }

  return NextResponse.json({
    ok: false,
    reason: "Drive upload endpoint scaffolded; connect OAuth token exchange before enabling writes.",
  });
}
