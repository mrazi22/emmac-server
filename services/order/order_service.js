const express = require('express');
const router = express.Router();
const orderRoutes = require('./routes/order_routes');

router.use(`${process.env.API}${process.env.VERSION}/orders`, orderRoutes);

module.exports = router;