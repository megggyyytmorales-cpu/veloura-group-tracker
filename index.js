
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  EmbedBuilder
} = require("discord.js");

const fs = require("node:fs");
require("dotenv").config();

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const GROUPS = [
  { id: 35701074, name: "Community 1" },
  { id: 1027977843, name: "Community 2" },
  { id: 35563001, name: "Community 3" },
  { id: 1026668273, name: "Community 4" },
  { id: 213719088, name: "Community 5" }
];

const ELIGIBILITY_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;
const DB_FILE = "./tracker-data.json";

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveData(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

async function getRobloxUserId(username) {
  const response = await fetch(
    "https://users.roblox.com/v1/usernames/users",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        usernames: [username],
        excludeBannedUsers: false
      })
    }
  );

  if (!response.ok) throw new Error("Roblox username lookup failed.");

  const result = await response.json();
  return result.data?.[0] || null;
}

async function getMemberships(userId) {
  const response = await fetch(
    `https://groups.roblox.com/v2/users/${userId}/groups/roles`
  );

  if (!response.ok) throw new Error("Roblox group check failed.");

  const result = await response.json();
  return new Set((result.data || []).map(item => item.group.id));
}

const checkCommand = new SlashCommandBuilder()
  .setName("check")
  .setDescription("Check Roblox group eligibility")
  .addStringOption(option =>
    option
      .setName("username")
      .setDescription("Roblox username")
      .setRequired(true)
  );

client.once("ready", async () => {
  console.log(`Online as ${client.user.tag}`);

  await client.application.commands.set([
    checkCommand.toJSON()
  ]);

  console.log("Slash command registered.");
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "check") return;

  await interaction.deferReply();

  try {
    const username = interaction.options.getString("username");
    const user = await getRobloxUserId(username);

    if (!user) {
      return interaction.editReply(
        `❌ Roblox user "${username}" was not found.`
      );
    }

    const memberships = await getMemberships(user.id);
    const data = loadData();
    const key = String(user.id);
    const now = Date.now();

    if (!data[key]) data[key] = { groups: {} };

    let joinedCount = 0;
    let eligible = true;

    const lines = GROUPS.map(group => {
      if (!memberships.has(group.id)) {
        eligible = false;
        return `❌ **${group.name}:** NOT JOINED`;
      }

      joinedCount++;

      if (!data[key].groups[group.id]) {
        data[key].groups[group.id] = now;
      }

      const firstSeen = data[key].groups[group.id];
      const daysPassed = Math.floor((now - firstSeen) / DAY);
      const daysLeft = Math.max(0, ELIGIBILITY_DAYS - daysPassed);

      if (daysLeft > 0) eligible = false;

      return daysLeft === 0
        ? `✅ **${group.name}:** JOINED — Eligible`
        : `✅ **${group.name}:** JOINED — ${daysLeft} days left`;
    });

    saveData(data);

    const embed = new EmbedBuilder()
      .setColor(eligible ? 0x2ecc71 : 0xe67e22)
      .setTitle("୨ৎ Veloura Group Tracker ♡")
      .setDescription(
        `**Roblox User:** ${user.name}\n` +
        `**Account:** [View Profile](https://www.roblox.com/users/${user.id}/profile)\n\n` +
        `**Group Progress:** ${joinedCount}/5\n\n` +
        lines.join("\n\n") +
        `\n\n**STATUS:** ${eligible ? "✅ ELIGIBLE" : "⏳ NOT YET ELIGIBLE"}`
      )
      .setFooter({
        text: "Veloura Bux • Eligibility Tracker"
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

  } catch (error) {
    console.error(error);
    await interaction.editReply(
      "⚠️ Unable to check Roblox right now. Please try again later."
    );
  }
});

client.login(process.env.DISCORD_TOKEN);
      
