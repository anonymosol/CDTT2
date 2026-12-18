import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const scryptOptions = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const keyLength = 64;
const dummyPasswordHash =
  `scrypt$16384$8$1$${'a'.repeat(32)}$${'0'.repeat(keyLength * 2)}`;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, scryptOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await deriveKey(password, salt);
  return [
    'scrypt',
    scryptOptions.N,
    scryptOptions.r,
    scryptOptions.p,
    salt.toString('hex'),
    derivedKey.toString('hex'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  storedHash: string | null,
): Promise<boolean> {
  const encoded = storedHash ?? dummyPasswordHash;
  const [algorithm, n, r, p, saltHex, keyHex, ...extra] = encoded.split('$');
  if (
    extra.length > 0 ||
    algorithm !== 'scrypt' ||
    Number(n) !== scryptOptions.N ||
    Number(r) !== scryptOptions.r ||
    Number(p) !== scryptOptions.p ||
    !/^[0-9a-f]{32}$/i.test(saltHex ?? '') ||
    !new RegExp(`^[0-9a-f]{${keyLength * 2}}$`, 'i').test(keyHex ?? '')
  ) {
    return false;
  }

  const actual = await deriveKey(password, Buffer.from(saltHex, 'hex'));
  const expected = Buffer.from(keyHex, 'hex');
  return timingSafeEqual(actual, expected) && storedHash !== null;
}

export function createSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
