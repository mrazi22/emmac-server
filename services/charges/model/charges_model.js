const pool = require('../../../config/db');

class Charge {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO charges (id, catalog, admission, charged_at, amount, performed_by)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [
                data.id,
                data.catalog,
                data.admission,
                data.charged_at || new Date(),
                data.amount,
                data.performed_by
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM charges WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByAdmissionId(admissionId) {
        const { rows } = await pool.query('SELECT * FROM charges WHERE admission = $1 ORDER BY charged_at DESC', [admissionId]);
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM charges ORDER BY charged_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['catalog', 'admission', 'charged_at', 'amount', 'performed_by'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE charges SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM charges WHERE id = $1', [id]);
    }
}

module.exports = Charge;