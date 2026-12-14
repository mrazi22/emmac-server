// Serialises async work per key inside this process.
// Used so two payment requests can never read the same balance and both write.
// Single-instance only: if you run several server processes, replace this with
// a Postgres advisory lock or SELECT ... FOR UPDATE inside a transaction.
const tails = new Map();

async function withLock(key, fn) {
    const prev = tails.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((r) => (release = r));
    const tail = prev.then(() => gate);
    tails.set(key, tail);

    await prev;
    try {
        return await fn();
    } finally {
        release();
        if (tails.get(key) === tail) tails.delete(key);
    }
}

module.exports = { withLock };
