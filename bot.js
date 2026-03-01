// ============================================
// WHATSAPP BOT - BAILEYS WEBSOCKET
// Fixed QR Code Terminal
// ============================================

const { 
    default: makeWASocket, 
    DisconnectReason, 
    useMultiFileAuthState,
    downloadContentFromMessage,
    getContentType
} = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal'); // TAMBAH INI
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

// ============================================
// CONFIGURATION & DATABASE
// ============================================
const config = {
    botName: 'ZulCalvary',
    prefix: '!',
    ownerNumber: '6283103904585@s.whatsapp.net', // Ganti nomor owner
    antiSpam: {
        maxWarnings: 3,
        resetTime: 24 * 60 * 60 * 1000, // 24 jam
        bannedWords: [
            'anjing', 'bangsat', 'kontol', 'memek', 'babi', 'monyet',
            'jancok', 'asu', 'tolol', 'goblok', 'ngentot', 'pepek', 'cik', 'tai', 'jing'
        ],
        spamPatterns: [
            /(https?:\/\/[^\s]+)/gi, // Link
            /(www\.[^\s]+)/gi,       // www links
            /(bit\.ly\/[^\s]+)/gi,   // Shortlinks
        ]
    },
    autoReply: {
        'assalamualaikum': 'Waalaikumsalam Warahmatullahi Wabarakatuh 🙏',
        'assalamu\'alaikum': 'Waalaikumsalam Warahmatullahi Wabarakatuh 🙏',
        'pagi': 'Selamat Pagi! Semoga harimu menyenangkan ☀️',
        'siang': 'Selamat Siang! Jangan lupa makan siang 🍽️',
        'sore': 'Selamat Sore! Istirahat yang cukup ya 🌅',
        'malam': 'Selamat Malam! Tidur yang nyenyak 🌙',
        'bot': 'Ya, ada yang bisa saya bantu? Ketik !menu untuk melihat fitur.'
    }
};

// In-memory database
const db = {
    warnings: {}, // { 'groupId-userId': { count: 0, reasons: [], lastWarning: timestamp } }
    groupSettings: {}, // { 'groupId': { antiSpam: true, welcome: true } }
    userStats: {}, // Statistik penggunaan
    stickerCache: new Map()
};

// ============================================
// HELPER FUNCTIONS
// ============================================

// Format nomor jadi JID
const toJid = (number) => {
    number = number.replace(/[^0-9]/g, '');
    return `${number}@s.whatsapp.net`;
};

// Cek apakah admin grup
const isAdmin = async (sock, groupId, userId) => {
    try {
        const groupMetadata = await sock.groupMetadata(groupId);
        const admins = groupMetadata.participants
            .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
            .map(p => p.id);
        return admins.includes(userId);
    } catch {
        return false;
    }
};

// Download media dari pesan
const downloadMedia = async (sock, msg, type) => {
    try {
        const stream = await downloadContentFromMessage(msg.message[type], type === 'imageMessage' ? 'image' : 'video');
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }
        return buffer;
    } catch (err) {
        console.error('Download media error:', err);
        return null;
    }
};

// Convert image to sticker menggunakan ffmpeg
const createSticker = async (imageBuffer, metadata = {}) => {
    const tmpDir = path.join(__dirname, 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir);
    
    const inputPath = path.join(tmpDir, `input_${Date.now()}.png`);
    const outputPath = path.join(tmpDir, `sticker_${Date.now()}.webp`);
    
    try {
        fs.writeFileSync(inputPath, imageBuffer);
        
        // Resize dan convert ke webp dengan ffmpeg
        const ffmpegCmd = `ffmpeg -i "${inputPath}" -vf "scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000" -c:v libwebp -lossless 1 -qscale 1 -preset default -loop 0 -an -vsync 0 "${outputPath}"`;
        
        await execPromise(ffmpegCmd);
        
        const stickerBuffer = fs.readFileSync(outputPath);
        
        // Cleanup
        fs.unlinkSync(inputPath);
        fs.unlinkSync(outputPath);
        
        return stickerBuffer;
    } catch (error) {
        console.error('Sticker creation error:', error);
        // Fallback: return original buffer jika ffmpeg gagal
        return imageBuffer;
    }
};

// Warning system
const giveWarning = (groupId, userId, reason) => {
    const key = `${groupId}-${userId}`;
    const now = Date.now();
    
    if (!db.warnings[key]) {
        db.warnings[key] = { count: 0, reasons: [], lastWarning: now };
    }
    
    // Reset warnings setelah 24 jam
    if (now - db.warnings[key].lastWarning > config.antiSpam.resetTime) {
        db.warnings[key] = { count: 0, reasons: [], lastWarning: now };
    }
    
    db.warnings[key].count++;
    db.warnings[key].reasons.push({ reason, time: now });
    db.warnings[key].lastWarning = now;
    
    return db.warnings[key].count;
};

// Cek banned words
const checkBadWords = (text) => {
    const lowerText = text.toLowerCase();
    return config.antiSpam.bannedWords.filter(word => lowerText.includes(word));
};

// Cek spam links
const checkSpamLinks = (text) => {
    const matches = [];
    config.antiSpam.spamPatterns.forEach(pattern => {
        const found = text.match(pattern);
        if (found) matches.push(...found);
    });
    return matches;
};

// Auto reply handler
const checkAutoReply = (text) => {
    const lowerText = text.toLowerCase().trim();
    for (const [keyword, reply] of Object.entries(config.autoReply)) {
        if (lowerText.includes(keyword)) {
            return reply;
        }
    }
    return null;
};

// ============================================
// MESSAGE HANDLER
// ============================================

const handleMessage = async (sock, msg) => {
    try {
        const messageContent = msg.message;
        if (!messageContent) return;
        
        const messageType = getContentType(messageContent);
        const textMessage = messageContent.conversation || 
                           messageContent.extendedTextMessage?.text || 
                           messageContent.imageMessage?.caption || 
                           messageContent.videoMessage?.caption || '';
        
        const from = msg.key.remoteJid;
        const sender = msg.key.participant || msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const senderNumber = sender.split('@')[0];
        
        // Log pesan
        console.log(`[${new Date().toLocaleTimeString()}] ${isGroup ? 'GROUP' : 'PRIVAT'} | ${senderNumber}: ${textMessage.substring(0, 50)}${textMessage.length > 50 ? '...' : ''}`);
        
        // =====================
        // ANTI-SPAM SYSTEM (Group Only)
        // =====================
        if (isGroup && db.groupSettings[from]?.antiSpam !== false) {
            const isSenderAdmin = await isAdmin(sock, from, sender);
            
            if (!isSenderAdmin) {
                const badWords = checkBadWords(textMessage);
                const spamLinks = checkSpamLinks(textMessage);
                
                if (badWords.length > 0 || spamLinks.length > 0) {
                    const reason = badWords.length > 0 
                        ? `Kata kasar: ${badWords.join(', ')}` 
                        : `Spam link: ${spamLinks.length} link terdeteksi`;
                    
                    const warningCount = giveWarning(from, sender, reason);
                    
                    if (warningCount >= config.antiSpam.maxWarnings) {
                        // Kick user
                        try {
                            await sock.groupParticipantsUpdate(from, [sender], 'remove');
                            await sock.sendMessage(from, { 
                                text: `🚫 *@${senderNumber}* telah dikick dari grup!\nAlasan: ${reason}\nWarning: ${warningCount}/${config.antiSpam.maxWarnings}`,
                                mentions: [sender]
                            });
                            delete db.warnings[`${from}-${sender}`];
                            return;
                        } catch (err) {
                            console.error('Kick error:', err);
                            await sock.sendMessage(from, { 
                                text: `⚠️ Gagal kick @${senderNumber}. Pastikan bot adalah admin!`,
                                mentions: [sender]
                            });
                        }
                    } else {
                        // Beri peringatan
                        await sock.sendMessage(from, { 
                            text: `⚠️ *Peringatan ${warningCount}/${config.antiSpam.maxWarnings}*\n\n@${senderNumber}\nAlasan: ${reason}\n\nSatu peringatan lagi akan menyebabkan kick otomatis!`,
                            mentions: [sender]
                        });
                        return;
                    }
                }
            }
        }
        
        // =====================
        // AUTO REPLY SYSTEM
        // =====================
        const autoReply = checkAutoReply(textMessage);
        if (autoReply && !textMessage.startsWith(config.prefix)) {
            await sock.sendMessage(from, { text: autoReply }, { quoted: msg });
            return;
        }
        
        // =====================
        // COMMAND HANDLER
        // =====================
        if (!textMessage.startsWith(config.prefix)) return;
        
        const args = textMessage.slice(config.prefix.length).trim().split(' ');
        const command = args.shift().toLowerCase();
        const query = args.join(' ');
        
        // Update stats
        db.userStats[sender] = (db.userStats[sender] || 0) + 1;
        
        switch(command) {
            // ===== MENU =====
            case 'menu':
            case 'help':
                const menuText = `
╭━━━「 *${config.botName}* 」━━━╮
┃
┃ 🔧 *Command List:*
┃
┃ 📱 *General:*
┃ • !menu - Tampilkan menu ini
┃ • !ping - Cek kecepatan bot
┃ • !owner - Info owner
┃
┃ 🛡️ *Group Management:*
┃ • !antispam [on/off] - Toggle anti spam
┃ • !kick @user - Kick member
┃ • !add 628xx - Add member
┃ • !promote @user - Jadikan admin
┃ • !demote @user - Turunkan admin
┃ • !tagall - Tag semua member
┃ • !hidetag [text] - Hidden tag
┃
┃ 🎨 *Media Tools:*
┃ • !sticker - Convert foto/video jadi stiker
┃ • !toimg - Convert stiker jadi foto
┃ • !tts [text] - Text to speech
┃
┃ 🎮 *Fun:*
┃ • !quotes - Random quotes
┃ • !joke - Random joke
┃ • !ask [pertanyaan] - Tanya bot
┃
┃ ⚙️ *Info:*
┃ • !rules - Aturan grup
┃ • !warnings - Cek peringatanmu
┃
╰━━━「 Prefix: ${config.prefix} 」━━━╯

💡 *Tips:* Bot akan auto-kick jika spam link/kata kasar 3x!
                `;
                await sock.sendMessage(from, { text: menuText }, { quoted: msg });
                break;
                
            // ===== PING =====
            case 'ping':
                const start = Date.now();
                await sock.sendMessage(from, { text: '🏓 Pong!' });
                const end = Date.now();
                await sock.sendMessage(from, { 
                    text: `⚡ Speed: ${end - start}ms\n📊 Uptime: ${formatUptime(process.uptime())}` 
                });
                break;
                
            // ===== STICKER MAKER =====
            case 'sticker':
            case 's':
            case 'stiker':
                if (messageType === 'imageMessage' || messageType === 'videoMessage') {
                    await sock.sendMessage(from, { text: '⏳ Sedang membuat stiker...' });
                    
                    const mediaBuffer = await downloadMedia(sock, messageContent, messageType);
                    if (!mediaBuffer) {
                        await sock.sendMessage(from, { text: '❌ Gagal download media!' });
                        return;
                    }
                    
                    try {
                        const stickerBuffer = await createSticker(mediaBuffer);
                        await sock.sendMessage(from, { 
                            sticker: stickerBuffer 
                        }, { quoted: msg });
                    } catch (err) {
                        await sock.sendMessage(from, { text: '❌ Gagal membuat stiker!' });
                    }
                } else {
                    await sock.sendMessage(from, { 
                        text: '⚠️ Kirim/reply gambar/video dengan caption !sticker' 
                    });
                }
                break;
                
            // ===== IMAGE TO STICKER (Reply) =====
            case 'stick':
                if (msg.message.extendedTextMessage?.contextInfo?.quotedMessage) {
                    const quoted = msg.message.extendedTextMessage.contextInfo.quotedMessage;
                    const quotedType = getContentType(quoted);
                    
                    if (quotedType === 'imageMessage' || quotedType === 'videoMessage') {
                        await sock.sendMessage(from, { text: '⏳ Sedang membuat stiker...' });
                        
                        const mediaBuffer = await downloadMedia(sock, quoted, quotedType);
                        if (mediaBuffer) {
                            const stickerBuffer = await createSticker(mediaBuffer);
                            await sock.sendMessage(from, { sticker: stickerBuffer });
                        }
                    } else {
                        await sock.sendMessage(from, { text: '⚠️ Reply gambar/video!' });
                    }
                }
                break;
                
            // ===== ANTI SPAM TOGGLE =====
            case 'antispam':
                if (!isGroup) {
                    await sock.sendMessage(from, { text: '❌ Khusus grup!' });
                    return;
                }
                
                const isAdminUser = await isAdmin(sock, from, sender);
                if (!isAdminUser) {
                    await sock.sendMessage(from, { text: '❌ Khusus admin grup!' });
                    return;
                }
                
                const setting = query.toLowerCase();
                if (!db.groupSettings[from]) db.groupSettings[from] = {};
                
                if (setting === 'on') {
                    db.groupSettings[from].antiSpam = true;
                    await sock.sendMessage(from, { text: '✅ Anti-spam diaktifkan!' });
                } else if (setting === 'off') {
                    db.groupSettings[from].antiSpam = false;
                    await sock.sendMessage(from, { text: '⚠️ Anti-spam dimatikan!' });
                } else {
                    const status = db.groupSettings[from].antiSpam !== false ? 'AKTIF' : 'NONAKTIF';
                    await sock.sendMessage(from, { 
                        text: `🛡️ Status Anti-spam: ${status}\n\nGunakan: !antispam on/off` 
                    });
                }
                break;
                
            // ===== KICK MEMBER =====
            case 'kick':
                if (!isGroup) return;
                
                if (!await isAdmin(sock, from, sender)) {
                    await sock.sendMessage(from, { text: '❌ Khusus admin!' });
                    return;
                }
                
                const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
                if (mentioned.length === 0) {
                    await sock.sendMessage(from, { text: '⚠️ Tag member yang mau dikick!\nContoh: !kick @user' });
                    return;
                }
                
                try {
                    await sock.groupParticipantsUpdate(from, mentioned, 'remove');
                    await sock.sendMessage(from, { 
                        text: `✅ Berhasil mengeluarkan ${mentioned.length} member!` 
                    });
                } catch (err) {
                    await sock.sendMessage(from, { text: '❌ Gagal kick member!' });
                }
                break;
                
            // ===== ADD MEMBER =====
            case 'add':
                if (!isGroup) return;
                if (!query) {
                    await sock.sendMessage(from, { text: '⚠️ Masukkan nomor!\nContoh: !add 6281234567890' });
                    return;
                }
                
                const numberToAdd = toJid(query);
                try {
                    await sock.groupParticipantsUpdate(from, [numberToAdd], 'add');
                    await sock.sendMessage(from, { text: `✅ Berhasil menambahkan ${query}!` });
                } catch (err) {
                    await sock.sendMessage(from, { text: '❌ Gagal add member. Pastikan nomor valid!' });
                }
                break;
                
            // ===== PROMOTE/DEMOTE =====
            case 'promote':
                if (!isGroup) return;
                if (!await isAdmin(sock, from, sender)) return;
                
                const promoteTarget = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
                if (promoteTarget) {
                    await sock.groupParticipantsUpdate(from, [promoteTarget], 'promote');
                    await sock.sendMessage(from, { text: '✅ Berhasil promote!' });
                }
                break;
                
            case 'demote':
                if (!isGroup) return;
                if (!await isAdmin(sock, from, sender)) return;
                
                const demoteTarget = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
                if (demoteTarget) {
                    await sock.groupParticipantsUpdate(from, [demoteTarget], 'demote');
                    await sock.sendMessage(from, { text: '✅ Berhasil demote!' });
                }
                break;
                
            // ===== TAG ALL =====
            case 'tagall':
                if (!isGroup) return;
                if (!await isAdmin(sock, from, sender)) {
                    await sock.sendMessage(from, { text: '❌ Khusus admin!' });
                    return;
                }
                
                const groupMetadata = await sock.groupMetadata(from);
                const participants = groupMetadata.participants.map(p => p.id);
                
                let tagText = query || '📢 Attention everyone!';
                tagText += '\n\n';
                
                participants.forEach((jid, i) => {
                    tagText += `@${jid.split('@')[0]} `;
                    if ((i + 1) % 5 === 0) tagText += '\n';
                });
                
                await sock.sendMessage(from, { 
                    text: tagText, 
                    mentions: participants 
                });
                break;
                
            // ===== HIDDEN TAG =====
            case 'hidetag':
                if (!isGroup) return;
                if (!await isAdmin(sock, from, sender)) return;
                
                const groupMeta = await sock.groupMetadata(from);
                const allParticipants = groupMeta.participants.map(p => p.id);
                
                await sock.sendMessage(from, {
                    text: query || '👻',
                    mentions: allParticipants
                });
                break;
                
            // ===== CHECK WARNINGS =====
            case 'warnings':
            case 'warning':
                const warningKey = `${from}-${sender}`;
                const userWarnings = db.warnings[warningKey];
                
                if (!userWarnings || userWarnings.count === 0) {
                    await sock.sendMessage(from, { 
                        text: '✅ Kamu tidak memiliki peringatan. Keep it up!' 
                    });
                } else {
                    const reasons = userWarnings.reasons.map((r, i) => 
                        `${i + 1}. ${r.reason} (${new Date(r.time).toLocaleDateString()})`
                    ).join('\n');
                    
                    await sock.sendMessage(from, { 
                        text: `⚠️ *Peringatanmu: ${userWarnings.count}/${config.antiSpam.maxWarnings}*\n\nAlasan:\n${reasons}\n\nHati-hati! 3x peringatan = Kick otomatis!` 
                    });
                }
                break;
                
            // ===== QUOTES =====
            case 'quotes':
            case 'quote':
                const quotes = [
                    "Jangan pernah menyerah pada impianmu, karena impian adalah bintang yang menuntun langkahmu.",
                    "Kesuksesan adalah perjalanan, bukan tujuan akhir.",
                    "Setiap hari adalah kesempatan baru untuk menjadi lebih baik.",
                    "Jadilah perubahan yang ingin kamu lihat di dunia.",
                    "Kerja keras mengalahkan bakat ketika bakat tidak bekerja keras.",
                    "Masa depan adalah milik mereka yang percaya pada keindahan impian mereka."
                ];
                const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
                await sock.sendMessage(from, { 
                    text: `📜 *Quote of the Day:*\n\n"${randomQuote}"\n\n- ${config.botName}` 
                });
                break;
                
            // ===== JOKE =====
            case 'joke':
            case 'jokes':
                const jokes = [
                    "Kenapa komputer kehabisan uang? Karena habis download.",
                    "Apa bedanya programmer dan hacker? Programmer bikin bug, hacker cari bug.",
                    "Kenapa Java developers kehabisan kacamata? Karena mereka tidak C#.",
                    "Ibu: 'Keluar kamu!' Virus: 'Oke, tapi bawa data-data penting ya...'"
                ];
                await sock.sendMessage(from, { 
                    text: `😂 *Joke:*\n\n${jokes[Math.floor(Math.random() * jokes.length)]}` 
                });
                break;
                
            // ===== ASK/AI SIMULATION =====
            case 'ask':
            case 'tanya':
                if (!query) {
                    await sock.sendMessage(from, { text: '⚠️ Masukkan pertanyaan!\nContoh: !ask siapa presiden Indonesia?' });
                    return;
                }
                
                // Simulasi AI response (bisa diganti dengan API OpenAI)
                const responses = [
                    `Menurut pengetahuanku, ${query} itu sangat menarik!`,
                    `Hmm, tentang ${query}... Aku perlu belajar lebih banyak!`,
                    `${query}? Itu pertanyaan yang bagus!`,
                    `Maaf, aku masih bot sederhana. Tanya ownerku ya!`
                ];
                await sock.sendMessage(from, { 
                    text: `🤖 *Jawaban:*\n\n${responses[Math.floor(Math.random() * responses.length)]}` 
                });
                break;
                
            // ===== OWNER INFO =====
            case 'owner':
                await sock.sendMessage(from, { 
                    text: `👨‍💻 *Owner:* @${config.ownerNumber.split('@')[0]}\n\nBy:Leonardo Ackerman`,
                    mentions: [config.ownerNumber]
                });
                break;
                
            // ===== RULES =====
            case 'rules':
                await sock.sendMessage(from, { 
                    text: `📋 *Aturan Grup:*\n\n1. Dilarang spam link\n2. Dilarang berkata kasar\n3. Dilarang promosi tanpa izin\n4. Saling menghormati sesama member\n5. Gunakan bot dengan bijak\n\n⚠️ Pelanggaran akan dikenakan warning (3x = kick otomatis)` 
                });
                break;
                
            // ===== DEFAULT =====
            default:
                await sock.sendMessage(from, { 
                    text: `❓ Command tidak dikenal. Ketik !menu untuk melihat daftar command.` 
                });
        }
        
    } catch (error) {
        console.error('Message handler error:', error);
    }
};

// Format uptime
const formatUptime = (seconds) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return `${days}d ${hours}h ${minutes}m ${secs}s`;
};

// ============================================
// CONNECTION HANDLER
// ============================================

const startBot = async () => {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    
    const sock = makeWASocket({
        auth: state,
        // printQRInTerminal: true, // DIHAPUS - deprecated
        browser: ['ZulCalvary', 'Chrome', '1.0.0'],
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 0,
        keepAliveIntervalMs: 10000,
        emitOwnEvents: true,
        fireInitQueries: true,
        generateHighQualityLinkPreview: true,
        syncFullHistory: true,
        markOnlineOnConnect: true,
    });
    
    // Save credentials
    sock.ev.on('creds.update', saveCreds);
    
    // Connection update - FIX QR CODE HERE
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        // TAMBAH INI: Generate QR di terminal
        if (qr) {
            console.log('\n📱 Scan QR Code di bawah ini:\n');
            qrcode.generate(qr, { small: true });
            console.log('\n');
        }
        
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut);
            console.log('❌ Koneksi terputus karena:', lastDisconnect?.error?.output?.payload?.message, ', reconnect:', shouldReconnect);
            
            if (shouldReconnect) {
                startBot();
            }
        } else if (connection === 'open') {
            console.log('✅ Bot berhasil terhubung!');
            console.log(`🤖 ${config.botName} siap digunakan!`);
        }
    });
    
    // Handle incoming messages
    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.key.fromMe && m.type === 'notify') {
            await handleMessage(sock, msg);
        }
    });
    
    // Handle group participants update (welcome/leave)
    sock.ev.on('group-participants.update', async (update) => {
        const { id, participants, action } = update;
        
        if (action === 'add' && db.groupSettings[id]?.welcome !== false) {
            for (const participant of participants) {
                await sock.sendMessage(id, { 
                    text: `👋 Selamat datang @${participant.split('@')[0]}!\n\nSilakan baca peraturan grup dengan ketik !rules`,
                    mentions: [participant]
                });
            }
        }
    });
};

// ============================================
// START BOT
// ============================================

console.log(`
╔════════════════════════════════════════╗
║     🤖 ${config.botName}              ║
║     Powered by Baileys WebSocket       ║
╚════════════════════════════════════════╝

📝 Fitur:
• Anti-spam (Auto-kick 3x warning)
• Auto-reply salam
• Sticker maker
• Group management
• Dan banyak lagi!

⏳ Starting...
`);

startBot();

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n👋 Bot dimatikan. Sampai jumpa!');
    process.exit(0);
});