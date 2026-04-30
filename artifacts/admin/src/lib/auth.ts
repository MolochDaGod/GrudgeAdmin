/**
 * Admin API token — sourced from the VITE_ADMIN_TOKEN build-time env var.
 * The admin panel itself is gated by Puter auth; this token authorises
 * write operations on the API server for the admin (GRUDACHAIN) user.
 */
export function getAdminToken(): string | null {
  const t = import.meta.env.VITE_ADMIN_TOKEN as string | undefined;
  return t && t.length > 0 ? t : null;
}
