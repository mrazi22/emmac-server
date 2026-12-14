const express = require('express');
const router = express.Router();
const InvoiceController = require('../controller/invoice_controller');
const { requirePermission, requireAdmin } = require('../../../../middleware/auth');

const canBill = requirePermission('billing.invoices.create', 'billing.orders.view', 'transactions.update', 'insurance.desk.verify', 'insurance.desk.claim');

router.post("/", canBill, InvoiceController.createInvoice);
router.get("/", InvoiceController.getAllInvoices);

router.get("/order/:orderId", InvoiceController.getInvoiceByOrder);
router.post("/order/:orderId/split", canBill, InvoiceController.createSplitInvoices);
router.post("/order/:orderId/sync", canBill, InvoiceController.syncInvoicesForOrder);

router.get("/:id", InvoiceController.getInvoiceById);
router.put("/:id", canBill, InvoiceController.updateInvoice);
router.delete("/:id", requireAdmin, InvoiceController.deleteInvoice);

module.exports = router;
