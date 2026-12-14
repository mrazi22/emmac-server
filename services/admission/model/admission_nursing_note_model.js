const pool = require("../../../config/db");

class AdmissionNursingNote {
    static async listByAdmission(admissionId) {
        const { rows } = await pool.query(
            `
      SELECT
        ann.*,
        jsonb_build_object(
          'id', u.id,
          'first', u.first,
          'last', u.last,
          'username', u.username,
          'email', u.email,
          'phone', u.phone,
          'role', u.role
        ) AS nurse
      FROM admission_nursing_notes ann
      JOIN users u ON u.id = ann.created_by
      WHERE ann.admission = $1
      ORDER BY ann.created_at DESC
      `,
            [admissionId]
        );
        return rows;
    }

    static async create({ id, admission, note, created_by }) {
        const { rows } = await pool.query(
            `
      INSERT INTO admission_nursing_notes (id, admission, note, created_by)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `,
            [id, admission, note, created_by]
        );
        return rows[0];
    }
}

module.exports = AdmissionNursingNote;
