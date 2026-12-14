const Order = require("../model/order_model");
const OrderUtils = require("../utils/order_utils");
const Visit = require("../../visit/model/visit_model");
const Catalog = require("../../catalog/model/catalog_model");
const pool = require("../../../config/db");
const { v1: uuidv1 } = require("uuid");

/* ---------------- helpers ---------------- */

const LAB_STATUSES = new Set([
    "ordered",
    "collected",
    "processing",
    "completed",
    "cancelled",
]);

const normLabStatus = (s) => String(s || "").trim().toLowerCase();

const nowISO = () => new Date().toISOString();

const safeArray = (v) => (Array.isArray(v) ? v : []);

const assertLabStatus = (s) => {
    const st = normLabStatus(s);
    if (!LAB_STATUSES.has(st)) {
        throw new Error(
            `Invalid lab status: ${s}. Allowed: ${Array.from(LAB_STATUSES).join(", ")}`
        );
    }
    return st;
};

const computeTotal = (items = []) =>
    (Array.isArray(items) ? items : []).reduce(
        (sum, i) => sum + Number(i.units || 0) * Number(i.selling_price || 0),
        0
    );

const normalizeInsurance = ({ insurance, items }) => {
    const total = computeTotal(items);

    // CASH / MPESA (no insurance required)
    if (!insurance || insurance.required !== true) {
        return {
            required: false,
            status: "not_required",
            checked_at: null,
            amounts: {
                total,
                approved: 0,
                patient_balance: total,
            },
        };
    }

    // INSURANCE (SHA)
    return {
        required: true,
        provider: insurance.provider || "SHA",
        category: insurance.category || "outpatient",
        status: "pending",
        checked_at: null,
        amounts: {
            total,
            approved: 0,
            patient_balance: total,
        },
    };
};

const buildInsuranceFromPatient = (patientInsurance) => {
    if (!patientInsurance) return null;

    // patientInsurance.required must be true to be treated as insured
    const required = patientInsurance.required === true;

    if (!required) return null;

    return {
        required: true,
        provider: patientInsurance.provider || "SHA",
        // orders are outpatient by default; admission will be inpatient
        category: patientInsurance.category || "outpatient",
        // insurance desk will approve later
        status: "pending",
        checked_at: patientInsurance.checked_at || null,
    };
};


class OrderController {
    /* =========================
       ✅ CREATE
       ========================= */
    static async createOrder(req, res) {
        try {
            const {
                visit,
                created_by,
                order_type,
                status,
                items,
                notes,
                insurance,
                // ✅ internal fields
                requested_by,
            } = req.body;

            const orderType = String(order_type || "").trim().toLowerCase();
            const isInternal = orderType === "pharmacy_internal";

            // ✅ required fields depend on internal vs patient order
            if (isInternal) {
                if (!created_by) {
                    return res.status(400).json({
                        status: false,
                        message: "Missing required fields (created_by) for internal orders",
                    });
                }
            } else {
                if (!visit || !created_by || !orderType) {
                    return res.status(400).json({
                        status: false,
                        message: "Missing required fields (visit, created_by, order_type)",
                    });
                }
            }

            // ✅ enforce allowed types
            const allowed = new Set([
                "pharmacy",
                "lab",
                "radiology",
                "procedure",
                "pharmacy_internal",
                "registration",
                "admission",
            ]);
            if (!allowed.has(orderType)) {
                return res.status(400).json({
                    status: false,
                    message: `Invalid order_type: ${order_type}. Allowed: ${Array.from(allowed).join(", ")}`,
                });
            }

            if (items && !Array.isArray(items)) {
                return res.status(400).json({ status: false, message: "Items must be an array" });
            }

            /* =========================
               ✅ Fix: inherit patient insurance from visit (Option A)
               - If client didn't send insurance, fetch visit -> patient -> insurance
               - If patientInsurance.required === true => treat order as insured (pending)
               ========================= */

            const buildInsuranceFromPatient = (patientInsurance) => {
                if (!patientInsurance) return null;

                const required = patientInsurance.required === true;
                if (!required) return null;

                return {
                    required: true,
                    provider: patientInsurance.provider || "SHA",
                    category: patientInsurance.category || "outpatient",
                    status: "pending",
                    checked_at: patientInsurance.checked_at || null,
                };
            };

            let effectiveInsurance = insurance;

            if (!isInternal) {
                // Only auto-infer if insurance not provided
                if (!effectiveInsurance) {
                    try {
                        // NOTE: adjust this to YOUR actual Visit model import + method.
                        // e.g. const Visit = require("../model/visit_model");
                        // and Visit.findById should return patient + patient.insurance populated.
                        const Visit = require("../model/visit_model");
                        const visitRow = await Visit.findById(visit);

                        const patientIns = visitRow?.patient?.insurance || null;
                        effectiveInsurance = buildInsuranceFromPatient(patientIns);
                    } catch (e) {
                        // fallback => cash behavior
                        effectiveInsurance = null;
                    }
                }
            }

            // ✅ internal orders are NOT billable
            const normalizedInsurance = isInternal
                ? {
                    required: false,
                    status: "not_required",
                    checked_at: null,
                    amounts: { total: 0, approved: 0, patient_balance: 0 },
                }
                : normalizeInsurance({ insurance: effectiveInsurance, items: items || [] });

            const id = uuidv1();

            const rawOrder = await Order.create({
                id,
                visit: isInternal ? null : visit,
                created_by,
                requested_by: isInternal ? (requested_by || created_by) : null,
                is_internal: isInternal,

                order_type: orderType,
                status: status || (isInternal ? "Requested" : "Draft"),

                items: items || [],
                notes,
                insurance: normalizedInsurance,
                lab_orders: null,
            });

            const populatedOrder = await OrderUtils.populate(rawOrder);

            if (global.io) global.io.emit("order_created", populatedOrder);

            return res.status(201).json({
                status: true,
                message: "Order created successfully",
                data: populatedOrder,
            });
        } catch (error) {
            console.error("Error createOrder:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }


    static async getInternalPharmacyQueue(req, res) {
        try {
            const statuses = req.query.statuses
                ? String(req.query.statuses).split(",")
                : ["Requested", "Ready", "Received"];

            const raw = await Order.getInternalPharmacyQueue({
                statusList: statuses,
                limit: 200,
            });

            const populated = await OrderUtils.populate(raw);
            return res.status(200).json({ status: true, data: populated });
        } catch (e) {
            return res.status(500).json({ status: false, message: e.message });
        }
    }

    // ✅ PHARMACY MARKS READY
    static async markInternalReady(req, res) {
        try {
            const { id } = req.params;
            if (!id) return res.status(400).json({ status: false, message: "Missing order id" });

            const raw = await Order.markInternalReady(id);
            const populated = await OrderUtils.populate(raw);

            if (global.io) global.io.emit("order_updated", populated);
            return res.status(200).json({ status: true, message: "Marked ready", data: populated });
        } catch (e) {
            return res.status(400).json({ status: false, message: e.message });
        }
    }

    // ✅ USER MARKS RECEIVED
    static async markInternalReceived(req, res) {
        try {
            const { id } = req.params;
            const { user_id } = req.body;

            if (!id) return res.status(400).json({ status: false, message: "Missing order id" });
            if (!user_id) return res.status(400).json({ status: false, message: "Missing user_id" });

            const raw = await Order.markInternalReceived(id, user_id);
            const populated = await OrderUtils.populate(raw);

            if (global.io) global.io.emit("order_updated", populated);
            return res.status(200).json({ status: true, message: "Marked received", data: populated });
        } catch (e) {
            return res.status(400).json({ status: false, message: e.message });
        }
    }

    static async addLabOrders(req, res) {
        try {
            const { id } = req.params;

            if (!id) {
                return res.status(400).json({ status: false, message: "Missing order id" });
            }

            const existing = await Order.findById(id);
            if (!existing) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            // supports either { items: [...] } or direct array body
            const incoming = req.body?.items ?? req.body;
            const items = safeArray(incoming);

            if (!items.length) {
                return res.status(400).json({
                    status: false,
                    message: "Provide lab orders array in body (items: [...])",
                });
            }

            // current lab_orders
            const current = safeArray(existing.lab_orders);

            const newOnes = items.map((x) => {
                const test_item_id = x.test_item_id || x.catalog_item_id || x.item_id;
                if (!test_item_id) throw new Error("Missing test_item_id for a lab order item");

                const status = x.status ? assertLabStatus(x.status) : "ordered";

                return {
                    id: uuidv1(),
                    test_item_id: String(test_item_id),
                    test_code: x.test_code ? String(x.test_code) : null,
                    test_name: x.test_name ? String(x.test_name) : null,

                    priority: x.priority ? String(x.priority) : "routine",
                    notes: x.notes ? String(x.notes) : "",

                    status,
                    ordered_at: nowISO(),
                    collected_at: null,
                    completed_at: null,

                    // Phase 2 payload
                    result: x.result ?? null,
                    attachments: x.attachments ?? [],
                };
            });

            const updatedRaw = await Order.update(id, { lab_orders: [...current, ...newOnes] });
            const populated = await OrderUtils.populate(updatedRaw);

            if (global.io) global.io.emit("order_updated", populated);

            return res.status(200).json({
                status: true,
                message: "Lab orders added",
                data: populated,
            });
        } catch (e) {
            console.error("addLabOrders error:", e);
            return res.status(400).json({
                status: false,
                message: e.message || "Failed to add lab orders",
            });
        }
    }


    static async getPharmacyQueue(req, res) {
        try {
            const statuses = (req.query.statuses ? String(req.query.statuses).split(",") : []);

            // ✅ NEW: archived filter (true/false)
            const archivedParam = req.query.archived;
            let archived;
            if (archivedParam === "true") archived = true;
            if (archivedParam === "false") archived = false;

            const raw = await Order.getQueueByType("pharmacy", {
                statusList: statuses,
                limit: 200,
                archived, // ✅ pass into model
            });

            const populated = await OrderUtils.populate(raw);
            return res.status(200).json({ status: true, data: populated });
        } catch (e) {
            return res.status(500).json({ status: false, message: e.message });
        }
    }


    static async dispenseComplete(req, res) {
        const client = pool.connect ? await pool.connect() : pool;


        try {
            const { id } = req.params;
            const { user_id } = req.body;

            if (!id) return res.status(400).json({ status: false, message: "Missing order id" });
            if (!user_id) return res.status(400).json({ status: false, message: "Missing user_id" });

            const existing = await Order.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Order not found" });

            // ✅ ensure it's a patient pharmacy order (NOT internal)
            const orderType = String(existing.order_type || "").toLowerCase();
            if (orderType !== "pharmacy" || !!existing.is_internal) {
                return res.status(400).json({ status: false, message: "Not a patient pharmacy order" });
            }

            // ✅ idempotency: prevent double stock reduction
            if (existing.is_archived || existing.dispensed_at) {
                const populated = await OrderUtils.populate(existing);
                return res.status(200).json({
                    status: true,
                    message: "Order already dispensed (no changes applied).",
                    data: populated,
                });
            }

            // ✅ billing gate
            const st = String(existing.status || "").toLowerCase();
            const billingOk = ["paid", "completed"].includes(st);
            if (!billingOk) {
                return res.status(400).json({
                    status: false,
                    message: `Cannot dispense. Billing not settled (current: ${existing.status}).`,
                });
            }

            const items = Order._safeJson(existing.items) || [];
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ status: false, message: "Order has no items." });
            }

            await client.query("BEGIN");

            // ✅ decrease stock for each dispensed item
            for (const it of items) {
                const itemId = it?.id;
                const units = Number(it?.units || 0);

                if (!itemId || units <= 0) continue;

                // prefer Catalog.decreaseQuantity (prevents negative)
                const updated = await Catalog.decreaseQuantity(itemId, units, client);

                if (!updated) {
                    // figure out why (not stock or insufficient)
                    const row = await Catalog.findById(itemId);
                    const name = row?.name || itemId;

                    await client.query("ROLLBACK");

                    if (row?.quantity === null || row?.quantity === undefined) {
                        return res.status(400).json({
                            status: false,
                            message: `Item is not stock-controlled: ${name}`,
                        });
                    }

                    return res.status(400).json({
                        status: false,
                        message: `Insufficient stock for ${name}. Available ${row.quantity}, required ${units}.`,
                    });
                }
            }

            // ✅ archive + dispensed audit fields
            const raw = await Order.update(id, {
                is_archived: true,
                archived_at: new Date().toISOString(),
                archived_by: user_id,
                dispensed_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            });

            await client.query("COMMIT");

            const populated = await OrderUtils.populate(raw);
            if (global.io) global.io.emit("order_updated", populated);

            return res.status(200).json({
                status: true,
                message: "Dispense completed & stock reduced",
                data: populated,
            });
        } catch (e) {
            try { await client.query("ROLLBACK"); } catch {}
            return res.status(500).json({ status: false, message: e.message || "Internal Server Error" });
        } finally {
            if (client?.release) client.release();

        }
    }


    static async markDispensedAndArchive(req, res) {
        try {
            const { id } = req.params;
            const { user_id } = req.body;

            if (!id) return res.status(400).json({ status: false, message: "Missing order id" });
            if (!user_id) return res.status(400).json({ status: false, message: "Missing user_id" });

            const raw = await Order.markDispensedAndArchive(id, user_id);
            const populated = await OrderUtils.populate(raw);

            if (global.io) global.io.emit("order_updated", populated);

            return res.status(200).json({
                status: true,
                message: "Dispensed and archived",
                data: populated,
            });
        } catch (e) {
            return res.status(400).json({ status: false, message: e.message || "Failed to dispense" });
        }
    }




    static async getLabQueue(req, res) {
        try {
            // default statuses if none passed
            const statusesParam = req.query.statuses
                ? String(req.query.statuses)
                : "ordered,collected,processing";

            const statuses = statusesParam
                .split(",")
                .map((s) => String(s || "").trim().toLowerCase())
                .filter(Boolean);

            // ✅ fetch lab orders (you can filter by order_type at DB level)
            const rawOrders = await Order.getQueueByType("lab", { limit: 500 });
            // or: await Order.getAllByType?.("lab") if you have it

            const populated = await OrderUtils.populate(rawOrders);

            // ✅ flatten lab_orders -> rows
            const rows = [];
            for (const o of populated) {
                const labOrders = Array.isArray(o?.lab_orders) ? o.lab_orders : [];
                for (const lo of labOrders) {
                    const st = String(lo?.status || "").toLowerCase();
                    if (statuses.length && !statuses.includes(st)) continue;

                    const visit = o?.visit || null;
                    const patient = visit?.patient || null;

                    rows.push({
                        order_id: o.id,
                        visit_id: visit?.id,

                        patient_name: patient ? `${patient.first || ""} ${patient.last || ""}`.trim() : null,
                        patient_no: patient?.patient_no || null,

                        lab_order_id: lo.id,
                        test_item_id: lo.test_item_id,
                        test_code: lo.test_code || null,
                        test_name: lo.test_name || null,
                        lab_status: st,
                        priority: lo.priority || "routine",
                        notes: lo.notes || "",

                        ordered_at: lo.ordered_at,
                        collected_at: lo.collected_at || null,
                        completed_at: lo.completed_at || null,

                        result: lo.result ?? null,
                        attachments: Array.isArray(lo.attachments) ? lo.attachments : [],
                    });
                }
            }

            // newest first
            rows.sort((a, b) => {
                const ta = new Date(a.ordered_at || 0).getTime();
                const tb = new Date(b.ordered_at || 0).getTime();
                return tb - ta;
            });

            return res.status(200).json({ status: true, data: rows });
        } catch (e) {
            console.error("getLabQueue error:", e);
            return res.status(500).json({ status: false, message: e.message || "Failed to load lab queue" });
        }
    }





    static async updateLabOrderStatus(req, res) {
        try {
            const { id, labOrderId } = req.params;
            const { status } = req.body;

            if (!id || !labOrderId) {
                return res.status(400).json({ status: false, message: "Missing ids" });
            }

            const existing = await Order.findById(id);
            if (!existing) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            const nextStatus = assertLabStatus(status);

            const current = safeArray(existing.lab_orders);
            const idx = current.findIndex((x) => String(x?.id) === String(labOrderId));
            if (idx === -1) {
                return res.status(404).json({
                    status: false,
                    message: "Lab order not found on this order",
                });
            }

            const lo = { ...(current[idx] || {}) };
            lo.status = nextStatus;

            // timestamps
            if (nextStatus === "collected") lo.collected_at = nowISO();
            if (nextStatus === "completed") lo.completed_at = nowISO();

            current[idx] = lo;

            const updatedRaw = await Order.update(id, { lab_orders: current });
            const populated = await OrderUtils.populate(updatedRaw);

            if (global.io) global.io.emit("order_updated", populated);

            return res.status(200).json({
                status: true,
                message: "Lab order status updated",
                data: populated,
            });
        } catch (e) {
            console.error("updateLabOrderStatus error:", e);
            return res.status(400).json({
                status: false,
                message: e.message || "Failed to update lab status",
            });
        }
    }


    static async updateLabOrderResult(req, res) {
        try {
            const { id, labOrderId } = req.params;
            const { result, attachments } = req.body;

            if (!id || !labOrderId) {
                return res.status(400).json({ status: false, message: "Missing ids" });
            }

            const existing = await Order.findById(id);
            if (!existing) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            const current = safeArray(existing.lab_orders);
            const idx = current.findIndex((x) => String(x?.id) === String(labOrderId));
            if (idx === -1) {
                return res.status(404).json({
                    status: false,
                    message: "Lab order not found on this order",
                });
            }

            const lo = { ...(current[idx] || {}) };

            // store any JSON payload (numbers, strings, panels, etc.)
            lo.result = result ?? lo.result ?? null;

            // optional: list of uploaded file metadata/urls
            if (attachments !== undefined) {
                lo.attachments = Array.isArray(attachments) ? attachments : [];
            }

            // if results entered, you may want to auto-complete
            // (optional – remove if you want manual completion)
            if (lo.result && String(lo.status || "") !== "completed") {
                lo.status = "completed";
                lo.completed_at = lo.completed_at || nowISO();
            }

            current[idx] = lo;

            const updatedRaw = await Order.update(id, { lab_orders: current });
            const populated = await OrderUtils.populate(updatedRaw);

            if (global.io) global.io.emit("order_updated", populated);

            return res.status(200).json({
                status: true,
                message: "Lab result saved",
                data: populated,
            });
        } catch (e) {
            console.error("updateLabOrderResult error:", e);
            return res.status(400).json({
                status: false,
                message: e.message || "Failed to save lab result",
            });
        }
    }





    /* =========================
       ✅ SHA verify / approval (CONTROLLER VERSION)
       PUT /orders/:id/verify-insurance
       ========================= */
    static async verifyInsurance(req, res) {
        try {
            const { id } = req.params;
            const { status, insurance_approved_amount } = req.body;

            if (!id) {
                return res.status(400).json({ status: false, message: "Missing order id" });
            }

            // ✅ IMPORTANT: call the MODEL method (this is where logic lives)
            const rawUpdated = await Order.verifyInsurance(id, { status, insurance_approved_amount });

            const populatedUpdated = await OrderUtils.populate(rawUpdated);

            if (global.io) global.io.emit("order_updated", populatedUpdated);

            return res.status(200).json({
                status: true,
                message: "Insurance updated successfully",
                data: populatedUpdated,
            });
        } catch (e) {
            console.error("verifyInsurance error:", e);
            return res.status(400).json({
                status: false,
                message: e.message || "Failed to verify insurance",
            });
        }
    }

    /* =========================
       ✅ Insurance desk queue
       GET /orders/insurance/pending
       (DB-filtered + grouped by visit)
       ========================= */
    static async getInsurancePending(req, res) {
        try {
            // ✅ DB-level filter (safe, fast)
            const pendingOrders = await Order.getInsurancePending();

            // ✅ populate visit/patient/items + JSON-safe insurance/items
            const populatedOrders = await OrderUtils.populate(pendingOrders);

            // ✅ group by visit and aggregate totals
            const byVisit = new Map();

            for (const o of populatedOrders) {
                const visitId = o?.visit?.id;
                if (!visitId) continue;

                if (!byVisit.has(visitId)) {
                    byVisit.set(visitId, {
                        visit: o.visit,
                        patient: o.visit?.patient,
                        insurance: {
                            required: true,
                            status: "pending",
                            provider: o?.insurance?.provider || "SHA",
                            category: o?.insurance?.category || "outpatient",
                        },
                        orders: [],
                        totals: { total: 0, approved: 0, patient_balance: 0 },
                        counts: { orders: 0, items: 0 },
                    });
                }

                const grp = byVisit.get(visitId);

                grp.orders.push(o);
                grp.counts.orders += 1;

                const total = Number(o?.insurance?.amounts?.total ?? 0) || 0;
                const approved = Number(o?.insurance?.amounts?.approved ?? 0) || 0;
                const patient_balance = Number(o?.insurance?.amounts?.patient_balance ?? 0) || 0;

                grp.totals.total += total;
                grp.totals.approved += approved;
                grp.totals.patient_balance += patient_balance;

                // items count = sum units
                grp.counts.items += (o.items || []).reduce(
                    (s, it) => s + (Number(it.units ?? 0) || 0),
                    0
                );
            }

            const rows = Array.from(byVisit.values());

            return res.status(200).json({ status: true, data: rows });
        } catch (e) {
            console.error("getInsurancePending error:", e);
            return res.status(500).json({
                status: false,
                message: e.message || "Internal Server Error",
            });
        }
    }

    /* =========================
       GET ALL
       ========================= */
    static async getAllOrders(req, res) {
        try {
            const rawOrders = await Order.getAll();
            const populatedOrders = await OrderUtils.populate(rawOrders);

            return res.status(200).json({
                status: true,
                data: populatedOrders,
            });
        } catch (error) {
            console.error("getAllOrders error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    /* =========================
       GET BY ID
       ========================= */
    static async getOrderById(req, res) {
        try {
            const { id } = req.params;
            const rawOrder = await Order.findById(id);

            if (!rawOrder) {
                return res.status(404).json({
                    status: false,
                    message: "Order not found",
                });
            }

            const populatedOrder = await OrderUtils.populate(rawOrder);

            return res.status(200).json({
                status: true,
                data: populatedOrder,
            });
        } catch (error) {
            console.error("getOrderById error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    /* =========================
       GET BY VISIT
       ========================= */
    static async getOrdersByVisit(req, res) {
        try {
            const { visitId } = req.params;
            const rawOrders = await Order.findByVisitId(visitId);
            const populatedOrders = await OrderUtils.populate(rawOrders);

            return res.status(200).json({
                status: true,
                data: populatedOrders,
            });
        } catch (error) {
            console.error("getOrdersByVisit error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    /* =========================
       ✅ UPDATE
       - recompute totals + refresh insurance amounts
       ========================= */
    static async updateOrder(req, res) {
        try {
            const { id } = req.params;
            const updates = { ...req.body };

            const existing = await Order.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Order not found",
                });
            }

            // ✅ if items updated, keep insurance totals consistent
            if (updates.items && Array.isArray(updates.items)) {
                const total = computeTotal(updates.items);

                const currentInsurance = existing.insurance || {};
                const required = currentInsurance.required === true;

                if (!required) {
                    updates.insurance = {
                        required: false,
                        status: "not_required",
                        checked_at: null,
                        amounts: { total, approved: 0, patient_balance: total },
                    };
                } else {
                    // keep approved but clamp to total
                    const approved = Math.min(Number(currentInsurance?.amounts?.approved || 0), total);

                    updates.insurance = {
                        ...currentInsurance,
                        amounts: {
                            ...(currentInsurance.amounts || {}),
                            total,
                            approved,
                            patient_balance: Math.max(0, total - approved),
                        },
                    };
                }
            }

            const rawUpdated = await Order.update(id, updates);
            const populatedUpdated = await OrderUtils.populate(rawUpdated);

            if (global.io) global.io.emit("order_updated", populatedUpdated);

            return res.status(200).json({
                status: true,
                message: "Order updated successfully",
                data: populatedUpdated,
            });
        } catch (error) {
            console.error("updateOrder error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    /* =========================
       DELETE
       ========================= */
    static async deleteOrder(req, res) {
        try {
            const { id } = req.params;
            const result = await Order.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Order not found",
                });
            }

            if (global.io) global.io.emit("order_deleted", { id });

            return res.status(200).json({
                status: true,
                message: "Order deleted successfully",
            });
        } catch (error) {
            console.error("deleteOrder error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }
}

module.exports = OrderController;
