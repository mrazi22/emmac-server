const axios = require("axios");
const MpesaUtil = require("../utils/mpesa_utils");

const Transaction = require("../../../transaction/model/transaction_model");
const TransactionUtil = require("../../../transaction/utils/transaction_utils");

const Invoice = require("../../../invoice/model/invoice_model");
const PaymentIntent = require("../models/payment_intent_model");

const Order = require("../../../../order/model/order_model");
const Catalog = require("../../../../catalog/model/catalog_model");
const Method = require("../../../method/model/method_model");

const pool = require("../../../../../config/db");
const { v1: uuidv1 } = require("uuid");

class MpesaController {
    /* ---------------- helpers ---------------- */

    static safeJson(val) {
        try {
            if (!val) return null;
            if (typeof val === "object") return val;
            return JSON.parse(val);
        } catch {
            return null;
        }
    }

    static async allocateVisitPayment({
                                          visitId,
                                          amount,
                                          method,
                                          performed_by,
                                          mpesa_code,
                                          phone,
                                          payload,
                                      }) {
        // 1) get all orders for visit
        const orders = await Order.findByVisitId(visitId);
        const orderIds = (orders || []).map((o) => o.id).filter(Boolean);

        if (!orderIds.length) {
            throw new Error("No orders found for this visit.");
        }

        // 2) load patient invoices for these orders
        // You don't have this in your pasted model, so we query directly.
        const { rows: invoices } = await pool.query(
            `SELECT * FROM invoices
       WHERE "order" = ANY($1::uuid[])
         AND UPPER(COALESCE(payer,'PATIENT')) = 'PATIENT'
       ORDER BY created_at ASC`,
            [orderIds]
        );

        if (!invoices.length) {
            throw new Error("No PATIENT invoices found for this visit.");
        }

        // 3) compute remaining per invoice and allocate oldest-first
        let toPay = Number(amount) || 0;
        const createdTx = [];
        const updatedInvoices = [];

        for (const inv of invoices) {
            if (toPay <= 0) break;

            const due = Number(inv.total_amount || 0) || 0;
            const alreadyPaid = await Transaction.sumByInvoice(inv.id);
            const remaining = Math.max(0, due - alreadyPaid);

            if (remaining <= 0) continue;

            const pay = Math.min(remaining, toPay);
            if (pay <= 0) continue;

            const tx = await Transaction.create({
                id: uuidv1(),
                invoice: inv.id,
                method,
                amount: pay,
                mpesa_code: mpesa_code || null,
                phone: phone || null,
                status: "Completed", // ✅ confirmed by callback
                performed_by,
                payload: payload || {},
            });

            createdTx.push(tx);
            toPay -= pay;

            // recompute and close invoice if fully paid
            const newPaid = await Transaction.sumByInvoice(inv.id);
            if (newPaid >= due && String(inv.status || "").toLowerCase() !== "paid") {
                const updated = await Invoice.update(inv.id, { status: "Paid" });
                updatedInvoices.push(updated);

                if (global.io) global.io.emit("invoice_updated", updated);

                // ✅ stock decrease + order completion (same behavior you had)
                try {
                    if (inv.order) {
                        const order = await Order.findById(inv.order);
                        const items = MpesaController.safeJson(order?.items) || [];

                        if (Array.isArray(items)) {
                            for (const item of items) {
                                if (item?.id && Number(item?.units || 0) > 0) {
                                    await Catalog.decreaseQuantity(item.id, Number(item.units));
                                }
                            }
                        }

                        if (order?.id) {
                            try {
                                await Order.update(order.id, { status: "Completed" });
                            } catch {}
                        }
                    }
                } catch (e) {
                    console.error("Visit allocation stock/order update failed:", e?.message || e);
                }
            }
        }

        // If not fully allocated, that means amount > remaining totals (shouldn't happen if you validate)
        if (toPay > 0.0001) {
            // don't throw after receiving money; just log
            console.warn("[VISIT PAY] Unallocated amount remained:", toPay);
        }

        // Populate tx for sockets
        const populated = [];
        for (const t of createdTx) populated.push(await TransactionUtil.populate(t));

        if (global.io) {
            populated.forEach((t) => global.io.emit("transaction_created", t));
        }

        return {
            transactions: populated,
            updatedInvoices,
        };
    }

    // Total still owed by the patient on a visit (same rules the callback uses to allocate).
    static async visitRemaining(visitId) {
        const orders = await Order.findByVisitId(visitId);
        const orderIds = (orders || []).map((o) => o.id).filter(Boolean);
        if (!orderIds.length) return 0;

        const { rows: invoices } = await pool.query(
            `SELECT * FROM invoices
             WHERE "order" = ANY($1::uuid[])
               AND UPPER(COALESCE(payer,'PATIENT')) = 'PATIENT'`,
            [orderIds]
        );

        let remaining = 0;
        for (const inv of invoices) {
            const due = Number(inv.total_amount || 0) || 0;
            const paid = await Transaction.sumByInvoice(inv.id);
            remaining += Math.max(0, due - paid);
        }
        return remaining;
    }

    /* ---------------- (A) transaction-level STK (existing) ---------------- */

    static async initiateStkPush(req, res) {
        try {
            const { transaction, phoneNumber } = req.body;

            const tx = await Transaction.findById(transaction);
            if (!tx) return res.status(404).json({ status: false, message: "Transaction not found" });

            const amount = Number(tx.amount) || 0; // server-side truth, not the request body
            if (amount <= 0) return res.status(400).json({ status: false, message: "Invalid transaction amount" });

            const methodRow = await Method.findById(tx.method);
            const config = MpesaUtil.parseConfig(methodRow?.configurations);

            if (!config.consumerKey || !config.consumerSecret || !config.passKey || !config.businessShortCode || !MpesaUtil.isSafeBaseUrl(config.baseUrl)) {
                return res.status(400).json({ status: false, message: "Invalid Method Configuration" });
            }

            const timestamp = MpesaUtil.getTimestamp();
            const password = Buffer.from(`${config.businessShortCode}${config.passKey}${timestamp}`).toString("base64");

            const token = await MpesaUtil.getOAuthToken(config.consumerKey, config.consumerSecret, config.baseUrl);

            const callBackUrl = MpesaUtil.callbackUrl();

            const stkPayload = {
                BusinessShortCode: config.businessShortCode,
                Password: password,
                Timestamp: timestamp,
                TransactionType: "CustomerPayBillOnline",
                Amount: amount,
                PartyA: phoneNumber,
                PartyB: config.businessShortCode,
                PhoneNumber: phoneNumber,
                CallBackURL: callBackUrl,
                AccountReference: config.accountReference || "Hospital",
                TransactionDesc: "Payment for Invoice",
            };

            const response = await axios.post(
                `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
                stkPayload,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            const mpesaResponse = response.data;
            const currentTx = await Transaction.findById(transaction);

            if (currentTx) {
                const existingPayload = MpesaController.safeJson(currentTx.payload) || currentTx.payload || {};
                const updatedPayload = {
                    ...existingPayload,
                    mpesa_initiate_response: mpesaResponse,
                };

                await Transaction.update(transaction, { payload: updatedPayload, status: "Pending" });
            }

            return res.status(200).json({
                status: true,
                message: "STK Push Initiated successfully",
                data: mpesaResponse,
            });
        } catch (error) {
            console.error("STK Push Error:", error.response ? error.response.data : error.message);
            return res.status(500).json({
                status: false,
                message: "Failed to initiate M-Pesa transaction",
                error: error.response ? error.response.data : error.message,
            });
        }
    }

    /* ---------------- (B) visit-level STK (NEW) ---------------- */

    static async initiateVisitStkPush(req, res) {
        try {
            const { visitId } = req.params;
            const { phoneNumber, amount, method } = req.body;
            const performed_by = req.user.id;

            if (!method) {
                return res.status(400).json({ status: false, message: "Missing method" });
            }

            const methodRow = await Method.findById(method);
            const config = MpesaUtil.parseConfig(methodRow?.configurations);
            if (!config.consumerKey || !config.consumerSecret || !config.passKey || !config.businessShortCode || !MpesaUtil.isSafeBaseUrl(config.baseUrl)) {
                return res.status(400).json({ status: false, message: "Invalid Method Configuration" });
            }

            const amt = Number(amount) || 0;
            if (amt <= 0) return res.status(400).json({ status: false, message: "Amount must be > 0" });

            // Do not charge a customer more than the visit actually owes.
            const owed = await MpesaController.visitRemaining(visitId);
            if (owed <= 0) return res.status(400).json({ status: false, message: "Visit is already fully paid" });
            if (amt > owed) {
                return res.status(400).json({ status: false, message: `Amount exceeds remaining balance (${owed})` });
            }

            // ✅ Create intent first
            const intentId = uuidv1();
            await PaymentIntent.create({
                id: intentId,
                visit_id: visitId,
                amount: amt,
                method,
                phone: phoneNumber || null,
                status: "Pending",
                performed_by,
                payload: {},
            });

            // STK request
            const timestamp = MpesaUtil.getTimestamp();
            const password = Buffer.from(`${config.businessShortCode}${config.passKey}${timestamp}`).toString("base64");
            const token = await MpesaUtil.getOAuthToken(config.consumerKey, config.consumerSecret, config.baseUrl);

            const callBackUrl = MpesaUtil.callbackUrl();

            const stkPayload = {
                BusinessShortCode: config.businessShortCode,
                Password: password,
                Timestamp: timestamp,
                TransactionType: "CustomerPayBillOnline",
                Amount: amt,
                PartyA: phoneNumber,
                PartyB: config.businessShortCode,
                PhoneNumber: phoneNumber,
                CallBackURL: callBackUrl,
                AccountReference: `VISIT-${visitId}`,
                TransactionDesc: "Payment for Visit",
            };

            const response = await axios.post(
                `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
                stkPayload,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            const mpesaResponse = response.data;

            // ✅ Save initiate response in intent payload
            const updatedPayload = { mpesa_initiate_response: mpesaResponse };
            await PaymentIntent.update(intentId, { payload: updatedPayload, status: "Pending" });

            return res.status(200).json({
                status: true,
                message: "Visit STK Push initiated",
                data: { intent_id: intentId, mpesa: mpesaResponse },
            });
        } catch (error) {
            console.error("Visit STK Push Error:", error.response ? error.response.data : error.message);
            return res.status(500).json({ status: false, message: "Failed to initiate visit STK push" });
        }
    }

    // optional polling
    static async getIntentById(req, res) {
        try {
            const { id } = req.params;
            const intent = await PaymentIntent.findById(id);

            if (!intent) {
                return res.status(404).json({ status: false, message: "Intent not found" });
            }

            return res.json({ status: true, data: intent });
        } catch (e) {
            return res.status(500).json({ status: false, message: e.message || "Server error" });
        }
    }

    /* ---------------- callback (supports BOTH intent + transaction) ---------------- */

    // ✅ MpesaController.handleCallback
// - Supports BOTH systems:
//   (1) NEW: visit-level PaymentIntent (payment_intents table)
//   (2) OLD: transaction-level STK (transactions table payload mpesa_initiate_response)
// - NO STOCK LOGIC inside callback (stock handled on dispense / internal received)
// - Idempotent: safe against Safaricom retries
    static async handleCallback(req, res) {
        const safeJson = (val) => {
            try {
                if (!val) return null;
                if (typeof val === "object") return val;
                return JSON.parse(val);
            } catch {
                return null;
            }
        };

        const parseCallback = (stkCallback) => {
            const checkoutRequestId = stkCallback?.CheckoutRequestID || null;
            const resultCode = stkCallback?.ResultCode;

            let status = "Failed";
            let mpesaCode = null;
            let amount = null;

            if (resultCode === 0) {
                status = "Completed";
                const items = stkCallback?.CallbackMetadata?.Item || [];
                const codeItem = items.find((i) => i?.Name === "MpesaReceiptNumber");
                if (codeItem?.Value) mpesaCode = codeItem.Value;
                const amountItem = items.find((i) => i?.Name === "Amount");
                if (amountItem?.Value !== undefined) amount = Number(amountItem.Value);
            } else if (resultCode === 1032) {
                status = "Cancelled";
            } else {
                status = "Failed";
            }

            return { checkoutRequestId, resultCode, status, mpesaCode, amount };
        };

        // OLD FLOW lookup: transactions.payload.mpesa_initiate_response.CheckoutRequestID
        const findTxByCheckoutRequestId = async (checkoutRequestId) => {
            const { rows } = await pool.query(
                `
      SELECT * FROM transactions
      WHERE payload->'mpesa_initiate_response'->>'CheckoutRequestID' = $1
      LIMIT 1
      `,
                [checkoutRequestId]
            );
            return rows[0] || null;
        };

        // NEW FLOW: load all PATIENT invoices for visit (oldest first)
        const findPatientInvoicesByVisitId = async (visitId) => {
            const { rows: orders } = await pool.query(
                `SELECT id FROM orders WHERE visit = $1 ORDER BY created_at ASC`,
                [visitId]
            );
            const orderIds = (orders || []).map((o) => o.id).filter(Boolean);
            if (!orderIds.length) return [];

            const { rows: invs } = await pool.query(
                `
      SELECT *
      FROM invoices
      WHERE "order" = ANY($1::uuid[])
        AND UPPER(COALESCE(payer,'PATIENT')) = 'PATIENT'
      ORDER BY created_at ASC
      `,
                [orderIds]
            );

            return invs || [];
        };

        // Optional: set orders Paid (not Completed) after successful payment
        const markVisitOrdersPaid = async (visitId) => {
            try {
                await pool.query(
                    `UPDATE orders
         SET status = 'Paid', updated_at = NOW()
         WHERE visit = $1
           AND LOWER(COALESCE(status,'')) NOT IN ('paid','completed')`,
                    [visitId]
                );
            } catch {}
        };

        try {
            const callbackData = req.body?.Body?.stkCallback;
            if (!callbackData) {
                // Safaricom may retry / send weird payloads; always ACK
                console.log("Invalid Mpesa callback received (missing Body.stkCallback)");
                return res.status(200).json({ status: true, message: "Received" });
            }

            const { checkoutRequestId, status, mpesaCode, amount: callbackAmount } = parseCallback(callbackData);

            if (!checkoutRequestId) {
                console.log("Callback missing CheckoutRequestID");
                return res.status(200).json({ status: true, message: "Received" });
            }

            // ============================================================
            // ✅ 1) NEW FLOW FIRST: PaymentIntent by CheckoutRequestID
            // ============================================================
            const intent = await PaymentIntent.findByCheckoutRequestId(checkoutRequestId);

            if (intent) {
                const prevPayload = safeJson(intent.payload) || {};
                const alreadyFinal = ["completed", "failed", "cancelled"].includes(
                    String(intent.status || "").toLowerCase()
                );

                // Always record callback payload (idempotent merge)
                const mergedPayload = {
                    ...prevPayload,
                    mpesa_callback_response: callbackData,
                };

                // If already finalized + allocation done, ACK (Safaricom retry)
                if (alreadyFinal && prevPayload?.allocation_done === true) {
                    return res
                        .status(200)
                        .json({ status: true, message: "Already processed (intent)" });
                }

                // Update intent status/mpesa_code/payload
                const updatedIntent = await PaymentIntent.update(intent.id, {
                    status,
                    mpesa_code: mpesaCode || null,
                    payload: mergedPayload,
                });

                // If not success, emit & ACK
                if (String(status).toLowerCase() !== "completed") {
                    if (global.io) {
                        global.io.emit(`payment_intent_${intent.id}`, {
                            status,
                            intent: updatedIntent,
                        });
                    }
                    return res
                        .status(200)
                        .json({ status: true, message: "Processed (intent not completed)" });
                }

                // ✅ SUCCESS: allocate across PATIENT invoices for visit (NO STOCK)
                const visitId = intent.visit_id;
                let amountPaid = Number(intent.amount || 0) || 0;
                if (Number.isFinite(callbackAmount) && callbackAmount > 0) {
                    amountPaid = Math.min(amountPaid, callbackAmount);
                }

                // Idempotency guard
                const updatedPayload2 = safeJson(updatedIntent.payload) || {};
                if (updatedPayload2?.allocation_done === true) {
                    if (global.io) {
                        global.io.emit(`payment_intent_${intent.id}`, {
                            status: "Completed",
                            intent: updatedIntent,
                        });
                    }
                    return res
                        .status(200)
                        .json({ status: true, message: "Allocation already done" });
                }

                const invoices = await findPatientInvoicesByVisitId(visitId);

                // Build remaining list
                const remainingRows = [];
                for (const inv of invoices) {
                    const due = Number(inv.total_amount || 0) || 0;
                    const paid = await Transaction.sumByInvoice(inv.id);
                    const remaining = Math.max(0, due - paid);
                    if (remaining > 0) remainingRows.push({ inv, due, remaining });
                }

                const totalRemaining = remainingRows.reduce((s, r) => s + r.remaining, 0);

                // Nothing to allocate -> mark done and ACK
                if (totalRemaining <= 0) {
                    const donePayload = {
                        ...(updatedPayload2 || {}),
                        allocation_done: true,
                        allocation: [],
                    };

                    const doneIntent = await PaymentIntent.update(intent.id, {
                        payload: donePayload,
                        status: "Completed",
                        mpesa_code: mpesaCode || null,
                    });

                    if (global.io) {
                        global.io.emit(`payment_intent_${intent.id}`, {
                            status: "Completed",
                            intent: doneIntent,
                            allocation: [],
                        });
                    }

                    return res
                        .status(200)
                        .json({ status: true, message: "Visit already fully paid" });
                }

                // Don’t allocate beyond remaining
                let toPay = Math.min(amountPaid, totalRemaining);

                const allocations = [];
                const createdTxIds = [];

                for (const row of remainingRows) {
                    if (toPay <= 0) break;

                    const pay = Math.min(row.remaining, toPay);
                    if (pay <= 0) continue;

                    const tx = await Transaction.create({
                        id: uuidv1(),
                        invoice: row.inv.id,
                        method: intent.method,
                        amount: pay,
                        mpesa_code: mpesaCode || null,
                        phone: intent.phone || null,
                        status: "Completed",
                        performed_by: intent.performed_by,
                        payload: {
                            channel: "mpesa",
                            intent_id: intent.id,
                            checkout_request_id: checkoutRequestId,
                            mpesa_code: mpesaCode || null,
                            created_at: new Date().toISOString(),
                        },
                    });

                    createdTxIds.push(tx.id);
                    allocations.push({ invoice_id: row.inv.id, amount: pay });

                    // Close invoice if fully paid now
                    const newPaid = await Transaction.sumByInvoice(row.inv.id);
                    const newRemaining = Math.max(0, row.due - newPaid);
                    if (newRemaining <= 0 && String(row.inv.status || "").toLowerCase() !== "paid") {
                        const updatedInvoice = await Invoice.update(row.inv.id, { status: "Paid" });
                        if (global.io) global.io.emit("invoice_updated", updatedInvoice);
                    }

                    toPay -= pay;
                }

                // Optional: mark visit orders Paid after successful collection
                await markVisitOrdersPaid(visitId);

                // Mark intent allocation done (critical idempotency)
                const finalPayload = {
                    ...(updatedPayload2 || {}),
                    allocation_done: true,
                    allocation: allocations,
                    created_transaction_ids: createdTxIds,
                };

                const finalIntent = await PaymentIntent.update(intent.id, {
                    payload: finalPayload,
                    status: "Completed",
                    mpesa_code: mpesaCode || null,
                });

                // Emit sockets (optional)
                if (global.io) {
                    global.io.emit(`payment_intent_${intent.id}`, {
                        status: "Completed",
                        intent: finalIntent,
                        allocation: allocations,
                    });
                }

                return res
                    .status(200)
                    .json({ status: true, message: "Processed (intent allocated)" });
            }

            // ============================================================
            // ✅ 2) FALLBACK OLD FLOW: transaction-level STK
            // ============================================================
            const transactionRecord = await findTxByCheckoutRequestId(checkoutRequestId);

            if (!transactionRecord) {
                console.error(`No intent/transaction found for CheckoutID: ${checkoutRequestId}`);
                return res.status(200).json({ status: true, message: "Not found" });
            }

            const prevPayload = safeJson(transactionRecord.payload) || {};
            const mergedPayload = {
                ...prevPayload,
                mpesa_callback_response: callbackData,
            };

            // Idempotency: if tx already Completed and reconciled, ACK
            const alreadyCompleted = String(transactionRecord.status || "").toLowerCase() === "completed";
            if (alreadyCompleted && prevPayload?.reconciled === true) {
                return res.status(200).json({ status: true, message: "Already processed (tx)" });
            }

            const updateData = { status, payload: mergedPayload };
            if (mpesaCode) updateData.mpesa_code = mpesaCode;

            const updatedTx = await Transaction.update(transactionRecord.id, updateData);

            let updatedInvoice = null;

            // On success: if invoice fully paid -> set invoice Paid (NO STOCK)
            if (String(status).toLowerCase() === "completed" && transactionRecord.invoice) {
                const invoice = await Invoice.findById(transactionRecord.invoice);

                if (invoice) {
                    const due = Number(invoice.total_amount || 0) || 0;
                    const paid = await Transaction.sumByInvoice(invoice.id);
                    const remaining = Math.max(0, due - paid);

                    if (remaining <= 0 && String(invoice.status || "").toLowerCase() !== "paid") {
                        updatedInvoice = await Invoice.update(invoice.id, { status: "Paid" });
                        if (global.io) global.io.emit("invoice_updated", updatedInvoice);
                    }

                    // mark tx reconciled (idempotency)
                    const finalTxPayload = { ...mergedPayload, reconciled: true };
                    await Transaction.update(transactionRecord.id, { payload: finalTxPayload });

                    // Optional: mark order paid/completed if you want (NO STOCK)
                    // if (remaining <= 0 && invoice.order) await Order.update(invoice.order, { status: "Paid" });
                }
            }

            // Populate & emit sockets (your util)
            const populatedTx = await TransactionUtil.populate(updatedTx);

            if (global.io) {
                global.io.emit("transaction_updated", populatedTx);
                global.io.emit(`payment_status_${transactionRecord.id}`, {
                    status,
                    data: populatedTx,
                    invoice: updatedInvoice || null,
                });
            }

            return res.status(200).json({ status: true, message: "Processed (tx fallback)" });
        } catch (error) {
            console.error("Callback Error:", error);
            // Still ACK Safaricom to prevent endless retries, but you may want to log to Sentry
            return res.status(200).json({ status: false, message: "Received" });
        }
    }



    /* ---------------- cash (unchanged; still invoice-level) ---------------- */

    static async payByCash(req, res) {
        // keep your current implementation as-is
        // (visit-level cash should be a separate endpoint like /transactions/visit/:visitId/pay)
        return res.status(501).json({ status: false, message: "Use TransactionsController for cash/visit-level payments." });
    }
}

module.exports = MpesaController;
