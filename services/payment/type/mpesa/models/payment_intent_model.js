const pool = require('../../../../../config/db');

class PaymentIntent {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO payment_intents (id, visit_id, payer, amount, method, phone, status, performed_by, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
       RETURNING *`,
            [
                data.id,
                data.visit_id,
                data.payer || "PATIENT",
                data.amount,
                data.method,
                data.phone || null,
                data.status || "Pending",
                data.performed_by,
                JSON.stringify(data.payload || {}),
            ]
        );
        return rows[0];
    }

    static async findByCheckoutRequestId(checkoutRequestId) {
        const { rows } = await pool.query(
            `SELECT * FROM payment_intents
       WHERE payload->'mpesa_initiate_response'->>'CheckoutRequestID' = $1
       LIMIT 1`,
            [checkoutRequestId]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query(
            `SELECT * FROM payment_intents WHERE id = $1 LIMIT 1`,
            [id]
        );
        return rows[0];
    }


    static async update(id, patch) {
        const payloadJson = patch.payload ? JSON.stringify(patch.payload) : null;

        const { rows } = await pool.query(
            `UPDATE payment_intents
       SET status = COALESCE($2, status),
           mpesa_code = COALESCE($3, mpesa_code),
           payload = COALESCE($4::jsonb, payload),
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
            [id, patch.status || null, patch.mpesa_code || null, payloadJson]
        );
        return rows[0];
    }
}

module.exports = PaymentIntent;
