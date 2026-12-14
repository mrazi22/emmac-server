const pool = require("../../../config/db");

class Catalog {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO catalog (id, code, name, category, unit_price, active, quantity, drug_type)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 RETURNING *`,
            [
                data.id,
                data.code,
                data.name,
                data.category,
                data.unit_price,
                data.active,
                data.quantity ?? null,      // ✅ allow NULL for service items
                data.drug_type ?? null,     // ✅ jsonb (e.g. { form: "tablet" })
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query("SELECT * FROM catalog WHERE id = $1", [id]);
        return rows[0];
    }

    static async findByCode(code) {
        const { rows } = await pool.query("SELECT * FROM catalog WHERE code = $1", [code]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query("SELECT * FROM catalog ORDER BY name ASC");
        return rows;
    }

    static async getByCategory(category) {
        const { rows } = await pool.query(
            "SELECT * FROM catalog WHERE category = $1 AND active = true ORDER BY name ASC",
            [category]
        );
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        // ✅ add drug_type
        const fields = ["code", "name", "category", "unit_price", "active", "quantity", "drug_type"];

        for (const field of fields) {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        }

        // optional: touch updated_at if your schema expects it (you already have updated_at)
        setClause.push(`updated_at = NOW()`);

        if (setClause.length === 0) throw new Error("No valid fields provided");

        values.push(id);

        const updateQuery = `
            UPDATE catalog
            SET ${setClause.join(", ")}
            WHERE id = $${queryIndex}
                RETURNING *
        `;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    // ✅ Stock increase (only items with quantity NOT NULL)
    // ✅ Stock increase (only items with quantity NOT NULL)
    static async increaseQuantity(id, amount, client = pool) {
        const query = `
            UPDATE catalog
            SET quantity = quantity + $1,
                updated_at = NOW()
            WHERE id = $2
              AND quantity IS NOT NULL
                RETURNING *
        `;
        const { rows } = await client.query(query, [amount, id]);
        return rows[0]; // null => not stock item
    }

// ✅ Stock decrease (prevent negative)
    static async decreaseQuantity(id, amount, client = pool) {
        const query = `
            UPDATE catalog
            SET quantity = quantity - $1,
                updated_at = NOW()
            WHERE id = $2
              AND quantity IS NOT NULL
              AND quantity >= $1
                RETURNING *
        `;
        const { rows } = await client.query(query, [amount, id]);
        return rows[0]; // null => not stock item OR insufficient stock
    }


    static async delete(id) {
        return await pool.query("DELETE FROM catalog WHERE id = $1", [id]);
    }
}

module.exports = Catalog;
