import createClient from 'openapi-fetch';
import type { components, paths } from './schema.d.ts';

export type EventType = components['schemas']['EventType'];
export type CreateEventTypeRequest = components['schemas']['CreateEventTypeRequest'];
export type SlotsResponse = components['schemas']['SlotsResponse'];
export type TimeSlot = components['schemas']['TimeSlot'];
export type Booking = components['schemas']['Booking'];
export type CreateBookingRequest = components['schemas']['CreateBookingRequest'];
export type ErrorResponse = components['schemas']['ErrorResponse'];

export const apiClient = createClient<paths>({
  baseUrl: '/api',
});
