const express = require('express');
const router = express.Router();
const transactionRoutes = require('./routes/transaction_routes');

router.use(`${process.env.API}${process.env.VERSION}/payment/transactions`, transactionRoutes);

module.exports = router;