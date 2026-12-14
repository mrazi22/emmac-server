const express = require('express');
const router = express.Router();
const chargeRoutes = require('./routes/charges_routes');

router.use(`${process.env.API}${process.env.VERSION}/charges`, chargeRoutes);

module.exports = router;