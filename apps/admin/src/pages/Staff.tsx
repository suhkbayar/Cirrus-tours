import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useUser, type Role } from '@/lib/auth-context';

type StaffMember = { id: string; name: string; email: string; role: Role; disabled: boolean; createdAt: string };
type Created = { name: string; email: string; temporaryPassword: string };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'LAST_OWNER') return 'There must be at least one active owner.';
    if (error.code === 'EMAIL_TAKEN') return 'A user with this email already exists.';
    if (error.status === 403) return 'Only owners can manage staff.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

const field =
  'mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20';

export default function Staff() {
  const me = useUser();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('staff');

  const load = useCallback(async () => {
    try {
      const data = await api<{ staff: StaffMember[] }>('/api/admin/staff');
      setStaff(data.staff);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(member: StaffMember, patch: { role?: Role; disabled?: boolean }) {
    if (member.id === me.id) {
      const demoting = patch.role === 'staff';
      const disabling = patch.disabled === true;
      if (
        (demoting || disabling) &&
        !window.confirm(
          disabling
            ? 'You are about to disable your own account. You will be signed out. Continue?'
            : 'You are about to remove your own owner role. You will lose access to this page. Continue?',
        )
      ) {
        return;
      }
    }
    setBusyId(member.id);
    try {
      const { user } = await api<{ user: StaffMember }>(`/api/admin/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        body: patch,
      });
      setStaff((current) => current?.map((row) => (row.id === user.id ? user : row)) ?? current);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setAdding(true);
    try {
      const result = await api<{ user: StaffMember; temporaryPassword: string }>('/api/admin/staff', {
        body: { name, email, role },
      });
      setCreated({ name: result.user.name, email: result.user.email, temporaryPassword: result.temporaryPassword });
      setName('');
      setEmail('');
      setRole('staff');
      await load();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAdding(false);
    }
  }

  async function copyPassword() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      toast.success('Password copied.');
    } catch {
      toast.error('Could not copy. Select the password and copy it by hand.');
    }
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
      <p className="mt-2 text-muted">Owners can add people, change roles and disable accounts.</p>

      {created && (
        <div className="mt-6 rounded-lg border border-blue/40 bg-blue/5 p-4" role="status">
          <p className="text-sm font-medium">
            {created.name} ({created.email}) was added. Share this temporary password now: it is shown only once.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code className="rounded bg-white px-3 py-1.5 font-mono text-sm select-all">{created.temporaryPassword}</code>
            <button
              type="button"
              onClick={() => void copyPassword()}
              className="flex items-center gap-1 rounded-md border border-line bg-white px-3 py-1.5 text-sm hover:bg-paper"
            >
              <Copy size={14} /> Copy
            </button>
            <button
              type="button"
              onClick={() => setCreated(null)}
              className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleAdd} className="mt-6 grid max-w-3xl gap-4 rounded-lg border border-line bg-white p-4 sm:grid-cols-4">
        <label className="text-sm font-medium" htmlFor="staff-name">
          Name
          <input id="staff-name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-email">
          Email
          <input
            id="staff-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-role">
          Role
          <select id="staff-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={field}>
            <option value="staff">Staff</option>
            <option value="owner">Owner</option>
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={adding}
            className="w-full rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {adding ? 'Adding…' : 'Add person'}
          </button>
        </div>
      </form>

      <div className="mt-8 max-w-3xl overflow-hidden rounded-lg border border-line bg-white">
        {loadError ? (
          <p className="p-4 text-sm text-red-800" role="alert">
            {loadError}
          </p>
        ) : !staff ? (
          <p className="p-4 text-sm text-muted">Loading…</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Person</th>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {staff.map((member) => (
                <tr key={member.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <p className="font-medium">
                      {member.name}
                      {member.id === me.id && <span className="text-muted"> (you)</span>}
                    </p>
                    <p className="text-muted">{member.email}</p>
                  </td>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      disabled={busyId === member.id}
                      onChange={(e) => void change(member, { role: e.target.value as Role })}
                      className="rounded-md border border-line bg-white px-2 py-1"
                    >
                      <option value="staff">Staff</option>
                      <option value="owner">Owner</option>
                    </select>
                  </td>
                  <td className="px-4 py-2">{member.disabled ? 'Disabled' : 'Active'}</td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      disabled={busyId === member.id}
                      onClick={() => void change(member, { disabled: !member.disabled })}
                      className="rounded-md border border-line px-3 py-1 hover:bg-paper disabled:opacity-60"
                    >
                      {member.disabled ? 'Enable' : 'Disable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
