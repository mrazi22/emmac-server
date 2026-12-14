const express = require('express');
const router = express.Router();
const ticketRoutes = require('./routes/tickets_routes');

router.use(`${process.env.API}${process.env.VERSION}/tickets`, ticketRoutes);

module.exports = router;