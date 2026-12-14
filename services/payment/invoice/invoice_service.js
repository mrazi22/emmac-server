const express = require('express');
const router = express.Router();
const invoiceRoutes = require('./routes/invoice_routes');

router.use(`${process.env.API}${process.env.VERSION}/payment/invoices`, invoiceRoutes);

module.exports = router;