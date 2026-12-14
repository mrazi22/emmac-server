const pool = require('../../../config/db');

class AdmissionDay {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO admission_days (id, admission, day_date, created_by)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (admission, day_date)
             DO UPDATE SET updated_at = NOW()
             RETURNING *`,
            [data.id, data.admission, data.day_date, data.created_by]
        );
        return rows[0];
    }

    static async findByAdmission(admissionId) {
        const { rows } = await pool.query(
            `SELECT * FROM admission_days
             WHERE admission = $1
             ORDER BY day_date DESC`,
            [admissionId]
        );
        return rows;
    }

    static async findToday(admissionId) {
        const { rows } = await pool.query(
            `SELECT * FROM admission_days
             WHERE admission = $1 AND day_date = CURRENT_DATE`,
            [admissionId]
        );
        return rows[0];
    }
}

module.exports = AdmissionDay;
