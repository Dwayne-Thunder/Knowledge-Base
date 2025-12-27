FROM node:24-slim

# Устанавливаем инструменты для компиляции нативных модулей
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Устанавливаем рабочую директорию
WORKDIR /app

# Копируем package.json и package-lock.json (если есть)
COPY package*.json ./

# Устанавливаем зависимости
RUN npm install --production

# Копируем весь проект
COPY . .

# Создаем необходимые директории
RUN mkdir -p data static templates css js rdy_files

# Делаем start.sh исполняемым
COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Открываем порт
EXPOSE 5000

# Команда запуска
CMD ["/app/start.sh"]

