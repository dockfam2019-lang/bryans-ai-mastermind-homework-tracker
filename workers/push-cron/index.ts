// Cloudflare Worker that sends push reminders. Runs every 5 minutes (see wrangler.toml) against the
// same D1 database as the Pages site. All the logic is in src/server/push.ts, which is tested.
import { runPushCron, type PushEnv } from '../../src/server/push'

export default {
  async scheduled(_event: unknown, env: PushEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(runPushCron(env, new Date()).then((r) => { if (r.sent || r.removed || r.failed) console.log(JSON.stringify(r)) }))
  },
}
