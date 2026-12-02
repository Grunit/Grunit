import test from "node:test";
import assert from "node:assert/strict";
import {createPairingAuthority, createPairingProof} from "./host-pairing.js";

const secret = "test-only-secret-with-at-least-32-bytes";

test("pairing issues a one-time challenge and creates an authenticated session", () => {
  let time = 1_000;
  const authority = createPairingAuthority({secret, now: () => time});
  const challenge = authority.issueChallenge("android-device-1");
  const proof = createPairingProof(secret, challenge, "android-device-1");
  const session = authority.verifyAndCreateSession({...challenge, clientId: "android-device-1", proof});
  assert.ok(session);
  assert.equal(authority.authenticate(session.sessionId, session.token), true);
  assert.equal(authority.authenticate(session.sessionId, "wrong-token"), false);
  assert.equal(authority.verifyAndCreateSession({...challenge, clientId: "android-device-1", proof}), null);
});

test("pairing rejects expired, altered, wrong-client and invalid proofs", () => {
  let time = 10_000;
  const authority = createPairingAuthority({secret, now: () => time, challengeTtlMs: 100});
  const expired = authority.issueChallenge("device-a");
  time += 101;
  assert.equal(authority.verifyAndCreateSession({...expired, clientId: "device-a", proof: createPairingProof(secret, expired, "device-a")}), null);

  const altered = authority.issueChallenge("device-a");
  const proof = createPairingProof(secret, altered, "device-a");
  assert.equal(authority.verifyAndCreateSession({...altered, clientId: "device-b", proof}), null);

  const invalid = authority.issueChallenge("device-a");
  assert.equal(authority.verifyAndCreateSession({...invalid, clientId: "device-a", proof: "0".repeat(64)}), null);
});

test("sessions expire and can be revoked", () => {
  let time = 50_000;
  const authority = createPairingAuthority({secret, now: () => time, sessionTtlMs: 500});
  const challenge = authority.issueChallenge("desktop-host");
  const session = authority.verifyAndCreateSession({
    ...challenge,
    clientId: "desktop-host",
    proof: createPairingProof(secret, challenge, "desktop-host")
  });
  assert.equal(authority.authenticate(session.sessionId, session.token), true);
  assert.equal(authority.revoke(session.sessionId), true);
  assert.equal(authority.authenticate(session.sessionId, session.token), false);
  assert.equal(authority.revoke(session.sessionId), false);

  const expiringChallenge = authority.issueChallenge("desktop-host");
  const expiringSession = authority.verifyAndCreateSession({
    ...expiringChallenge,
    clientId: "desktop-host",
    proof: createPairingProof(secret, expiringChallenge, "desktop-host")
  });
  assert.ok(expiringSession);
  time += 500;
  assert.equal(authority.authenticate(expiringSession.sessionId, expiringSession.token), false);
});

test("invalid secrets and identifiers are rejected", () => {
  assert.throws(() => createPairingAuthority({secret: "short"}), /32 bytes/);
  const authority = createPairingAuthority({secret});
  assert.throws(() => authority.issueChallenge("not a valid client id!"), /client id/);
});


test("invalid proof attempts are bounded and do not immediately lock out a valid device", () => {
  const authority = createPairingAuthority({secret});
  const challenge = authority.issueChallenge("trusted-phone");
  const badProof = "0".repeat(64);
  assert.equal(authority.verifyAndCreateSession({...challenge, clientId: "trusted-phone", proof: badProof}), null);
  const goodProof = createPairingProof(secret, challenge, "trusted-phone");
  const session = authority.verifyAndCreateSession({...challenge, clientId: "trusted-phone", proof: goodProof});
  assert.ok(session);
  assert.equal(authority.authenticate(session.sessionId, session.token), true);
});

test("pairing challenge is discarded after five invalid proofs", () => {
  const authority = createPairingAuthority({secret});
  const challenge = authority.issueChallenge("trusted-phone");
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(authority.verifyAndCreateSession({...challenge, clientId: "trusted-phone", proof: "0".repeat(64)}), null);
  }
  const goodProof = createPairingProof(secret, challenge, "trusted-phone");
  assert.equal(authority.verifyAndCreateSession({...challenge, clientId: "trusted-phone", proof: goodProof}), null);
});

test("challenge and session registries remain within configured bounds", () => {
  const authority = createPairingAuthority({secret, maxChallenges: 2, maxSessions: 1});
  const first = authority.issueChallenge("phone-one");
  const second = authority.issueChallenge("phone-two");
  const third = authority.issueChallenge("phone-three");
  const proofFor = (challenge, clientId) => createPairingProof(secret, challenge, clientId);

  assert.equal(authority.verifyAndCreateSession({
    ...first, clientId: "phone-one", proof: proofFor(first, "phone-one")
  }), null);

  const sessionA = authority.verifyAndCreateSession({
    ...second, clientId: "phone-two", proof: proofFor(second, "phone-two")
  });
  assert.ok(sessionA);
  assert.equal(authority.authenticate(sessionA.sessionId, sessionA.token), true);

  const sessionB = authority.verifyAndCreateSession({
    ...third, clientId: "phone-three", proof: proofFor(third, "phone-three")
  });
  assert.ok(sessionB);
  assert.equal(authority.authenticate(sessionA.sessionId, sessionA.token), false);
  assert.equal(authority.authenticate(sessionB.sessionId, sessionB.token), true);
});

