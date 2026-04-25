import { TripPilot } from "@/components/trip-pilot";
import { seedEvents, seedPeople, seedTravelLegs } from "@/data/seed";

export default function Home() {
  return <TripPilot initialEvents={seedEvents} people={seedPeople} travelLegs={seedTravelLegs} />;
}
