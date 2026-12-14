const express = require('express');
const router = express.Router();
const ChargeController = require('../controller/charges_controller');

router.post('/', ChargeController.createCharge);
router.get('/', ChargeController.getAllCharges);
router.get('/:id', ChargeController.getChargeById);
router.get('/admission/:admissionId', ChargeController.getChargesByAdmission);
router.put('/:id', ChargeController.updateCharge);
router.delete('/:id', ChargeController.deleteCharge);

module.exports = router;