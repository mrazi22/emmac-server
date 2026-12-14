const express = require('express');
const router = express.Router();
const noteRoutes = require('./routes/notes_routes');

router.use(`${process.env.API}${process.env.VERSION}/notes`, noteRoutes);

module.exports = router;