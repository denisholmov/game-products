import { Sequelize, DataTypes } from 'sequelize';
import { config } from './config.js';

export const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'postgres',
  logging: false,
});

// ---------- Пользователи и токены ----------

export const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  email: { type: DataTypes.STRING(255), allowNull: false, unique: true, validate: { isEmail: true } },
  passwordHash: { type: DataTypes.STRING(255), allowNull: false },
  username: { type: DataTypes.STRING(30), allowNull: false },
  role: { type: DataTypes.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user' },
  avatarUrl: { type: DataTypes.STRING(500), allowNull: true },
});

export const RefreshToken = sequelize.define('RefreshToken', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tokenId: { type: DataTypes.UUID, allowNull: false, unique: true },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false },
  userAgent: { type: DataTypes.STRING(255), allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  revokedAt: { type: DataTypes.DATE, allowNull: true },
});

// ---------- Каталог ----------

export const Genre = sequelize.define('Genre', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  slug: { type: DataTypes.STRING(50), allowNull: false, unique: true },
});

export const Platform = sequelize.define('Platform', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  slug: { type: DataTypes.STRING(50), allowNull: false, unique: true },
});

export const Game = sequelize.define('Game', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  slug: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  title: { type: DataTypes.STRING(255), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
  price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  discountPercent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0, max: 100 } },
  coverUrl: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
  screenshots: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  releaseDate: { type: DataTypes.DATEONLY, allowNull: true },
  developer: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
  publisher: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
  rating: { type: DataTypes.DECIMAL(3, 2), allowNull: false, defaultValue: 0 },
  reviewsCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
});

// ---------- Корзина, избранное, заказы ----------

export const CartItem = sequelize.define('CartItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
}, {
  indexes: [{ unique: true, fields: ['userId', 'gameId'] }],
});

export const WishlistItem = sequelize.define('WishlistItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
}, {
  indexes: [{ unique: true, fields: ['userId', 'gameId'] }],
});

export const Order = sequelize.define('Order', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  total: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  status: { type: DataTypes.ENUM('paid', 'cancelled'), allowNull: false, defaultValue: 'paid' },
  paymentMethod: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'card' },
});

export const OrderItem = sequelize.define('OrderItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  priceAtPurchase: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
});

// ---------- Отзывы ----------

export const Review = sequelize.define('Review', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  rating: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1, max: 5 } },
  text: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
}, {
  indexes: [{ unique: true, fields: ['userId', 'gameId'] }],
});

// ---------- Связи ----------

User.hasMany(RefreshToken, { foreignKey: 'userId', onDelete: 'CASCADE' });
RefreshToken.belongsTo(User, { foreignKey: 'userId' });

Game.belongsToMany(Genre, { through: 'GameGenres', foreignKey: 'gameId' });
Genre.belongsToMany(Game, { through: 'GameGenres', foreignKey: 'genreId' });
Game.belongsToMany(Platform, { through: 'GamePlatforms', foreignKey: 'gameId' });
Platform.belongsToMany(Game, { through: 'GamePlatforms', foreignKey: 'platformId' });

User.hasMany(CartItem, { foreignKey: 'userId', onDelete: 'CASCADE' });
CartItem.belongsTo(User, { foreignKey: 'userId' });
CartItem.belongsTo(Game, { foreignKey: 'gameId' });

User.hasMany(WishlistItem, { foreignKey: 'userId', onDelete: 'CASCADE' });
WishlistItem.belongsTo(User, { foreignKey: 'userId' });
WishlistItem.belongsTo(Game, { foreignKey: 'gameId' });

User.hasMany(Order, { foreignKey: 'userId' });
Order.belongsTo(User, { foreignKey: 'userId' });
Order.hasMany(OrderItem, { foreignKey: 'orderId', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'orderId' });
OrderItem.belongsTo(Game, { foreignKey: 'gameId' });

User.hasMany(Review, { foreignKey: 'userId', onDelete: 'CASCADE' });
Review.belongsTo(User, { foreignKey: 'userId' });
Game.hasMany(Review, { foreignKey: 'gameId', onDelete: 'CASCADE' });
Review.belongsTo(Game, { foreignKey: 'gameId' });

// цена с учётом скидки, округление до копеек
export function finalPrice(game) {
  const price = Number(game.price);
  const discounted = (price * (100 - game.discountPercent)) / 100;
  return Math.round(discounted * 100) / 100;
}

// SQL-выражение итоговой цены для фильтров и сортировки
export const FINAL_PRICE_SQL = '(price * (100 - "discountPercent") / 100)';
