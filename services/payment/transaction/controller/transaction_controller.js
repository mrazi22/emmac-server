const Transaction = require('../model/transaction_model');
const TransactionUtil = require('../utils/transaction_utils');
const { v1: uuidv1 } = require('uuid');
const Order = require("../../../order/model/order_model");
const Invoice = require('../../invoice/model/invoice_model');
// Clients may only ask for a Pending record (STK push flow). Anything else is a
// cashier-confirmed manual payment, recorded as Success under the signed-in user.
const safeStatus = (requested) =>
    String(requested || "").toLowerCase() === "pending" ? "Pending" : "Success";

class TransactionController {

    static async createTransaction(req, res) {
        try {
            const { invoice, method, amount, mpesa_code, phone, status: requestedStatus, payload } =
                req.body;
            // Never trust the client for who did it or whether it succeeded.
            const performed_by = req.user.id;
            const status = safeStatus(requestedStatus);

            if (!invoice || !method || amount === undefined) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (invoice, method, amount)",
                });
            }

            // ✅ load invoice and enforce payer rules
            const inv = await Invoice.findById(invoice);
            if (!inv) {
                return res.status(404).json({ status: false, message: "Invoice not found" });
            }

            const payer = String(inv.payer || "PATIENT").toUpperCase();

            // ✅ Block SHA invoices from Mpesa/cash transactions
            if (payer === "SHA") {
                return res.status(400).json({
                    status: false,
                    message: "Transactions are not allowed for SHA invoices. Use claim workflow instead.",
                });
            }

            // ✅ Optional: block paying an already-paid invoice
            const invStatus = String(inv.status || "").toLowerCase();
            if (["paid", "completed", "cancelled", "canceled"].includes(invStatus)) {
                return res.status(400).json({
                    status: false,
                    message: `Invoice is already ${inv.status} and cannot be paid again.`,
                });
            }

            const amt = Number(amount) || 0;
            if (amt <= 0) {
                return res.status(400).json({ status: false, message: "Amount must be greater than 0" });
            }

            const due = Number(inv.total_amount) || 0;

            // ✅ Prevent OVERPAYMENT (supports partial payments)
            const alreadyPaid = await Transaction.sumByInvoice(invoice);
            const remaining = Math.max(0, due - alreadyPaid);


            if (remaining <= 0) {
                return res.status(400).json({
                    status: false,
                    message: "Invoice is already fully paid.",
                });
            }

            if (amt > remaining) {
                return res.status(400).json({
                    status: false,
                    message: `Amount exceeds remaining balance. Remaining is ${remaining}.`,
                });
            }

            // ✅ Mpesa code uniqueness check stays
            if (mpesa_code) {
                const existing = await Transaction.findByMpesaCode(mpesa_code);
                if (existing) {
                    return res.status(409).json({
                        status: false,
                        message: "Transaction with this M-Pesa code already exists",
                    });
                }
            }

            const id = uuidv1();
            const rawTransaction = await Transaction.create({
                id,
                invoice,
                method,
                amount: amt,
                mpesa_code,
                phone,
                status,
                performed_by,
                payload,
            });

            // ✅ After creation: recompute total paid and close invoice if fully paid
            const newTotalPaid = await Transaction.sumByInvoice(invoice);

            let updatedInvoice = null;
            if (newTotalPaid >= due) {
                updatedInvoice = await Invoice.update(invoice, { status: "Paid" });

                if (global.io) {
                    global.io.emit("invoice_updated", updatedInvoice);
                }
            }

            const populatedTransaction = await TransactionUtil.populate(rawTransaction);

            if (global.io) global.io.emit("transaction_created", populatedTransaction);

            return res.status(201).json({
                status: true,
                message: "Transaction recorded successfully",
                data: {
                    transaction: populatedTransaction,
                    invoice: updatedInvoice || inv, // return invoice status to frontend
                    totals: {
                        due,
                        paid: newTotalPaid,
                        remaining: Math.max(0, due - newTotalPaid),
                    },
                },
            });
        } catch (error) {
            console.error("Error createTransaction:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }

    static async payPatientVisit(req, res) {
        try {
            const { visitId } = req.params;
            const { method, amount, mpesa_code, phone, status: requestedStatus, payload } = req.body;
            const performed_by = req.user.id;
            const status = safeStatus(requestedStatus);

            if (!visitId || !method || amount === undefined) {
                return res.status(400).json({
                    status: false,
                    message: "Missing required fields (visitId, method, amount)",
                });
            }

            const amt = Number(amount) || 0;
            if (amt <= 0) {
                return res.status(400).json({ status: false, message: "Amount must be greater than 0" });
            }

            // ✅ Mpesa code uniqueness check ONCE
            if (mpesa_code) {
                const existing = await Transaction.findByMpesaCode(mpesa_code);
                if (existing) {
                    return res.status(409).json({
                        status: false,
                        message: "Transaction with this M-Pesa code already exists",
                    });
                }
            }

            // 1) orders for visit
            const orders = await Order.findByVisitId(visitId);
            const orderIds = (orders || []).map((o) => o.id).filter(Boolean);

            if (!orderIds.length) {
                return res.status(404).json({ status: false, message: "No orders found for this visit" });
            }

            // 2) patient invoices across those orders
            const invoices = await Invoice.findByOrderIdsAndPayer(orderIds, "PATIENT");

            // 3) compute remaining per invoice and filter unpaid
            const enriched = [];
            for (const inv of invoices) {
                const invStatus = String(inv.status || "").toLowerCase();

                // skip already paid/cancelled
                if (["paid", "completed", "cancelled", "canceled", "voided"].includes(invStatus)) continue;

                const due = Number(inv.total_amount || 0) || 0;
                const alreadyPaid = await Transaction.sumByInvoice(inv.id);
                const remaining = Math.max(0, due - alreadyPaid);

                if (remaining > 0) {
                    enriched.push({ inv, due, alreadyPaid, remaining });
                }
            }

            // oldest invoices first (in case DB didn’t order)
            enriched.sort((a, b) => new Date(a.inv.created_at).getTime() - new Date(b.inv.created_at).getTime());

            const totalRemaining = enriched.reduce((s, r) => s + r.remaining, 0);

            if (totalRemaining <= 0) {
                return res.status(400).json({ status: false, message: "Visit is already fully paid." });
            }

            if (amt > totalRemaining) {
                return res.status(400).json({
                    status: false,
                    message: `Amount exceeds remaining balance. Remaining is ${totalRemaining}.`,
                });
            }

            // 4) allocate + create transactions
            let toPay = amt;
            const created = [];
            const updatedInvoices = [];

            for (const row of enriched) {
                if (toPay <= 0) break;

                const pay = Math.min(row.remaining, toPay);
                if (pay <= 0) continue;

                const txId = uuidv1();

                const rawTx = await Transaction.create({
                    id: txId,
                    invoice: row.inv.id,
                    method,
                    amount: pay,
                    mpesa_code,
                    phone,
                    status,
                    performed_by,
                    payload: payload || {},
                });

                const populatedTransaction = await TransactionUtil.populate(rawTx);
                created.push(populatedTransaction);

                if (global.io) global.io.emit("transaction_created", populatedTransaction);

                // ✅ close invoice if fully paid
                const newTotalPaid = await Transaction.sumByInvoice(row.inv.id);
                if (newTotalPaid >= row.due) {
                    const invUpdated = await Invoice.update(row.inv.id, { status: "Paid" });
                    updatedInvoices.push(invUpdated);

                    if (global.io) global.io.emit("invoice_updated", invUpdated);
                }

                toPay -= pay;
            }

            return res.status(201).json({
                status: true,
                message: "Visit payment recorded successfully",
                data: {
                    transactions: created,
                    invoices_updated: updatedInvoices,
                    totals: {
                        requested: amt,
                        remaining_before: totalRemaining,
                        remaining_after: Math.max(0, totalRemaining - amt),
                    },
                },
            });
        } catch (error) {
            console.error("Error payPatientVisit:", error);
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    }


    static async getAllTransactions(req, res) {
        try {
            const rawTransactions = await Transaction.getAll();
            const populatedTransactions = await TransactionUtil.populate(rawTransactions);

            res.status(200).json({
                status: true,
                data: populatedTransactions
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTransactionById(req, res) {
        try {
            const { id } = req.params;
            const rawTransaction = await Transaction.findById(id);

            if (!rawTransaction) {
                return res.status(404).json({
                    status: false,
                    message: "Transaction not found"
                });
            }

            const populatedTransaction = await TransactionUtil.populate(rawTransaction);

            res.status(200).json({
                status: true,
                data: populatedTransaction
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async getTransactionsByInvoice(req, res) {
        try {
            const { invoiceId } = req.params;
            const rawTransactions = await Transaction.findByInvoiceId(invoiceId);
            const populatedTransactions = await TransactionUtil.populate(rawTransactions);

            res.status(200).json({
                status: true,
                data: populatedTransactions
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async updateTransaction(req, res) {
        try {
            const { id } = req.params;
            // Only these fields may be edited after the fact; amount, invoice and who recorded it are fixed.
            const updates = {};
            for (const k of ["status", "mpesa_code", "phone"]) {
                if (req.body[k] !== undefined) updates[k] = req.body[k];
            }

            const existing = await Transaction.findById(id);
            if (!existing) {
                return res.status(404).json({
                    status: false,
                    message: "Transaction not found"
                });
            }

            const rawUpdated = await Transaction.update(id, updates);
            const populatedUpdated = await TransactionUtil.populate(rawUpdated);

            if (global.io) global.io.emit('transaction_updated', populatedUpdated);

            res.status(200).json({
                status: true,
                message: "Transaction updated successfully",
                data: populatedUpdated
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }

    static async deleteTransaction(req, res) {
        try {
            const { id } = req.params;
            const result = await Transaction.delete(id);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    status: false,
                    message: "Transaction not found"
                });
            }

            if (global.io) global.io.emit('transaction_deleted', { id });

            res.status(200).json({
                status: true,
                message: "Transaction deleted successfully"
            });
        } catch (error) {
            console.error(error);
            res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error"
            });
        }
    }
}

module.exports = TransactionController;