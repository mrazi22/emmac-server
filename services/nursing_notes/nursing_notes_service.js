const express = require('express');
const router = express.Router();
const nurseRoutes = require('./routes/nursing_notes_routes');

router.use(`${process.env.API}${process.env.VERSION}/nursing-notes`, nurseRoutes);

module.exports = router;