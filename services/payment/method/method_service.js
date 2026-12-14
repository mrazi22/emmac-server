const express = require('express');
const router = express.Router();
const methodRoutes = require('./routes/method_routes');

router.use(`${process.env.API}${process.env.VERSION}/payment/method`, methodRoutes);

module.exports = router;