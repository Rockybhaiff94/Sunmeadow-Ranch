import { WorkerEntrypoint } from 'cloudflare:workers';
import { flushLogOutbox } from './services/activityLogger';
import type { BotEnv } from './types';
import { handleWorkerFetch, makeApiClient, recordCronFailure, runMaintenanceCron } from './workerHttp';

export class BotOutboxService extends WorkerEntrypoint<BotEnv> {
  async flushOutbox(): Promise<{ sent: number; skipped: number; failed: number }> {
    const api = makeApiClient(this.env);
    return flushLogOutbox(this.env.DB, api, Date.now(), 25);
  }
}

export default {
  fetch(req: Request, env: BotEnv, ctx: ExecutionContext): Promise<Response> {
    return handleWorkerFetch(req, env, ctx);
  },

  scheduled(_controller: ScheduledController, env: BotEnv, ctx: ExecutionContext): void {
    ctx.waitUntil(runMaintenanceCron(env, Date.now()).catch((err) => recordCronFailure(env, err)));
  },
};
