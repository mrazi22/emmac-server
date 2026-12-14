const pool = require('../../../config/db');

class AdmissionDayVitals {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO admission_day_vitals (
                id, admission_day, recorded_by,
                temperature_c, bp_systolic, bp_diastolic,
                pulse_bpm, respiratory_rate, spo2_percent, notes
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            RETURNING *`,
            [
                data.id,
                data.admission_day,
                data.recorded_by,
                data.temperature_c,
                data.bp_systolic,
                data.bp_diastolic,
                data.pulse_bpm,
                data.respiratory_rate,
                data.spo2_percent,
                data.notes
            ]
        );
        return rows[0];
    }

    static async findByDay(admissionDayId) {
        const { rows } = await pool.query(
            `SELECT * FROM admission_day_vitals
             WHERE admission_day = $1
             ORDER BY recorded_at DESC`,
            [admissionDayId]
        );
        return rows;
    }
}

module.exports = AdmissionDayVitals;
