const express = require('express');
const router = express.Router();
const dailyvitalsRoutes = require('./route/admission_day_vitals_routes');

router.use(`${process.env.API}${process.env.VERSION}/daily-vitals`, dailyvitalsRoutes);

module.exports = router;