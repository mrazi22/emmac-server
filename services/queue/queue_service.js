const express = require('express');
const router = express.Router();
const queueRoutes = require('./routes/queue_routes');

router.use(`${process.env.API}${process.env.VERSION}/queues`, queueRoutes);

module.exports = router;