const express = require('express');
const router = express.Router();
const MethodController = require('../controller/method_controller');
const { requireAdmin } = require('../../../../middleware/auth');

// Reading is open to staff (credentials are stripped for non-admins); changing is admin only.
router.post('/', requireAdmin, MethodController.createMethod);
router.get('/', MethodController.getAllMethods);
router.get('/:id', MethodController.getMethodById);
router.get('/gateway/:gatewayId', MethodController.getMethodsByGateway);
router.put('/:id', requireAdmin, MethodController.updateMethod);
router.delete('/:id', requireAdmin, MethodController.deleteMethod);

module.exports = router;
