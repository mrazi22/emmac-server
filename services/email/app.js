const express = require('express');
const app = express();
app.disable('x-powered-by');
const emailRoutes = require('./routes/email.routes');

app.use(express.json());
app.use(`${process.env.API}${process.env.VERSION}/email`, emailRoutes);

module.exports = app;