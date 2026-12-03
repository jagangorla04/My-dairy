import { createApp } from './app';
import type { WorkerEnv } from './config/env';

const app = createApp();

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return app.fetch(request, env);
  },
};
