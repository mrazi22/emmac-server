const pool = require('../../../config/db');

class Triage {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO triage (
                id, visit, temperature, bp_systolic, bp_diastolic, pulse, 
                resp_rate, spo2, weight_kg, height_cm, chief_complaint, notes, recorded_by
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) 
            RETURNING *`,
            [
                data.id,
                data.visit,
                data.temperature,
                data.bp_systolic,
                data.bp_diastolic,
                data.pulse,
                data.resp_rate,
                data.spo2,
                data.weight_kg,
                data.height_cm,
                data.chief_complaint,
                data.notes,
                data.recorded_by
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM triage WHERE id = $1', [id]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM triage ORDER BY created_at DESC');
        return rows;
    }

    static async findByVisitId(visitId) {
        const { rows } = await pool.query('SELECT * FROM triage WHERE visit = $1 ORDER BY created_at DESC', [visitId]);
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = [
            'temperature', 'bp_systolic', 'bp_diastolic', 'pulse', 'resp_rate',
            'spo2', 'weight_kg', 'height_cm', 'chief_complaint', 'notes', 'recorded_by'
        ];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE triage SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM triage WHERE id = $1', [id]);
    }
}

module.exports = Triage;