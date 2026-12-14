const bcrypt = require('bcryptjs');

const ROUNDS = 12;
// Used to keep login timing similar whether or not the account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', ROUNDS);

class PasswordUtil {
    static hash(plain) {
        return bcrypt.hash(String(plain), ROUNDS);
    }

    static async verify(plain, hash) {
        return bcrypt.compare(String(plain), hash || DUMMY_HASH).then((ok) => ok && !!hash);
    }

    static isHashed(value) {
        return typeof value === 'string' && /^\$2[aby]\$/.test(value);
    }

    // Minimum policy; tighten as needed.
    static validate(plain) {
        if (typeof plain !== 'string' || plain.length < 8) {
            return 'Password must be at least 8 characters';
        }
        return null;
    }
}

module.exports = PasswordUtil;
