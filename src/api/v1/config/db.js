import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import initUserModel from '@models/user.js';

dotenv.config();

export const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    dialect: 'postgres',
    logging: false
  }
);

// مدل‌ها
export const User = initUserModel(sequelize);
