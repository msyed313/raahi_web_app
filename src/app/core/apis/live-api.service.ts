import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LiveLocation {
  active: boolean;
  latitude: number | null;
  longitude: number | null;
  headingDeg: number | null;
  speedMps: number | null;
  secondsAgo: number | null;
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
}

export interface LocationPing {
  bookingId: number;
  latitude: number;
  longitude: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
}

@Injectable({ providedIn: 'root' })
export class LiveApiService {
  private readonly http = inject(HttpClient);
  // Use the same base-URL line as core/driver-api.service.ts (it ends in "/api")
  private readonly base = `${environment.apiUrl}/api`;

  get(kind: 'customer' | 'admin', bookingId: number): Observable<LiveLocation> {
    const url =
      kind === 'admin'
        ? `${this.base}/admin/live/${bookingId}`
        : `${this.base}/customer/rides/${bookingId}/live`;
    return this.http.get<LiveLocation>(url);
  }

  send(ping: LocationPing): Observable<void> {
    return this.http.post<void>(`${this.base}/driver/me/location`, ping);
  }
}