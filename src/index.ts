import 'dotenv/config';
import { Framera } from '@framera/sdk';
import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { readConfig } from './config.js';
import { makeFilm, readFilmOptions } from './film.js';

const config = readConfig();
const framera = new Framera({ apiKey: config.frameraApiKey });
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (ready) => {
  console.log(`Logged in as ${ready.user.tag}. /film is ready.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'film') return;

  const options = readFilmOptions(interaction.options);
  if (!options.prompt) {
    await interaction.reply({ content: 'Write a prompt for your film.', flags: MessageFlags.Ephemeral });
    return;
  }

  const channel = interaction.channel;
  try {
    await makeFilm(
      framera,
      options,
      {
        reply: (text) => interaction.reply(text),
        edit: (text) => interaction.editReply(text),
        send: channel?.isSendable() ? (text) => channel.send(text) : undefined,
      },
      {
        mention: `<@${interaction.user.id}>`,
        metadata: { discordUserId: interaction.user.id, discordChannelId: interaction.channelId },
      },
    );
  } catch (err) {
    console.error('/film failed', err);
  }
});

client.login(config.discordToken).catch((err) => {
  console.error('Could not log in to Discord. Check DISCORD_TOKEN.', err);
  process.exit(1);
});
