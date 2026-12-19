import { env } from '../config/env';
import { dbPool } from '../db/pool';

async function promoteAdmin(emailArgument: string | undefined): Promise<void> {
  const email = emailArgument?.trim().toLowerCase();
  if (!email) throw new Error('Provide the registered account email.');
  if (!env.ADMIN_EMAILS.includes(email)) {
    throw new Error('The account email must be listed in ADMIN_EMAILS first.');
  }

  const result = await dbPool.query(
    `UPDATE users
     SET role = 'admin', updated_at = now()
     WHERE lower(email) = $1 AND password_hash IS NOT NULL`,
    [email],
  );
  if (result.rowCount !== 1) {
    throw new Error('No password-based account was found for that email.');
  }
}

async function main(): Promise<void> {
  try {
    if (process.argv.length > 3) throw new Error('Provide exactly one email address.');
    await promoteAdmin(process.argv[2]);
    console.log('Administrator role granted.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unable to grant administrator role.');
    process.exitCode = 1;
  } finally {
    await dbPool.end();
  }
}

void main();
