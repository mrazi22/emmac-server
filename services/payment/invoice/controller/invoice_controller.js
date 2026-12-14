const Invoice = require("../model/invoice_model");
const InvoiceUtils = require("../utils/invoice_utils");
const Transaction = require("../../transaction/model/transaction_model");
const Order = require("../../../order/model/order_model");
const { v1: uuidv1 } = require("uuid");

const genInvoiceNo = (prefix = "INV") =>
    `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
const safeJson = (val) => {
    try {
        if (!val) return null;
        if (typeof val === "object") return val;
        return JSON.parse(val);
    } catch {
        return null;
    }
};

const computeTotalFromItems = (items = []) =>
    (Array.isArray(items) ? items : []).reduce((sum, it) => {
        const units = Number(it?.units ?? 0) || 0;
        const price = Number(it?.selling_price ?? 0) || 0;
        return sum + units * price;
    }, 0);

const normStatus = (s) => String(s || "").trim().toLowerCase();

function getOrderBillingAmounts(orderRow) {
    const items = safeJson(orderRow.items) || [];
    const total = computeTotalFromItems(items);

    const ins = safeJson(orderRow.insurance) || {};
    const required = ins?.required === true;

    if (!required) {
        return {
            required: false,
            status: "not_required",
            total,
            approved: 0,
            patient_balance: total,
        };
    }

    const status = String(ins?.status || "").toLowerCase();
    const approved = Number(ins?.amounts?.approved ?? 0) || 0;
    const patient_balance = Math.max(0, total - approved);

    return {
        required: true,
        status,
        total,
        approved,
        patient_balance,
    };
}

class InvoiceController {
    static async createInvoice(req, res) {
        try {
            const { order: orderId, invoice_no, status, created_by, payer = "PATIENT" } = req.body;

            if (!orderId || !invoice_no || !created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (order, invoice_no, created_by)",
                });
            }

            const payerNorm = String(payer).toUpperCase();
            const allowedPayers = ["PATIENT", "SHA"];
            if (!allowedPayers.includes(payerNorm)) {
                return res.status(400).json({
                    status: false,
                    message: `Invalid payer. Allowed: ${allowedPayers.join(", ")}`,
                });
            }

            const existingNo = await Invoice.findByInvoiceNo(invoice_no);
            if (existingNo) {
                return res.status(409).json({ status: false, message: "Invoice number already exists" });
            }

            const order = await Order.findById(orderId);
            if (!order) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            const amounts = getOrderBillingAmounts(order);

            // ✅ compute amount based on payer
            let total_amount = 0;

            if (payerNorm === "PATIENT") {
                total_amount = amounts.patient_balance;
            } else {
                // SHA invoice only if insurance required + approved
                if (!amounts.required || amounts.status !== "approved") {
                    return res.status(400).json({
                        status: false,
                        message: "Cannot invoice SHA unless insurance is required and approved",
                    });
                }
                total_amount = amounts.approved;
            }

            if (total_amount <= 0) {
                return res.status(400).json({
                    status: false,
                    message: "Computed invoice amount is 0. Nothing to invoice for this payer.",
                });
            }

            // ✅ optional: idempotent by payer if you add unique index + findByOrderAndPayer
            const exists = await Invoice.findByOrderAndPayer(orderId, payerNorm);
            if (exists) {
                const populatedExisting = await InvoiceUtils.populate(exists);
                return res.status(409).json({
                    status: false,
                    message: "Invoice already exists for this order and payer",
                    data: populatedExisting,
                });
            }

            const id = uuidv1();
            const rawInvoice = await Invoice.create({
                id,
                order: orderId,
                invoice_no,
                status: status || "Pending",
                total_amount,
                payer: payerNorm,
                created_by,
            });

            const populated = await InvoiceUtils.populate(rawInvoice);
            if (global.io) global.io.emit("invoice_created", populated);

            return res.status(201).json({ status: true, message: "Invoice created successfully", data: populated });
        } catch (error) {
            console.error("Error createInvoice:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }


    // =========================
    // ✅ SAFE SPLIT INVOICES (insurance-driven + idempotent)
    // POST /invoices/order/:orderId/split
    // =========================
    static async createSplitInvoices(req, res) {
        try {
            const { orderId } = req.params;
            const created_by = req.user?.id || req.body?.created_by;

            if (!created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing created_by (req.user.id). Ensure auth middleware is active.",
                });
            }

            const order = await Order.findById(orderId);
            if (!order) return res.status(404).json({ status: false, message: "Order not found" });

            const amounts = getOrderBillingAmounts(order);

            if (!amounts.required || amounts.status !== "approved") {
                return res.status(400).json({
                    status: false,
                    message: "Insurance must be approved before split invoicing",
                });
            }

            const invoices = [];

            // SHA invoice if approved > 0
            if (amounts.approved > 0) {
                const existingSha = await Invoice.findByOrderAndPayer(orderId, "SHA");
                if (!existingSha) {
                    const shaInvoice = await Invoice.create({
                        id: uuidv1(),
                        order: orderId,
                        invoice_no: genInvoiceNo("SHA"),
                        status: "Pending",
                        total_amount: amounts.approved,
                        payer: "SHA",
                        created_by,
                    });
                    invoices.push(shaInvoice);
                }
            }

            // PATIENT invoice if balance > 0
            if (amounts.patient_balance > 0) {
                const existingPt = await Invoice.findByOrderAndPayer(orderId, "PATIENT");
                if (!existingPt) {
                    const patientInvoice = await Invoice.create({
                        id: uuidv1(),
                        order: orderId,
                        invoice_no: genInvoiceNo("PT"),
                        status: "Pending",
                        total_amount: amounts.patient_balance,
                        payer: "PATIENT",
                        created_by,
                    });
                    invoices.push(patientInvoice);
                }
            }

            // return latest state (created + existing)
            const all = await Invoice.findByOrderId(orderId);
            const populated = await InvoiceUtils.populate(all);

            if (global.io) {
                populated.forEach((inv) => global.io.emit("invoice_created", inv));
            }

            return res.status(201).json({
                status: true,
                message: "Split invoices synced successfully",
                data: {
                    invoices: populated,
                    totals: {
                        total: amounts.total,
                        approved: amounts.approved,
                        patient_balance: amounts.patient_balance,
                    },
                },
            });
        } catch (error) {
            console.error("Error createSplitInvoices:", error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }


    static async getAllInvoices(req, res) {
        try {
            const rawInvoices = await Invoice.getAll();
            const populatedInvoices = await InvoiceUtils.populate(rawInvoices);
            return res.status(200).json({ status: true, data: populatedInvoices });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getPatientBillingForVisit(req, res) {
        try {
            const { visitId } = req.params;

            const orders = await Order.findByVisitId(visitId);
            const orderIds = (orders || []).map((o) => o.id);

            const invoices = await Invoice.findByOrderIdsAndPayer(orderIds, "PATIENT");

            // compute per-invoice paid + remaining
            const rows = [];
            let due = 0;
            let paid = 0;

            for (const inv of invoices) {
                const invDue = Number(inv.total_amount || 0) || 0;
                const invPaid = await Transaction.sumByInvoice(inv.id);
                const invRem = Math.max(0, invDue - invPaid);

                rows.push({
                    invoice: inv,
                    due: invDue,
                    paid: invPaid,
                    remaining: invRem,
                });

                due += invDue;
                paid += invPaid;
            }

            return res.json({
                status: true,
                data: {
                    invoices: rows,
                    totals: { due, paid, remaining: Math.max(0, due - paid) },
                },
            });
        } catch (e) {
            console.error("getPatientBillingForVisit error:", e);
            return res.status(500).json({ status: false, message: e.message });
        }
    }

    static async payPatientVisit(req, res) {
        try {
            const { visitId } = req.params;
            const { method, amount, mpesa_code, phone, performed_by, payload } = req.body;

            const amt = Number(amount) || 0;
            if (amt <= 0) return res.status(400).json({ status: false, message: "Amount must be > 0" });

            // get orders + patient invoices
            const orders = await Order.findByVisitId(visitId);
            const orderIds = (orders || []).map((o) => o.id);

            const invoices = await Invoice.findByOrderIdsAndPayer(orderIds, "PATIENT");

            // compute remaining per invoice (oldest first)
            const enriched = [];
            for (const inv of invoices) {
                const due = Number(inv.total_amount || 0) || 0;
                const paid = await Transaction.sumByInvoice(inv.id);
                const remaining = Math.max(0, due - paid);
                if (remaining > 0) enriched.push({ inv, due, paid, remaining });
            }

            const totalRemaining = enriched.reduce((s, r) => s + r.remaining, 0);

            if (amt > totalRemaining) {
                return res.status(400).json({
                    status: false,
                    message: `Amount exceeds remaining balance. Remaining is ${totalRemaining}.`,
                });
            }

            // allocate
            let toPay = amt;
            const createdTx = [];

            for (const row of enriched) {
                if (toPay <= 0) break;
                const pay = Math.min(row.remaining, toPay);
                if (pay <= 0) continue;

                // IMPORTANT: call your existing transaction creation logic or Transaction.create directly
                const tx = await Transaction.create({
                    id: uuidv1(),
                    invoice: row.inv.id,
                    method,
                    amount: pay,
                    mpesa_code,
                    phone,
                    status: "Success", // or Pending for mpesa
                    performed_by,
                    payload: payload || {},
                });

                createdTx.push(tx);
                toPay -= pay;
            }

            return res.status(201).json({
                status: true,
                message: "Visit payment recorded successfully",
                data: { transactions: createdTx },
            });
        } catch (e) {
            console.error("payPatientVisit error:", e);
            return res.status(500).json({ status: false, message: e.message });
        }
    }

    static async syncInvoicesForOrder(req, res) {
        try {
            const { orderId } = req.params;

            // prefer auth user; fallback to body
            const created_by = req.user?.id || req.body?.created_by;
            if (!created_by) {
                return res.status(400).json({
                    status: false,
                    message: "Missing created_by (req.user.id). Ensure auth middleware is active.",
                });
            }

            const order = await Order.findById(orderId);
            if (!order) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            const items = safeJson(order.items) || [];
            const insurance = safeJson(order.insurance) || order.insurance || null;

            const totalFromItems = computeTotalFromItems(items);

            // ✅ use insurance.amounts if present, else fall back to items total
            const total = Number(insurance?.amounts?.total ?? totalFromItems) || 0;
            const approved = Number(insurance?.amounts?.approved ?? 0) || 0;
            const patient_balance =
                Number(insurance?.amounts?.patient_balance ?? Math.max(0, total - approved)) || 0;

            const required = insurance?.required === true;
            const insStatus = normStatus(insurance?.status);

            // ✅ determine split amounts
            // If insurance not required => everything is patient
            // If insurance required but NOT approved => don't create split invoices yet (still patient pending)
            let shaAmount = 0;
            let patientAmount = total;

            if (required && insStatus === "approved") {
                shaAmount = Math.max(0, approved);
                patientAmount = Math.max(0, patient_balance);
            } else {
                // not approved or not required => keep as patient-only
                shaAmount = 0;
                patientAmount = Math.max(0, total);
            }

            const existing = await Invoice.findByOrderId(orderId);
            const byPayer = new Map(
                (existing || []).map((inv) => [String(inv.payer || "PATIENT").toUpperCase(), inv])
            );

            const changed = [];
            const conflicts = [];

            const syncOne = async (payer, amount, prefix) => {
                const inv = byPayer.get(payer);

                // if amount is 0: void pending invoice if it exists; never touch paid
                if (!(amount > 0)) {
                    if (inv && isPaidStatus(inv.status)) {
                        // paid invoice stays as historical record; do nothing
                        return;
                    }
                    if (inv && isPendingStatus(inv.status)) {
                        const updated = await Invoice.update(inv.id, {
                            status: "Voided",
                            total_amount: 0,
                        });
                        changed.push(updated);
                    }
                    return;
                }

                // amount > 0
                if (!inv) {
                    // create missing invoice
                    const created = await Invoice.create({
                        id: uuidv1(),
                        order: orderId,
                        invoice_no: genInvoiceNo(prefix),
                        status: "Pending",
                        total_amount: amount,
                        payer,
                        created_by,
                    });
                    changed.push(created);
                    return;
                }

                // existing invoice
                const currentTotal = Number(inv.total_amount || 0) || 0;

                if (isPaidStatus(inv.status)) {
                    // ❌ do not change totals for paid
                    if (Math.abs(currentTotal - amount) > 0.0001) {
                        conflicts.push({
                            payer,
                            invoice_id: inv.id,
                            invoice_no: inv.invoice_no,
                            invoice_status: inv.status,
                            current_total: currentTotal,
                            expected_total: amount,
                        });
                    }
                    return;
                }

                if (isPendingStatus(inv.status)) {
                    // ✅ update total if changed
                    if (Math.abs(currentTotal - amount) > 0.0001) {
                        const updated = await Invoice.update(inv.id, { total_amount: amount });
                        changed.push(updated);
                    }
                }
            };

            // ✅ sync both sides
            await syncOne("SHA", shaAmount, "SHA");
            await syncOne("PATIENT", patientAmount, "PT");

            if (conflicts.length) {
                const populatedExisting = await InvoiceUtils.populate(existing);
                return res.status(409).json({
                    status: false,
                    message: "Cannot sync: one or more invoices are already PAID but totals do not match.",
                    data: {
                        conflicts,
                        invoices: populatedExisting,
                        totals: { total, approved: shaAmount, patient_balance: patientAmount },
                    },
                });
            }

            // return fresh invoices (after possible create/update)
            const fresh = await Invoice.findByOrderId(orderId);
            const populated = await InvoiceUtils.populate(fresh);

            return res.status(200).json({
                status: true,
                message: "Invoices synced successfully",
                data: {
                    invoices: populated,
                    totals: { total, approved: shaAmount, patient_balance: patientAmount },
                },
            });
        } catch (error) {
            console.error("syncInvoicesForOrder error:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }



    static async getInvoiceById(req, res) {
        try {
            const { id } = req.params;
            const rawInvoice = await Invoice.findById(id);
            if (!rawInvoice) return res.status(404).json({ status: false, message: "Invoice not found" });

            const populatedInvoice = await InvoiceUtils.populate(rawInvoice);
            return res.status(200).json({ status: true, data: populatedInvoice });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async getInvoiceByOrder(req, res) {
        try {
            const { orderId } = req.params;
            const rawInvoices = await Invoice.findByOrderId(orderId);
            const populatedInvoices = await InvoiceUtils.populate(rawInvoices);
            return res.status(200).json({ status: true, data: populatedInvoices });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async updateInvoice(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const existing = await Invoice.findById(id);
            if (!existing) return res.status(404).json({ status: false, message: "Invoice not found" });

            const rawUpdated = await Invoice.update(id, updates);
            const populatedUpdated = await InvoiceUtils.populate(rawUpdated);

            if (global.io) global.io.emit("invoice_updated", populatedUpdated);

            return res.status(200).json({
                status: true,
                message: "Invoice updated successfully",
                data: populatedUpdated,
            });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }

    static async deleteInvoice(req, res) {
        try {
            const { id } = req.params;
            const result = await Invoice.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({ status: false, message: "Invoice not found" });
            }

            if (global.io) global.io.emit("invoice_deleted", { id });

            return res.status(200).json({ status: true, message: "Invoice deleted successfully" });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: false, message: error.message || "Internal Server Error" });
        }
    }
}

module.exports = InvoiceController;
