# Инструкция по сборке Docker образа

## ⚠️ Важно: Перед началом работы

**Docker Desktop должен быть запущен!**

Если вы видите ошибку:
```
error during connect: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.
```

Это означает, что Docker Desktop не запущен. Выполните следующие действия:

1. **Запустите Docker Desktop:**
   - Найдите "Docker Desktop" в меню Пуск
   - Или откройте приложение Docker Desktop
   - Дождитесь полного запуска (иконка Docker в системном трее должна быть активна)

2. **Проверьте, что Docker работает:**
   ```bash
   docker info
   ```
   Если команда выполняется без ошибок, Docker готов к работе.

3. **Если Docker Desktop не установлен:**
   - Скачайте с официального сайта: https://www.docker.com/products/docker-desktop
   - Установите и перезагрузите компьютер
   - Запустите Docker Desktop

---

## Способ 1: Использование Docker Compose (рекомендуется)

### Сборка образа и запуск контейнера:
```bash
cd knowledge_base
docker-compose up -d --build
```

### Только сборка образа без запуска:
```bash
cd knowledge_base
docker-compose build
```

### Пересборка образа (если были изменения):
```bash
cd knowledge_base
docker-compose build --no-cache
```

## Способ 2: Использование Docker напрямую

### Сборка образа:
```bash
cd knowledge_base
docker build -t knowledge-base:latest .
```

### Запуск контейнера:
```bash
docker run -d \
  --name knowledge_base \
  -p 5000:5000 \
  -v "$(pwd)/src_files:/app/src_files:ro" \
  -v "$(pwd)/data:/app/data" \
  -v "$(pwd)/static:/app/static" \
  -v "$(pwd)/templates:/app/templates" \
  -e NODE_ENV=production \
  -e PORT=5000 \
  --restart unless-stopped \
  knowledge-base:latest
```

## Полезные команды

### Просмотр логов:
```bash
docker-compose logs -f
# или
docker logs -f knowledge_base
```

### Остановка контейнера:
```bash
docker-compose down
# или
docker stop knowledge_base
```

### Удаление образа:
```bash
docker rmi knowledge-base:latest
```

### Просмотр списка образов:
```bash
docker images
```

### Просмотр запущенных контейнеров:
```bash
docker ps
```

## Проверка работы

После запуска контейнера откройте в браузере:
http://localhost:5000

Проверка здоровья контейнера:
```bash
curl http://localhost:5000/api/stats
```

