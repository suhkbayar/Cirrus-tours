import { json, readJson, z, type Router } from '@cirrus/server';
import { createUser, listStaff, updateStaff } from '../lib/users.js';

const roleSchema = z.enum(['owner', 'staff']);

const createSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  email: z.string().trim().max(254).pipe(z.email('Enter a valid email address.')),
  role: roleSchema,
});

const updateSchema = z
  .object({ role: roleSchema.optional(), disabled: z.boolean().optional() })
  .refine((value) => value.role !== undefined || value.disabled !== undefined, {
    message: 'Send role or disabled.',
  });

const noStore = { 'cache-control': 'no-store' };

/** Owner-only staff management. The /api/admin and /api/admin/staff guards run before these handlers. */
export function registerStaff(router: Router) {
  router.get('/api/admin/staff', async () => json({ staff: await listStaff() }, { headers: noStore }));

  router.post('/api/admin/staff', async ({ request }) => {
    const input = await readJson(request, createSchema);
    const { user, temporaryPassword } = await createUser(input);
    // The only time the password is ever shown. It is not logged and the response is never cached.
    return json({ user, temporaryPassword }, { status: 201, headers: noStore });
  });

  router.patch('/api/admin/staff/:id', async ({ request, params }) => {
    const patch = await readJson(request, updateSchema);
    const user = await updateStaff(params.id, patch);
    return json({ user }, { headers: noStore });
  });
}
