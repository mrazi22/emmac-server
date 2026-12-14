const Order = require("../../order/model/order_model");
const Invoice = require("../../payment/invoice/model/invoice_model");
const InvoiceUtils = require("../../payment/invoice/utils/invoice_utils"); // ✅ ADD
const { v1: uuidv1 } = require("uuid");

const genInvoiceNo = () => String(Math.floor(100000 + Math.random() * 900000));

class BillingController {
    // POST /orders/:orderId/create-invoices
    // POST /orders/:orderId/create-invoices
    static async createInvoicesForOrder(req, res) {
        try {
            const { orderId } = req.params;

            const order = await Order.findById(orderId);
            if (!order) {
                return res.status(404).json({ status: false, message: "Order not found" });
            }

            const ins = order.insurance;

            // must be insurance-required AND approved
            if (!ins?.required || ins.status !== "approved") {
                return res.status(400).json({
                    status: false,
                    message: "Insurance must be approved before invoicing",
                });
            }

            const createdBy = req.user?.id || req.body?.created_by;
            if (!createdBy) {
                return res.status(400).json({
                    status: false,
                    message: "Missing created_by (req.user.id). Ensure auth middleware is active.",
                });
            }

            const approved = Number(ins?.amounts?.approved || 0);
            const balance = Number(ins?.amounts?.patient_balance || 0);

            if (approved <= 0 && balance <= 0) {
                return res.status(400).json({
                    status: false,
                    message: "Nothing to invoice (approved and patient balance are both 0).",
                });
            }

            // ✅ load existing invoices
            const existing = await Invoice.findByOrderId(order.id);
            const byPayer = new Map(existing.map((inv) => [String(inv.payer || ""), inv]));

            const invoices = [];

            // helper: update if not paid, else keep as-is
            const upsert = async (payer, amount) => {
                if (amount <= 0) return;

                const found = byPayer.get(payer);

                if (!found) {
                    const inv = await Invoice.create({
                        id: uuidv1(),
                        order: order.id,
                        invoice_no: genInvoiceNo(),
                        status: "Pending",
                        total_amount: amount,
                        payer,
                        created_by: createdBy,
                    });
                    invoices.push(inv);
                    return;
                }

                const st = String(found.status || "").toLowerCase();
                if (st === "paid") {
                    invoices.push(found); // don't modify paid invoices
                    return;
                }

                // update amount if different
                const currentAmt = Number(found.total_amount || 0);
                if (Math.abs(currentAmt - amount) > 0.0001) {
                    const updated = await Invoice.update(found.id, { total_amount: amount });
                    invoices.push(updated);
                } else {
                    invoices.push(found);
                }
            };

            // ✅ SHA + PATIENT invoices for copay
            await upsert("SHA", approved);
            await upsert("PATIENT", balance);

            const populatedInvoices = await InvoiceUtils.populate(invoices);

            if (global.io) {
                populatedInvoices.forEach((inv) => global.io.emit("invoice_created", inv));
            }

            return res.status(201).json({
                status: true,
                message: existing.length ? "Invoices updated" : "Invoices created",
                data: populatedInvoices,
            });
        } catch (e) {
            console.error("createInvoicesForOrder error:", e);
            return res.status(500).json({ status: false, message: e.message || "Internal Server Error" });
        }
    }

}

module.exports = BillingController;
