import "@typespec/http";

using TypeSpec.Http;

@service(#{
  title: "Call Booking Calendar API",
})
@server("/api", "API base path")
namespace CallBooking;

model EventType {
  id: string;
  title: string;
  description: string;
  durationMinutes: int32;
}

model CreateEventTypeRequest {
  id: string;
  title: string;
  description: string;
  durationMinutes: int32;
}

model TimeSlot {
  startAt: string;
  endAt: string;
}

model SlotsResponse {
  eventTypeId: string;
  timezone: string;
  workHoursStart: string;
  workHoursEnd: string;
  stepMinutes: int32;
  windowDays: int32;
  slots: TimeSlot[];
}

model Booking {
  id: string;
  eventTypeId: string;
  eventTypeTitle: string;
  guestName: string;
  guestEmail: string;
  notes?: string;
  startAt: string;
  endAt: string;
  createdAt: string;
}

model CreateBookingRequest {
  eventTypeId: string;
  guestName: string;
  guestEmail: string;
  notes?: string;
  startAt: string;
}

model ErrorResponse {
  code: string;
  message: string;
}

model HealthResponse {
  status: string;
}

@route("/health")
interface Health {
  @get check(): HealthResponse;
}

@route("/event-types")
interface EventTypes {
  @get list(): EventType[];

  @post create(@body body: CreateEventTypeRequest): {
    @statusCode statusCode: 201;
    @body body: EventType;
  } | {
    @statusCode statusCode: 400;
    @body body: ErrorResponse;
  } | {
    @statusCode statusCode: 409;
    @body body: ErrorResponse;
  };

  @get @route("/{eventTypeId}/slots") listSlots(@path eventTypeId: string): {
    @statusCode statusCode: 200;
    @body body: SlotsResponse;
  } | {
    @statusCode statusCode: 404;
    @body body: ErrorResponse;
  };
}

@route("/bookings")
interface Bookings {
  @get list(): Booking[];

  @post create(@body body: CreateBookingRequest): {
    @statusCode statusCode: 201;
    @body body: Booking;
  } | {
    @statusCode statusCode: 400;
    @body body: ErrorResponse;
  } | {
    @statusCode statusCode: 404;
    @body body: ErrorResponse;
  } | {
    @statusCode statusCode: 409;
    @body body: ErrorResponse;
  };

  @delete @route("/{bookingId}") cancel(@path bookingId: string): {
    @statusCode statusCode: 204;
  } | {
    @statusCode statusCode: 404;
    @body body: ErrorResponse;
  } | {
    @statusCode statusCode: 409;
    @body body: ErrorResponse;
  };
}
