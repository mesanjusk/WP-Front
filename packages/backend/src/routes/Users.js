const express = require('express');
const jwt = require('jsonwebtoken');
const Users = require('../repositories/users');
const { hashPassword, verifyPassword, isHashedPassword } = require('../utils/password');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { User_name, Password } = req.body;

  try {
    const user = await Users.findOne({ User_name });
    if (!user) return res.json({ status: 'notexist' });

    const isValidPassword = verifyPassword(Password, user.Password);
    if (!isValidPassword) {
      return res.json({ status: 'invalid', message: 'Invalid credentials.' });
    }

    const token = jwt.sign(
      {
        id: user._id,
        userName: user.User_name,
        userGroup: user.User_group,
      },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '99d' }
    );

    if (!isHashedPassword(user.Password)) {
      user.Password = hashPassword(Password);
      await user.save();
    }

    return res.json({
      status: 'exist',
      token,
      userGroup: user.User_group,
      userMobile: user.Mobile_number,
      expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '99d',
    });
  } catch (error) {
    console.error('[auth] login error:', error);
    return res.status(500).json({ status: 'fail', message: 'Login failed' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await Users.findById(req.user.id).select('User_name User_group Mobile_number');
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });

  return res.json({
    success: true,
    data: {
      userName: user.User_name,
      userGroup: user.User_group,
      mobileNumber: user.Mobile_number,
    },
  });
});

module.exports = router;
