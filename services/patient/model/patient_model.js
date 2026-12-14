const pool = require('../../../config/db');

class Patient {
    static async create(data) {
        const { rows } = await pool.query(
            `INSERT INTO patients (
                id, first, last, date_of_birth, sex, national_id, phone, address, emergency_contact, insurance
            )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                 RETURNING *`,
            [
                data.id,
                data.first,
                data.last,
                data.date_of_birth,
                data.sex,
                data.national_id,
                data.phone,
                data.address,
                data.emergency_contact,
                data.insurance
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM patients WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByNationalId(nationalId) {
        const { rows } = await pool.query('SELECT * FROM patients WHERE national_id = $1', [nationalId]);
        return rows[0];
    }

    static async findByPatientNo(patientNo) {
        const { rows } = await pool.query('SELECT * FROM patients WHERE patient_no = $1', [patientNo]);
        return rows[0];
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM patients ORDER BY created_at DESC');
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = ['first', 'last', 'date_of_birth', 'sex', 'national_id', 'phone', 'address', 'emergency_contact', 'insurance'];

        fields.forEach(field => {
            if (data[field] !== undefined) {
                setClause.push(`${field} = $${queryIndex++}`);
                values.push(data[field]);
            }
        });

        if (setClause.length === 0) {
            throw new Error('No valid fields provided for update');
        }

        values.push(id);
        const updateQuery = `UPDATE patients SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        const result = await pool.query('DELETE FROM patients WHERE id = $1', [id]);
        return result;
    }
}

module.exports = Patient;