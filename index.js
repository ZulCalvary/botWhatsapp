const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
} = require("@whiskeysockets/baileys");
const os = require("os");
const moment = require("moment");
const startTime = Date.now();
const { Boom } = require("@hapi/boom");
const pino = require("pino");
const express = require("express");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const { Sticker, createSticker, StickerTypes } = require("wa-sticker-formatter");

const spamWords = ["spam", "invite grup", "promosi", "join gc"];
const toxicWords = ["babi", "anjing", "kontol", "ngentot", "bangsat","tolol","jembut","asu","memek","ngentod","puki","jancok","meki","tai","bangke","jmbt","pukimak","yatim","ireng","bagong"];
const salamKeywords = ["assalamualaikum", "assalamu'alaikum"];
const prefix = "!";

const warningMap = {};

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info");
  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: true,
    logger: pino({ level: "silent" }),
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === "close") {
      const shouldReconnect =
        new Boom(lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) startBot();
    } else if (connection === "open") {
      console.log("Bot aktif dan terhubung!");
    }
  });

  // Fitur Welcome Message
  sock.ev.on("group-participants.update", async (update) => {
    const { id, participants, action } = update;
    if (action === "add") {
      for (let user of participants) {
        await sock.sendMessage(id, {
          text: `Selamat datang @${user.split("@")[0]} di grup!`,
          mentions: [user],
        });
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const sender = msg.key.participant || msg.key.remoteJid;
    const groupId = msg.key.remoteJid;
    // Cek status grup
if (groupStatus[groupId] === false && !text.startsWith("!on")) return;

    const text =
      msg.message.conversation || msg.message.extendedTextMessage?.text;
    if (!text) return;

    const lowerText = text.toLowerCase();

    if (groupStatus[groupId] === false && !text.startsWith("!on")) return;

    // Anti Link WhatsApp
    if (lowerText.includes("chat.whatsapp.com") && !msg.key.fromMe) {
      await sock.sendMessage(groupId, {
        text: `@${sender.split("@")[0]} tidak boleh membagikan link grup!`,
        mentions: [sender],
      });

      try {
        await sock.groupParticipantsUpdate(groupId, [sender], "remove");
      } catch (err) {
        console.log("Gagal kick link WA:", err);
      }
      return;
    }

    // Auto Respon Salam
    if (salamKeywords.some((s) => lowerText.includes(s))) {
      await sock.sendMessage(groupId, {
        text: `Waalaikumsalam @${sender.split("@")[0]}`,
        mentions: [sender],
      });
      return;
    }

    // Command Prefix
    if (text.startsWith(prefix)) {
      const args = text.slice(1).trim().split(/ +/);
      const cmd = args.shift().toLowerCase();
        
      if (cmd === "menu") {
        await sock.sendMessage(groupId, {
          text: `Halo @${sender.split("@")[0]}!

╭─❒ 𝙒𝘼 𝘽𝙊𝙏 𝙈𝙀𝙉𝙐
│
├• 𝘾𝙊𝙈𝙈𝘼𝙉𝘿 𝘼𝘿𝙈𝙄𝙉
│  ├ !kick @user
│  ├ !on / !off
│
├• 𝘾𝙊𝙈𝙈𝘼𝙉𝘿 𝙐𝙈𝙐𝙈
│  ├ !menu
│  ├ !rules
│  ├ !sticker (reply foto)
│  ├ !info
│  ├ !owner
│
╰❒ _Bot by Anime World_`,
          mentions: [sender],
        });
      } else if (cmd === "rules") {
        await sock.sendMessage(groupId, {
          text: `███████╗███████╗███████╗
╚══════╝╚══════╝╚══════╝

*░▒▓▆▅▃▂▁RULES▁▂▃▅▆▓▒░*
*•NO PORN*
*•NO GORE*
*•NO LGBT*
*•NO RACIST*
*•NO SARA*
*•NO SPAM*
*•NO PROMOTION*
*•NO VIRUS*
*•NO DISCOLOR A CHARACTER*

*░▒▓▆▅▃▂▁GENRE▁▂▃▅▆▓▒░*
*•ANIME*
*•MANGA*
*•ANIMUSIC*
*•J-POP*
*•VTUBER*
*•GAME*
*•MEME*
*•RANDOM*
*•MANHWA*
███████╗███████╗███████╗
╚══════╝╚══════╝╚══════╝

_*✨ENJOY AND SHARE IT✨*_
https://chat.whatsapp.com/I25XEtBm9r01qle3uJlhxV`,
        });
      } else if (cmd === "kick") {
        const metadata = await sock.groupMetadata(groupId);
        const isAdmin = metadata.participants.find(p => p.id === sender && p.admin);
        const botNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';
        const isBotAdmin = metadata.participants.find(p => p.id === botNumber && p.admin);

        if (!isAdmin) {
          await sock.sendMessage(groupId, { text: "Perintah ini hanya untuk admin." });
          return;
        }

        if (!isBotAdmin) {
          await sock.sendMessage(groupId, { text: "Bot bukan admin, tidak bisa kick." });
          return;
        }

        const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned || mentioned.length === 0) {
          await sock.sendMessage(groupId, { text: "Tag orang yang mau dikick!" });
          return;
        }

        try {
          await sock.groupParticipantsUpdate(groupId, mentioned, "remove");
          await sock.sendMessage(groupId, {
            text: `Berhasil mengeluarkan: ${mentioned.map(m => "@" + m.split("@")[0]).join(", ")}`,
            mentions: mentioned
          });
        } catch (err) {
          console.log("Gagal kick:", err);
          await sock.sendMessage(groupId, { text: "Gagal kick. Mungkin bot bukan admin atau user tidak ditemukan." });
        }
      }

      else if (cmd === "stiker") {
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;

  if (!quoted || !quoted.imageMessage) {
    await sock.sendMessage(groupId, { text: "Balas gambar dengan !sticker." }, { quoted: msg });
    return;
  }

  try {
    const media = await downloadContentFromMessage(quoted.imageMessage, "image");
    let buffer = Buffer.from([]);
    for await (const chunk of media) {
      buffer = Buffer.concat([buffer, chunk]);
    }

    const sticker = new Sticker(buffer, {
      pack: "Bot Anime World",
      author: "WaBot",
      type: StickerTypes.FULL,
    });

    const stickerBuffer = await sticker.toBuffer();

    await sock.sendMessage(groupId, { sticker: stickerBuffer }, { quoted: msg });
  } catch (err) {
    console.log("Gagal buat stiker:", err);
    await sock.sendMessage(groupId, { text: "Gagal membuat stiker. Pastikan reply ke foto." });
  }
      }

    else if (cmd === "owner") {
  await sock.sendMessage(groupId, {
    text: `👑 Creator Bot:
Nama: Zulfiridwan
WhatsApp: wa.me/6283103904585`,
    mentions: [sender],
  });
    }

    else if (cmd === "info") {
  const uptime = moment.duration(Date.now() - startTime).humanize();
  const totalMem = (os.totalmem() / 1024 / 1024).toFixed(0);
  const usedMem = (os.totalmem() - os.freemem()) / 1024 / 1024;

  await sock.sendMessage(groupId, {
    text: `🤖 Bot Info:
• Aktif: ${uptime}
• Memory: ${usedMem.toFixed(1)}MB / ${totalMem}MB
• Prefix: ${prefix}
• Developer: @${sender.split("@")[0]}`,
    mentions: [sender],
  });
    }

    else if (cmd === "off") {
  const metadata = await sock.groupMetadata(groupId);
  const isAdmin = metadata.participants.find(p => p.id === sender && p.admin);

  if (!isAdmin) {
    await sock.sendMessage(groupId, { text: "Hanya admin yang bisa mematikan bot." });
    return;
  }

  groupStatus[groupId] = false;
  await sock.sendMessage(groupId, { text: "Bot dimatikan untuk sementara di grup ini." });
}

else if (cmd === "on") {
  const metadata = await sock.groupMetadata(groupId);
  const isAdmin = metadata.participants.find(p => p.id === sender && p.admin);

  if (!isAdmin) {
    await sock.sendMessage(groupId, { text: "Hanya admin yang bisa mengaktifkan bot." });
    return;
  }

  groupStatus[groupId] = true;
  await sock.sendMessage(groupId, { text: "Bot diaktifkan kembali." });
}
  
      return;
    }

    // Deteksi spam/toxic
    const isSpam = spamWords.some((word) => lowerText.includes(word));
    const isToxic = toxicWords.some((word) => lowerText.includes(word));

    if (isSpam || isToxic) {
      const key = `${groupId}_${sender}`;
      warningMap[key] = (warningMap[key] || 0) + 1;

      const count = warningMap[key];

      if (count < 3) {
        await sock.sendMessage(groupId, {
          text: `Peringatan ${count}/3 untuk @${
            sender.split("@")[0]
          } karena melanggar aturan.`,
          mentions: [sender],
        });
      } else {
        await sock.sendMessage(groupId, {
          text: `@${
            sender.split("@")[0]
          } telah melanggar sebanyak 3 kali. Mengeluarkan dari grup.`,
          mentions: [sender],
        });

        try {
          await sock.groupParticipantsUpdate(groupId, [sender], "remove");
          delete warningMap[key]; // reset
        } catch (err) {
          console.log("Gagal ngekick:", err);
        }
      }
    }
  });
}

console.log("Starting bot...");
const groupStatus = {}; // Simpan status ON/OFF per grup
startBot();

// Web server + keep alive
const app = express();
const PORT = process.env.PORT || 3000;

app.get("/ping", (req, res) => {
  res.send("Bot is alive");
});

app.listen(PORT, () => {
  console.log("Web server aktif di port " + PORT);
});


  setInterval(() => {
    console.log(`Bot masih berjalan: ${new Date().toLocaleString()}`);
    // Anda bisa melakukan operasi ringan di sini
  }, 10000); // Setiap 1 menit
