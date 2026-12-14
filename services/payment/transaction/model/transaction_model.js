const pool = require('../../../../config/db');

class Transaction {
    static async create(data) {
        const payloadJson = JSON.stringify(data.payload || {});

        const { rows } = await pool.query(
            `INSERT INTO transactions (id, invoice, method, amount, mpesa_code, phone, status, performed_by, payload)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
                 RETURNING *`,
            [
                data.id,
                data.invoice,
                data.method,
                data.amount,
                data.mpesa_code || null,
                data.phone || null,
                data.status || 'Pending',
                data.performed_by,
                payloadJson,
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByInvoiceId(invoiceId) {
        const { rows } = await pool.query(
            'SELECT * FROM transactions WHERE invoice = $1 ORDER BY created_at DESC',
            [invoiceId]
        );
        return rows;
    }

    static async findByMpesaCode(code) {
        const { rows } = await pool.query('SELECT * FROM transactions WHERE mpesa_code = $1', [code]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM transactions ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['invoice', 'method', 'amount', 'mpesa_code', 'phone', 'status', 'performed_by', 'payload'];

        fields.forEach((field) => {
            if (data[field] === undefined) return;

            if (field === 'payload') {
                values.push(JSON.stringify(data[field] || {}));
                setClause.push(`${field} = $${queryIndex++}::jsonb`);
                return;
            }

            values.push(data[field]);
            setClause.push(`${field} = $${queryIndex++}`);
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);

        const updateQuery = `
            UPDATE transactions
            SET ${setClause.join(', ')}
            WHERE id = $${queryIndex}
                RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM transactions WHERE id = $1', [id]);
    }

    static async sumByInvoice(invoiceId) {
        const { rows } = await pool.query(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM transactions
             WHERE invoice = $1
               AND LOWER(status) IN ('completed', 'success', 'paid')`,
            [invoiceId]
        );
        return Number(rows[0].total || 0);
    }
}

module.exports = Transaction;
