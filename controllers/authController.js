const User = require('../models/User');
const generateToken = require('../utils/utility');
const mongoose = require('mongoose')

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


const getMe = async(req,res)=>{
  if(!req.user){
    return res.status(401).json({
      message : "User Not found"
    })
  }

  return res.status(200).json({
    success: true,
    user: req.user
  })
}

const updateUserRole1 = async(req,res)=>{
  try{
    const userId = req.params.userId;
    if(!mongoose.Types.ObjectId.isValid(userId)){
      return res.status(400).json({
        success: false,
        message: "User Id is invalid"
      })
    }

    let role = ["student", "instructor", "admin"];
    if(!role.includes(req.body?.role.trim().toLowerCase())){
      return res.status(400).json({
        success: false,
        message: "User role invalid or missing"
      })
    }

    if(req.user._id.equal(user._id) && user.role!=="admin"){
      return res.status(403).json({
        message: "Access Denied"
      })
    }
  }
  catch(err){
    
  }
}

const ALLOWED_ROLES = ["student", "instructor", "admin"];

const updateUserRole = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const nextRole =
      typeof req.body?.role === "string"
        ? req.body.role.trim().toLowerCase()
        : "";

    if (!ALLOWED_ROLES.includes(nextRole)) {
      return res.status(400).json({
        success: false,
        message: `Invalid or missing role. Allowed roles: ${ALLOWED_ROLES.join(", ")}`,
      });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (req.user._id.equals(targetUser._id) && nextRole !== "admin") {
      return res.status(400).json({
        success: false,
        message: "Admins cannot demote their own account",
      });
    }

    targetUser.role = nextRole;
    await targetUser.save();

    return res.status(200).json({
      success: true,
      message: "User role updated successfully",
      user: formatUserResponse(targetUser),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

module.exports = {
  registerUser,
  loginUser,
  getMe,
  updateUserRole
};