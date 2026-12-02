import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, claimSeat, connectSeat, disconnectSeat, listPublicRooms, publicState } from './rooms.js';

const listed = (room) => listPublicRooms().some((r) => r.code === room.code);

function hostedRoom(visibility) {
  const room = createRoom(`host-${Math.random()}`, visibility);
  connectSeat(room, 'red', `sock-${room.code}`);
  return room;
}

test('rooms are private unless created as public', () => {
  assert.equal(createRoom('a').visibility, 'private');
  assert.equal(createRoom('b', 'nonsense').visibility, 'private');
  assert.equal(createRoom('c', 'public').visibility, 'public');
});

test('only public rooms with a waiting host are listed', () => {
  const pub = hostedRoom('public');
  const priv = hostedRoom('private');
  assert.ok(listed(pub));
  assert.ok(!listed(priv));
  assert.equal(publicState(pub).visibility, 'public');
});

test('a public room leaves the list once full or when the host leaves', () => {
  const full = hostedRoom('public');
  claimSeat(full, 'guest');
  assert.ok(!listed(full));

  const abandoned = hostedRoom('public');
  disconnectSeat(abandoned, 'red', `sock-${abandoned.code}`);
  assert.ok(!listed(abandoned));
  connectSeat(abandoned, 'red', 'sock-new');
  assert.ok(listed(abandoned), 'listed again when the host comes back');
});

test('newest rooms are listed first and entries expose only code and time', () => {
  const older = hostedRoom('public');
  older.createdAt -= 60_000;
  const newer = hostedRoom('public');
  const codes = listPublicRooms().map((r) => r.code);
  assert.ok(codes.indexOf(newer.code) < codes.indexOf(older.code));
  assert.deepEqual(Object.keys(listPublicRooms()[0]).sort(), ['code', 'createdAt']);
});
