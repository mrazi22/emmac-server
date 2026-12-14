const express = require('express');
const router = express.Router();
const wardRoutes = require('./routes/ward_routes');

router.use(`${process.env.API}${process.env.VERSION}/wards`, wardRoutes);

module.exports = router;