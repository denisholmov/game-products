// Наполнение БД тестовыми данными: npm run seed
import { sequelize, User, Genre, Platform, Game } from './db.js';
import { hashPassword } from './services.js';

const cover = (title, color) =>
  `https://placehold.co/600x900/${color}/ffffff?text=${encodeURIComponent(title)}`;
const shot = (title, n, color) =>
  `https://placehold.co/1280x720/${color}/ffffff?text=${encodeURIComponent(`${title} ${n}`)}`;

const GENRES = [
  ['RPG', 'rpg'], ['Экшен', 'action'], ['Шутер', 'shooter'],
  ['Стратегия', 'strategy'], ['Инди', 'indie'], ['Приключение', 'adventure'],
];

const PLATFORMS = [
  ['PC', 'pc'], ['PlayStation 5', 'ps5'], ['Xbox Series', 'xbox'], ['Nintendo Switch', 'switch'],
];

const GAMES = [
  {
    slug: 'elden-ring', title: 'Elden Ring', price: 3499, discountPercent: 30,
    developer: 'FromSoftware', publisher: 'Bandai Namco', releaseDate: '2022-02-25',
    description: 'Экшн-RPG в открытом мире от создателей Dark Souls. Исследуйте Промежуточные земли, сражайтесь с полубогами и станьте Элден-лордом.',
    genres: ['rpg', 'action'], platforms: ['pc', 'ps5', 'xbox'], color: '7a5c2e',
  },
  {
    slug: 'baldurs-gate-3', title: "Baldur's Gate 3", price: 2999, discountPercent: 0,
    developer: 'Larian Studios', publisher: 'Larian Studios', releaseDate: '2023-08-03',
    description: 'Глубокая партийная RPG по мотивам D&D. Каждое решение влияет на сюжет, а компаньоны помнят ваши поступки.',
    genres: ['rpg'], platforms: ['pc', 'ps5', 'xbox'], color: '5b2c6f',
  },
  {
    slug: 'cyberpunk-2077', title: 'Cyberpunk 2077', price: 2499, discountPercent: 50,
    developer: 'CD Projekt Red', publisher: 'CD Projekt', releaseDate: '2020-12-10',
    description: 'Открытый мир Найт-Сити. Станьте наёмником Ви и отправьтесь на поиски импланта, дарующего бессмертие.',
    genres: ['rpg', 'shooter', 'action'], platforms: ['pc', 'ps5', 'xbox'], color: 'c9a227',
  },
  {
    slug: 'witcher-3', title: 'The Witcher 3: Wild Hunt', price: 1999, discountPercent: 70,
    developer: 'CD Projekt Red', publisher: 'CD Projekt', releaseDate: '2015-05-19',
    description: 'Геральт из Ривии отправляется на поиски Цири. Одна из самых награждаемых RPG всех времён.',
    genres: ['rpg', 'adventure'], platforms: ['pc', 'ps5', 'xbox', 'switch'], color: '4a1f1f',
  },
  {
    slug: 'hades-2', title: 'Hades II', price: 1699, discountPercent: 0,
    developer: 'Supergiant Games', publisher: 'Supergiant Games', releaseDate: '2025-09-25',
    description: 'Рогалик о принцессе Подземного царства Мелиное и её войне с Титаном Хроносом.',
    genres: ['indie', 'action'], platforms: ['pc', 'switch'], color: '8e44ad',
  },
  {
    slug: 'stardew-valley', title: 'Stardew Valley', price: 899, discountPercent: 25,
    developer: 'ConcernedApe', publisher: 'ConcernedApe', releaseDate: '2016-02-26',
    description: 'Уютная фермерская RPG: выращивайте урожай, разводите животных, заводите дружбу и романтику в Пеликан-Тауне.',
    genres: ['indie'], platforms: ['pc', 'ps5', 'xbox', 'switch'], color: '27ae60',
  },
  {
    slug: 'total-war-warhammer-3', title: 'Total War: Warhammer III', price: 3999, discountPercent: 40,
    developer: 'Creative Assembly', publisher: 'SEGA', releaseDate: '2022-02-17',
    description: 'Масштабная стратегия в мире Warhammer Fantasy: пошаговая кампания и эпичные тактические битвы.',
    genres: ['strategy'], platforms: ['pc'], color: '1a5276',
  },
  {
    slug: 'helldivers-2', title: 'Helldivers 2', price: 2799, discountPercent: 0,
    developer: 'Arrowhead', publisher: 'PlayStation', releaseDate: '2024-02-08',
    description: 'Кооперативный шутер от третьего лица: распространяйте управляемую демократию по галактике.',
    genres: ['shooter', 'action'], platforms: ['pc', 'ps5', 'xbox'], color: 'b03a2e',
  },
  {
    slug: 'hollow-knight-silksong', title: 'Hollow Knight: Silksong', price: 1299, discountPercent: 0,
    developer: 'Team Cherry', publisher: 'Team Cherry', releaseDate: '2025-09-04',
    description: 'Хорнет отправляется в королевство Фарлум. Метроидвания с ручной анимацией и жесткими боссами.',
    genres: ['indie', 'adventure'], platforms: ['pc', 'switch', 'ps5', 'xbox'], color: '6c3483',
  },
  {
    slug: 'red-dead-redemption-2', title: 'Red Dead Redemption 2', price: 3299, discountPercent: 60,
    developer: 'Rockstar Games', publisher: 'Rockstar Games', releaseDate: '2019-11-05',
    description: 'Эпопея о Диком Западе: Артур Морган и банда ван дер Линде на закате эпохи.',
    genres: ['action', 'adventure'], platforms: ['pc', 'ps5', 'xbox'], color: '922b21',
  },
  {
    slug: 'civilization-7', title: 'Civilization VII', price: 4999, discountPercent: 15,
    developer: 'Firaxis', publisher: '2K', releaseDate: '2025-02-11',
    description: 'Новая эпоха легендарной серии пошаговых стратегий: ведите цивилизацию от древности до будущего.',
    genres: ['strategy'], platforms: ['pc', 'ps5', 'xbox', 'switch'], color: '1f618d',
  },
  {
    slug: 'astro-bot', title: 'Astro Bot', price: 4599, discountPercent: 10,
    developer: 'Team Asobi', publisher: 'PlayStation', releaseDate: '2024-09-06',
    description: 'Платформер-праздник о герое-роботе, спасающем ботов-пассажиров по галактике PlayStation.',
    genres: ['adventure'], platforms: ['ps5'], color: '117a65',
  },
];

async function seed() {
  await sequelize.authenticate();
  await sequelize.sync();

  if ((await Game.count()) > 0) {
    console.log('База уже наполнена, сидер пропущен');
    return;
  }

  const genreMap = {};
  for (const [name, slug] of GENRES) {
    genreMap[slug] = await Genre.create({ name, slug });
  }
  const platformMap = {};
  for (const [name, slug] of PLATFORMS) {
    platformMap[slug] = await Platform.create({ name, slug });
  }

  for (const g of GAMES) {
    const game = await Game.create({
      slug: g.slug,
      title: g.title,
      description: g.description,
      price: g.price,
      discountPercent: g.discountPercent,
      coverUrl: cover(g.title, g.color),
      screenshots: [1, 2, 3].map((n) => shot(g.title, n, g.color)),
      releaseDate: g.releaseDate,
      developer: g.developer,
      publisher: g.publisher,
    });
    await game.setGenres(g.genres.map((s) => genreMap[s].id));
    await game.setPlatforms(g.platforms.map((s) => platformMap[s].id));
  }

  await User.create({
    email: 'admin@gamestore.local',
    username: 'admin',
    passwordHash: await hashPassword('Admin1234'),
    role: 'admin',
  });
  await User.create({
    email: 'user@gamestore.local',
    username: 'demo_user',
    passwordHash: await hashPassword('User1234'),
    role: 'user',
  });

  console.log(`Готово: ${GAMES.length} игр, ${GENRES.length} жанров, ${PLATFORMS.length} платформ, 2 пользователя`);
  console.log('Админ: admin@gamestore.local / Admin1234');
  console.log('Пользователь: user@gamestore.local / User1234');
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Ошибка сидера:', err);
    process.exit(1);
  });
