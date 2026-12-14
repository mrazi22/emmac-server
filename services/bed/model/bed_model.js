const pool = require('../../../config/db');

class Bed {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO beds (id, ward, number, status)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [
                data.id,
                data.ward,
                data.number,
                data.status || 'Available'
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM beds WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByWardId(wardId) {
        const { rows } = await pool.query('SELECT * FROM beds WHERE ward = $1 ORDER BY number ASC', [wardId]);
        return rows;
    }

    static async findByWardAndNumber(wardId, number) {
        const { rows } = await pool.query('SELECT * FROM beds WHERE ward = $1 AND number = $2', [wardId, number]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM beds ORDER BY ward, number ASC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['ward', 'number', 'status'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE beds SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM beds WHERE id = $1', [id]);
    }
}

module.exports = Bed;