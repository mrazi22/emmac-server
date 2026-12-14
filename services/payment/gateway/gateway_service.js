const express = require('express');
const router = express.Router();
const routes = require('../gateway/routes/gateway_routes');

router.use(`${process.env.API}${process.env.VERSION}/payment/gateway`, routes);

module.exports = router;