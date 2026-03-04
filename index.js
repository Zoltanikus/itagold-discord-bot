import { Client, GatewayIntentBits } from 'discord.js';

/* ── Config ── */
const DISCORD_TOKEN    = process.env.DISCORD_TOKEN;
const BOT_SECRET       = process.env.BOT_SECRET;
const API_URL          = process.env.API_URL || 'https://itagold.net/api/discord/voice';
const GUILD_ID         = process.env.GUILD_ID || '1343935062835728444';

if (!DISCORD_TOKEN || !BOT_SECRET) {
  console.error('Missing DISCORD_TOKEN or BOT_SECRET env vars');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

/* ── Collect voice state and push to API ── */
async function pushVoiceState() {
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) { console.warn('Guild not found:', GUILD_ID); return; }

  const channels = [];
  for (const [, channel] of guild.channels.cache) {
    if (channel.type !== 2) continue; // 2 = GuildVoice
    const members = [];
    for (const [, member] of channel.members) {
      const user = member.user;
      const avatarURL = user.displayAvatarURL({ size: 64, format: 'png' });
      members.push({
        id: user.id,
        username: member.displayName || user.username,
        avatar: avatarURL,
      });
    }
    if (members.length > 0) {
      channels.push({ id: channel.id, name: channel.name, members });
    }
  }

  const payload = { channels, guild: guild.name, ts: Date.now() };

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${BOT_SECRET}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) console.warn('API push failed:', res.status, await res.text());
    else console.log(`[${new Date().toLocaleTimeString()}] Pushed: ${channels.length} channel(s), ${channels.reduce((s, c) => s + c.members.length, 0)} member(s)`);
  } catch (e) {
    console.error('API push error:', e.message);
  }
}

/* ── Events ── */
client.on('ready', () => {
  console.log(`Bot connected as ${client.user.tag}`);
  pushVoiceState();
});

client.on('voiceStateUpdate', () => {
  // Small debounce: wait 1s before pushing to batch rapid changes
  clearTimeout(client._pushTimer);
  client._pushTimer = setTimeout(pushVoiceState, 1000);
});

// Heartbeat: push every 60s even without changes (keeps data fresh)
setInterval(pushVoiceState, 60_000);

/* ── Login ── */
client.login(DISCORD_TOKEN).catch(e => {
  console.error('Login failed:', e.message);
  process.exit(1);
});
