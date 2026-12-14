const pool = require('../../../config/db');

class Queue {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO queues (id, ticket, action, performed_by)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [
                data.id,
                data.ticket,
                data.action,
                data.performed_by
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM queues WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByTicketId(ticketId) {
        const { rows } = await pool.query('SELECT * FROM queues WHERE ticket = $1 ORDER BY created_at DESC', [ticketId]);
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM queues ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['ticket', 'action', 'performed_by'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE queues SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM queues WHERE id = $1', [id]);
    }
}

module.exports = Queue;