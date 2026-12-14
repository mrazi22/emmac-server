// orders/model/order_model.js
const pool = require("../../../config/db");

class Order {
    /* ---------------- helpers ---------------- */

    static _safeJson(val) {
        try {
            if (!val) return null;
            if (typeof val === "object") return val;
            return JSON.parse(val);
        } catch {
            return null;
        }
    }

    static _computeTotalFromItems(items) {
        const arr = Array.isArray(items) ? items : [];
        return arr.reduce((sum, it) => {
            const units = Number(it?.units ?? 0) || 0;
            const price = Number(it?.selling_price ?? 0) || 0;
            return sum + units * price;
        }, 0);
    }

    static _mergeInsurance(existing, patch) {
        const base = existing && typeof existing === "object" ? existing : {};
        return { ...base, ...(patch || {}) };
    }

    static _assertAllowedStatus(status) {
        const allowed = ["pending", "approved", "rejected", "claimed", "not_required"];
        const s = String(status || "").toLowerCase();
        if (!allowed.includes(s)) {
            throw new Error(`Invalid insurance.status: ${status}. Allowed: ${allowed.join(", ")}`);
        }
        return s;
    }

    /* ---------------- CRUD ---------------- */

    static async create(data) {
        const itemsJson = JSON.stringify(data.items || []);
        const insuranceJson =
            data.insurance === undefined || data.insurance === null
                ? null
                : JSON.stringify(data.insurance);

        const labOrdersJson =
            data.lab_orders === undefined || data.lab_orders === null
                ? null
                : JSON.stringify(data.lab_orders);

        const { rows } = await pool.query(
            `INSERT INTO orders (
                id,
                visit,
                created_by,
                requested_by,
                is_internal,
                order_type,
                status,
                items,
                notes,
                insurance,
                lab_orders,
                is_archived,
                archived_at,
                archived_by,
                dispensed_at
            )
             VALUES (
                        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14,$15
                    )
                 RETURNING *`,
            [
                data.id,
                data.visit ?? null,
                data.created_by,
                data.requested_by ?? null,
                data.is_internal === true,
                data.order_type,
                data.status,
                itemsJson,
                data.notes ?? null,
                insuranceJson,
                labOrdersJson,

                // ✅ NEW
                data.is_archived ?? false,
                data.archived_at ?? null,
                data.archived_by ?? null,
                data.dispensed_at ?? null,
            ]

        );


        return rows[0];
    }

    static async findById(id) {
        const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1", [id]);
        return rows[0];
    }

    static async findByVisitId(visitId) {
        const { rows } = await pool.query(
            "SELECT * FROM orders WHERE visit = $1 ORDER BY created_at DESC",
            [visitId]
        );
        return rows;
    }

    static async getAll() {
        const { rows } = await pool.query("SELECT * FROM orders ORDER BY created_at DESC");
        return rows;
    }

    static async update(id, data) {
        const setClause = [];
        const values = [];
        let queryIndex = 1;

        const fields = [
            "visit",
            "created_by",
            "requested_by",
            "is_internal",
            "order_type",
            "status",
            "items",
            "notes",
            "insurance",
            "lab_orders",
            "is_archived",
            "archived_at",
            "archived_by",
            "dispensed_at",
        ];


        fields.forEach((field) => {
            if (data[field] !== undefined) {
                if (field === "items") {
                    values.push(JSON.stringify(data[field] || []));
                    setClause.push(`${field} = $${queryIndex++}`);
                    return;
                }

                if (field === "lab_orders") {
                    values.push(data[field] === null ? null : JSON.stringify(data[field] || []));
                    setClause.push(`${field} = $${queryIndex++}::jsonb`);
                    return;
                }

                if (field === "insurance") {
                    values.push(data[field] === null ? null : JSON.stringify(data[field]));
                    setClause.push(`${field} = $${queryIndex++}::jsonb`);
                    return;
                }

                values.push(data[field]);
                setClause.push(`${field} = $${queryIndex++}`);
            }
        });

        if (setClause.length === 0) throw new Error("No valid fields provided");

        values.push(id);
        const updateQuery = `UPDATE orders SET ${setClause.join(", ")} WHERE id = $${queryIndex} RETURNING *`;

        const { rows } = await pool.query(updateQuery, values);
        return rows[0];
    }

    static async delete(id) {
        return await pool.query("DELETE FROM orders WHERE id = $1", [id]);
    }

    /* ---------------- insurance (JSONB) ---------------- */

    static async verifyInsurance(id, { status, insurance_approved_amount } = {}) {
        const existing = await this.findById(id);
        if (!existing) throw new Error("Order not found");

        const base = this._safeJson(existing.insurance) || {};
        const required = !!base?.required;

        if (!required) throw new Error("Insurance is not required for this order");

        const current = String(base?.status || "").toLowerCase();
        if (current === "claimed") {
            throw new Error("This order is already CLAIMED and cannot be approved/rejected.");
        }

        const nextStatus = this._assertAllowedStatus(status);

        const items = this._safeJson(existing.items) || [];
        const total = this._computeTotalFromItems(items);

        const prevApproved = Number(base?.amounts?.approved ?? 0) || 0;
        const approved = Number(insurance_approved_amount ?? prevApproved) || 0;

        if (approved < 0) throw new Error("insurance_approved_amount cannot be negative");
        if (approved > total) throw new Error(`insurance_approved_amount cannot exceed total (${total})`);

        const patient_balance = Math.max(0, total - approved);

        const patch = {
            status: nextStatus,
            checked_at: new Date().toISOString(),
            amounts: { total, approved, patient_balance },
        };

        const merged = this._mergeInsurance(base, patch);

        const { rows } = await pool.query(
            `UPDATE orders SET insurance = $1::jsonb WHERE id = $2 RETURNING *`,
            [JSON.stringify(merged), id]
        );

        return rows[0];
    }

    static async getInsurancePending() {
        const { rows } = await pool.query(
            `SELECT *
       FROM orders
       WHERE (insurance->>'required')::boolean = true
         AND LOWER(insurance->>'status') = 'pending'
       ORDER BY created_at DESC`
        );
        return rows;
    }

    /* ---------------- Queues ---------------- */

    static async getQueueByType(orderType, { statusList = [], limit = 200, archived } = {}) {
        const type = String(orderType || "").toLowerCase();

        const where = [`LOWER(order_type) = $1`];
        const values = [type];
        let idx = 2;

        if (statusList.length) {
            where.push(`LOWER(status) = ANY($${idx}::text[])`);
            values.push(statusList.map((s) => String(s).toLowerCase()));
            idx++;
        }

        // ✅ NEW: archived filter
        if (archived === true) {
            where.push(`COALESCE(is_archived,false) = true`);
        }
        if (archived === false) {
            where.push(`COALESCE(is_archived,false) = false`);
        }

        values.push(limit);

        const { rows } = await pool.query(
            `SELECT *
             FROM orders
             WHERE ${where.join(" AND ")}
             ORDER BY created_at DESC
                 LIMIT $${idx}`,
            values
        );

        return rows;
    }


    // ✅ INTERNAL PHARMACY QUEUE
    static async getInternalPharmacyQueue({ statusList = ["requested", "ready"], limit = 200 } = {}) {
        const { rows } = await pool.query(
            `SELECT *
       FROM orders
       WHERE LOWER(order_type) = 'pharmacy_internal'
         AND LOWER(status) = ANY($1::text[])
       ORDER BY created_at DESC
       LIMIT $2`,
            [statusList.map((s) => String(s).toLowerCase()), limit]
        );
        return rows;
    }

    static async markInternalReady(id) {
        const existing = await this.findById(id);
        if (!existing) throw new Error("Order not found");
        if (String(existing.order_type || "").toLowerCase() !== "pharmacy_internal") {
            throw new Error("Not an internal pharmacy order");
        }

        const { rows } = await pool.query(
            `UPDATE orders
       SET status = 'Ready', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
            [id]
        );
        return rows[0];
    }

    static async markInternalReceived(id, userId) {


        const existing = await this.findById(id);
        if (String(existing.status).toLowerCase() === "received") {
            throw new Error("Order already received");
        }
        if (!existing) throw new Error("Order not found");

        if (String(existing.order_type || "").toLowerCase() !== "pharmacy_internal") {
            throw new Error("Not an internal pharmacy order");
        }

        const requester = existing.requested_by || existing.created_by;
        if (String(requester || "") !== String(userId || "")) {
            throw new Error("Only the requester can mark received");
        }

        const items = this._safeJson(existing.items) || [];

        // 🔽 Decrease stock for each item
        for (const it of items) {
            if (!it?.id) continue;

            const units = Number(it.units || 0);
            if (units <= 0) continue;

            await pool.query(
                `UPDATE catalog
       SET quantity = GREATEST(0, COALESCE(quantity, 0) - $1),
           updated_at = NOW()
       WHERE id = $2
         AND category = 'pharmacy_internal'`,
                [units, it.id]
            );
        }

        const { rows } = await pool.query(
            `UPDATE orders
     SET status = 'Received', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
            [id]
        );

        return rows[0];
    }
    static async markDispensedAndArchive(id, userId) {
        const existing = await this.findById(id);
        if (!existing) throw new Error("Order not found");

        const type = String(existing.order_type || "").toLowerCase();
        if (type !== "pharmacy" || !!existing.is_internal) {
            throw new Error("Not a patient pharmacy order");
        }

        const st = String(existing.status || "").toLowerCase();
        const billingOk = ["paid", "completed"].includes(st);
        if (!billingOk) {
            throw new Error(`Cannot dispense. Billing not settled (current: ${existing.status}).`);
        }

        const { rows } = await pool.query(
            `UPDATE orders
     SET is_archived = true,
         archived_at = NOW(),
         archived_by = $2,
         dispensed_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
            [id, userId]
        );

        return rows[0];
    }


}

module.exports = Order;
