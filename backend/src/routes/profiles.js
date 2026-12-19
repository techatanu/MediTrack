import express from 'express';
import auth from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import * as family from '../controllers/familyController.js';
import { idParams } from '../schemas/common.js';
import { createProfileSchema, updateProfileSchema } from '../schemas/profileSchemas.js';

const router = express.Router();

router.use(auth);

router.get('/', family.listProfiles);
router.post('/', validate({ body: createProfileSchema }), family.createProfile);
router.put('/:id', validate({ params: idParams, body: updateProfileSchema }), family.updateProfile);
router.delete('/:id', validate({ params: idParams }), family.deleteProfile);

export default router;
