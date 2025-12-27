# Инструкция по экспорту и импорту Docker образа

## Экспорт образа в файл

### Способ 1: Использование скрипта (Windows)

Запустите скрипт:
```bash
cd knowledge_base
export_image.bat
```

Скрипт автоматически найдет образ и сохранит его в файл.

### Способ 2: Ручная команда

1. **Сначала соберите образ:**
   ```bash
   cd knowledge_base
   docker-compose build
   ```

2. **Найдите имя образа:**
   ```bash
   docker images
   ```
   Обычно имя будет: `knowledge-base-knowledge-base:latest` или похожее

3. **Сохраните образ в файл:**
   ```bash
   docker save -o knowledge-base-image.tar knowledge-base-knowledge-base:latest
   ```
   
   Или с указанием полного пути:
   ```bash
   docker save -o "E:\Рабочий стол\Практика\knowledge-base-image.tar" knowledge-base-knowledge-base:latest
   ```

### Способ 3: Сохранение с сжатием (рекомендуется для больших образов)

```bash
docker save knowledge-base-knowledge-base:latest | gzip > knowledge-base-image.tar.gz
```

## Импорт образа на другом компьютере

### Загрузка образа из файла:

```bash
docker load -i knowledge-base-image.tar
```

Или для сжатого файла:
```bash
gunzip -c knowledge-base-image.tar.gz | docker load
```

### После загрузки образа:

1. **Скопируйте проект на другой компьютер:**
   - Папка `knowledge_base` со всеми файлами
   - Файл с образом `knowledge-base-image.tar`

2. **Загрузите образ:**
   ```bash
   cd knowledge_base
   docker load -i ../knowledge-base-image.tar
   ```

3. **Запустите контейнер:**
   ```bash
   docker-compose up -d
   ```

## Альтернативный способ: Docker Hub

Если у вас есть аккаунт на Docker Hub, можно загрузить образ туда:

### 1. Войдите в Docker Hub:
```bash
docker login
```

### 2. Создайте тег для образа:
```bash
docker tag knowledge-base-knowledge-base:latest ваш-логин/knowledge-base:latest
```

### 3. Загрузите образ:
```bash
docker push ваш-логин/knowledge-base:latest
```

### 4. На другом компьютере скачайте образ:
```bash
docker pull ваш-логин/knowledge-base:latest
```

## Размер файла

Обычно образ занимает:
- Без сжатия: 200-500 МБ
- Со сжатием: 100-200 МБ

Размер зависит от установленных зависимостей Node.js.

## Полезные команды

### Просмотр списка образов:
```bash
docker images
```

### Просмотр размера образа:
```bash
docker images knowledge-base-knowledge-base:latest
```

### Удаление образа:
```bash
docker rmi knowledge-base-knowledge-base:latest
```

### Проверка загруженного образа:
```bash
docker images | findstr knowledge-base
```

