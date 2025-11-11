import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

const app = express();

// --- Middlewares ---
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));

// --- Sample Route ---
app.get('/api/v1', (req, res) => {
  res.json({ message: 'Welcome to API v1 🎉' });
});

// --- Example Error Handler ---
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

export default app;
