const express = require('express');
const router = express.Router();
const patientRoutes = require('./route/admission_day_routes');

router.use(`${process.env.API}${process.env.VERSION}/admission-day`, patientRoutes);

module.exports = router;