const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../../../middleware/auth');
const OrderController = require('../controller/order_controller');
const BillingController = require("../../helper/controllers/billing_controller");

router.post('/', OrderController.createOrder);
router.get('/', OrderController.getAllOrders);
router.get("/insurance/pending", OrderController.getInsurancePending);
router.get("/queue/pharmacy", OrderController.getPharmacyQueue);
router.put("/:id/dispense-complete", OrderController.dispenseComplete);
router.get("/queue/lab", OrderController.getLabQueue);
router.get("/pharmacy/internal", OrderController.getInternalPharmacyQueue);

router.post(
    "/:orderId/create-invoices",
    BillingController.createInvoicesForOrder
);
// ✅ pharmacy marks ready
router.put("/:id/internal-ready", OrderController.markInternalReady);

// ✅ requester marks received
router.put("/:id/internal-received", OrderController.markInternalReceived);
router.post("/:id/lab-orders", OrderController.addLabOrders);
router.put("/:id/lab-orders/:labOrderId/status", OrderController.updateLabOrderStatus);
router.put("/:id/lab-orders/:labOrderId/result", OrderController.updateLabOrderResult);

router.put("/:id/verify-insurance", OrderController.verifyInsurance);
router.get('/:id', OrderController.getOrderById);
router.get('/visit/:visitId', OrderController.getOrdersByVisit);
router.put('/:id', OrderController.updateOrder);
router.delete('/:id', requireAdmin, OrderController.deleteOrder);

module.exports = router;