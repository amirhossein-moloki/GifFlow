// src/migrations/20251111172543-create-users.js
export default {
  async up(queryInterface, Sequelize) {
    // اکستنشن‌ها
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS citext;');

    // Enum نقش‌ها
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
          CREATE TYPE user_role AS ENUM ('customer', 'vendor_admin', 'courier', 'ops', 'admin');
        END IF;
      END$$;
    `);

    // جدول users
    await queryInterface.createTable('users', {
      id: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()')
      },
      username: {
        // CITEXT به صورت رشته پاس می‌دهیم تا توسط Dialect ست شود
        type: 'CITEXT',
        allowNull: false,
        unique: true
      },
      full_name: {
        type: Sequelize.TEXT
      },
      phone: {
        type: Sequelize.TEXT,
        unique: true
      },
      email: {
        type: 'CITEXT',
        unique: true
      },
      role: {
        type: 'user_role',
        allowNull: false,
        defaultValue: 'customer'
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      created_at: {
        type: 'TIMESTAMPTZ',
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: 'TIMESTAMPTZ',
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // ایندکس نقش
    await queryInterface.addIndex('users', ['role'], { name: 'idx_user_role' });

    // تریگر updated_at
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE FUNCTION set_updated_at()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.updated_at := now();
        RETURN NEW;
      END; $$;
    `);

    await queryInterface.sequelize.query(`
      DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
      CREATE TRIGGER trg_users_updated_at
      BEFORE UPDATE ON users
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TRIGGER IF EXISTS trg_users_updated_at ON users;');
    await queryInterface.dropTable('users');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS user_role;');
  }
};

