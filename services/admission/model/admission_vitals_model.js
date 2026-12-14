const pool = require("../../../config/db");

class AdmissionVitals {
    static async create(data) {
        const {
            admission, // ✅ admission UUID (from req.params.id)
            created_by,
            recorded_at,
            temperature,
            bp_systolic,
            bp_diastolic,
            pulse,
            resp_rate,
            spo2,
            weight_kg,
            notes,
        } = data;

        const { rows } = await pool.query(
            `INSERT INTO admission_vitals (
                admission,
                created_by,
                recorded_at,
                temperature,
                bp_systolic,
                bp_diastolic,
                pulse,
                resp_rate,
                spo2,
                weight_kg,
                notes
            )
             VALUES ($1,$2,COALESCE($3, NOW()),$4,$5,$6,$7,$8,$9,$10,$11)
                 RETURNING *`,
            [
                admission,
                created_by,
                recorded_at || null,
                temperature ?? null,
                bp_systolic ?? null,
                bp_diastolic ?? null,
                pulse ?? null,
                resp_rate ?? null,
                spo2 ?? null,
                weight_kg ?? null,
                notes ?? null,
            ]
        );

        return rows[0];
    }

    static async listByAdmission(admissionId) {
        const { rows } = await pool.query(
            `SELECT *
             FROM admission_vitals
             WHERE admission = $1
             ORDER BY recorded_at DESC, created_at DESC`,
            [admissionId]
        );
        return rows;
    }
}

module.exports = AdmissionVitals;
