import { Injectable } from '@angular/core';
import { getAstecApiUrl } from '@astec/config';
import { applyAuthHeaders, captureAuthHeader } from './token-storage.js';
import type { CmsEvent, EventInput, PublicEvent } from '@astec/types';

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
    readonly details: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

@Injectable({ providedIn: 'root' })
export class EventsApiService {
  async listPublic(): Promise<PublicEvent[]> {
    return this.request('/api/v1/events');
  }

  async getPublic(slug: string): Promise<PublicEvent | null> {
    return this.request(`/api/v1/events/${encodeURIComponent(slug)}`);
  }

  async listAdmin(): Promise<CmsEvent[]> {
    return this.request('/api/admin/v1/events', {}, true);
  }

  async create(input: EventInput): Promise<CmsEvent> {
    return this.request(
      '/api/admin/v1/events',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  }

  async update(id: string, input: EventInput): Promise<CmsEvent> {
    return this.request(
      `/api/admin/v1/events/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      true
    );
  }

  async delete(id: string): Promise<void> {
    await this.request(
      `/api/admin/v1/events/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    );
  }

  async register(
    id: string,
    data: { name: string; email: string; phone?: string; graduationYear?: string; userId?: string },
  ): Promise<{ success: boolean; message: string; eventId: string }> {
    return this.request(
      `/api/v1/events/${encodeURIComponent(id)}/register`,
      { method: 'POST', body: JSON.stringify(data) },
      true
    );
  }

  async getUserRegistrations(idOrEmail: string): Promise<any[]> {
    return this.request(`/api/v1/events/user/${encodeURIComponent(idOrEmail)}/registrations`);
  }

  async getAttendees(id: string): Promise<any[]> {
    return this.request(
      `/api/admin/v1/events/${encodeURIComponent(id)}/attendees`,
      {},
      true
    );
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    authenticated = false
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (authenticated) {
      applyAuthHeaders(headers);
    }

    const response = await fetch(`${getAstecApiUrl()}${path}`, {
      ...init,
      headers,
      credentials: authenticated ? 'include' : 'same-origin',
      cache: 'no-store',
    });
    captureAuthHeader(response);
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const errorBody =
        typeof body === 'object' && body !== null && 'error' in body
          ? body.error
          : null;
      const message =
        typeof errorBody === 'object' &&
        errorBody !== null &&
        'message' in errorBody &&
        typeof errorBody.message === 'string'
          ? errorBody.message
          : typeof errorBody === 'string'
            ? errorBody
            : `API request failed (${response.status}).`;
      const code =
        typeof errorBody === 'object' &&
        errorBody !== null &&
        'code' in errorBody &&
        typeof errorBody.code === 'string'
          ? errorBody.code
          : null;
      const details =
        typeof errorBody === 'object' &&
        errorBody !== null &&
        'details' in errorBody
          ? errorBody.details
          : null;
      throw new ApiRequestError(message, response.status, code, details);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }
}
