const pool = require("../../../config/db");

class Ward {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO wards (id, name, catalog, catalog_items, active)
             VALUES ($1, $2, $3, $4, $5)
                 RETURNING *`,
            [
                data.id,
                data.name,
                data.catalog || null, // legacy single
                JSON.stringify(data.catalog_items || []), // ✅ new multi
                data.active !== undefined ? data.active : true,
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query("SELECT * FROM wards WHERE id = $1", [id]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query("SELECT * FROM wards ORDER BY created_at DESC");
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let idx = 1;

        // allow updates for these fields
        const fields = ["name", "catalog", "catalog_items", "active"];

        for (const field of fields) {
            if (data[field] !== undefined) {
                if (field === "catalog_items") {
                    values.push(JSON.stringify(data.catalog_items || []));
                } else {
                    values.push(data[field]);
                }
                setClause.push(`${field} = $${idx++}`);
            }
        }

        if (setClause.length === 0) throw new Error("No valid fields provided");

        values.push(id);
        const q = `UPDATE wards SET ${setClause.join(", ")} WHERE id = $${idx} RETURNING *`;
        const { rows } = await pool.query(q, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query("DELETE FROM wards WHERE id = $1", [id]);
    }
}

module.exports = Ward;
