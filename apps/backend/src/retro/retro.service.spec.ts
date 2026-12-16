import { RETRO_MAX_NOTE_COMMENTS } from 'shared/retrospective';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ParticipantService } from '../collaboration/participant.service.js';
import {
  InMemoryRetroRoomRepository,
  type StoredRetroNote,
} from './retro-room.repository.js';
import {
  RETRO_LIFETIME_MS,
  RETRO_OFFLINE_RETENTION_MS,
  RetroService,
  type RetroSession,
} from './retro.service.js';
import { retroCommandSchema } from './retro.schema.js';

function createService() {
  return new RetroService(
    new ParticipantService(),
    new InMemoryRetroRoomRepository(),
  );
}

let service: RetroService;
let owner: RetroSession;
let guest: RetroSession;
beforeEach(async () => {
  vi.useFakeTimers();
  service = createService();
  owner = await service.create('Alice', 'Sprint retrospective');
  guest = await service.join(owner.code, 'Bobby');
});
afterEach(() => vi.useRealTimers());
async function add(text = 'Great teamwork') {
  await service.mutate(owner, { type: 'add-note', column: 'went-well', text });
  return (await service.snapshot(owner)).notes.at(-1)!.id;
}

describe('room lifecycle and privacy', () => {
  it('reuses public projections per repository version with private recipient envelopes', async () => {
    await add('Private feedback');
    const first = await service.prepareBroadcast(owner.code);
    const cached = await service.prepareBroadcast(owner.code);
    expect(first.room).toBe(cached.room);
    expect(first.room.notes).toEqual([]);
    expect(first.recipient(owner).notes).toHaveLength(1);
    expect(first.recipient(guest).notes).toEqual([]);
    await service.mutate(owner, { type: 'advance' });
    const revealed = await service.prepareBroadcast(owner.code);
    expect(revealed.version).toBeGreaterThan(first.version);
    expect(revealed.room.notes).toHaveLength(1);
    expect(revealed.recipient(owner).notes).toEqual([]);
    expect(JSON.stringify(revealed.room)).not.toContain(owner.token);
    expect(JSON.stringify(revealed.room)).not.toContain('tokenHash');
  });
  it('publishes only the total of submitted notes during writing', async () => {
    expect((await service.snapshot(guest)).submittedNoteCount).toBe(0);
    const id = await add('Private moderator note');
    await service.mutate(guest, {
      type: 'add-note',
      column: 'ideas',
      text: 'Private participant note',
    });

    const projection = await service.prepareBroadcast(owner.code);
    expect(projection.room.submittedNoteCount).toBe(2);
    expect(projection.room.notes).toEqual([]);
    expect(projection.recipient(guest).notes.map((note) => note.text)).toEqual([
      'Private participant note',
    ]);

    await service.mutate(owner, { type: 'delete-note', id });
    expect((await service.snapshot(guest)).submittedNoteCount).toBe(1);
    await service.mutate(owner, { type: 'advance' });
    expect((await service.snapshot(guest)).submittedNoteCount).toBeUndefined();
  });

  it('shows who has cast a vote without exposing their blind selections', async () => {
    const id = await add();
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, { type: 'toggle-vote', id });
    await service.mutate(guest, { type: 'toggle-ready' });

    const projection = await service.prepareBroadcast(owner.code);
    expect(
      projection.room.members.find(({ id }) => id === guest.id),
    ).toMatchObject({
      ready: true,
      voted: true,
    });
    expect(projection.room.notes[0]).toMatchObject({
      voteCount: null,
      votedBySelf: false,
    });
    expect(projection.room.notes[0]).not.toHaveProperty('voterIds');
    expect(projection.recipient(owner).votedNoteIds).toEqual([]);
    expect(projection.recipient(guest).votedNoteIds).toEqual([id]);

    await service.mutate(guest, { type: 'toggle-vote', id });
    const snapshot = await service.snapshot(owner);
    expect(snapshot.members.find(({ id }) => id === guest.id)).toMatchObject({
      ready: true,
      voted: false,
    });
  });

  it('limits timer changes to moderators and resamples against server time', async () => {
    const start = {
      type: 'phase-timer',
      timer: { action: 'start', seconds: 10 },
    } as const;
    await expect(service.mutate(guest, start)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await service.mutate(owner, start);
    const first = await service.prepareBroadcast(owner.code);
    expect(first.room.phaseTimer).toEqual({
      running: true,
      remainingMs: 10000,
    });

    vi.advanceTimersByTime(1500);
    const fresh = await service.prepareBroadcast(owner.code);
    expect(fresh.version).toBe(first.version);
    expect(fresh.room.phaseTimer).toEqual({ running: true, remainingMs: 8500 });

    await service.mutate(owner, {
      type: 'phase-timer',
      timer: { action: 'pause' },
    });
    vi.advanceTimersByTime(2500);
    expect((await service.snapshot(guest)).phaseTimer).toEqual({
      running: false,
      remainingMs: 8500,
    });
    await service.mutate(owner, {
      type: 'phase-timer',
      timer: { action: 'resume' },
    });
    vi.advanceTimersByTime(8501);
    expect(await service.snapshot(guest)).toMatchObject({
      phase: 'write',
      phaseTimer: { running: false, remainingMs: 0 },
    });

    await service.mutate(owner, {
      type: 'phase-timer',
      timer: { action: 'reset' },
    });
    expect((await service.snapshot(guest)).phaseTimer).toEqual({
      running: false,
      remainingMs: 10000,
    });
    await service.mutate(owner, { type: 'advance' });
    expect((await service.snapshot(guest)).phaseTimer).toBeUndefined();
  });

  it('inspects unknown, malformed, full, closed and expired links without revealing content', async () => {
    const unavailable = (code: string) => ({
      code,
      available: false,
      requiresPassword: false,
    });
    expect(await service.inspect(owner.code)).toEqual({
      code: owner.code,
      available: true,
      requiresPassword: false,
    });
    expect(await service.inspect('missing-room')).toEqual(
      unavailable('missing-room'),
    );
    expect(await service.inspect('not a room')).toEqual(
      unavailable('not a room'),
    );
    for (let i = 0; i < 28; i++) await service.join(owner.code, `Member ${i}`);
    expect(await service.inspect(owner.code)).toEqual(unavailable(owner.code));
    for (let i = 0; i < 4; i++)
      await service.mutate(owner, { type: 'advance' });
    expect(await service.inspect(owner.code)).toEqual(unavailable(owner.code));
    // An unavailable anonymous link still permits an authorized frozen viewer.
    const resumed = await service.resume(owner.code, owner.token);
    expect((await service.snapshot(resumed)).phase).toBe('closed');
    vi.advanceTimersByTime(RETRO_LIFETIME_MS);
    expect(await service.inspect(owner.code)).toEqual(unavailable(owner.code));
  });
  it('recovers stale capacity and names after five minutes while retaining author and owner display', async () => {
    await service.mutate(guest, {
      type: 'add-note',
      column: 'ideas',
      text: 'Original author',
    });
    for (let i = 0; i < 28; i++) await service.join(owner.code, `Member ${i}`);
    await expect(service.join(owner.code, 'Carol')).rejects.toThrow('full');
    for (let i = 0; i < 3; i++)
      await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, {
      type: 'add-action',
      text: 'Follow up',
      owner: { kind: 'participant', participantId: guest.id },
    });
    const expired = vi.fn();
    service.onMemberExpired(expired);
    await service.disconnect(guest);
    vi.advanceTimersByTime(RETRO_OFFLINE_RETENTION_MS - 1);
    await expect(service.join(owner.code, 'Carol')).rejects.toThrow('full');
    await service.disconnect(guest); // Repeated disconnect must not extend the window.
    vi.advanceTimersByTime(1);
    await service.snapshot(owner);
    expect(expired).toHaveBeenCalledWith(owner.code, guest.id);
    await expect(service.resume(guest.code, guest.token)).rejects.toThrow(
      'no longer available',
    );
    const replacement = await service.join(owner.code, 'Bobby');
    expect(replacement.id).not.toBe(guest.id);
    expect((await service.snapshot(owner)).notes[0]).toMatchObject({
      authorId: guest.id,
      authorName: 'Bobby',
      text: 'Original author',
    });
    expect((await service.snapshot(owner)).actions[0].owner).toEqual({
      kind: 'participant',
      participantId: guest.id,
      name: 'Bobby',
    });
  });

  it('cancels stale cleanup on resume and coordinates moderator expiry with recovery', async () => {
    const noteId = await add('Keep identity');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'toggle-vote', id: noteId });
    await service.disconnect(owner);
    vi.advanceTimersByTime(RETRO_OFFLINE_RETENTION_MS - 1);
    await service.resume(owner.code, owner.token);
    vi.advanceTimersByTime(RETRO_OFFLINE_RETENTION_MS);
    expect(
      (await service.snapshot(owner)).members.find(
        (member) => member.id === owner.id,
      )?.moderator,
    ).toBe(true);
    expect((await service.snapshot(owner)).notes[0]).toMatchObject({
      authorId: owner.id,
      votedBySelf: true,
    });
    await service.disconnect(owner);
    vi.advanceTimersByTime(RETRO_OFFLINE_RETENTION_MS);
    expect((await service.snapshot(guest)).members).toHaveLength(1);
    await service.mutate(guest, { type: 'claim-moderator' });
    expect((await service.snapshot(guest)).members[0].moderator).toBe(true);
    await expect(service.resume(owner.code, owner.token)).rejects.toThrow(
      'no longer available',
    );
  });
  it('persists protected-room verification across service instances without exposing verifiers', async () => {
    const repository = new InMemoryRetroRoomRepository();
    const creator = new RetroService(new ParticipantService(), repository);
    const restarted = new RetroService(new ParticipantService(), repository);
    const protectedOwner = await creator.create(
      'Alice',
      'Private retro',
      'correct horse battery staple',
    );

    expect(await creator.inspect(protectedOwner.code)).toEqual({
      code: protectedOwner.code,
      available: true,
      requiresPassword: true,
    });
    const stored = await repository.get(protectedOwner.code);
    expect(stored?.access.requiresPassword).toBe(true);
    expect(stored?.access.digest).toEqual(expect.any(String));
    expect(JSON.stringify(stored)).not.toContain(
      'correct horse battery staple',
    );
    expect(await restarted.snapshot(protectedOwner)).toMatchObject({
      title: 'Private retro',
      requiresPassword: true,
    });
    await expect(
      restarted.join(protectedOwner.code, 'Bobby', 'wrong'),
    ).rejects.toThrow('password');
    const guest = await restarted.join(
      protectedOwner.code,
      'Bobby',
      'correct horse battery staple',
    );
    expect((await restarted.snapshot(guest)).members).toHaveLength(2);
    expect(await restarted.inspect('missing')).toEqual({
      code: 'missing',
      available: false,
      requiresPassword: false,
    });
    expect(await restarted.snapshot(protectedOwner)).not.toHaveProperty(
      'access',
    );
    expect(
      JSON.stringify(await restarted.snapshot(protectedOwner)),
    ).not.toContain('correct horse battery staple');
    creator.onModuleDestroy();
    restarted.onModuleDestroy();
    repository.onModuleDestroy();
  });

  it('keeps rooms isolated, credentials private and snapshots detached', async () => {
    await add();
    const other = await service.create('Carol', 'Other room');
    expect((await service.snapshot(other)).notes).toEqual([]);
    const snapshot = await service.snapshot(owner);
    expect(snapshot.members).toHaveLength(2);
    expect(JSON.stringify(snapshot)).not.toContain('token');
    snapshot.notes[0].text = 'tampered';
    snapshot.members.pop();
    expect((await service.snapshot(owner)).notes[0].text).toBe(
      'Great teamwork',
    );
    expect((await service.snapshot(owner)).members).toHaveLength(2);
    await expect(
      service.snapshot({ ...owner, token: guest.token }),
    ).rejects.toThrow('Join a room');
    await expect(service.resume(other.code, owner.token)).rejects.toThrow(
      'session',
    );
  });

  it('keeps writing private per participant and reveals every note on advance', async () => {
    await add('Owner thought');
    await service.mutate(guest, {
      type: 'add-note',
      column: 'improve',
      text: 'Guest thought',
    });

    expect(
      (await service.snapshot(owner)).notes.map((note) => note.text),
    ).toEqual(['Owner thought']);
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.text),
    ).toEqual(['Guest thought']);

    await service.disconnect(guest);
    await service.resume(guest.code, guest.token);
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.text),
    ).toEqual(['Guest thought']);

    await service.mutate(owner, { type: 'advance' });
    const revealed = ['Owner thought', 'Guest thought'];
    expect(
      (await service.snapshot(owner)).notes.map((note) => note.text),
    ).toEqual(revealed);
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.text),
    ).toEqual(revealed);
  });

  it('reserves names and resumes disconnected members without extending expiry', async () => {
    const expiresAt = (await service.snapshot(owner)).expiresAt;
    await service.disconnect(owner);
    expect((await service.snapshot(guest)).members[0].connected).toBe(false);
    await expect(service.join(owner.code, 'ALICE')).rejects.toThrow(
      'already in use',
    );
    vi.advanceTimersByTime(60_000);
    expect(await service.resume(owner.code, owner.token)).toEqual(owner);
    expect((await service.snapshot(owner)).members[0].connected).toBe(true);
    expect((await service.snapshot(owner)).expiresAt).toBe(expiresAt);
  });

  it('rejects expired rooms immediately and removes them on sweep', async () => {
    vi.advanceTimersByTime(RETRO_LIFETIME_MS);
    await expect(service.join(owner.code, 'Carol')).rejects.toThrow('expired');
    await expect(service.mutate(owner, { type: 'advance' })).rejects.toThrow(
      'expired',
    );
    await expect(service.resume(owner.code, owner.token)).rejects.toThrow(
      'expired',
    );
    expect(await service.sweep()).toEqual([]);
    expect(await service.sweep()).toEqual([]);
    expect(await service.isExpired(owner.code)).toBe(true);
    expect(await createService().isExpired(owner.code)).toBe(true);
  });

  it('bounds room and participant counts', async () => {
    for (let i = 2; i < 30; i++) await service.join(owner.code, `User ${i}`);
    await expect(service.join(owner.code, 'Overflow')).rejects.toThrow('full');
    for (let i = 1; i < 100; i++) await service.create('Alice', `Room ${i}`);
    await expect(service.create('Alice', 'Overflow')).rejects.toThrow('in use');
    vi.advanceTimersByTime(RETRO_LIFETIME_MS);
    expect((await service.create('Alice', 'Fresh')).code).toEqual(
      expect.any(String),
    );
  });
});

describe('retrospective workflow', () => {
  it('bounds note and action storage', async () => {
    for (let i = 0; i < 300; i++)
      await service.mutate(owner, {
        type: 'add-note',
        column: 'ideas',
        text: `Note ${i}`,
      });
    await expect(add()).rejects.toThrow('300-note limit');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    for (let i = 0; i < 100; i++)
      await service.mutate(owner, {
        type: 'add-action',
        text: `Action ${i}`,
        owner: { kind: 'unassigned' },
      });
    await expect(
      service.mutate(owner, {
        type: 'add-action',
        text: 'Overflow',
        owner: { kind: 'unassigned' },
      }),
    ).rejects.toThrow('100-action limit');
    const id = (await service.snapshot(owner)).actions[0].id;
    await expect(
      service.mutate(guest, { type: 'toggle-action', id }),
    ).rejects.toThrow('moderator');
    await expect(
      service.mutate(guest, { type: 'delete-action', id }),
    ).rejects.toThrow('moderator');
    await expect(
      service.mutate(owner, { type: 'toggle-action', id: 'missing' }),
    ).rejects.toThrow('no longer exists');
  });
  it('enforces note authorship, phase permissions and moderator controls', async () => {
    const id = await add();
    await expect(
      service.mutate(guest, { type: 'edit-note', id, text: 'Stolen' }),
    ).rejects.toThrow('own notes');
    await expect(
      service.mutate(guest, { type: 'delete-note', id }),
    ).rejects.toThrow('its author');
    await service.mutate(owner, { type: 'edit-note', id, text: 'Updated' });
    expect((await service.snapshot(owner)).notes[0].text).toBe('Updated');
    await expect(service.mutate(guest, { type: 'advance' })).rejects.toThrow(
      'moderator',
    );
    await expect(
      service.mutate(owner, { type: 'toggle-vote', id }),
    ).rejects.toThrow('vote phase');
    await service.mutate(owner, { type: 'delete-note', id });
    expect((await service.snapshot(owner)).notes).toEqual([]);
    await service.mutate(owner, { type: 'advance' });
    await expect(add()).rejects.toThrow('write phase');
    await expect(
      service.mutate(owner, { type: 'edit-note', id, text: 'Late' }),
    ).rejects.toThrow('write phase');
  });

  it('authorizes moderation, revokes removed sessions, and preserves attribution', async () => {
    const ownerNote = await add('Owner note');
    await service.mutate(guest, {
      type: 'add-note',
      column: 'ideas',
      text: 'Delete after reveal',
    });
    await service.mutate(guest, {
      type: 'add-note',
      column: 'improve',
      text: 'Retain after removal',
    });
    const guestNoteIds = (await service.snapshot(guest)).notes.map(
      (note) => note.id,
    );
    await expect(
      service.mutate(guest, { type: 'delete-note', id: ownerNote }),
    ).rejects.toThrow('its author');
    await expect(
      service.mutate(guest, {
        type: 'remove-member',
        memberId: owner.id,
      }),
    ).rejects.toThrow('moderator');
    await expect(
      service.mutate(owner, {
        type: 'remove-member',
        memberId: owner.id,
      }),
    ).rejects.toThrow('Transfer moderation');

    await service.mutate(owner, { type: 'advance' });
    await expect(
      service.mutate(guest, { type: 'delete-note', id: ownerNote }),
    ).rejects.toThrow('moderator');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, { type: 'toggle-vote', id: ownerNote });
    await service.mutate(guest, { type: 'toggle-vote', id: guestNoteIds[0] });
    await service.mutate(owner, { type: 'delete-note', id: guestNoteIds[0] });
    expect(
      (await service.snapshot(owner)).notes.map((note) => note.id),
    ).not.toContain(guestNoteIds[0]);
    expect(
      (await service.snapshot(guest)).notes.filter((note) => note.votedBySelf),
    ).toHaveLength(1);

    expect(
      await service.mutate(owner, {
        type: 'remove-member',
        memberId: guest.id,
      }),
    ).toEqual({ removedMemberId: guest.id });
    const afterRemoval = await service.snapshot(owner);
    expect(afterRemoval.members.map((member) => member.id)).toEqual([owner.id]);
    expect(
      afterRemoval.notes.find((note) => note.id === guestNoteIds[1]),
    ).toMatchObject({ authorId: guest.id, authorName: 'Bobby' });
    await expect(service.resume(guest.code, guest.token)).rejects.toThrow(
      'session',
    );
    await service.mutate(owner, { type: 'advance' });
    expect(
      (await service.snapshot(owner)).notes.find(
        (note) => note.id === ownerNote,
      )?.voteCount,
    ).toBe(0);
  });

  it('transfers moderation and recovers it only while no moderator is connected', async () => {
    const third = await service.join(owner.code, 'Carol');
    await service.mutate(owner, {
      type: 'transfer-moderator',
      memberId: guest.id,
    });
    expect(
      (await service.snapshot(owner)).members.map(({ id, moderator }) => ({
        id,
        moderator,
      })),
    ).toEqual([
      { id: owner.id, moderator: false },
      { id: guest.id, moderator: true },
      { id: third.id, moderator: false },
    ]);
    await expect(service.mutate(owner, { type: 'advance' })).rejects.toThrow(
      'moderator',
    );
    await expect(
      service.mutate(owner, { type: 'claim-moderator' }),
    ).rejects.toThrow('already connected');

    await service.disconnect(guest);
    await service.mutate(owner, { type: 'claim-moderator' });
    expect(
      (await service.snapshot(owner)).members.filter((item) => item.moderator),
    ).toEqual([expect.objectContaining({ id: owner.id })]);
    await expect(
      service.mutate(third, { type: 'claim-moderator' }),
    ).rejects.toThrow('already connected');
    await expect(
      service.mutate(owner, {
        type: 'transfer-moderator',
        memberId: guest.id,
      }),
    ).rejects.toThrow('currently connected');
    await expect(
      service.mutate(owner, {
        type: 'transfer-moderator',
        memberId: 'missing',
      }),
    ).rejects.toThrow('no longer exists');

    await service.disconnect(owner);
    await service.mutate(third, { type: 'claim-moderator' });
    await service.resume(owner.code, owner.token);
    expect(
      (await service.snapshot(owner)).members.filter((item) => item.moderator),
    ).toEqual([expect.objectContaining({ id: third.id })]);
  });

  it('tracks current-phase readiness across joins, disconnects, and resumes', async () => {
    expect(
      (await service.snapshot(owner)).members.map((member) => member.ready),
    ).toEqual([false, false]);
    await service.mutate(owner, { type: 'toggle-ready' });
    await service.mutate(guest, { type: 'toggle-ready' });
    expect(
      (await service.snapshot(owner)).members.map((member) => member.ready),
    ).toEqual([true, true]);

    await service.disconnect(guest);
    expect((await service.snapshot(owner)).members[1]).toMatchObject({
      connected: false,
      ready: true,
    });
    const late = await service.join(owner.code, 'Carol');
    expect((await service.snapshot(late)).members[2]).toMatchObject({
      connected: true,
      ready: false,
    });
    await service.resume(guest.code, guest.token);
    expect((await service.snapshot(guest)).members[1]).toMatchObject({
      connected: true,
      ready: true,
    });

    await service.mutate(owner, { type: 'advance' });
    expect(
      (await service.snapshot(owner)).members.every((member) => !member.ready),
    ).toBe(true);
    await expect(
      service.mutate(guest, { type: 'toggle-ready' }),
    ).rejects.toThrow('writing or voting');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, { type: 'toggle-ready' });
    expect((await service.snapshot(owner)).members[1].ready).toBe(true);
    await service.mutate(guest, { type: 'toggle-ready' });
    expect((await service.snapshot(owner)).members[1].ready).toBe(false);
    await service.mutate(owner, { type: 'advance' });
    await expect(
      service.mutate(guest, { type: 'toggle-ready' }),
    ).rejects.toThrow('writing or voting');
  });

  it('migrates persisted themes into unnamed stacks and preserves their votes', async () => {
    const repository = new InMemoryRetroRoomRepository();
    const migratingService = new RetroService(
      new ParticipantService(),
      repository,
    );
    const session = await migratingService.create('Carol', 'Legacy room');
    for (const text of ['First legacy note', 'Second legacy note'])
      await migratingService.mutate(session, {
        type: 'add-note',
        column: 'ideas',
        text,
      });
    await repository.update(session.code, (room) => {
      const legacy = room as unknown as {
        groups: { id: string; title: string; voterIds: string[] }[];
        notes: (StoredRetroNote & { groupId: string | null })[];
      };
      legacy.groups = [
        {
          id: 'legacy-theme',
          title: 'Retired theme',
          voterIds: [session.id],
        },
      ];
      legacy.notes = room.notes.map((note) => ({
        ...note,
        groupId: 'legacy-theme',
      }));
      room.phase = 'discuss';
      return { result: undefined };
    });

    const migrated = await migratingService.snapshot(session);
    expect('groups' in migrated).toBe(false);
    expect(migrated.notes.map((note) => note.text)).toEqual([
      'First legacy note',
      'Second legacy note',
    ]);
    expect(migrated.notes.map((note) => note.voteCount)).toEqual([1, 0]);
    expect(migrated.notes.map((note) => note.stackId)).toEqual([
      'legacy-theme',
      'legacy-theme',
    ]);
    migratingService.onModuleDestroy();
    repository.onModuleDestroy();
  });

  it('preserves server lane order through deletion and resume', async () => {
    const ids = [
      await add('First'),
      await add('Second'),
      await add('Third'),
      await add('Fourth'),
    ];
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, {
      type: 'move-note',
      id: ids[2],
      column: 'went-well',
      beforeId: ids[0],
      stackWithId: null,
      moveStack: false,
    });
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.id),
    ).toEqual([ids[2], ids[0], ids[1], ids[3]]);
    await service.mutate(owner, { type: 'delete-note', id: ids[1] });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await service.disconnect(guest);
    await service.resume(guest.code, guest.token);
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.id),
    ).toEqual([ids[2], ids[0], ids[3]]);
  });

  it('creates unnamed stacks and lets participants drag messages in and out', async () => {
    const ids = [await add('One'), await add('Two'), await add('Three')];
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, {
      type: 'move-note',
      id: ids[0],
      column: 'went-well',
      beforeId: null,
      stackWithId: ids[1],
      moveStack: false,
    });
    let arranged = await service.snapshot(owner);
    const stackId = arranged.notes.find((note) => note.id === ids[0])?.stackId;
    expect(stackId).toEqual(expect.any(String));
    expect(arranged.notes.find((note) => note.id === ids[1])?.stackId).toBe(
      stackId,
    );

    await service.mutate(owner, {
      type: 'move-note',
      id: ids[0],
      column: 'ideas',
      beforeId: null,
      stackWithId: null,
      moveStack: false,
    });
    arranged = await service.snapshot(guest);
    expect(arranged.notes.find((note) => note.id === ids[0])).toMatchObject({
      column: 'ideas',
      stackId: null,
    });
    expect(
      arranged.notes.find((note) => note.id === ids[1])?.stackId,
    ).toBeNull();
  });

  it('requires moderator advancement through grouping and prevents voting while arranging', async () => {
    const id = await add();
    const move = {
      type: 'move-note',
      id,
      column: 'ideas',
      beforeId: null,
      stackWithId: null,
      moveStack: false,
    } as const;
    await expect(service.mutate(owner, move)).rejects.toMatchObject({
      code: 'wrong-phase',
    });
    await expect(
      service.mutate(guest, { type: 'advance' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await service.mutate(owner, { type: 'advance' });
    expect((await service.snapshot(guest)).phase).toBe('group');

    await expect(
      service.mutate(guest, { type: 'advance' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.mutate(guest, { type: 'toggle-vote', id }),
    ).rejects.toMatchObject({ code: 'wrong-phase' });
    await expect(
      service.mutate(owner, { type: 'edit-note', id, text: 'New content' }),
    ).rejects.toMatchObject({ code: 'wrong-phase' });
    await service.mutate(guest, move);
    await service.disconnect(guest);
    const resumed = await service.resume(guest.code, guest.token);
    expect(await service.snapshot(resumed)).toMatchObject({
      phase: 'group',
      notes: [{ id, column: 'ideas', voteCount: null }],
    });
    await service.mutate(owner, { type: 'advance' });
    expect((await service.snapshot(guest)).phase).toBe('vote');
    await expect(service.mutate(guest, move)).rejects.toMatchObject({
      code: 'wrong-phase',
    });
  });

  it('keeps every arranged note as an individual voting target', async () => {
    const first = await add('Slow reviews');
    const second = await add('Long feedback loops');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, {
      type: 'move-note',
      id: second,
      column: 'ideas',
      beforeId: null,
      stackWithId: null,
      moveStack: false,
    });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, { type: 'toggle-vote', id: first });
    await service.mutate(guest, { type: 'toggle-vote', id: second });
    expect(
      (await service.snapshot(guest)).notes.filter((note) => note.votedBySelf),
    ).toHaveLength(2);
    await service.disconnect(guest);
    await service.resume(guest.code, guest.token);
    expect(
      (await service.snapshot(guest)).notes.filter((note) => note.votedBySelf),
    ).toHaveLength(2);
    await service.mutate(owner, { type: 'advance' });
    expect(
      (await service.snapshot(owner)).notes.map((note) => note.voteCount),
    ).toEqual([1, 1]);
  });

  it('serializes concurrent lane moves into one convergent room order', async () => {
    const ids = [await add('One'), await add('Two'), await add('Three')];
    await service.mutate(owner, { type: 'advance' });
    const firstMove = {
      type: 'move-note' as const,
      id: ids[0],
      column: 'ideas' as const,
      beforeId: null,
      stackWithId: null,
      moveStack: false,
    };
    await Promise.all([
      service.mutate(guest, firstMove),
      service.mutate(owner, {
        type: 'move-note',
        id: ids[1],
        column: 'ideas',
        beforeId: ids[0],
        stackWithId: null,
        moveStack: false,
      }),
    ]);
    const ownerRoom = await service.snapshot(owner);
    await service.disconnect(guest);
    await service.resume(guest.code, guest.token);
    const guestRoom = await service.snapshot(guest);
    expect(guestRoom.notes).toEqual(ownerRoom.notes);
    expect(
      guestRoom.notes
        .filter((note) => note.column === 'ideas')
        .map((note) => note.id),
    ).toEqual([ids[1], ids[0]]);
    await service.mutate(owner, { type: 'advance' });
    await expect(service.mutate(owner, firstMove)).rejects.toThrow(
      'group phase',
    );
  });

  it('keeps open voting blind and anonymous while preserving own selections', async () => {
    const ids = [
      await add('One'),
      await add('Two'),
      await add('Three'),
      await add('Four'),
    ];
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    for (const id of ids.slice(0, 3))
      await service.mutate(guest, { type: 'toggle-vote', id });
    await expect(
      service.mutate(guest, { type: 'toggle-vote', id: ids[3] }),
    ).rejects.toThrow('three votes');
    await service.mutate(guest, { type: 'toggle-vote', id: ids[0] });
    await service.mutate(guest, { type: 'toggle-vote', id: ids[3] });
    await service.mutate(owner, { type: 'toggle-vote', id: ids[3] });

    const ownerVoting = await service.snapshot(owner);
    const guestVoting = await service.snapshot(guest);
    expect(ownerVoting.notes.every((note) => note.voteCount === null)).toBe(
      true,
    );
    expect(guestVoting.notes.every((note) => note.voteCount === null)).toBe(
      true,
    );
    expect(ownerVoting.notes.map((note) => note.votedBySelf)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(guestVoting.notes.map((note) => note.votedBySelf)).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(JSON.stringify(ownerVoting)).not.toContain('voterIds');
    expect(JSON.stringify(guestVoting)).not.toContain('voterIds');

    await service.disconnect(guest);
    await service.resume(guest.code, guest.token);
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.votedBySelf),
    ).toEqual([false, true, true, true]);

    await service.mutate(owner, { type: 'advance' });
    const discussed = await service.snapshot(owner);
    expect(discussed.notes.map((note) => note.voteCount)).toEqual([0, 1, 1, 2]);
    expect(discussed.notes.every((note) => !note.votedBySelf)).toBe(true);
    expect(JSON.stringify(discussed)).not.toContain('voterIds');
    await expect(
      service.mutate(guest, { type: 'toggle-vote', id: 'missing' }),
    ).rejects.toThrow('vote phase');
  });

  it('edits structured assignments in place and retains removed-owner snapshots', async () => {
    const assignment = {
      kind: 'participant' as const,
      participantId: guest.id,
    };
    await expect(
      service.mutate(owner, {
        type: 'edit-action',
        id: 'missing',
        text: 'New',
        owner: assignment,
      }),
    ).rejects.toThrow('discuss phase');
    for (let i = 0; i < 3; i++)
      await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, {
      type: 'add-action',
      text: 'Original',
      owner: assignment,
    });
    const id = (await service.snapshot(owner)).actions[0].id;
    await service.mutate(owner, { type: 'toggle-action', id });
    const edit = {
      type: 'edit-action' as const,
      id,
      text: 'Corrected',
      owner: assignment,
    };
    await expect(service.mutate(guest, edit)).rejects.toThrow('moderator');
    await expect(
      service.mutate(owner, { ...edit, id: 'missing' }),
    ).rejects.toThrow('no longer exists');
    await expect(
      service.mutate(owner, {
        ...edit,
        owner: { kind: 'participant', participantId: 'missing' },
      }),
    ).rejects.toThrow('owner');
    expect((await service.snapshot(owner)).actions[0].text).toBe('Original');
    await service.mutate(owner, edit);
    expect((await service.snapshot(guest)).actions[0]).toEqual({
      id,
      text: 'Corrected',
      done: true,
      owner: { ...assignment, name: 'Bobby' },
    });
    await service.mutate(owner, { type: 'remove-member', memberId: guest.id });
    await service.mutate(owner, { ...edit, text: 'Still assigned' });
    await service.disconnect(owner);
    await service.resume(owner.code, owner.token);
    expect((await service.snapshot(owner)).actions[0]).toEqual({
      id,
      text: 'Still assigned',
      done: true,
      owner: { ...assignment, name: 'Bobby' },
    });
    await expect(
      service.mutate(owner, {
        type: 'add-action',
        text: 'Invalid',
        owner: assignment,
      }),
    ).rejects.toThrow('owner');
    await service.mutate(owner, {
      ...edit,
      owner: { kind: 'participant', participantId: owner.id },
    });
    expect((await service.snapshot(owner)).actions[0].owner).toEqual({
      kind: 'participant',
      participantId: owner.id,
      name: 'Alice',
    });
    await service.mutate(owner, { ...edit, owner: { kind: 'unassigned' } });
    expect((await service.snapshot(owner)).actions[0]).toMatchObject({
      id,
      done: true,
      owner: { kind: 'unassigned' },
    });
    await expect(service.mutate(owner, edit)).rejects.toThrow('owner');
    await service.mutate(owner, {
      ...edit,
      owner: { kind: 'external', name: 'Platform team' },
    });
    await service.mutate(owner, { type: 'advance' });
    await expect(service.mutate(owner, edit)).rejects.toThrow('read-only');
  });

  it('freezes completion time and membership across disconnect, resume and offline cleanup', async () => {
    await add('Final note');
    for (let i = 0; i < 3; i++)
      await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, {
      type: 'add-action',
      text: 'Final action',
      owner: { kind: 'participant', participantId: guest.id },
    });
    await service.disconnect(guest);
    await service.mutate(owner, { type: 'advance' });
    const final = await service.snapshot(owner);
    expect(final.closedAt).toBe(Date.now());
    expect(final.members[1].connected).toBe(false);
    await service.disconnect(owner);
    await service.resume(guest.code, guest.token);
    vi.advanceTimersByTime(RETRO_OFFLINE_RETENTION_MS + 1);
    await service.resume(owner.code, owner.token);
    expect(await service.snapshot(owner)).toEqual(final);
    expect(await service.snapshot(guest)).toEqual(final);
    await expect(service.join(owner.code, 'Carol')).rejects.toThrow('complete');
    expect(await service.snapshot(owner)).toEqual(final);
  });

  it('links distinct actions to notes and stacks and keeps the references when sources disappear', async () => {
    const first = await add('First note');
    const second = await add('Second note');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, {
      type: 'move-note',
      id: second,
      column: 'went-well',
      beforeId: null,
      stackWithId: first,
      moveStack: false,
    });
    const groupId = (await service.snapshot(owner)).notes[0].stackId!;
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    const linked = {
      type: 'add-action',
      text: 'Try pairing',
      owner: { kind: 'unassigned' },
      source: { kind: 'group', id: groupId },
    } as const;
    await expect(service.mutate(guest, linked)).rejects.toMatchObject({
      code: 'forbidden',
    });
    const outcomes = await Promise.allSettled([
      service.mutate(owner, linked),
      service.mutate(owner, { ...linked, text: 'try  PAIRING' }),
    ]);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    await service.mutate(owner, { ...linked, text: 'Schedule a review' });
    await service.mutate(owner, {
      ...linked,
      source: { kind: 'note', id: second },
    });
    await service.mutate(owner, { type: 'delete-note', id: second });
    const snapshot = await service.snapshot(guest);
    expect(snapshot.notes[0].stackId).toBeNull();
    expect(snapshot.actions.map((action) => action.source)).toEqual([
      { kind: 'group', id: groupId, label: 'First note' },
      { kind: 'group', id: groupId, label: 'First note' },
      { kind: 'note', id: second, label: 'Second note' },
    ]);
    await expect(service.mutate(owner, linked)).rejects.toMatchObject({
      code: 'not-found',
    });
    await service.mutate(owner, { type: 'advance' });
    const resumed = await service.resume(guest.code, guest.token);
    expect((await service.snapshot(resumed)).actions).toEqual(snapshot.actions);
  });

  it('gives a group one vote and one comment thread that survive deletion of a message', async () => {
    const first = await add('First note');
    const second = await add('Second note');
    const third = await add('Third note');
    await service.mutate(owner, { type: 'advance' });
    for (const id of [second, third])
      await service.mutate(owner, {
        type: 'move-note',
        id,
        column: 'went-well',
        beforeId: null,
        stackWithId: first,
        moveStack: false,
      });
    await service.mutate(owner, { type: 'advance' });

    await service.mutate(guest, { type: 'toggle-vote', id: second });
    expect(
      (await service.snapshot(guest)).notes.map((note) => note.votedBySelf),
    ).toEqual([true, false, false]);
    await service.mutate(guest, { type: 'toggle-vote', id: third });
    expect(
      (await service.snapshot(guest)).notes.some((note) => note.votedBySelf),
    ).toBe(false);
    await service.mutate(guest, { type: 'toggle-vote', id: third });
    await service.mutate(owner, { type: 'toggle-vote', id: first });
    await service.mutate(owner, { type: 'advance' });

    await service.mutate(guest, {
      type: 'add-comment',
      noteId: third,
      text: 'One thread',
    });
    const [representative] = (await service.snapshot(owner)).notes;
    expect(representative).toMatchObject({
      id: first,
      voteCount: 2,
      comments: [{ text: 'One thread' }],
    });
    const commentId = representative.comments![0].id;
    await service.mutate(owner, {
      type: 'promote-comment',
      noteId: first,
      id: commentId,
    });

    await service.mutate(owner, { type: 'delete-note', id: first });
    const remaining = await service.snapshot(owner);
    expect(remaining.notes).toMatchObject([
      { id: second, voteCount: 2, comments: [{ id: commentId }] },
      { id: third, voteCount: 0 },
    ]);
    expect(remaining.actions[0].source).toMatchObject({
      id: commentId,
      noteId: second,
    });
  });

  it('enforces comment permissions and preserves promoted actions across source edits and moderation', async () => {
    const noteId = await add();
    const post = {
      type: 'add-comment',
      noteId,
      text: 'Share the playbook',
    } as const;
    await expect(service.mutate(guest, post)).rejects.toMatchObject({
      code: 'wrong-phase',
    });
    for (let i = 0; i < 3; i++)
      await service.mutate(owner, { type: 'advance' });
    await service.mutate(guest, post);
    const comment = (await service.prepareBroadcast(owner.code)).room.notes[0]
      .comments![0];
    expect(comment).toMatchObject({
      authorId: guest.id,
      authorName: 'Bobby',
      text: post.text,
    });
    const edit = {
      type: 'edit-comment',
      noteId,
      id: comment.id,
      text: 'Share the revised playbook',
    } as const;
    const promote = {
      type: 'promote-comment',
      noteId,
      id: comment.id,
    } as const;
    const third = await service.join(owner.code, 'Carol');
    await expect(
      service.mutate(third, { ...promote, type: 'delete-comment' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(service.mutate(owner, edit)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(service.mutate(guest, promote)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await service.mutate(owner, promote);
    await expect(service.mutate(owner, promote)).rejects.toMatchObject({
      code: 'duplicate-action',
    });
    await service.mutate(guest, edit);
    await service.disconnect(guest);
    const resumed = await service.resume(guest.code, guest.token);
    expect(
      (await service.snapshot(resumed)).notes[0].comments![0],
    ).toMatchObject({
      id: comment.id,
      edited: true,
      text: edit.text,
    });
    await service.mutate(owner, { ...promote, type: 'delete-comment' });
    await service.mutate(owner, { type: 'advance' });
    const snapshot = await service.snapshot(owner);
    expect(snapshot.notes[0].comments).toEqual([]);
    expect(snapshot.actions).toEqual([
      {
        id: expect.any(String),
        done: false,
        text: post.text,
        owner: { kind: 'unassigned' },
        source: {
          kind: 'comment',
          id: comment.id,
          noteId,
          label: 'Great teamwork',
          authorName: 'Bobby',
        },
      },
    ]);
    await expect(service.mutate(guest, post)).rejects.toMatchObject({
      code: 'room-closed',
    });
  });

  it('rejects blank or oversized comments and enforces thread capacity', async () => {
    const noteId = await add();
    const post = { type: 'add-comment', noteId, text: 'Follow up' } as const;
    expect(retroCommandSchema.safeParse({ ...post, text: ' ' }).success).toBe(
      false,
    );
    expect(
      retroCommandSchema.safeParse({ ...post, text: 'x'.repeat(501) }).success,
    ).toBe(false);
    for (let i = 0; i < 3; i++)
      await service.mutate(owner, { type: 'advance' });
    for (let i = 0; i < RETRO_MAX_NOTE_COMMENTS; i++)
      await service.mutate(guest, { ...post, text: `Follow up ${i}` });
    await expect(service.mutate(guest, post)).rejects.toMatchObject({
      code: 'capacity',
    });
    expect((await service.snapshot(owner)).notes[0].comments).toHaveLength(
      RETRO_MAX_NOTE_COMMENTS,
    );
  });

  it('captures moderator-owned actions and closes read-only', async () => {
    await expect(
      service.mutate(owner, {
        type: 'add-action',
        text: 'Do it',
        owner: { kind: 'participant', participantId: owner.id },
      }),
    ).rejects.toThrow('discuss phase');
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await service.mutate(owner, { type: 'advance' });
    await expect(
      service.mutate(guest, {
        type: 'add-action',
        text: 'Do it',
        owner: { kind: 'unassigned' },
      }),
    ).rejects.toThrow('moderator');
    await service.mutate(owner, {
      type: 'add-action',
      text: 'Follow up',
      owner: { kind: 'participant', participantId: guest.id },
    });
    const id = (await service.snapshot(owner)).actions[0].id;
    await service.mutate(owner, { type: 'toggle-action', id });
    expect((await service.snapshot(owner)).actions[0]).toMatchObject({
      text: 'Follow up',
      owner: { kind: 'participant', participantId: guest.id, name: 'Bobby' },
      done: true,
    });
    await service.mutate(owner, { type: 'delete-action', id });
    expect((await service.snapshot(owner)).actions).toEqual([]);
    await service.mutate(owner, { type: 'advance' });
    expect((await service.snapshot(owner)).phase).toBe('closed');
    await expect(service.mutate(owner, { type: 'advance' })).rejects.toThrow(
      'read-only',
    );
    await expect(
      service.mutate(owner, {
        type: 'add-note',
        column: 'ideas',
        text: 'Late',
      }),
    ).rejects.toThrow('read-only');
    await expect(service.join(owner.code, 'Carol')).rejects.toThrow(
      'New participants cannot join',
    );
  });
});

it.each([
  null,
  {},
  { type: 'create', name: 'ab', title: 'Room' },
  { type: 'create', name: 'Alice', title: ' ' },
  { type: 'add-note', column: 'wrong', text: 'Hello' },
  { type: 'add-note', column: 'ideas', text: ' ' },
  { type: 'edit-note', id: 'note', text: 'x'.repeat(1001) },
  { type: 'move-note', id: 'note', column: 'ideas' },
  {
    type: 'move-note',
    id: 'note',
    column: 'wrong',
    beforeId: null,
    stackWithId: null,
    moveStack: false,
  },
  { type: 'add-action', text: 'Hello', owner: 'x'.repeat(61) },
  {
    type: 'edit-action',
    id: 'action',
    text: ' ',
    owner: { kind: 'unassigned' },
  },
  { type: 'edit-action', id: '', text: 'Hello', owner: { kind: 'unassigned' } },
  {
    type: 'edit-action',
    id: 'action',
    text: 'Hello',
    owner: { kind: 'participant', participantId: '' },
  },
  {
    type: 'edit-action',
    id: 'action',
    text: 'Hello',
    owner: { kind: 'external', name: ' ' },
  },
  {
    type: 'edit-action',
    id: 'action',
    text: 'Hello',
    owner: { kind: 'external', name: 'x'.repeat(61) },
  },
  { type: 'resume', code: 'room', token: '' },
])('rejects malformed and oversized commands: %j', (command) => {
  expect(retroCommandSchema.safeParse(command).success).toBe(false);
});

it('trims input and rejects untrusted identity fields', () => {
  expect(
    retroCommandSchema.safeParse({
      type: 'join',
      name: ' Alice ',
      code: 'room',
      moderator: true,
    }).success,
  ).toBe(false);
  expect(
    retroCommandSchema.parse({
      type: 'join',
      name: ' Alice ',
      code: 'room',
    }),
  ).toEqual({ type: 'join', name: 'Alice', code: 'room' });
});
