const pool = require('../../../../config/db');

class Method {
    static async create(data) {
        const configJson = JSON.stringify(data.configurations);

        const { rows } = await pool.query(
            `INSERT INTO methods (id, gateway, name, is_enabled, configurations)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [
                data.id,
                data.gateway,
                data.name,
                data.is_enabled !== undefined ? data.is_enabled : true,
                configJson
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM methods WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByGatewayId(gatewayId) {
        const { rows } = await pool.query('SELECT * FROM methods WHERE gateway = $1 ORDER BY created_at DESC', [gatewayId]);
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM methods ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['gateway', 'name', 'is_enabled', 'configurations'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                if (field === 'configurations') {
                    values.push(JSON.stringify(data[field]));
                } else {
                    values.push(data[field]);
                }
                setClause.push(`${field} = $${queryIndex++}`);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE methods SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM methods WHERE id = $1', [id]);
    }
}

module.exports = Method;