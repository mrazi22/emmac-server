const express = require('express');
const router = express.Router();
const patientRoutes = require('./routes/patientt_routes');

router.use(`${process.env.API}${process.env.VERSION}/patient`, patientRoutes);

module.exports = router;