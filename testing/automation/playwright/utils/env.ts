export interface AdminCredentials {
  username: string;
  password: string;
}

/**
 * Reads Staging admin credentials strictly from environment variables.
 */
export function getAdminCredentials(): AdminCredentials {
  const username = process.env.DMS_ADMIN_USER?.trim();
  const password = process.env.DMS_ADMIN_PASS?.trim();
  if (!username || !password) {
    throw new Error(
      'Missing DMS_ADMIN_USER or DMS_ADMIN_PASS environment variables. Configure them in testing/automation/.env or the shell environment.'
    );
  }
  return { username, password };
}

