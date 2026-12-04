#!/bin/bash
# E2E-проверка API. Запуск: bash test-api.sh
API="http://localhost:4000/api/v1"
JAR=$(mktemp)
PASS=0; FAIL=0

check() { # $1 - описание, $2 - ожидание, $3 - факт
  if echo "$3" | grep -q "$2"; then PASS=$((PASS+1)); echo "  OK: $1";
  else FAIL=$((FAIL+1)); echo "  FAIL: $1 — ожидалось '$2', получено: $(echo "$3" | head -c 200)"; fi
}

extract() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).data.$1))"; }

echo "--- Публичный каталог ---"
R=$(curl -s "$API/games?genre=rpg&maxPrice=1000&sort=price_asc")
check "фильтр жанр+цена (только witcher-3 до 1000)" '"total":1' "$R"
R=$(curl -s "$API/games?search=witcher")
check "поиск по названию" '"total":1' "$R"
R=$(curl -s "$API/games/featured?type=discount&limit=2")
check "подборка скидок" 'witcher-3' "$R"
R=$(curl -s "$API/games/elden-ring")
check "карточка по slug, finalPrice" '"finalPrice":2449.3' "$R"
R=$(curl -s "$API/games/no-such-game")
check "404 на несуществующий slug" 'NOT_FOUND' "$R"
R=$(curl -s "$API/genres")
check "жанры" '"slug":"rpg"' "$R"
R=$(curl -s "$API/platforms")
check "платформы" '"slug":"pc"' "$R"

echo "--- Auth ---"
R=$(curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","username":"tester","password":"Passw0rd1"}')
check "регистрация" '"accessToken"' "$R"
TOKEN=$(echo "$R" | extract accessToken)
R=$(curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","username":"tester2","password":"Passw0rd1"}')
check "дубликат email -> 409" 'CONFLICT' "$R"
R=$(curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"bad","username":"ab","password":"123"}')
check "валидация -> 400" 'VALIDATION_ERROR' "$R"
R=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"wrong123"}')
check "неверный пароль -> 401" 'UNAUTHORIZED' "$R"
R=$(curl -s "$API/auth/me")
check "me без токена -> 401" 'UNAUTHORIZED' "$R"
R=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN")
check "me с токеном" '"username":"tester"' "$R"
R=$(curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/refresh")
check "refresh выдаёт новый access" '"accessToken"' "$R"
TOKEN=$(echo "$R" | extract accessToken)
check "refresh вернул user" '"username":"tester"' "$R"

echo "--- Корзина ---"
R=$(curl -s -X POST "$API/cart/items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":1}')
check "добавить в корзину, сумма" '"total":2449.3' "$R"
R=$(curl -s -X POST "$API/cart/items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":1}')
check "дубликат в корзине -> 409" 'CONFLICT' "$R"
R=$(curl -s -X POST "$API/cart/items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":5}')
check "вторая игра, сумма" '"total":4148.3' "$R"
R=$(curl -s -X DELETE "$API/cart/items/5" -H "Authorization: Bearer $TOKEN")
check "удаление из корзины" '"total":2449.3' "$R"

echo "--- Избранное ---"
R=$(curl -s -X POST "$API/wishlist" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":2}')
check "добавить в избранное" 'baldurs-gate-3' "$R"
R=$(curl -s -X POST "$API/wishlist" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":2}')
check "дубликат в избранном -> 409" 'CONFLICT' "$R"

echo "--- Отзывы (до покупки) ---"
R=$(curl -s -X POST "$API/games/1/reviews" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"rating":5,"text":"Отличная игра"}')
check "отзыв без покупки -> 403" 'FORBIDDEN' "$R"

echo "--- Заказ ---"
R=$(curl -s -X POST "$API/orders" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"paymentMethod":"card"}')
check "создание заказа" '"total":2449.3' "$R"
ORDER_ID=$(echo "$R" | extract id)
R=$(curl -s "$API/cart" -H "Authorization: Bearer $TOKEN")
check "корзина очищена" '"items":\[\]' "$R"
R=$(curl -s "$API/library" -H "Authorization: Bearer $TOKEN")
check "библиотека содержит игру" 'elden-ring' "$R"
R=$(curl -s "$API/orders/$ORDER_ID" -H "Authorization: Bearer $TOKEN")
check "детали заказа, снапшот цены" '"priceAtPurchase":2449.3' "$R"
R=$(curl -s -X POST "$API/cart/items" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gameId":1}')
check "купленную игру в корзину -> 409" 'CONFLICT' "$R"

echo "--- Отзывы (после покупки) ---"
R=$(curl -s -X POST "$API/games/1/reviews" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"rating":5,"text":"Шедевр"}')
check "отзыв создан" '"rating":5' "$R"
R=$(curl -s -X POST "$API/games/1/reviews" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"rating":4,"text":"Ещё один"}')
check "второй отзыв -> 409" 'CONFLICT' "$R"
R=$(curl -s "$API/games/elden-ring")
check "рейтинг игры пересчитан" '"rating":5' "$R"
R=$(curl -s "$API/games/1/reviews")
check "список отзывов игры" '"username":"tester"' "$R"

echo "--- Профиль ---"
R=$(curl -s -X PATCH "$API/users/me" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"username":"tester_pro"}')
check "обновление профиля" '"username":"tester_pro"' "$R"
R=$(curl -s -X PATCH "$API/users/me/password" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"currentPassword":"wrong","newPassword":"NewPass123"}')
check "смена пароля с неверным текущим -> 400" 'VALIDATION_ERROR' "$R"
R=$(curl -s -X PATCH "$API/users/me/password" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"currentPassword":"Passw0rd1","newPassword":"NewPass123"}')
check "смена пароля" 'Пароль изменён' "$R"
R=$(curl -s -b "$JAR" -X POST "$API/auth/refresh")
check "сессии отозваны после смены пароля" 'UNAUTHORIZED' "$R"
R=$(curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/login" -H 'Content-Type: application/json' -d '{"email":"test@example.com","password":"NewPass123"}')
check "вход с новым паролем" '"accessToken"' "$R"
TOKEN=$(echo "$R" | extract accessToken)

echo "--- Админ ---"
R=$(curl -s -X POST "$API/admin/games" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"title":"Test","price":100}')
check "юзер не админ -> 403" 'FORBIDDEN' "$R"
R=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' -d '{"email":"admin@gamestore.local","password":"Admin1234"}')
ADMIN_TOKEN=$(echo "$R" | extract accessToken)
R=$(curl -s -X POST "$API/admin/games" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Тестовая Игра","price":999,"discountPercent":10,"genreIds":[1],"platformIds":[1]}')
check "админ создаёт игру (slug из кириллицы)" 'testovaya-igra' "$R"
GAME_ID=$(echo "$R" | extract id)
R=$(curl -s -X PATCH "$API/admin/games/$GAME_ID" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"discountPercent":50}')
check "админ обновляет игру" '"discountPercent":50' "$R"
R=$(curl -s -X DELETE "$API/admin/games/$GAME_ID" -H "Authorization: Bearer $ADMIN_TOKEN")
check "админ удаляет игру" '"message"' "$R"
R=$(curl -s -X PATCH "$API/admin/orders/$ORDER_ID/status" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"status":"cancelled"}')
check "админ меняет статус заказа" '"status":"cancelled"' "$R"
R=$(curl -s "$API/library" -H "Authorization: Bearer $TOKEN")
check "библиотека пуста после отмены заказа" '"data":\[\]' "$R"

echo "--- Logout ---"
R=$(curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/logout")
check "logout" '"message"' "$R"
R=$(curl -s -b "$JAR" -X POST "$API/auth/refresh")
check "refresh после logout -> 401" 'UNAUTHORIZED' "$R"

rm -f "$JAR"
echo
echo "ИТОГ: $PASS пройдено, $FAIL провалено"
exit $FAIL
