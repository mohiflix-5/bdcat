import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ICE_SERVERS_CONFIG,
  countSharedInterests,
  formatCallDuration,
  getConnectionStatusText,
  pickBestMatch,
  validateReportSubmission,
  type WaitingUserEntry,
} from './webrtcLogic';

test('ICE_SERVERS_CONFIG includes Google public STUN servers', () => {
  const urls = ICE_SERVERS_CONFIG.iceServers?.flatMap((server) =>
    Array.isArray(server.urls) ? server.urls : [server.urls]
  );
  assert.ok(urls?.includes('stun:stun.l.google.com:19302'));
  assert.ok(urls?.includes('stun:stun1.l.google.com:19302'));
});

test('formatCallDuration formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(134), '02:14');
  assert.equal(formatCallDuration(3665), '01:01:05');
  assert.equal(formatCallDuration(-5), '00:00');
});

test('getConnectionStatusText returns expected human-readable strings', () => {
  assert.equal(getConnectionStatusText('searching', 0), 'Looking for someone…');
  assert.equal(getConnectionStatusText('connecting', 0), 'Connecting…');
  assert.equal(getConnectionStatusText('connected', 134), 'Connected • 02:14');
  assert.equal(getConnectionStatusText('partner_left', 42), 'Stranger left');
  assert.equal(getConnectionStatusText('error', 0), 'Connection issue');
});

test('pickBestMatch excludes self and stale entries and prioritizes shared interests', () => {
  const now = 1_700_000_000_000;
  const candidates: WaitingUserEntry[] = [
    {
      uid: 'self',
      interests: ['Music', 'Gaming'],
      status: 'waiting',
      createdAtMs: now - 10_000,
    },
    {
      uid: 'stale-user',
      interests: ['Music', 'Gaming'],
      status: 'waiting',
      createdAtMs: now - 180_000,
    },
    {
      uid: 'already-matched',
      interests: ['Music'],
      status: 'matched',
      createdAtMs: now - 5_000,
    },
    {
      uid: 'no-overlap-older',
      interests: ['Chill'],
      status: 'waiting',
      createdAtMs: now - 20_000,
    },
    {
      uid: 'one-overlap',
      interests: ['Music'],
      status: 'waiting',
      createdAtMs: now - 5_000,
    },
    {
      uid: 'two-overlaps',
      interests: ['Music', 'Gaming'],
      status: 'waiting',
      createdAtMs: now - 2_000,
    },
  ];

  const match = pickBestMatch('self', ['Music', 'Gaming'], candidates, now);
  assert.equal(match?.uid, 'two-overlaps');
});

test('pickBestMatch falls back to oldest waiting user when no interests overlap', () => {
  const now = 1_700_000_000_000;
  const candidates: WaitingUserEntry[] = [
    {
      uid: 'newer',
      interests: ['Late Night'],
      status: 'waiting',
      createdAtMs: now - 2_000,
    },
    {
      uid: 'older',
      interests: ['Chill'],
      status: 'waiting',
      createdAtMs: now - 15_000,
    },
  ];

  const match = pickBestMatch('self', ['Gaming'], candidates, now);
  assert.equal(match?.uid, 'older');
});

test('countSharedInterests is case-insensitive', () => {
  assert.equal(countSharedInterests(['Music', 'Chill'], ['music', 'Gaming']), 1);
  assert.equal(countSharedInterests([], ['Music']), 0);
});

test('validateReportSubmission enforces reason and details for Other', () => {
  assert.equal(validateReportSubmission('', '').valid, false);
  assert.equal(validateReportSubmission('Spam or automated bot', '').valid, true);
  assert.equal(validateReportSubmission('Other', 'hi').valid, false);
  assert.equal(
    validateReportSubmission('Other', 'Repeatedly flashing screen').valid,
    true
  );
});
