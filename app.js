const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const app = express();

// --- Middleware ---
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));


// Import Routers
const authRoutes = require('./routes/authRoutes');
const courseRoutes = require('./routes/courseRoutes');
const sectionRoutes = require('./routes/sectionRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const enrollmentRoutes = require('./routes/enrollmentRoutes');



// --- API Route Mounting ---
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/sections', sectionRoutes);
app.use('/api/v1/lessons', lessonRoutes);
app.use('/api/v1/enrollments', enrollmentRoutes);

// --- Root Health Check ---
app.get('/', (req, res) => {
  res.status(200).json({ message: 'LMS API is running' });
});

// --- 404 Handler for Unknown Routes ---
app.use((req, res) => {
  res.status(404).json({
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// --- Global Error Handling Middleware ---
app.use((err, req, res, next) => {
  console.error(err.stack);
  const isDev = process.env.NODE_ENV === 'development';
  res.status(err.statusCode || 500).json({
    message: isDev ? err.message : 'Internal Server Error',
    ...(isDev && { stack: err.stack }),
  });
});

module.exports = app;