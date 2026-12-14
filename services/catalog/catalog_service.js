const express = require('express');
const router = express.Router();
const catalogRoutes = require('./routes/catalog_routes');

router.use(`${process.env.API}${process.env.VERSION}/catalog`, catalogRoutes);

module.exports = router;