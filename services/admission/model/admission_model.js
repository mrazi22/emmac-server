const pool = require('../../../config/db');

class Admission {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO admissions (id, note, "order", ward, bed, status, admitted_at, discharged_at, created_by, insurance)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
            [
                data.id,
                data.note,
                data.order,
                data.ward,
                data.bed,
                data.status || 'Admitted',
                data.admitted_at || new Date(),
                data.discharged_at || null,
                data.created_by,
                data.insurance
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM admissions WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByNoteId(noteId) {
        const { rows } = await pool.query('SELECT * FROM admissions WHERE note = $1 ORDER BY created_at DESC', [noteId]);
        return rows;
    }

    static async findByOrderId(orderId) {
        const { rows } = await pool.query('SELECT * FROM admissions WHERE "order" = $1', [orderId]);
        return rows[0];
    }

    static async findActiveByBedId(bedId) {
        const { rows } = await pool.query(
            "SELECT * FROM admissions WHERE bed = $1 AND status = 'Admitted'",
            [bedId]
        );
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM admissions ORDER BY created_at DESC');
        return rows;
    }

    static async getActive() {
        const { rows } = await pool.query(
            "SELECT * FROM admissions WHERE status = 'Admitted' ORDER BY created_at DESC"
        );
        return rows;
    }

    static async getArchived() {
        const { rows } = await pool.query(
            "SELECT * FROM admissions WHERE status <> 'Admitted' ORDER BY discharged_at DESC NULLS LAST, created_at DESC"
        );
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['note', 'order', 'ward', 'bed', 'status', 'admitted_at', 'discharged_at', 'created_by', 'insurance'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                const column = field === 'order' ? '"order"' : field;
                setClause.push(`${column} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) throw new Error('No valid fields provided');

        values.push(id);
        const updateQuery = `UPDATE admissions SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query('DELETE FROM admissions WHERE id = $1', [id]);
    }
}

module.exports = Admission;