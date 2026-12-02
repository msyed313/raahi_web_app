import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../core/apis/api-error';
import { ApiService } from '../core/apis/api.service';
import { PaymentStatus } from '../core/models';
import { beginCheckout } from '../shared/checkout';

const POLL_MS = 2000;
const MAX_POLLS = 90; // about 3 minutes at 2 s, long enough to finish paying in the other tab

@Component({
  selector: 'app-payment-result',
  imports: [RouterLink, DecimalPipe],
  template: `
    <div class="mx-auto w-full max-w-md px-4 py-8">
      @if (info(); as p) {
        <div class="card text-center">
          @switch (p.attemptStatus) {
            @case ('Succeeded') {
              <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-emerald-700">✓</span>
              <h1 class="mt-3 text-lg font-bold">Payment received</h1>
              <p class="mt-1 text-xs text-slate-500">Your booking is confirmed. You can see it any time in My rides.</p>
            }
            @case ('Failed') {
              <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-lg font-bold text-red-700">✕</span>
              <h1 class="mt-3 text-lg font-bold">Payment not completed</h1>
              <p class="mt-1 text-xs text-slate-500">
                {{ p.failureReason || 'Your card was not charged.' }} Your booking is saved, and you can try again.
              </p>
            }
            @default {
              <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-lg font-bold text-amber-700">…</span>
              <h1 class="mt-3 text-lg font-bold">{{ waiting() ? 'Confirming your payment…' : 'Still processing' }}</h1>
              <p class="mt-1 text-xs text-slate-500">
                {{ waiting() ? 'Finish paying in the other tab. This page updates by itself.' : 'We have not heard back yet. My rides shows the latest status.' }}
              </p>
            }
          }

          <p class="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 font-mono text-sm font-semibold tracking-wide text-white">{{ p.bookingRef }}</p>
          <p class="mt-2 text-sm font-semibold">{{ p.currency }} {{ p.amount | number: '1.0-0' }}</p>

          @if (error()) { <p class="mt-2 text-xs text-red-600" role="alert">{{ error() }}</p> }

          <div class="mt-4 flex flex-wrap justify-center gap-2">
            @if (p.attemptStatus === 'Failed' || (p.attemptStatus === 'Initiated' && !waiting())) {
              <button type="button" class="btn btn-accent btn-sm" [disabled]="retrying()" (click)="retry()">
                {{ retrying() ? 'Opening…' : 'Try again' }}
              </button>
            }
            <a routerLink="/account/rides" class="btn btn-outline btn-sm">My rides</a>
            <a routerLink="/" class="btn btn-outline btn-sm">Home</a>
          </div>
        </div>
      } @else if (loadError()) {
        <div class="card text-center">
          <p class="text-sm font-semibold">We could not find this payment.</p>
          <p class="mt-1 text-xs text-slate-500">{{ loadError() }}</p>
          <a routerLink="/" class="btn btn-outline btn-sm mt-3">Home</a>
        </div>
      } @else {
        <p class="py-10 text-center text-xs text-slate-500">Loading…</p>
      }
    </div>
  `,
})
export class PaymentResult implements OnInit {
  private readonly api = inject(ApiService);
  private readonly txn = inject(ActivatedRoute).snapshot.queryParamMap.get('txn') ?? '';

  readonly info = signal<PaymentStatus | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly retrying = signal(false);
  readonly waiting = signal(true);

  private polls = 0;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ngOnInit(): void {
    if (!this.txn) {
      this.loadError.set('The payment reference is missing.');
      return;
    }
    this.poll();
  }

  // Each status call also asks Safepay for the real result, so keep checking while "Initiated".
  private poll(): void {
    this.api.paymentStatus(this.txn).subscribe({
      next: (p) => {
        this.info.set(p);
        if (p.attemptStatus === 'Initiated') {
          if (++this.polls < MAX_POLLS) {
            this.timer = setTimeout(() => this.poll(), POLL_MS);
          } else {
            this.waiting.set(false);
          }
        }
      },
      error: (err) => this.loadError.set(apiErrorMessage(err)),
    });
  }

  retry(): void {
    if (this.retrying()) return;
    const checkout = beginCheckout();
    this.error.set(null);
    this.retrying.set(true);
    this.api.retryPayment(this.txn).subscribe({
      next: (r) => checkout.go(r.checkoutUrl),
      error: (err) => {
        checkout.cancel();
        this.error.set(apiErrorMessage(err));
        this.retrying.set(false);
      },
    });
  }
}