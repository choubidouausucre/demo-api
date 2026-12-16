const express = require('express');
const app = express();

app.get('/health', (req, res) => res.json({ status: 'OK' }));

app.get('/api/hello', (req, res) =>
  res.json({ message: 'Bonjour depuis le pipeline CI/CD !',
    version: process.env.APP_VERSION || 'dev' }));

module.exports = app;
