const pool = require('../../../../config/db');

class Gateway {
    static async create(data) {
        const fieldsJson = data.fields ? JSON.stringify(data.fields) : null;

        const { rows } = await pool.query(
            `INSERT INTO gateways (id, name, code, display_name, description, required, enabled, fields)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [
                data.id,
                data.name,
                data.code,
                data.display_name,
                data.description,
                data.required,
                data.enabled !== undefined ? data.enabled : true,
                fieldsJson
            ]
        );

        return rows[0];
    }

    static async findAll() {
        const { rows } = await pool.query(
            `SELECT * FROM gateways ORDER BY created_at DESC`
        );
        return rows;
    }

    static async findById(id) {
        const { rows } = await pool.query(
            `SELECT * FROM gateways WHERE id = $1`,
            [id]
        );
        return rows[0];
    }

    static async findByCode(code) {
        const { rows } = await pool.query(
            `SELECT * FROM gateways WHERE code = $1`,
            [code]
        );
        return rows[0];
    }

    static async update(id, data) {
        const existingGateway = await pool.query(
            `SELECT id FROM gateways WHERE id = $1`,
            [id]
        );

        if (existingGateway.rows.length === 0) {
            throw new Error('Gateway not found');
        }

        const setClause = [];
        const values = [];
        let queryIndex = 1;

        if (data.name !== undefined) {
            setClause.push(`name = $${queryIndex++}`);
            values.push(data.name);
        }
        if (data.code !== undefined) {
            setClause.push(`code = $${queryIndex++}`);
            values.push(data.code);
        }
        if (data.display_name !== undefined) {
            setClause.push(`display_name = $${queryIndex++}`);
            values.push(data.display_name);
        }
        if (data.description !== undefined) {
            setClause.push(`description = $${queryIndex++}`);
            values.push(data.description);
        }
        if (data.enabled !== undefined) {
            setClause.push(`enabled = $${queryIndex++}`);
            values.push(data.enabled);
        }
        if (data.required !== undefined) {
            setClause.push(`required = $${queryIndex++}`);
            values.push(data.required);
        }
        if (data.fields !== undefined) {
            setClause.push(`fields = $${queryIndex++}`);
            values.push(JSON.stringify(data.fields));
        }


        if (setClause.length === 0) {
            throw new Error('No valid fields provided for update');
        }

        values.push(id);
        const updateQuery = `UPDATE gateways SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);

        return rows[0];
    }

    static async remove(id) {
        const { rows } = await pool.query(
            `DELETE FROM gateways WHERE id = $1 RETURNING *`,
            [id]
        );
        return rows[0];
    }
}

module.exports = Gateway;