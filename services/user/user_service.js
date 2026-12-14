const express = require('express');
const router = express.Router();
const userRoutes = require('./routes/user_routes');

router.use(`${process.env.API}${process.env.VERSION}/users`, userRoutes);

module.exports = router;