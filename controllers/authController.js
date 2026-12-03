const User = require('../models/User');
const generateToken = require('../utils/utility');

const formatUserResponse = (user) => {
  const safeUser = user.toObject();
  delete safeUser.password;
  return safeUser;
};

const registerUser = async (req, res) => {
  const { name, email, password } = req.body || {};

  try {
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Details missing' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exist' });
    }

    const user = await User.create({
      name,
      email,
      password,
    });

    const token = await generateToken(user);

    return res.status(201).json({
      message: 'User registered successfully',
      user: formatUserResponse(user),
      token,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      message: 'Internal server error',
    });
  }
};

const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      return res.status(400).json({
        message: 'Missing credentials',
      });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(400).json({
        message: 'Invalid Credentials',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({
        message: 'Invalid Credentials',
      });
    }

    const token = await generateToken(user);

    return res.status(200).json({
      message: 'Login Successful',
      user: formatUserResponse(user),
      token,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      message: 'Internal server error',
    });
  }
};

module.exports = {
  registerUser,
  loginUser,
};