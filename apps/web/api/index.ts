import { createRouter } from '@cirrus/server';
import { routes } from './routes/index.js';

const router = createRouter();
for (const register of routes) register(router);

const handler = (request: Request) => router.handle(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
