const jwt = require('jsonwebtoken');


const generateToken = (payload)=>{
    return jwt.sign(
        {
            userId: payload._id,
            role: payload.role
        },
        process.env.JWT_SECRET,
        { expiresIn: '1h'}
    )
}


module.exports = generateToken;