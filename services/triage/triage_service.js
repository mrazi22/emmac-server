const express = require('express');
const router = express.Router();
const triageRoutes = require('./routes/triage_routes');

router.use(`${process.env.API}${process.env.VERSION}/triage`, triageRoutes);

module.exports = router;