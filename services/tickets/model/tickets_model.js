const pool = require('../../../config/db');

class Ticket {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO tickets (id, triage, ticket_no, status, priority, department, picked_by, picked_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [
                data.id,
                data.triage,
                data.ticket_no,
                data.status,
                data.priority,
                data.department,
                data.picked_by || null,
                data.picked_at || null
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM tickets WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByTriageId(triageId) {
        const { rows } = await pool.query('SELECT * FROM tickets WHERE triage = $1 ORDER BY created_at DESC', [triageId]);
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM tickets ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['triage', 'ticket_no', 'status', 'priority', 'department', 'picked_by', 'picked_at'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE tickets SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM tickets WHERE id = $1', [id]);
    }
}

module.exports = Ticket;