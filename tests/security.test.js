import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, signJwt, verifyJwt, verifyPassword } from '../src/utils/security.js';

test('hashPassword and verifyPassword handle valid and invalid passwords', () => {
  const hash = hashPassword('SuperSecret123!');
  assert.notEqual(hash, 'SuperSecret123!');
  assert.equal(verifyPassword('SuperSecret123!', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('signJwt and verifyJwt validate signature and expiration', () => {
  const secret = 'unit-test-secret';
  const token = signJwt({ sub: 42, role: 'student' }, secret, 60);
  const payload = verifyJwt(token, secret);
  assert.equal(payload.sub, 42);
  assert.equal(payload.role, 'student');

  assert.throws(() => verifyJwt(token, 'wrong-secret'), /Invalid signature/);

  const expired = signJwt({ sub: 42 }, secret, -5);
  assert.throws(() => verifyJwt(expired, secret), /Token expired/);
});
