"use client";

import { useEffect, useMemo, useState } from "react";
import type { ComponentType, CSSProperties } from "react";
import {
  DndContext,
  DragEndEvent,
  DragStartEvent,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  CalendarDays,
  Car,
  Clock3,
  FileText,
  Lock,
  Map,
  MapPin,
  Plus,
  Route,
  Ticket,
  UserRound,
  Users,
} from "lucide-react";
import { tripDays } from "@/data/seed";
import {
  buildAlerts,
  eventHasTicket,
  eventsForDay,
  formatMinutes,
  getTravelLegForPair,
  moveEvent,
  participantNames,
  sortEvents,
} from "@/lib/schedule";
import { readEventsOffline, saveEventsOffline } from "@/lib/storage";
import type { Person, TravelLeg, TripAlert, TripEvent, ViewId } from "@/types";

type Props = {
  initialEvents: TripEvent[];
  people: Person[];
  travelLegs: TravelLeg[];
};

type PersonColorStyle = CSSProperties & Record<"--person-color", string>;

const navItems: Array<{ id: ViewId; label: string; icon: ComponentType<{ size?: number }> }> = [
  { id: "today", label: "Dzisiaj", icon: Clock3 },
  { id: "plan", label: "Plan", icon: CalendarDays },
  { id: "tickets", label: "Bilety", icon: Ticket },
  { id: "map", label: "Mapa", icon: Map },
  { id: "people", label: "Osoby", icon: Users },
];

const typeLabel: Record<string, string> = {
  arrival: "Przyjazd",
  lodging: "Nocleg",
  race: "Bieg",
  castle: "Zamek",
  wine: "Degustacja",
  food: "Jedzenie",
  drive: "Przejazd",
  park: "Park",
  flight: "Lot",
  other: "Plan",
};

export function TripPilot({ initialEvents, people, travelLegs }: Props) {
  const [events, setEvents] = useState(initialEvents);
  const [view, setView] = useState<ViewId>("today");
  const [selectedDate, setSelectedDate] = useState("2026-05-14");
  const [participantSort, setParticipantSort] = useState("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  useEffect(() => {
    readEventsOffline().then((stored) => {
      if (stored?.length) setEvents(mergeSeedMetadata(stored, initialEvents));
    });
  }, [initialEvents]);

  useEffect(() => {
    saveEventsOffline(events).catch(() => undefined);
  }, [events]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const alerts = useMemo(() => buildAlerts(events, people, travelLegs), [events, people, travelLegs]);
  const selectedDayEvents = eventsForParticipantView(eventsForDay(events, selectedDate), participantSort);

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const eventId = String(event.active.id);
    const moving = events.find((item) => item.id === eventId);
    if (!moving) return;
    if (moving.fixed) {
      setToast("To wydarzenie ma bilet/godzine i jest wbite na sztywno.");
      return;
    }
    const overId = event.over?.id ? String(event.over.id) : "";
    if (!overId) return;

    const overEvent = events.find((item) => item.id === overId);
    const nextDate = overId.startsWith("day:") ? overId.replace("day:", "") : overEvent?.date;
    if (!nextDate) return;

    setEvents((current) => moveEvent(current, eventId, nextDate, overEvent?.id));
    setSelectedDate(nextDate);
    setToast(`${moving.title} przesuniete na ${labelForDate(nextDate)}.`);
  }

  return (
    <main className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Francja 2026</p>
          <h1>Pilot wyjazdu</h1>
          <p className="hero-copy">Plan, bilety, przejazdy i rzeczy, ktorych nie warto ruszac.</p>
        </div>
        <div className="sync-card">
          <span>Google Sheets</span>
          <strong>Seed + offline cache</strong>
        </div>
      </header>

      {toast && (
        <button className="toast" onClick={() => setToast(null)}>
          {toast}
        </button>
      )}

      {view === "today" && (
        <TodayView
          events={selectedDayEvents}
          allEvents={events}
          people={people}
          alerts={alerts.filter((alert) => alert.date === selectedDate)}
          date={selectedDate}
          setDate={setSelectedDate}
          travelLegs={travelLegs}
          participantSort={participantSort}
          setParticipantSort={setParticipantSort}
        />
      )}

      {view === "plan" && (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <PlanView
            events={events}
            people={people}
            travelLegs={travelLegs}
            activeId={activeId}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            participantSort={participantSort}
            setParticipantSort={setParticipantSort}
          />
        </DndContext>
      )}

      {view === "tickets" && <TicketsView events={events} onAttach={attachTicket} />}
      {view === "map" && <MapView events={events} travelLegs={travelLegs} />}
      {view === "people" && <PeopleView people={people} events={events} />}

      <nav className="bottom-nav" aria-label="Glowne widoki">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );

  function attachTicket(eventId: string, file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const href = String(reader.result || "");
      setEvents((current) =>
        current.map((event) =>
          event.id === eventId
            ? {
                ...event,
                fixed: true,
                status: event.status === "optional" || event.status === "pending" ? "purchased" : event.status,
                attachments: [
                  ...event.attachments,
                  {
                    id: `local-${eventId}-${Date.now()}`,
                    eventId,
                    kind: file.type.includes("pdf") ? "pdf" : "screenshot",
                    label: file.name,
                    href,
                    offlineReady: true,
                  },
                ],
              }
            : event,
        ),
      );
      setToast("Bilet dodany do wydarzenia i zapisany offline.");
    };
    reader.readAsDataURL(file);
  }
}

function TodayView({
  events,
  allEvents,
  people,
  alerts,
  date,
  setDate,
  travelLegs,
  participantSort,
  setParticipantSort,
}: {
  events: TripEvent[];
  allEvents: TripEvent[];
  people: Person[];
  alerts: TripAlert[];
  date: string;
  setDate: (date: string) => void;
  travelLegs: TravelLeg[];
  participantSort: string;
  setParticipantSort: (personId: string) => void;
}) {
  return (
    <section className="view">
      <DaySelector selectedDate={date} setSelectedDate={setDate} />
      <ParticipantSort people={people} value={participantSort} onChange={setParticipantSort} />
      <div className="today-grid">
        <section className="panel primary-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Plan dnia</p>
              <h2>{labelForDate(date)}</h2>
            </div>
            <span className="count-pill">{events.length} punktow</span>
          </div>
          <div className="timeline">
            {events.map((event, index) => {
              const next = events[index + 1];
              const leg = next ? getTravelLegForPair(travelLegs, event.id, next.id) : undefined;
              return (
                <div key={event.id}>
                  <EventCard event={event} people={people} compact={false} />
                  {leg && <TravelLegRow leg={leg} />}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="side-stack">
          <AlertPanel alerts={alerts} />
          <section className="panel">
            <p className="eyebrow">Nastepny fixed</p>
            <h3>{sortEvents(allEvents).find((event) => event.fixed && event.date >= date)?.title || "Brak"}</h3>
            <p className="muted">Kupione wydarzenia sa blokowane w widoku drag-and-drop.</p>
          </section>
        </aside>
      </div>
    </section>
  );
}

function PlanView({
  events,
  people,
  travelLegs,
  activeId,
  selectedDate,
  setSelectedDate,
  participantSort,
  setParticipantSort,
}: {
  events: TripEvent[];
  people: Person[];
  travelLegs: TravelLeg[];
  activeId: string | null;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  participantSort: string;
  setParticipantSort: (personId: string) => void;
}) {
  return (
    <section className="view">
      <div className="section-title">
        <div>
          <p className="eyebrow">Polar Flow style</p>
          <h2>Przeciagaj elastyczne wydarzenia</h2>
        </div>
        <span className="legend"><Lock size={15} /> fixed = bilet/godzina</span>
      </div>
      <ParticipantSort people={people} value={participantSort} onChange={setParticipantSort} />
      <div className="week-board">
        {tripDays.map((day) => {
          const dayEvents = eventsForDay(events, day.date);
          const visibleEvents = eventsForParticipantView(dayEvents, participantSort);
          const focusPerson = people.find((person) => person.id === participantSort);
          return (
            <DayColumn
              key={day.date}
              day={day}
              events={visibleEvents}
              hiddenCount={dayEvents.length - visibleEvents.length}
              focusPersonName={focusPerson?.name}
              people={people}
              travelLegs={travelLegs}
              activeId={activeId}
              selected={selectedDate === day.date}
              onSelect={() => setSelectedDate(day.date)}
            />
          );
        })}
      </div>
    </section>
  );
}

function DayColumn({
  day,
  events,
  hiddenCount,
  focusPersonName,
  people,
  travelLegs,
  activeId,
  selected,
  onSelect,
}: {
  day: (typeof tripDays)[number];
  events: TripEvent[];
  hiddenCount: number;
  focusPersonName?: string;
  people: Person[];
  travelLegs: TravelLeg[];
  activeId: string | null;
  selected: boolean;
  onSelect: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `day:${day.date}` });
  return (
    <section ref={setNodeRef} className={`day-column ${isOver ? "over" : ""} ${selected ? "selected" : ""}`}>
      <button className="day-heading" onClick={onSelect}>
        <strong>{day.label}</strong>
        <span>{day.weekday}</span>
      </button>
      <div className="day-events">
        {focusPersonName && hiddenCount > 0 && (
          <p className="personal-filter-note">
            {hiddenCount} ukryte poza planem: {focusPersonName}
          </p>
        )}
        {events.map((event, index) => {
          const next = events[index + 1];
          const leg = next ? getTravelLegForPair(travelLegs, event.id, next.id) : undefined;
          return (
            <div key={event.id}>
              <DraggableEventCard event={event} people={people} activeId={activeId} />
              {leg && <SmallLeg leg={leg} />}
            </div>
          );
        })}
        {events.length === 0 && <p className="personal-filter-note">Brak punktow dla tego widoku.</p>}
      </div>
    </section>
  );
}

function DraggableEventCard({ event, people, activeId }: { event: TripEvent; people: Person[]; activeId: string | null }) {
  const { setNodeRef: setDropRef } = useDroppable({ id: event.id });
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: event.id,
    disabled: event.fixed,
  });
  const style = { transform: CSS.Translate.toString(transform) };

  return (
    <div ref={setDropRef}>
      <article
        ref={setNodeRef}
        style={style}
        className={`event-card draggable ${event.fixed ? "fixed" : "movable"} ${isDragging || activeId === event.id ? "dragging" : ""}`}
        {...listeners}
        {...attributes}
      >
        <CardContent event={event} people={people} compact />
      </article>
    </div>
  );
}

function EventCard({ event, people, compact }: { event: TripEvent; people: Person[]; compact: boolean }) {
  return (
    <article className={`event-card ${event.fixed ? "fixed" : "movable"}`}>
      <CardContent event={event} people={people} compact={compact} />
    </article>
  );
}

function CardContent({ event, people, compact }: { event: TripEvent; people: Person[]; compact: boolean }) {
  const responsiblePerson = people.find((person) => person.id === event.responsiblePersonId);

  return (
    <>
      <div className="card-topline">
        <span className={`type-chip ${event.type}`}>{typeLabel[event.type]}</span>
        {event.fixed ? <Lock size={15} /> : <Route size={15} />}
      </div>
      <h3>{event.title}</h3>
      <div className="meta-row">
        {event.startTime && <span><Clock3 size={14} /> {event.startTime}</span>}
        {event.locationName && <span><MapPin size={14} /> {event.locationName}</span>}
      </div>
      {!compact && event.notes && <p className="notes">{event.notes}</p>}
      <ParticipantBadges event={event} people={people} compact={compact} />
      {responsiblePerson && <ResponsibleBadge person={responsiblePerson} compact={compact} />}
      <div className="card-footer">
        <span className={`status ${event.status}`}>{event.status}</span>
        {eventHasTicket(event) && <span className="ticket-mark"><FileText size={14} /> dokument</span>}
      </div>
    </>
  );
}

function ResponsibleBadge({ person, compact }: { person: Person; compact: boolean }) {
  return (
    <div className={`responsible-badge ${compact ? "compact" : ""}`} style={personColorStyle(person.color)}>
      <span>Odpowiedzialna</span>
      <strong>{person.name}</strong>
    </div>
  );
}

function ParticipantBadges({ event, people, compact }: { event: TripEvent; people: Person[]; compact: boolean }) {
  const participants = people.filter((person) => event.participants.includes(person.id));

  return (
    <div className={`participant-badges ${compact ? "compact" : ""}`} aria-label={`Uczestniczki: ${participantNames(event, people)}`}>
      {!compact && <UserRound size={14} />}
      {participants.map((person) => (
        <span key={person.id} className="participant-badge" style={personColorStyle(person.color)}>
          <span aria-hidden="true">{person.name.slice(0, 1)}</span>
          <strong>{person.name}</strong>
        </span>
      ))}
    </div>
  );
}

function ParticipantSort({
  people,
  value,
  onChange,
}: {
  people: Person[];
  value: string;
  onChange: (personId: string) => void;
}) {
  return (
    <div className="participant-sort" aria-label="Sortuj wydarzenia po uczestniczce">
      <span>Widok osoby:</span>
      <button className={value === "all" ? "active" : ""} onClick={() => onChange("all")}>
        Wszystkie
      </button>
      {people.map((person) => (
        <button
          key={person.id}
          className={value === person.id ? "active" : ""}
          onClick={() => onChange(person.id)}
          style={personColorStyle(person.color)}
          aria-label={`Sortuj wydarzenia: ${person.name}`}
        >
          {person.name}
        </button>
      ))}
    </div>
  );
}

function TicketsView({ events, onAttach }: { events: TripEvent[]; onAttach: (eventId: string, file: File) => void }) {
  const [targetEventId, setTargetEventId] = useState(events.find((event) => !event.fixed)?.id || events[0]?.id || "");
  const ticketed = events.flatMap((event) => event.attachments.map((attachment) => ({ event, attachment })));
  return (
    <section className="view">
      <div className="section-title">
        <div>
          <p className="eyebrow">Vault offline</p>
          <h2>Bilety i potwierdzenia</h2>
        </div>
      </div>
      <section className="panel attach-panel">
        <div>
          <h3>Dodaj PDF albo screenshot</h3>
          <p className="muted">Po dodaniu pliku wydarzenie zostanie zablokowane przed przenoszeniem.</p>
        </div>
        <select value={targetEventId} onChange={(event) => setTargetEventId(event.target.value)} aria-label="Wybierz wydarzenie">
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.date} · {event.title}
            </option>
          ))}
        </select>
        <label className="soft-button file-button">
          <Plus size={16} /> Dodaj plik
          <input
            type="file"
            accept="application/pdf,image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && targetEventId) onAttach(targetEventId, file);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </section>
      <div className="ticket-grid">
        {ticketed.map(({ event, attachment }) => (
          <a key={attachment.id} className="ticket-card" href={attachment.href} target="_blank">
            <FileText />
            <div>
              <strong>{attachment.label}</strong>
              <span>{event.title}</span>
              <small>{attachment.kind} · {attachment.offlineReady ? "offline ready" : "online"}</small>
            </div>
          </a>
        ))}
      </div>
      <section className="panel upload-panel">
        <h3>Upload docelowy</h3>
        <p>Formularz produkcyjny wysle PDF/screenshot do Google Drive, zapisze metadane w `AppAttachments` i automatycznie ustawi wydarzenie jako fixed.</p>
      </section>
    </section>
  );
}

function MapView({ events, travelLegs }: { events: TripEvent[]; travelLegs: TravelLeg[] }) {
  return (
    <section className="view">
      <div className="section-title">
        <div>
          <p className="eyebrow">Auto + Google Maps</p>
          <h2>Przejazdy dnia</h2>
        </div>
      </div>
      <div className="legs-list">
        {travelLegs.map((leg) => {
          const from = events.find((event) => event.id === leg.fromEventId);
          const to = events.find((event) => event.id === leg.toEventId);
          if (!from || !to) return null;
          return (
            <a key={leg.id} className="leg-card" href={leg.googleMapsUrl} target="_blank">
              <Car />
              <div>
                <strong>{from.locationName || from.title} → {to.locationName || to.title}</strong>
                <span>{formatMinutes(leg.estimatedDriveMinutes)} + bufor {formatMinutes(leg.bufferMinutes)}</span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}

function PeopleView({ people, events }: { people: Person[]; events: TripEvent[] }) {
  return (
    <section className="view">
      <div className="section-title">
        <div>
          <p className="eyebrow">Plan osobisty</p>
          <h2>Uczestniczki</h2>
        </div>
      </div>
      <div className="people-grid">
        {people.map((person) => {
          const personalEvents = events.filter((event) => event.participants.includes(person.id));
          return (
            <article key={person.id} className="person-card" style={{ borderColor: person.color }}>
              <h3>{person.name}</h3>
              <p>{person.runs ? "Bierze udzial w biegu" : "Nie biegnie"}</p>
              <p>{person.drinksWine ? "Degustacje OK" : "Nie pije wina"}</p>
              <span>{personalEvents.length} wydarzen w planie</span>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function AlertPanel({ alerts }: { alerts: TripAlert[] }) {
  return (
    <section className="panel alert-panel">
      <p className="eyebrow">Alerty</p>
      <h3>{alerts.length ? `${alerts.length} rzeczy do pilnowania` : "Dzien wyglada czysto"}</h3>
      <div className="alert-list">
        {alerts.map((alert) => (
          <div key={alert.id} className={`alert ${alert.level}`}>
            <AlertTriangle size={16} />
            <span>{alert.message}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DaySelector({ selectedDate, setSelectedDate }: { selectedDate: string; setSelectedDate: (date: string) => void }) {
  return (
    <div className="day-selector">
      {tripDays.map((day) => (
        <button key={day.date} className={selectedDate === day.date ? "active" : ""} onClick={() => setSelectedDate(day.date)}>
          <span>{day.weekday}</span>
          <strong>{day.label}</strong>
        </button>
      ))}
    </div>
  );
}

function TravelLegRow({ leg }: { leg: TravelLeg }) {
  return (
    <a className="travel-row" href={leg.googleMapsUrl} target="_blank">
      <Car size={17} />
      <span>{formatMinutes(leg.estimatedDriveMinutes)} autem</span>
      <small>+ {formatMinutes(leg.bufferMinutes)} buforu</small>
    </a>
  );
}

function SmallLeg({ leg }: { leg: TravelLeg }) {
  return (
    <a className="small-leg" href={leg.googleMapsUrl} target="_blank">
      <Car size={13} /> {formatMinutes(leg.estimatedDriveMinutes)}
    </a>
  );
}

function labelForDate(date: string) {
  const day = tripDays.find((item) => item.date === date);
  return day ? `${day.label} (${day.weekday})` : date;
}

function eventsForParticipantView(events: TripEvent[], personId: string) {
  if (personId === "all") return events;

  return prioritizeByParticipant(
    events.filter((event) => eventBelongsInPersonView(event, personId)),
    personId,
  );
}

function eventBelongsInPersonView(event: TripEvent, personId: string) {
  const sharedLogistics: TripEvent["type"][] = ["arrival", "lodging", "drive"];
  return event.participants.includes(personId) || event.responsiblePersonId === personId || sharedLogistics.includes(event.type);
}

function prioritizeByParticipant(events: TripEvent[], personId: string) {
  if (personId === "all") return events;

  return [...events].sort((a, b) => {
    const aMatch = a.participants.includes(personId) ? 0 : 1;
    const bMatch = b.participants.includes(personId) ? 0 : 1;
    if (aMatch !== bMatch) return aMatch - bMatch;
    return 0;
  });
}

function personColorStyle(color: string): PersonColorStyle {
  return { "--person-color": color };
}

function mergeSeedMetadata(storedEvents: TripEvent[], seedEvents: TripEvent[]) {
  const merged = storedEvents.map((event) => {
    const seedEvent = seedEvents.find((seed) => seed.id === event.id);
    if (
      seedEvent &&
      [
        "lerne-start-10",
        "lerne-lodging-night-10",
        "lerne-start-11",
        "car-rental-pickup",
        "arrival-nantes",
        "tours-lodging",
        "cadre-noir",
        "tours-start-12",
        "tours-lodging-night-12",
        "tours-start-13",
        "le-vazereau",
        "couly",
        "petit-bondieu",
        "lunch-transfer-chaumont",
        "chaumont",
        "blois-castle",
        "blois-dinner",
        "blois-lights",
        "lodging-13-tbd",
        "start-14-tbd",
        "drive-14-chambord",
        "fontainebleau-lodging",
        "fontainebleau-start-15",
        "airport-lodging-tbd",
        "airport-start-16",
        "flights-home",
        "flight-patrycja-home",
        "flight-konstancja-home",
      ].includes(event.id)
    ) {
      return {
        ...event,
        title: seedEvent.title,
        date: seedEvent.date,
        startTime: seedEvent.startTime,
        durationMinutes: seedEvent.durationMinutes,
        locationName: seedEvent.locationName,
        address: seedEvent.address,
        status: seedEvent.status,
        openingWindow: seedEvent.openingWindow,
        notes: seedEvent.notes,
        responsiblePersonId: event.responsiblePersonId || seedEvent.responsiblePersonId,
        attachments: mergeAttachments(event.attachments, seedEvent.attachments),
      };
    }

    return {
      ...event,
      responsiblePersonId: event.responsiblePersonId || seedEvent?.responsiblePersonId,
    };
  });

  const storedIds = new Set(merged.map((event) => event.id));
  return [...merged, ...seedEvents.filter((event) => !storedIds.has(event.id))];
}

function mergeAttachments(current: TripEvent["attachments"], seed: TripEvent["attachments"]) {
  const currentIds = new Set(current.map((attachment) => attachment.id));
  return [...current, ...seed.filter((attachment) => !currentIds.has(attachment.id))];
}
