const express = require('express');
const router = express.Router();
const bedRoutes = require('./routes/bed_routes');

router.use(`${process.env.API}${process.env.VERSION}/beds`, bedRoutes);

module.exports = router;