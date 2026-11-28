import { createRouter, HttpError, type Middleware } from '@cirrus/server';
import { adminRoutes, publicRoutes } from './routes/index.js';

const router = createRouter();
for (const register of publicRoutes) register(router);

const authNotConfigured: Middleware = () => {
  throw new HttpError(503, 'AUTH_NOT_CONFIGURED', 'Admin sign-in is not set up yet.');
};

router.use('/api/admin', authNotConfigured); // T05: replace with requireSession
for (const register of adminRoutes) register(router);

const handler = (request: Request) => router.handle(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
