export type EventType =
  | "arrival"
  | "lodging"
  | "race"
  | "castle"
  | "wine"
  | "food"
  | "drive"
  | "park"
  | "flight"
  | "other";

export type EventStatus =
  | "fixed"
  | "booked"
  | "purchased"
  | "to_buy"
  | "pending"
  | "optional"
  | "warning";

export type AttachmentKind = "pdf" | "screenshot" | "link" | "email";

export type Person = {
  id: string;
  name: string;
  runs: boolean;
  drinksWine: boolean;
  color: string;
};

export type TripAttachment = {
  id: string;
  eventId: string;
  kind: AttachmentKind;
  label: string;
  href: string;
  offlineReady: boolean;
};

export type TripEvent = {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  durationMinutes?: number;
  locationName?: string;
  address?: string;
  type: EventType;
  status: EventStatus;
  fixed: boolean;
  participants: string[];
  responsiblePersonId?: string;
  notes?: string;
  lastEntryTime?: string;
  openingWindow?: string;
  attachments: TripAttachment[];
};

export type TravelLeg = {
  id: string;
  fromEventId: string;
  toEventId: string;
  estimatedDriveMinutes: number;
  bufferMinutes: number;
  googleMapsUrl: string;
};

export type AlertLevel = "info" | "warning" | "critical";

export type TripAlert = {
  id: string;
  eventId?: string;
  date: string;
  level: AlertLevel;
  message: string;
};

export type ViewId = "today" | "plan" | "tickets" | "map" | "people";
