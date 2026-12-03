import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, afterNextRender, inject, input, signal } from '@angular/core';
import { LiveApiService } from '../core/apis/live-api.service';

const SEND_EVERY_MS = 5000;

@Component({
  selector: 'app-location-sharer',
  template: `
    <p class="mt-2 rounded-lg px-3 py-2 text-xs font-semibold"
       [class.bg-emerald-50]="status() === 'sharing'" [class.text-emerald-700]="status() === 'sharing'"
       [class.bg-amber-50]="status() !== 'sharing'" [class.text-amber-700]="status() !== 'sharing'">
      @switch (status()) {
        @case ('sharing') { ● Sharing live location with the customer. Keep this page open. }
        @case ('denied') { Location is blocked. Allow it in the browser settings so the customer can follow the trip. }
        @case ('unsupported') { This browser cannot share location. }
        @case ('stopped') { Location sharing stopped. }
        @default { Starting location sharing… }
      }
    </p>
  `,
})
export class LocationSharer {
  readonly bookingId = input.required<number>();
  readonly status = signal<'starting' | 'sharing' | 'denied' | 'unsupported' | 'stopped'>('starting');

  private readonly api = inject(LiveApiService);
  private watchId: number | null = null;
  private last = 0;
  private lock: WakeLockSentinel | null = null;
  private readonly onVisible = () => { if (document.visibilityState === 'visible') this.keepAwake(); };

  constructor() {
    afterNextRender(() => this.start());
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private start(): void {
    if (!('geolocation' in navigator)) { this.status.set('unsupported'); return; }

    this.watchId = navigator.geolocation.watchPosition(
      (pos) => this.onPosition(pos),
      (err) => this.status.set(err.code === err.PERMISSION_DENIED ? 'denied' : 'starting'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );

    this.keepAwake();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  private onPosition(pos: GeolocationPosition): void {
    const now = Date.now();
    if (now - this.last < SEND_EVERY_MS) return;
    this.last = now;

    this.api.send({
      bookingId: this.bookingId(),
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      heading: pos.coords.heading,
      speed: pos.coords.speed,
      accuracy: pos.coords.accuracy,
    }).subscribe({
      next: () => this.status.set('sharing'),
      error: (e: HttpErrorResponse) => {
        if (e.status === 409) { this.stop(); this.status.set('stopped'); }   // trip is no longer active
      },
    });
  }

  private async keepAwake(): Promise<void> {
    try { this.lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { /* not supported or refused */ }
  }

  private stop(): void {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    document.removeEventListener('visibilitychange', this.onVisible);
    this.lock?.release().catch(() => {});
    this.lock = null;
  }
}