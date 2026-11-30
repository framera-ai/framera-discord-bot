import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { readConfig } from './config.js';
import { filmCommand } from './film.js';

/** Registers /film with Discord. Run it once, and again whenever the command's options change. */
const config = readConfig(process.env, ['discordToken', 'discordClientId']);
const rest = new REST().setToken(config.discordToken);
const body = [filmCommand.toJSON()];

const route = config.discordGuildId
  ? Routes.applicationGuildCommands(config.discordClientId, config.discordGuildId)
  : Routes.applicationCommands(config.discordClientId);

await rest.put(route, { body });
console.log(config.discordGuildId ? `Registered /film in server ${config.discordGuildId}.` : 'Registered /film in every server the bot is in.');
