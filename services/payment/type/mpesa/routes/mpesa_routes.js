const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const MpesaController = require('../controller/mpesa_controller');
const { requirePermission } = require('../../../../../middleware/auth');
const { withLock } = require('../../../../../utils/lock');

const canCollect = requirePermission('billing.transactions.create', 'billing.registration_fee.collect', 'pharmacy.manage.create_order');

// Safaricom cannot send a login token, so the callback URL carries a secret that
// only we and Safaricom (via the STK request) know.
const verifyCallbackSecret = (req, res, next) => {
    const given = Buffer.from(String(req.params.secret || ''));
    const expected = Buffer.from(String(process.env.MPESA_CALLBACK_SECRET || ''));
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
        return res.status(404).json({ status: false, message: 'Not found' });
    }
    next();
};

// Payment steps run one at a time (see utils/lock.js) so retries cannot double-credit.
const serial = (handler) => (req, res, next) => withLock('payments', () => handler(req, res, next));

// Public, protected by the path secret
router.post('/callback/:secret', verifyCallbackSecret, serial(MpesaController.handleCallback));

// Signed-in staff only
router.post('/pay', canCollect, MpesaController.initiateStkPush);
router.post('/cash', canCollect, MpesaController.payByCash);
router.post('/visit/:visitId/stk', canCollect, MpesaController.initiateVisitStkPush);
router.get('/intent/:id', MpesaController.getIntentById);

module.exports = router;
