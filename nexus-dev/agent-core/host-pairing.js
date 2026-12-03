import {createHash, createHmac, randomBytes, randomUUID, timingSafeEqual} from "node:crypto";

const CLIENT_ID = /^[A-Za-z0-9._-]{1,80}$/;
const NONCE = /^[a-f0-9]{64}$/;
const PROOF = /^[a-f0-9]{64}$/;

function asSecret(secret) {
  const value = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(String(secret ?? ""), "utf8");
  if (value.length < 32) throw new TypeError("Pairing secret must contain at least 32 bytes");
  return value;
}

function payload(challenge, clientId) {
  return `nexus-host-pairing-v1\n${challenge.nonce}\n${challenge.expiresAt}\n${clientId}`;
}

export function createPairingProof(secret, challenge, clientId) {
  const key = asSecret(secret);
  if (!challenge || !NONCE.test(challenge.nonce) || !Number.isSafeInteger(challenge.expiresAt) || !CLIENT_ID.test(clientId)) {
    throw new TypeError("Invalid pairing challenge or client id");
  }
  return createHmac("sha256", key).update(payload(challenge, clientId)).digest("hex");
}

export function createPairingAuthority({
  secret,
  now = Date.now,
  challengeTtlMs = 60_000,
  sessionTtlMs = 8 * 60 * 60_000,
  maxChallenges = 256,
  maxSessions = 128
} = {}) {
  const key = asSecret(secret);
  if (typeof now !== "function") throw new TypeError("now must be a function");
  if (!Number.isSafeInteger(challengeTtlMs) || challengeTtlMs < 1 || challengeTtlMs > 5 * 60_000) throw new RangeError("Invalid challenge TTL");
  if (!Number.isSafeInteger(sessionTtlMs) || sessionTtlMs < 1 || sessionTtlMs > 24 * 60 * 60_000) throw new RangeError("Invalid session TTL");
  if (!Number.isSafeInteger(maxChallenges) || maxChallenges < 1 || maxChallenges > 4096) throw new RangeError("Invalid challenge limit");
  if (!Number.isSafeInteger(maxSessions) || maxSessions < 1 || maxSessions > 1024) throw new RangeError("Invalid session limit");

  const challenges = new Map();
  const sessions = new Map();

  function prune() {
    const time = now();
    for (const [nonce, item] of challenges) if (item.expiresAt <= time) challenges.delete(nonce);
    for (const [id, item] of sessions) if (item.expiresAt <= time) sessions.delete(id);
  }

  function issueChallenge(clientId) {
    if (!CLIENT_ID.test(clientId)) throw new TypeError("Invalid client id");
    prune();
    while (challenges.size >= maxChallenges) challenges.delete(challenges.keys().next().value);
    const challenge = {nonce: randomBytes(32).toString("hex"), expiresAt: now() + challengeTtlMs};
    challenges.set(challenge.nonce, {...challenge, clientId, failedAttempts: 0});
    return Object.freeze({...challenge});
  }

  function verifyAndCreateSession({nonce, expiresAt, clientId, proof} = {}) {
    if (typeof nonce !== "string" || !NONCE.test(nonce) || !Number.isSafeInteger(expiresAt) ||
        !CLIENT_ID.test(clientId) || typeof proof !== "string" || !PROOF.test(proof)) return null;

    const saved = challenges.get(nonce);
    if (!saved || saved.clientId !== clientId || saved.expiresAt !== expiresAt) return null;
    if (saved.expiresAt <= now()) {
      challenges.delete(nonce);
      return null;
    }

    const expected = Buffer.from(createPairingProof(key, {nonce, expiresAt}, clientId), "hex");
    const supplied = Buffer.from(proof, "hex");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      saved.failedAttempts += 1;
      if (saved.failedAttempts >= 5) challenges.delete(nonce);
      return null;
    }
    challenges.delete(nonce); // Consume only after a valid proof; cap invalid attempts to prevent guessing.

    prune();
    while (sessions.size >= maxSessions) sessions.delete(sessions.keys().next().value);
    const sessionId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest();
    const sessionExpiresAt = now() + sessionTtlMs;
    sessions.set(sessionId, {clientId, tokenHash, expiresAt: sessionExpiresAt});
    return Object.freeze({sessionId, token, clientId, expiresAt: sessionExpiresAt});
  }

  function authenticate(sessionId, token) {
    if (typeof sessionId !== "string" || typeof token !== "string" || token.length > 128) return false;
    prune();
    const session = sessions.get(sessionId);
    if (!session) return false;
    const candidate = createHash("sha256").update(token).digest();
    return timingSafeEqual(session.tokenHash, candidate);
  }

  function revoke(sessionId) {
    return sessions.delete(sessionId);
  }

  return Object.freeze({issueChallenge, verifyAndCreateSession, authenticate, revoke});
}
