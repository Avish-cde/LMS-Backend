const { token } = require('morgan');
const User = require('../models/User');
// const jwt = require('jsonwebtoken');
const generateToken = require('../utils/utility')


const registerUser = async (req,res)=>{
    const {name,email,password,role} = req.body;
    try{

        if(!name || !email || !password ){
            return res.status(400).json({message: "Details missing"})        }

        let existingUser = await  User.findOne({email});
        if(existingUser){
             return res.status(400).json({message: "User already exist"})        
        
        }

    const user = await User.create({
        name,
        email,
        password,
    })
    const token = await generateToken(user) ;
    return res.status(201).json({
        message: "User registered successfully",
        user: user,
        token : token
    })
        
        
    }
    catch(error){
        console.log(error)

        return res.status(500).json({
            message: "Internal server error"
        })
    }
}

const loginUser = async(req,res)=>{
    const {email,password} = req.body;
    try{
        if(!email || !password){
            return res.status(400).json({
                message: "Missing credntials"
            })
        }

        const user = await User.findOne({email}).select("+password");;
        let isMatch = await user.comparePassword(password)
        if(!user || !isMatch){

            return res.status(400).json({
                message: "Invalid Credentials"
            })
        }

        return res.status(200).json({
            message: "Login Successful",
            user,
            token : generateToken(user)
        })

    }catch(error){
        console.log(error)

        return res.status(500).json({
            message: "Internal server error"
        })
    }
}
