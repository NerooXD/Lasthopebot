const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason,
    fetchLatestBaileysVersion,
    Browsers
} = require('@whiskeysockets/baileys');
const P = require('pino');
const mysql = require('mysql2/promise');

// ==========================================
// KONFIGURASI UTAMA (UDAH GW ISIIN!)
// ==========================================
const BOT_NUMBER = '9647502781073'; // Nomor Bot (Iraq)

const ADMIN_NUMBERS = [
    '6283169170104' // Nomor Admin (Lu)
];

const dbConfig = {
    host: '31.58.103.99', 
    user: 'u8_PuVCbSvbXo',          
    password: 'tWxCqley!RQohgg@fCKpU1E+', 
    database: 's8_s8_1wztps',      
    port: 3306
};
// ==========================================

const pool = mysql.createPool(dbConfig);

async function startBot() {
    // Tarik versi WhatsApp Web paling baru biar ga kena error 428
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`[*] Menggunakan WhatsApp Web v${version.join('.')}, isLatest: ${isLatest}`);

    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    const sock = makeWASocket({
        version,
        logger: P({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        mobile: false
    });

    sock.ev.on('creds.update', saveCreds);

    // LOGIKA PAIRING CODE
    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                console.log(`[*] Meminta Pairing Code untuk nomor ${BOT_NUMBER}...`);
                const code = await sock.requestPairingCode(BOT_NUMBER);
                console.log(`\n=================================================`);
                console.log(`[-] KODE PAIRING LU: \x1b[32m${code}\x1b[0m`);
                console.log(`[-] Segera masukkan kode ini di WhatsApp HP lu!`);
                console.log(`=================================================\n`);
            } catch (err) { 
                console.log("Gagal Pairing:", err.message || err); 
            }
        }, 5000); 
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log("Koneksi terputus, mencoba menyambung ulang...");
                startBot();
            }
        } else if (connection === 'open') {
            console.log('[✓] LAST HOPE ROLEPLAY berhasil terhubung!');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        const remoteJid = msg.key.remoteJid;

        if (!remoteJid.endsWith('@g.us')) return; // Hanya di grup

        const senderJid = msg.key.participant || msg.key.remoteJid;
        const senderNumber = senderJid.split('@')[0].replace(/\D/g, '');

        if (!ADMIN_NUMBERS.includes(senderNumber)) return; 

        const args = text.trim().split(' ');
        const command = args[0].toLowerCase();

        // 1. TAMBAH WHITELIST (!wl Nama_IC)
        if (command === '!wl') {
            if (args.length < 2) return sock.sendMessage(remoteJid, { text: 'Format: *!wl Nama_IC*' }, { quoted: msg });
            const namaIC = args[1];
            const loginCode = Math.floor(100000 + Math.random() * 900000).toString();

            try {
                const [check] = await pool.execute('SELECT id FROM whitelist WHERE nama = ?', [namaIC]);
                if (check.length > 0) return sock.sendMessage(remoteJid, { text: `❌ Gagal: Nama *${namaIC}* sudah terdaftar!` }, { quoted: msg });

                await pool.execute('INSERT INTO whitelist (nama, phone_number, login_code) VALUES (?, ?, ?)', [namaIC, "", loginCode]);
                await sock.sendMessage(remoteJid, { text: `✅ *BERHASIL!*\n\nNama *${namaIC}* telah ditambahkan ke database Whitelist.` }, { quoted: msg });
            } catch (err) { 
                console.error("DB Error:", err);
                sock.sendMessage(remoteJid, { text: '❌ Error Database. Cek log Railway.' }, { quoted: msg }); 
            }
        }

        // 2. CEK WHITELIST (!cek Nama_IC)
        if (command === '!cek') {
            if (args.length < 2) return sock.sendMessage(remoteJid, { text: 'Format: *!cek Nama_IC*' }, { quoted: msg });
            const namaIC = args[1];
            try {
                const [rows] = await pool.execute('SELECT * FROM whitelist WHERE nama = ?', [namaIC]);
                if (rows.length > 0) {
                    await sock.sendMessage(remoteJid, { text: `🔍 *DATA DITEMUKAN*\n\nNama *${namaIC}* terdaftar di Whitelist.` }, { quoted: msg });
                } else {
                    await sock.sendMessage(remoteJid, { text: `❌ Nama *${namaIC}* tidak ada di database.` }, { quoted: msg });
                }
            } catch (err) { sock.sendMessage(remoteJid, { text: '❌ Error Database.' }, { quoted: msg }); }
        }

        // 3. HAPUS WHITELIST (!delwl Nama_IC)
        if (command === '!delwl') {
            if (args.length < 2) return sock.sendMessage(remoteJid, { text: 'Format: *!delwl Nama_IC*' }, { quoted: msg });
            const namaIC = args[1];
            try {
                const [result] = await pool.execute('DELETE FROM whitelist WHERE nama = ?', [namaIC]);
                if (result.affectedRows > 0) {
                    await sock.sendMessage(remoteJid, { text: `🗑️ Data whitelist *${namaIC}* berhasil dihapus.` }, { quoted: msg });
                } else {
                    await sock.sendMessage(remoteJid, { text: `❌ Gagal: Nama tidak ditemukan.` }, { quoted: msg });
                }
            } catch (err) { sock.sendMessage(remoteJid, { text: '❌ Error Database.' }, { quoted: msg }); }
        }

        // 4. GANTI NAMA (!changename Nama_Lama Nama_Baru)
        if (command === '!changename') {
            if (args.length < 3) return sock.sendMessage(remoteJid, { text: 'Format: *!changename Nama_Lama Nama_Baru*' }, { quoted: msg });
            const oldName = args[1];
            const newName = args[2];
            try {
                const [check] = await pool.execute('SELECT id FROM whitelist WHERE nama = ?', [newName]);
                if (check.length > 0) return sock.sendMessage(remoteJid, { text: `❌ Gagal: Nama *${newName}* sudah dipakai!` }, { quoted: msg });

                const [result] = await pool.execute('UPDATE whitelist SET nama = ? WHERE nama = ?', [newName, oldName]);
                if (result.affectedRows > 0) {
                    await sock.sendMessage(remoteJid, { text: `✅ *BERHASIL DIUBAH!*\n\nNama Lama: ${oldName}\nNama Baru: *${newName}*` }, { quoted: msg });
                } else {
                    await sock.sendMessage(remoteJid, { text: `❌ Gagal: Nama lama tidak ditemukan.` }, { quoted: msg });
                }
            } catch (err) { sock.sendMessage(remoteJid, { text: '❌ Error Database.' }, { quoted: msg }); }
        }
    });
}

startBot();
