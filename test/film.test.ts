import { beforeEach, describe, expect, it, vi } from 'vitest';

// The SDK is mocked: constructing a client never reaches the API. The real error classes stay
// so friendlyError's instanceof checks run as they do in the bot.
vi.mock('@framera/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@framera/sdk')>();
  class Framera {
    constructor() {
      throw new Error('Tests must not create a real Framera client');
    }
  }
  return { ...actual, Framera };
});

const { ContentRefusedError, InsufficientBalanceError, RateLimitError, WaitTimeoutError } = await import('@framera/sdk');
const { filmCommand, makeFilm, readFilmOptions } = await import('../src/film.js');
const { friendlyError } = await import('../src/errors.js');
const { readConfig } = await import('../src/config.js');

const JOB_ID = '3f6c2a8e-1b2c-4d5e-8f90-123456789abc';
const options = { prompt: 'Two friends argue about the last slice of pizza on a rooftop at night.', durationSeconds: 15, resolution: '720p' as const };

function job(overrides: Record<string, unknown> = {}) {
  return {
    id: JOB_ID,
    object: 'job' as const,
    type: 'video' as const,
    status: 'queued' as const,
    model: 'odyssey-1-ultra',
    price: { amount: 1, currency: 'usd' as const },
    outputs: [],
    error: null,
    metadata: {},
    createdAt: '2026-01-01T00:00:00Z',
    completedAt: null,
    ...overrides,
  };
}

function mockFramera() {
  return {
    videos: { create: vi.fn() },
    jobs: { wait: vi.fn() },
  };
}

function mockReplier() {
  return {
    reply: vi.fn().mockResolvedValue(undefined),
    edit: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue(undefined),
  };
}

type Client = Parameters<typeof makeFilm>[0];

let framera: ReturnType<typeof mockFramera>;
let replier: ReturnType<typeof mockReplier>;

beforeEach(() => {
  framera = mockFramera();
  replier = mockReplier();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('/film', () => {
  it('replies, creates the job, waits, then edits the reply with the video link', async () => {
    framera.videos.create.mockResolvedValue(job());
    framera.jobs.wait.mockResolvedValue(
      job({ status: 'succeeded', outputs: [{ type: 'video', url: 'https://cdn.example.com/film.mp4', expiresAt: '2026-01-01T01:00:00Z' }] }),
    );

    const done = await makeFilm(framera as unknown as Client, options, replier, { metadata: { discordUserId: '42' } });

    expect(replier.reply).toHaveBeenCalledWith(expect.stringMatching(/^Making your film…/));
    expect(framera.videos.create).toHaveBeenCalledWith({ ...options, metadata: { discordUserId: '42' } });
    expect(framera.jobs.wait).toHaveBeenCalledWith(JOB_ID, expect.objectContaining({ intervalMs: 10_000 }));
    expect(replier.edit).toHaveBeenLastCalledWith(expect.stringContaining('Your film is ready: https://cdn.example.com/film.mp4'));
    expect(done?.status).toBe('succeeded');
  });

  it('says clearly when the balance is too low, without waiting', async () => {
    framera.videos.create.mockRejectedValue(new InsufficientBalanceError(402, 'insufficient_balance', 'Insufficient balance', { required: 2, available: 1 }));

    const done = await makeFilm(framera as unknown as Client, options, replier);

    expect(done).toBeNull();
    expect(framera.jobs.wait).not.toHaveBeenCalled();
    expect(replier.edit).toHaveBeenCalledWith(expect.stringContaining('balance behind this bot is too low'));
  });

  it('passes on why a film failed', async () => {
    framera.videos.create.mockResolvedValue(job());
    framera.jobs.wait.mockResolvedValue(job({ status: 'failed', error: { code: 'generation_failed', message: 'The film could not be made' } }));

    await makeFilm(framera as unknown as Client, options, replier);

    expect(replier.edit).toHaveBeenLastCalledWith(expect.stringContaining('The film failed: The film could not be made Nothing was charged.'));
  });

  it('gives the job id when the wait times out', async () => {
    framera.videos.create.mockResolvedValue(job());
    framera.jobs.wait.mockRejectedValue(new WaitTimeoutError(0, 'wait_timeout', 'still running'));

    await makeFilm(framera as unknown as Client, options, replier);

    expect(replier.edit).toHaveBeenLastCalledWith(expect.stringContaining(JOB_ID));
  });

  it('posts a new message when the reply can no longer be edited', async () => {
    framera.videos.create.mockResolvedValue(job());
    framera.jobs.wait.mockResolvedValue(job({ status: 'succeeded', outputs: [{ type: 'video', url: 'https://cdn.example.com/film.mp4', expiresAt: null }] }));
    replier.edit.mockRejectedValue(new Error('Invalid Webhook Token'));

    await makeFilm(framera as unknown as Client, options, replier, { mention: '<@42>' });

    expect(replier.send).toHaveBeenCalledWith(expect.stringMatching(/^<@42> Your film is ready/));
  });

  it('edits the reply once when the job starts running', async () => {
    framera.videos.create.mockResolvedValue(job());
    framera.jobs.wait.mockImplementation(async (_id: string, waitOptions: { onUpdate: (j: unknown) => void }) => {
      waitOptions.onUpdate(job({ status: 'running' }));
      waitOptions.onUpdate(job({ status: 'running' }));
      return job({ status: 'cancelled' });
    });

    await makeFilm(framera as unknown as Client, options, replier);

    const running = replier.edit.mock.calls.filter(([text]) => String(text).includes('being made now'));
    expect(running).toHaveLength(1);
    expect(replier.edit).toHaveBeenLastCalledWith(expect.stringContaining('cancelled'));
  });
});

describe('readFilmOptions', () => {
  it('uses the defaults when duration and resolution are left out', () => {
    const read = readFilmOptions({ getString: (name) => (name === 'prompt' ? '  A cat on a piano  ' : null), getInteger: () => null });
    expect(read).toEqual({ prompt: 'A cat on a piano', durationSeconds: 15, resolution: '720p' });
  });

  it('reads the chosen duration and resolution', () => {
    const values: Record<string, string> = { prompt: 'A cat', resolution: '1080p' };
    const read = readFilmOptions({ getString: (name) => values[name] ?? null, getInteger: () => 60 });
    expect(read).toEqual({ prompt: 'A cat', durationSeconds: 60, resolution: '1080p' });
  });
});

describe('the slash command', () => {
  it('has prompt, duration and resolution options', () => {
    const json = filmCommand.toJSON();
    expect(json.name).toBe('film');
    expect(json.options?.map((o) => o.name)).toEqual(['prompt', 'duration', 'resolution']);
  });
});

describe('friendlyError', () => {
  it('explains refusals and rate limits', () => {
    expect(friendlyError(new ContentRefusedError(422, 'content_refused', 'no'))).toMatch(/use rules/);
    expect(friendlyError(new RateLimitError(429, 'rate_limited', 'slow', null, new Headers({ 'retry-after': '12' })))).toMatch(/12 seconds/);
    expect(friendlyError(new Error('boom'))).toBe('Something went wrong making that film.');
  });
});

describe('readConfig', () => {
  it('names the missing variables', () => {
    expect(() => readConfig({ DISCORD_TOKEN: 'x' })).toThrow(/FRAMERA_API_KEY, DISCORD_CLIENT_ID/);
  });

  it('reads an optional guild id', () => {
    const config = readConfig({ FRAMERA_API_KEY: 'k', DISCORD_TOKEN: 't', DISCORD_CLIENT_ID: 'c', DISCORD_GUILD_ID: ' ' });
    expect(config.discordGuildId).toBeUndefined();
  });
});
