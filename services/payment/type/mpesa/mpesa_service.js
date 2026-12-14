const express = require('express');
const router = express.Router();
const mpesaRoutes = require('./routes/mpesa_routes');

router.use(`${process.env.API}${process.env.VERSION}/payment/mpesa`, mpesaRoutes);

module.exports = router;