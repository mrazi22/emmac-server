const express = require('express');
const router = express.Router();
const { requirePermission, requireAdmin } = require('../../../middleware/auth');
const BedController = require('../controller/bed_controller');

router.post('/', requirePermission('beds.create'), BedController.createBed);
router.get('/', BedController.getAllBeds);
router.get('/:id', BedController.getBedById);
router.get('/ward/:wardId', BedController.getBedsByWard);
router.put('/:id', requirePermission('beds.update'), BedController.updateBed);
router.delete('/:id', requireAdmin, BedController.deleteBed);

module.exports = router;