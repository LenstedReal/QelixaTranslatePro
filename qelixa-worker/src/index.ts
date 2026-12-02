import { errorResponse, handleQelixa, type QelixaEnv } from './qelixa';
import type { Ctx } from './http';

export default {
  async fetch(request: Request, env: QelixaEnv, ctx?: Ctx): Promise<Response> {
    const res = await handleQelixa(request, env, ctx);
    return res ?? errorResponse(404, 'NOT_FOUND', null);
  },
};
