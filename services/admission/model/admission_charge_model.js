const pool = require("../../../config/db");

class AdmissionCharge {
    static async listByAdmission(admissionId) {
        const { rows } = await pool.query(
            `
                SELECT
                    ac.*,
                    jsonb_build_object(
                            'id', c.id,
                            'code', c.code,
                            'name', c.name,
                            'category', c.category,
                            'unit_price', c.unit_price
                    ) AS catalog
                FROM admission_charges ac
                    JOIN catalog c ON c.id = ac.catalog
                WHERE ac.admission = $1
                ORDER BY ac.charge_date DESC, ac.created_at DESC
            `,
            [admissionId]
        );
        return rows;
    }

    // ✅ Fix option A: compute totals on backend (Insurance Desk, ledgers, etc.)
    static async sumByAdmission(admissionId) {
        const { rows } = await pool.query(
            `
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM admission_charges
                WHERE admission = $1
            `,
            [admissionId]
        );
        return Number(rows?.[0]?.total || 0);
    }

    static async create({
                            id,
                            admission,
                            catalog,
                            units,
                            charge_date,
                            unit_price,
                            amount,
                            created_by,
                        }) {
        const { rows } = await pool.query(
            `
      INSERT INTO admission_charges (
        id, admission, catalog, units, charge_date,
        unit_price, amount, created_by
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *
      `,
            [id, admission, catalog, units, charge_date, unit_price, amount, created_by]
        );
        return rows[0];
    }
}

module.exports = AdmissionCharge;
