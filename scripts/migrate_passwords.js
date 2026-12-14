/**
 * One-time migration: convert legacy reversible (AES) passwords to bcrypt hashes.
 *
 *   node scripts/migrate_passwords.js
 *
 * All-or-nothing: every new hash is checked against the decrypted original
 * inside one transaction, and nothing is committed unless all of them verify.
 * Already-hashed rows are skipped, so it is safe to re-run.
 * Once every environment has been migrated this script can be deleted.
 */
require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

function legacyDecrypt(encrypted, id) {
    const key = crypto.createHash('sha256').update(id).digest('hex').substring(0, 32);
    const d = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key), Buffer.alloc(16, 0));
    return d.update(encrypted, 'base64', 'utf8') + d.final('utf8');
}

(async () => {
    const pool = new Pool({
        user: process.env.DB_USER, host: process.env.DB_HOST, database: process.env.DB_NAME,
        password: process.env.DB_PASS, port: process.env.DB_PORT,
    });
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT id, username, password FROM users FOR UPDATE');
        let migrated = 0, skipped = 0;
        for (const u of rows) {
            if (/^\$2[aby]\$/.test(u.password || '')) { skipped++; continue; }
            const plain = legacyDecrypt(u.password, u.id);
            const hash = await bcrypt.hash(plain, 12);
            if (!(await bcrypt.compare(plain, hash))) throw new Error(`verify failed for ${u.username}`);
            await client.query('UPDATE users SET password = $1 WHERE id = $2', [hash, u.id]);
            migrated++;
        }
        await client.query('COMMIT');
        console.log(`Migrated ${migrated} user(s), skipped ${skipped} already hashed.`);
    } catch (e) {
        await client.query('ROLLBACK');
        console.error('FAILED, nothing changed:', e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
})();
