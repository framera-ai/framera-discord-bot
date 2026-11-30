import type { Framera, Job, VideoResolution } from '@framera/sdk';
import { WaitTimeoutError } from '@framera/sdk';
import { SlashCommandBuilder } from 'discord.js';
import { friendlyError } from './errors.js';

/** Odyssey 1 Ultra makes films from 5 to 60 seconds, in steps of 5. */
export const DURATIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60] as const;
export const RESOLUTIONS: readonly VideoResolution[] = ['480p', '720p', '1080p'];
export const DEFAULT_DURATION = 15;
export const DEFAULT_RESOLUTION: VideoResolution = '720p';
export const MAX_PROMPT_LENGTH = 2000;

export const filmCommand = new SlashCommandBuilder()
  .setName('film')
  .setDescription('Make an AI film from a prompt')
  .addStringOption((option) =>
    option.setName('prompt').setDescription('What happens in the film: who, where, what they do and say').setRequired(true).setMaxLength(MAX_PROMPT_LENGTH),
  )
  .addIntegerOption((option) =>
    option
      .setName('duration')
      .setDescription(`Length in seconds (default ${DEFAULT_DURATION})`)
      .addChoices(...DURATIONS.map((s) => ({ name: `${s} seconds`, value: s }))),
  )
  .addStringOption((option) =>
    option
      .setName('resolution')
      .setDescription(`Resolution (default ${DEFAULT_RESOLUTION})`)
      .addChoices(...RESOLUTIONS.map((r) => ({ name: r, value: r }))),
  );

export interface FilmOptions {
  prompt: string;
  durationSeconds: number;
  resolution: VideoResolution;
}

/** The parts of a slash command interaction /film reads. */
export interface FilmCommandOptions {
  getString(name: string, required?: boolean): string | null;
  getInteger(name: string, required?: boolean): number | null;
}

export function readFilmOptions(options: FilmCommandOptions): FilmOptions {
  const resolution = options.getString('resolution') ?? DEFAULT_RESOLUTION;
  return {
    prompt: (options.getString('prompt', true) ?? '').trim(),
    durationSeconds: options.getInteger('duration') ?? DEFAULT_DURATION,
    resolution: (RESOLUTIONS as readonly string[]).includes(resolution) ? (resolution as VideoResolution) : DEFAULT_RESOLUTION,
  };
}

/** How the command talks back. In the bot these wrap the interaction; in tests they are mocks. */
export interface Replier {
  /** The first answer. */
  reply(text: string): Promise<unknown>;
  /** Changes that answer. Discord allows this for 15 minutes. */
  edit(text: string): Promise<unknown>;
  /** A new message in the channel, for when the film outlasts the 15 minutes. */
  send?(text: string): Promise<unknown>;
}

export type FilmClient = Pick<Framera, 'videos' | 'jobs'>;

export interface MakeFilmSettings {
  /** How often jobs.wait polls. */
  intervalMs?: number;
  /** How long jobs.wait waits before giving up. */
  timeoutMs?: number;
  /** Who asked, as a Discord mention, for the fallback message. */
  mention?: string;
  /** Saved on the job, e.g. the Discord user and channel. */
  metadata?: Record<string, string>;
}

const quote = (prompt: string) => `> ${prompt.length > 300 ? `${prompt.slice(0, 300)}…` : prompt}`;

/** /film: reply, create the job, wait for it, then edit the reply with the video link (or what went wrong). */
export async function makeFilm(framera: FilmClient, options: FilmOptions, replier: Replier, settings: MakeFilmSettings = {}): Promise<Job | null> {
  const header = `${quote(options.prompt)}\n${options.durationSeconds} s · ${options.resolution}`;
  await replier.reply(`Making your film…\n${header}`);

  const deliver = async (text: string) => {
    try {
      await replier.edit(text);
    } catch (err) {
      // The interaction token lasts 15 minutes; after that, post a new message instead.
      if (!replier.send) throw err;
      await replier.send(settings.mention ? `${settings.mention} ${text}` : text);
    }
  };

  let job: Job;
  try {
    job = await framera.videos.create({
      prompt: options.prompt,
      durationSeconds: options.durationSeconds,
      resolution: options.resolution,
      metadata: settings.metadata,
    });
  } catch (err) {
    console.error('videos.create failed', err);
    await deliver(`${friendlyError(err)}\n${header}`);
    return null;
  }

  let lastStatus = job.status;
  try {
    const done = await framera.jobs.wait(job.id, {
      intervalMs: settings.intervalMs ?? 10_000,
      timeoutMs: settings.timeoutMs ?? 45 * 60_000,
      onUpdate: (update) => {
        if (update.status === 'running' && lastStatus !== 'running') {
          void replier.edit(`Making your film… it is being made now.\n${header}`).catch(() => undefined);
        }
        lastStatus = update.status;
      },
    });

    const url = done.outputs.find((output) => output.type === 'video')?.url;
    if (done.status === 'succeeded' && url) {
      await deliver(`Your film is ready: ${url}\n${header}\n-# The link works for an hour.`);
    } else if (done.status === 'cancelled') {
      await deliver(`The film was cancelled. Nothing was charged.\n${header}`);
    } else {
      await deliver(`The film failed${done.error ? `: ${done.error.message}` : '.'} Nothing was charged.\n${header}`);
    }
    return done;
  } catch (err) {
    console.error(`jobs.wait failed for ${job.id}`, err);
    const extra = err instanceof WaitTimeoutError ? ` Job id: \`${job.id}\`` : '';
    await deliver(`${friendlyError(err)}${extra}\n${header}`);
    return null;
  }
}
