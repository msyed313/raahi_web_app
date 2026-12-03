import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { LiveApiService, LiveLocation } from '../core/apis/live-api.service';

@Component({
  selector: 'app-trip-map',
  template: `
    <div class="card" [class.hidden]="!live()?.active">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-bold">Live trip location</h3>
        <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
              [class.bg-emerald-100]="!stale()" [class.text-emerald-700]="!stale()"
              [class.bg-amber-100]="stale()" [class.text-amber-700]="stale()">
          {{ stale() ? 'Location paused' : 'Live' }}
        </span>
      </div>
      <div #mapEl class="mt-2 h-64 w-full overflow-hidden rounded-lg"></div>
      <p class="mt-1 text-[11px] text-slate-500">
        @if (live()?.latitude == null) { Waiting for the driver's location… }
        @else { Updated {{ live()?.secondsAgo }}s ago }
      </p>
    </div>
  `,
})
export class TripMap {
  readonly bookingId = input.required<number>();
  readonly kind = input<'customer' | 'admin'>('customer');

  private readonly api = inject(LiveApiService);
  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

  readonly live = signal<LiveLocation | null>(null);
  readonly stale = computed(() => (this.live()?.secondsAgo ?? 0) > 30);

  private map?: L.Map;
  private car?: L.Marker;
  private fitted = false;
  private timer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      this.map = L.map(this.mapEl().nativeElement).setView([30.3753, 69.3451], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors',
      }).addTo(this.map);
      this.tick();
    });

    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.timer);
      this.map?.remove();
    });
  }

  private tick(): void {
    this.api.get(this.kind(), this.bookingId()).subscribe({
      next: (l) => {
        this.live.set(l);
        this.render(l);
        this.next(l.active ? 5000 : 15000);
      },
      error: () => this.next(15000),
    });
  }

  private next(ms: number): void {
    if (!this.destroyed) this.timer = setTimeout(() => this.tick(), ms);
  }

  private render(l: LiveLocation): void {
    const map = this.map;
    if (!map || !l.active || l.latitude == null || l.longitude == null) return;

    const pos = L.latLng(l.latitude, l.longitude);

    if (!this.car) {
      map.invalidateSize();   // the card was hidden until now
      this.car = L.marker(pos, {
        icon: L.divIcon({
          className: '',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
          html: '<div style="width:20px;height:20px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px #2563eb"></div>',
        }),
      }).addTo(map);

      const pts: L.LatLng[] = [pos];
      if (l.pickupLat != null && l.pickupLng != null) {
        const p = L.latLng(l.pickupLat, l.pickupLng);
        L.circleMarker(p, { radius: 7, color: '#059669', fillOpacity: 0.9 }).bindTooltip('Pickup').addTo(map);
        pts.push(p);
      }
      if (l.dropoffLat != null && l.dropoffLng != null) {
        const d = L.latLng(l.dropoffLat, l.dropoffLng);
        L.circleMarker(d, { radius: 7, color: '#dc2626', fillOpacity: 0.9 }).bindTooltip('Drop-off').addTo(map);
        pts.push(d);
      }
      map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 16 });
      this.fitted = true;
    } else {
      this.car.setLatLng(pos);
      if (!map.getBounds().contains(pos)) map.panTo(pos);
    }
  }
}