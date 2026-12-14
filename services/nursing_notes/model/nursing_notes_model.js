const pool = require('../../../config/db');

class NursingNote {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO nursing_notes (
                id, admission_day, created_by,
                observation, intervention, progress
            ) VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *`,
            [
                data.id,
                data.admission_day,
                data.created_by,
                data.observation,
                data.intervention,
                data.progress
            ]
        );
        return rows[0];
    }

    static async findByDay(admissionDayId) {
        const { rows } = await pool.query(
            `SELECT * FROM nursing_notes
             WHERE admission_day = $1
             ORDER BY created_at DESC`,
            [admissionDayId]
        );
        return rows;
    }
}

module.exports = NursingNote;
