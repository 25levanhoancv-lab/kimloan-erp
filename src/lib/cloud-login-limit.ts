const windowMs = 60_000;
const maxPerAccount = 8;
const maxTotal = 60;

export function createCloudLoginLimiter() {
  let expiresAt = 0;
  let total = 0;
  const attempts = new Map<string, number>();

  return (username: string, now = Date.now()) => {
    if (now >= expiresAt) {
      expiresAt = now + windowMs;
      total = 0;
      attempts.clear();
    }

    const count = attempts.get(username) ?? 0;
    if (count >= maxPerAccount || total >= maxTotal) return false;

    attempts.set(username, count + 1);
    total += 1;
    return true;
  };
}
