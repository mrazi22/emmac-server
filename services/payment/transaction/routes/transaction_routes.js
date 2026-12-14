const express = require('express');
const router = express.Router();
const TransactionController = require('../controller/transaction_controller');
const { requirePermission, requireAdmin } = require('../../../../middleware/auth');
const { withLock } = require('../../../../utils/lock');

// All money-changing handlers run one at a time so balances cannot be double-spent.
const serial = (handler) => (req, res, next) => withLock('payments', () => handler(req, res, next));

router.post('/', requirePermission('billing.transactions.create'), serial(TransactionController.createTransaction));
router.post('/visit/:visitId/pay', requirePermission('billing.transactions.create'), serial(TransactionController.payPatientVisit));

router.get('/', TransactionController.getAllTransactions);
router.get('/:id', TransactionController.getTransactionById);
router.get('/invoice/:invoiceId', TransactionController.getTransactionsByInvoice);

router.put('/:id', requirePermission('transactions.update'), serial(TransactionController.updateTransaction));
router.delete('/:id', requireAdmin, TransactionController.deleteTransaction);

module.exports = router;
