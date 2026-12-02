export function beginCheckout(): { go(url: string): void; cancel(): void } {
  const popup = window.open('', '_blank');

  return {
    go(url: string): void {
      // The pretend card page for local work stays in one tab
      if (url.includes('/pay/sandbox')) {
        popup?.close();
        window.location.assign(url);
        return;
      }

      const tracker = new URL(url).searchParams.get('tracker');

      // Popup blocked or no tracker: fall back to the old single-tab behaviour
      if (!popup || popup.closed || !tracker) {
        window.location.assign(url);
        return;
      }

      popup.location.href = url;
      window.location.assign(`/payment/result?txn=${encodeURIComponent(tracker)}`);
    },
    cancel(): void {
      popup?.close();
    },
  };
}