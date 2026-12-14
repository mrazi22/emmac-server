const express = require('express');
const router = express.Router();
const GatewayController = require('../controller/gateway_controller');
const { requireAdmin } = require('../../../../middleware/auth');

router.post('/', requireAdmin, GatewayController.add);
router.put('/:id', requireAdmin, GatewayController.update);
router.get('/', GatewayController.getAll);
router.get('/:id', GatewayController.getById);
router.delete('/:id', requireAdmin, GatewayController.delete);

module.exports = router;
