const pool = require('../../../config/db');

class Note {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO notes (
                id, triage, doctor, complaint, assessment, diagnosis, plan,
                admit_requested, admit_reason, admit_status
            )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                 RETURNING *`,
            [
                data.id,
                data.triage,
                data.doctor,
                data.complaint,
                data.assessment,
                data.diagnosis,
                data.plan,
                !!data.admit_requested,
                data.admit_reason || null,
                data.admit_status || "none",
            ]
        );
        return rows[0];
    }


    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM notes WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByTriageId(triageId) {
        const { rows } = await pool.query('SELECT * FROM notes WHERE triage = $1 ORDER BY created_at DESC', [triageId]);
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM notes ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = [
            'triage','doctor','complaint','assessment','diagnosis','plan',
            'admit_requested','admit_reason','admit_status'
        ];


        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE notes SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM notes WHERE id = $1', [id]);
    }
}

module.exports = Note;