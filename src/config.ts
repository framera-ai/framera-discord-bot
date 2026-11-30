export interface Config {
  frameraApiKey: string;
  discordToken: string;
  discordClientId: string;
  /** Register /film in this server only (instant). Empty: register it in every server the bot is in. */
  discordGuildId: string | undefined;
}

/** Reads the settings from the environment and says which ones are missing. */
export function readConfig(env: NodeJS.ProcessEnv = process.env, needs: (keyof Config)[] = ['frameraApiKey', 'discordToken', 'discordClientId']): Config {
  const config: Config = {
    frameraApiKey: env.FRAMERA_API_KEY?.trim() ?? '',
    discordToken: env.DISCORD_TOKEN?.trim() ?? '',
    discordClientId: env.DISCORD_CLIENT_ID?.trim() ?? '',
    discordGuildId: env.DISCORD_GUILD_ID?.trim() || undefined,
  };
  const names: Record<keyof Config, string> = {
    frameraApiKey: 'FRAMERA_API_KEY',
    discordToken: 'DISCORD_TOKEN',
    discordClientId: 'DISCORD_CLIENT_ID',
    discordGuildId: 'DISCORD_GUILD_ID',
  };
  const missing = needs.filter((key) => !config[key]).map((key) => names[key]);
  if (missing.length) throw new Error(`Set ${missing.join(', ')} in .env (see .env.example).`);
  return config;
}
