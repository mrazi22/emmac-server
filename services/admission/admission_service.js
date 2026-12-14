const express = require('express');
const router = express.Router();
const admissionRoutes = require('./routes/admission_routes');

router.use(`${process.env.API}${process.env.VERSION}/admissions`, admissionRoutes);

module.exports = router;