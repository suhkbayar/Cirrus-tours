import { createRouter } from '@cirrus/server';
import { requireOwner, requireSession } from './lib/session.js';
import { adminRoutes, publicRoutes } from './routes/index.js';

const router = createRouter();
for (const register of publicRoutes) register(router);

// Guards run in registration order, before route lookup: sign-in first, then the owner-only prefixes.
router.use('/api/admin', requireSession);
router.use('/api/admin/staff', requireOwner);
for (const register of adminRoutes) register(router);

const handler = (request: Request) => router.handle(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
