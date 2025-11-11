import { DataTypes, Model } from 'sequelize';

export default function initUserModel(sequelize) {
  class User extends Model {}

  User.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      username: {
        type: DataTypes.CITEXT,
        allowNull: false,
        unique: true
      },
      full_name: {
        type: DataTypes.TEXT
      },
      phone: {
        type: DataTypes.TEXT,
        unique: true,
        validate: {
          is: /^\+?[1-9]\d{7,14}$/ // الگوی شماره بین‌المللی
        }
      },
      email: {
        type: DataTypes.CITEXT,
        unique: true,
        validate: {
          isEmail: true
        }
      },
      role: {
        type: DataTypes.ENUM('customer', 'vendor_admin', 'courier', 'ops', 'admin'),
        allowNull: false,
        defaultValue: 'customer'
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
      }
    },
    {
      sequelize,
      modelName: 'User',
      tableName: 'users',
      underscored: true,
      timestamps: true
    }
  );

  return User;
}
