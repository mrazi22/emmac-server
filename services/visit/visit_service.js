const express = require('express');
const router = express.Router();
const visitRoutes = require('./routes/visit_routes');

router.use(`${process.env.API}${process.env.VERSION}/visit`, visitRoutes);

module.exports = router;