const express = require('express');
const {registerUser,loginUser, getMe, updateUserRole} = require('../controllers/authController');
const router = express.Router();
const {protect} = require('../middlewares/authMiddleware')
const {authorize} = require('../middlewares/authorization')


router.post('/login',loginUser);
router.post('/register',registerUser);
router.get('/me',protect,getMe);
router.patch('/users/:userId/role',protect,authorize("admin"),updateUserRole)
module.exports = router;
