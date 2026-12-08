# Push notifications

The evening check-in and wind-down reminders can arrive while Studyboard is closed.

## How it works
- **Settings › Notifications when the app is closed** asks for permission and subscribes this device. The app sends the push address, time zone, check-in time and the next two weeks of wind-down times to `/api/push/subscribe`. Nothing else leaves the device.
- The app re-sends those times when settings or classes change and at least once a day, so the wind-down list keeps rolling forward. After checking in, it tells the server (`/api/push/checked-in`) so that night's reminder is skipped.
- **`workers/push-cron`** runs every 5 minutes on the same D1 database. It sends what is due (`src/domain/pushSchedule.ts`), at most 3 hours late, and removes devices the push service says are gone.
- Messages are encrypted (RFC 8291) and signed (VAPID, RFC 8292) with Web Crypto in `src/server/webpush.ts`. It only sends to Apple, Google, Mozilla and Microsoft push services.
- iPhone and iPad: only for Studyboard added to the Home Screen, iOS 16.4 or newer.

## Setup (already done for studyboard-e7t.pages.dev)
1. `node scripts/vapid-keys.mjs` makes a key pair.
2. Put the public key in `VAPID_PUBLIC_KEY` in both `wrangler.toml` and `workers/push-cron/wrangler.toml`.
3. Store the private key as a secret in both places:
   `npx wrangler pages secret put VAPID_PRIVATE_KEY --project-name studyboard` and
   `npx wrangler secret put VAPID_PRIVATE_KEY -c workers/push-cron/wrangler.toml`
4. `npx wrangler d1 migrations apply studyboard --remote`, then `npm run deploy:cloudflare` and `npx wrangler deploy -c workers/push-cron/wrangler.toml`.

Changing the key pair means every device has to turn notifications on again.

## Local testing
Put a key pair in `.dev.vars` (and `workers/push-cron/.dev.vars`), run `npx wrangler pages dev dist --port 8788`, and in `workers/push-cron` run `npx wrangler dev --test-scheduled --persist-to ../../.wrangler/state`, then open `/__scheduled` on that worker to trigger a run.
