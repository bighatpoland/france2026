import type { Person, TravelLeg, TripAlert, TripEvent } from "@/types";

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function sortEvents(events: TripEvent[]) {
  return [...events].sort((a, b) => {
    const date = a.date.localeCompare(b.date);
    if (date !== 0) return date;
    return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
  });
}

export function eventsForDay(events: TripEvent[], date: string) {
  return sortEvents(events.filter((event) => event.date === date));
}

export function getTravelLegForPair(legs: TravelLeg[], fromEventId: string, toEventId: string) {
  return legs.find((leg) => leg.fromEventId === fromEventId && leg.toEventId === toEventId);
}

export function eventHasTicket(event: TripEvent) {
  return event.attachments.some((attachment) => attachment.kind === "pdf" || attachment.kind === "screenshot" || attachment.kind === "email");
}

export function participantNames(event: TripEvent, people: Person[]) {
  return event.participants.map((id) => people.find((person) => person.id === id)?.name || id).join(", ");
}

export function buildAlerts(events: TripEvent[], people: Person[], legs: TravelLeg[]): TripAlert[] {
  const alerts: TripAlert[] = [];

  for (const event of events) {
    if (event.fixed && event.attachments.length > 0) {
      alerts.push({
        id: `fixed-${event.id}`,
        eventId: event.id,
        date: event.date,
        level: "info",
        message: `${event.title} ma przypiety bilet/potwierdzenie i jest zablokowane przed przenoszeniem.`,
      });
    }

    if (event.id === "le-vazereau" && (event.date === "2026-05-10" || event.date === "2026-05-11")) {
      alerts.push({
        id: "le-vazereau-closed",
        eventId: event.id,
        date: event.date,
        level: "critical",
        message: "Le Vazereau jest wpisane w niedziele, a standardowo wyglada na otwarte wt-sb. Przesun albo potwierdz telefonicznie.",
      });
    }

    if (event.id === "fontainebleau") {
      alerts.push({
        id: "fontainebleau-tight",
        eventId: event.id,
        date: event.date,
        level: "warning",
        message: "Fontainebleau po Chambord jest bardzo ciasne przez ostatnie wejscie 17:15.",
      });
    }

    if (event.type === "wine") {
      const nonWinePeople = people.filter((person) => !person.drinksWine && event.participants.includes(person.id));
      if (nonWinePeople.length > 0) {
        alerts.push({
          id: `wine-alt-${event.id}`,
          eventId: event.id,
          date: event.date,
          level: "warning",
          message: `${nonWinePeople.map((p) => p.name).join(", ")} nie pije wina - dodaj alternatywe lub miejsce spotkania.`,
        });
      }
    }
  }

  for (const date of [...new Set(events.map((event) => event.date))]) {
    const dayEvents = eventsForDay(events, date);
    for (let index = 0; index < dayEvents.length - 1; index++) {
      const from = dayEvents[index];
      const to = dayEvents[index + 1];
      const leg = getTravelLegForPair(legs, from.id, to.id);
      if (leg && leg.estimatedDriveMinutes + leg.bufferMinutes >= 100) {
        alerts.push({
          id: `long-drive-${leg.id}`,
          eventId: to.id,
          date,
          level: "warning",
          message: `Przejazd ${from.title} -> ${to.title}: ${formatMinutes(leg.estimatedDriveMinutes)} + bufor ${formatMinutes(leg.bufferMinutes)}.`,
        });
      }
    }
  }

  return alerts;
}

export function moveEvent(events: TripEvent[], eventId: string, date: string, overEventId?: string) {
  const event = events.find((item) => item.id === eventId);
  if (!event || event.fixed) return events;

  const changed = events.map((item) => (item.id === eventId ? { ...item, date } : item));
  if (!overEventId || overEventId === eventId) return changed;

  const moving = changed.find((item) => item.id === eventId);
  const withoutMoving = changed.filter((item) => item.id !== eventId);
  if (!moving) return changed;
  const overIndex = withoutMoving.findIndex((item) => item.id === overEventId);
  if (overIndex === -1) return changed;
  withoutMoving.splice(overIndex, 0, moving);
  return withoutMoving;
}
