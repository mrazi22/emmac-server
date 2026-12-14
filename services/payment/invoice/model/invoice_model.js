const pool = require('../../../../config/db');

class Invoice {


    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO invoices (
                id,
                "order",
                invoice_no,
                status,
                total_amount,
                payer,
                created_by
            )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [
                data.id,
                data.order,
                data.invoice_no,
                data.status,
                data.total_amount,
                data.payer || 'PATIENT',
                data.created_by
            ]
        );
        return rows[0];
    }


    static async findById(id) {
        const { rows } = await pool.query(
            'SELECT * FROM invoices WHERE id = $1',
            [id]
        );
        return rows[0];
    }

    static async findByInvoiceNo(invoiceNo) {
        const { rows } = await pool.query(
            'SELECT * FROM invoices WHERE invoice_no = $1',
            [invoiceNo]
        );
        return rows[0];
    }

    static async findByOrderId(orderId) {
        const { rows } = await pool.query(
            'SELECT * FROM invoices WHERE "order" = $1',
            [orderId]
        );
        return rows;
    }
    static async findByOrderAndPayer(orderId, payer) {
        const { rows } = await pool.query(
            'SELECT * FROM invoices WHERE "order" = $1 AND payer = $2 LIMIT 1',
            [orderId, String(payer || "PATIENT").toUpperCase()]
        );
        return rows[0];
    }
    static async findPendingByOrderAndPayer(orderId, payer) {
        const { rows } = await pool.query(
            'SELECT * FROM invoices WHERE "order" = $1 AND payer = $2 AND LOWER(status) = $3 LIMIT 1',
            [orderId, String(payer || "PATIENT").toUpperCase(), "pending"]
        );
        return rows[0];
    }



    static async getAll() {
        const { rows } = await pool.query(
            'SELECT * FROM invoices ORDER BY created_at DESC'
        );
        return rows;
    }

    static async findByOrderIdsAndPayer(orderIds = [], payer = "PATIENT") {
        const ids = Array.isArray(orderIds) ? orderIds.filter(Boolean) : [];
        if (!ids.length) return [];

        const { rows } = await pool.query(
            `SELECT *
         FROM invoices
         WHERE "order" = ANY($1::uuid[])
           AND payer = $2
         ORDER BY created_at ASC`,
            [ids, String(payer || "PATIENT").toUpperCase()]
        );
        return rows;
    }



    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = [
            'order',
            'invoice_no',
            'status',
            'total_amount',
            'payer',
            'created_by'
        ];

        fields.forEach((field) => {
            if (data[field] !== undefined) {
                const column = field === 'order' ? '"order"' : field;
                setClause.push(`${column} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) {
            throw new Error('No valid fields provided');
        }

        values.push(id);

        const updateQuery = `
            UPDATE invoices
            SET ${setClause.join(', ')}
            WHERE id = $${queryIndex}
            RETURNING *
        `;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query(
            'DELETE FROM invoices WHERE id = $1',
            [id]
        );
    }
}

module.exports = Invoice;
