import { NextResponse } from "next/server";
import { seedEvents, seedPeople, seedTravelLegs } from "@/data/seed";
import { assertGoogleConfigured, getGoogleRuntimeConfig } from "@/lib/google";

export async function GET() {
  const google = assertGoogleConfigured(getGoogleRuntimeConfig());

  return NextResponse.json({
    source: google.configured ? "google-ready" : "seed",
    google,
    events: seedEvents,
    people: seedPeople,
    travelLegs: seedTravelLegs,
  });
}
