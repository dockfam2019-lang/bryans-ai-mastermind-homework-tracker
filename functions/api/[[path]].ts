// Cloudflare Pages Function: every /api/* request goes to the Academy API.
import { handle, type Env } from '../../src/server/api'

export const onRequest = (ctx: { request: Request; env: Env }) => handle(ctx.request, ctx.env)
