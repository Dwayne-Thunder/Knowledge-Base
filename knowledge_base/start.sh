#!/bin/bash
# Скрипт запуска для Docker (Node.js)

echo "=== База знаний - Запуск (Node.js) ==="

# Проверяем наличие данных
if [ ! -f "/app/data/files.json" ]; then
    echo "Данные не найдены. Генерируем..."
    node /app/generateData.js
fi

# Запускаем Node.js сервер
echo "Запуск веб-сервера..."
exec node /app/server.js

