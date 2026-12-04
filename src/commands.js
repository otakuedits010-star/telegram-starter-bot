import fs from "node:fs/promises";
import { InlineKeyboard } from "grammy";

const DATABASE = "/data/catalogue.json";

async function ensureDatabase() {
  await fs.mkdir("/data", { recursive: true });
  try {
    await 
fs.access(DATABASE);
  } catch {
    await fs.writeFile(DATABASE, "[]", "utf8");
  }
}

async function loadCatalogue() {
  await ensureDatabase();
  try {
    const raw = await fs.readFile(DATABASE, 
"utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("Could not read catalogue:", error);
    return [];
  }
}

async function saveCatalogue(items) 
{
  await ensureDatabase();
  await fs.writeFile(DATABASE, JSON.stringify(items, null, 2), "utf8");
}

function parseCaption(caption = "") {
  const parts = caption.split("|").map(part => part.trim());
  if (parts.length < 3 || 
!parts[0]) return null;

  const seasonMatch = parts[1].match(/season\s*0*(\d+)/i);
  const episodeMatch = parts[2].match(/episode\s*0*(\d+)/i);
  if (!seasonMatch || !episodeMatch) return null;

  return {
    anime: parts[0],
    season: `Season 
${seasonMatch[1].padStart(2, "0")}`,
    episode: `Episode ${episodeMatch[1].padStart(2, "0")}`
  };
}

function getDetails(item) {
  if (item && item.anime && item.season && item.episode) {
    return {
      anime: 
String(item.anime),
      season: String(item.season),
      episode: String(item.episode)
    };
  }
  return parseCaption(item?.caption || "");
}

function buildTree(items) {
  const animeMap = new 
Map();

  for (const item of items) {
    const details = getDetails(item);
    if (!details) continue;

    const animeKey = details.anime.toLowerCase();
    if (!animeMap.has(animeKey)) {
      animeMap.set(animeKey, 
{ name: details.anime, seasons: new Map() });
    }

    const anime = animeMap.get(animeKey);
    const seasonKey = details.season.toLowerCase();
    if (!anime.seasons.has(seasonKey)) {
      anime.seasons.set(seasonKey, { name: 
details.season, episodes: [] });
    }

    const season = anime.seasons.get(seasonKey);
    const episodeKey = details.episode.toLowerCase();
    if (!season.episodes.some(entry => entry.name.toLowerCase() === episodeKey)) 
{
      season.episodes.push({ name: details.episode });
    }
  }

  return [...animeMap.values()]
    .map(anime => ({
      name: anime.name,
      seasons: [...anime.seasons.values()]
        .sort((a, b) => 
a.name.localeCompare(b.name))
        .map(season => ({
          name: season.name,
          episodes: season.episodes.sort((a, b) => a.name.localeCompare(b.name))
        }))
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function mainMenuKeyboard() {
  return new InlineKeyboard()
    .text("📚 View Catalogue", "catalogue")
    .row()
    .text("🔎 Search Anime", "search")
    .row()
    .text("ℹ️ Help", "help");
}

async function showAnimeMenu(ctx, edit = false) {
  const animeList = buildTree(await loadCatalogue());
  if (animeList.length === 0) {
    const message = "📚 The catalogue is empty right now.";
    if (edit) await ctx.editMessageText(message, { reply_markup: 
mainMenuKeyboard() });
    else await ctx.reply(message, { reply_markup: mainMenuKeyboard() });
    return;
  }

  const keyboard = new InlineKeyboard();
  animeList.forEach((anime, index) => {
    keyboard.text(`🎌 ${anime.name}`.slice(0, 
60), `anime:${index}`).row();
  });
  keyboard.text("🏠 Main Menu", "home");

  const message = "📚 ANIME CATALOGUE\n\nChoose an anime:";
  if (edit) await ctx.editMessageText(message, { reply_markup: keyboard });
  else await 
ctx.reply(message, { reply_markup: keyboard });
}

async function showSeasonMenu(ctx, animeIndex) {
  const animeList = buildTree(await loadCatalogue());
  const anime = animeList[animeIndex];
  if (!anime) {
    await 
ctx.editMessageText("Anime not found. Please open the catalogue again.");
    return;
  }

  const keyboard = new InlineKeyboard();
  anime.seasons.forEach((season, seasonIndex) => {
    keyboard.text(`📂 ${season.name}`, 
`season:${animeIndex}:${seasonIndex}`).row();
  });
  keyboard.text("⬅️ Back to Catalogue", "catalogue").row();
  keyboard.text("🏠 Main Menu", "home");

  await ctx.editMessageText(`🎌 ${anime.name}\n\nChoose a season:`, {
    reply_markup: keyboard
  
});
}

async function showEpisodeMenu(ctx, animeIndex, seasonIndex) {
  const animeList = buildTree(await loadCatalogue());
  const anime = animeList[animeIndex];
  const season = 
anime?.seasons[seasonIndex];
  if (!anime || !season) {
    await ctx.editMessageText("Season not found. Please open the catalogue again.");
    return;
  }

  const keyboard = new InlineKeyboard();
  season.episodes.forEach((episode, episodeIndex) => 
{
    keyboard.text(`▶️ ${episode.name}`, `episode:${animeIndex}:${seasonIndex}:${episodeIndex}`).row();
  });
  keyboard.text("⬅️ Back to Seasons", `anime:${animeIndex}`).row();
  keyboard.text("🏠 Main Menu", "home");

  await 
ctx.editMessageText(`🎌 ${anime.name}\n📂 ${season.name}\n\nChoose an episode:`, {
    reply_markup: keyboard
  });
}

async function showEpisodeDetails(ctx, animeIndex, seasonIndex, episodeIndex) {
  const animeList = buildTree(await 
loadCatalogue());
  const anime = animeList[animeIndex];
  const season = anime?.seasons[seasonIndex];
  const episode = season?.episodes[episodeIndex];
  if (!anime || !season || !episode) {
    await ctx.editMessageText("Episode not found. Please open the catalogue 
again.");
    return;
  }

  const keyboard = new InlineKeyboard()
    .text("⬅️ Back to Episodes", `season:${animeIndex}:${seasonIndex}`)
    .row()
    .text("📚 Catalogue", "catalogue")
    .text("🏠 Home", 
"home");

  await ctx.editMessageText(
    `🎌 ${anime.name}\n📂 ${season.name}\n🎬 ${episode.name}\n\n✅ This episode is listed in the catalogue.`,
    { reply_markup: keyboard }
  );
}

export async function 
registerCommands(bot) {
  await ensureDatabase();

  bot.command("start", async ctx => {
    await ctx.reply(
      "🎌 WELCOME TO ANIME VAULT!\n\nExplore the anime catalogue.\n\nChoose an option:",
      { reply_markup: mainMenuKeyboard() }
    );
  
});

  bot.command("catalogue", async ctx => showAnimeMenu(ctx));

  bot.callbackQuery("catalogue", async ctx => {
    await ctx.answerCallbackQuery();
    await showAnimeMenu(ctx, 
true);
  });

  bot.callbackQuery(/^anime:(\d+)$/, async ctx => {
    await ctx.answerCallbackQuery();
    await showSeasonMenu(ctx, Number(ctx.match[1]));
  });

  
bot.callbackQuery(/^season:(\d+):(\d+)$/, async ctx => {
    await ctx.answerCallbackQuery();
    await showEpisodeMenu(ctx, Number(ctx.match[1]), Number(ctx.match[2]));
  });

  bot.callbackQuery(/^episode:(\d+):(\d+):(\d+)$/, 
async ctx => {
    await ctx.answerCallbackQuery();
    await showEpisodeDetails(
      ctx,
      Number(ctx.match[1]),
      Number(ctx.match[2]),
      Number(ctx.match[3])
    );
  });

  
bot.callbackQuery("home", async ctx => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(
      "🎌 WELCOME TO ANIME VAULT!\n\nExplore the anime catalogue.\n\nChoose an option:",
      { reply_markup: mainMenuKeyboard() }
    
);
  });

  bot.callbackQuery("search", async ctx => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(
      "🔎 SEARCH ANIME\n\nUse this command:\n/search Anime 
Name\n\nExample:\n/search Black Clover",
      { reply_markup: new InlineKeyboard().text("⬅️ Back", "home") }
    );
  });

  bot.command("search", async ctx => {
    const query = String(ctx.match || "").trim();
    if (!query) {
      await 
ctx.reply("Please enter an anime name.\n\nExample: /search Black Clover");
      return;
    }

    const matches = buildTree(await loadCatalogue()).filter(anime =>
      anime.name.toLowerCase().includes(query.toLowerCase())
    
);
    if (matches.length === 0) {
      await ctx.reply(`❌ No anime found for "${query}".`);
      return;
    }

    let message = "🔎 SEARCH RESULTS\n\n";
    for (const anime of matches) {
      message += `🎌 
${anime.name}\n`;
      for (const season of anime.seasons) {
        message += `  ${season.name}: ${season.episodes.map(ep => ep.name).join(", ")}\n`;
      }
      message += "\n";
    }
    await ctx.reply(message);
  });

  bot.command("help", 
async ctx => {
    await ctx.reply(
      "ℹ️ ANIME VAULT HELP\n\n" +
      "/start - Open main menu\n" +
      "/catalogue - View catalogue\n" +
      "/search Anime Name - Search anime\n" +
      "/help - Show help"
    );
  });

  
bot.callbackQuery("help", async ctx => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(
      "ℹ️ ANIME VAULT HELP\n\n" +
      "/start - Open main menu\n" +
      "/catalogue - View catalogue\n" +
      "/search Anime Name - Search anime\n" 
+
      "/help - Show help",
      { reply_markup: new InlineKeyboard().text("⬅️ Back", "home") }
    );
  });

  // Catalogue metadata only: caption format is Anime Name | Season 01 | Episode 01.
  bot.on("channel_post:video", async ctx => 
{
    const post = ctx.channelPost;
    const details = parseCaption(post.caption || "");
    if (!details) return;

    const items = await loadCatalogue();
    const exists = items.some(item =>
      item.channel_id === ctx.chat.id && item.message_id === 
post.message_id
    );
    if (exists) return;

    items.push({
      ...details,
      caption: post.caption || "",
      channel_id: ctx.chat.id,
      message_id: post.message_id,
      uploaded_at: new Date().toISOString()
    });
    await 
saveCatalogue(items);

    await ctx.api.sendMessage(
      ctx.chat.id,
      `✅ CATALOGUE UPDATED\n\n🎌 ${details.anime}\n📂 ${details.season}\n🎬 ${details.episode}`
    );
  });
                             }
