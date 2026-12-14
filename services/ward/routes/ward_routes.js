const express = require('express');
const router = express.Router();
const { requirePermission, requireAdmin } = require('../../../middleware/auth');
const WardController = require('../controller/ward_controller');

router.post('/', requirePermission('wards.create'), WardController.createWard);
router.get('/', WardController.getAllWards);
router.get('/:id', WardController.getWardById);
router.put('/:id', requirePermission('wards.update'), WardController.updateWard);
router.delete('/:id', requireAdmin, WardController.deleteWard);

module.exports = router;