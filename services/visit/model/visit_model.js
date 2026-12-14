const pool = require('../../../config/db');

class Visit {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO visits (id, patient, visit_number, status, created_by)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [
                data.id,
                data.patient,
                data.visit_number,
                data.status,
                data.created_by
            ]
        );
        return rows[0];
    }



    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM visits WHERE id = $1', [id]);
        return rows[0];
    }

    // ✅ NEW: list visits by patient (latest first)
    static async findByPatientId(patientId) {
        const { rows } = await pool.query(
            `SELECT * 
             FROM visits 
             WHERE patient = $1
             ORDER BY created_at DESC`,
            [patientId]
        );
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM visits ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['patient', 'visit_number', 'status', 'created_by'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        setClause.push(`updated_at = NOW()`);

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE visits SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM visits WHERE id = $1', [id]);
    }
}

module.exports = Visit;