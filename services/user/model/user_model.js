const pool = require('../../..//config/db');
class User {
    static async create(userData) {
        const { rows } = await pool.query(
            `INSERT INTO users (id, username, first, last, email, phone, active, password, role, permissions)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
            [
                userData.id,
                userData.username,
                userData.first,
                userData.last,
                userData.email,
                userData.phone,
                userData.active,
                userData.password,
                userData.role,
                userData.permissions,
            ]
        );
        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
        return rows[0];
    }

    static async findByUsername(username) {
        const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
        return rows[0];
    }

    static async findByEmail(email) {
        const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        return rows[0];
    }

    static async update(id, userData) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        if (userData.username !== undefined) {
            setClause.push(`username = $${queryIndex++}`);
            values.push(userData.username);
        }
        if (userData.first !== undefined) {
            setClause.push(`first = $${queryIndex++}`);
            values.push(userData.first);
        }
        if (userData.last !== undefined) {
            setClause.push(`last = $${queryIndex++}`);
            values.push(userData.last);
        }
        if (userData.email !== undefined) {
            setClause.push(`email = $${queryIndex++}`);
            values.push(userData.email);
        }
        if (userData.phone !== undefined) {
            setClause.push(`phone = $${queryIndex++}`);
            values.push(userData.phone);
        }
        if (userData.active !== undefined) {
            setClause.push(`active = $${queryIndex++}`);
            values.push(userData.active);
        }
        if (userData.password !== undefined) {
            setClause.push(`password = $${queryIndex++}`);
            values.push(userData.password);
        }
        if (userData.role !== undefined) {
            setClause.push(`role = $${queryIndex++}`);
            values.push(userData.role);
        }
        if (userData.permissions !== undefined) {
            setClause.push(`permissions = $${queryIndex++}`);
            values.push(userData.permissions);
        }

        if (setClause.length === 0) {
            throw new Error('No valid fields provided for update');
        }

        values.push(id);
        const updateQuery = `UPDATE users SET ${setClause.join(', ')} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        const result = await pool.query('DELETE FROM users WHERE id = $1', [id]);
        return result;
    }

    static async getAll() {
        const { rows } = await pool.query('SELECT * FROM users');
        return rows;
    }
    static async searchByField(field, query) {
        const validFields = ['username', 'email', 'first', 'last', 'phone'];

        if (!validFields.includes(field)) {
            throw new Error('Invalid search field');
        }

        const searchQuery = `SELECT * FROM users WHERE LOWER(${field}) LIKE LOWER($1)`;
        const { rows } = await pool.query(searchQuery, [`%${query}%`]);
        return rows;
    }

    static async searchAll(query) {
        const searchQuery = `
        SELECT * FROM users 
        WHERE LOWER(username) LIKE LOWER($1)
        OR LOWER(email) LIKE LOWER($1)
        OR LOWER(first) LIKE LOWER($1)
        OR LOWER(last) LIKE LOWER($1)
        OR LOWER(phone) LIKE LOWER($1)
    `;
        const { rows } = await pool.query(searchQuery, [`%${query}%`]);
        return rows;
    }

}

module.exports = User;