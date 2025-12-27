@echo off
echo Перезапуск контейнера knowledge_base...
echo.

REM Проверяем, запущен ли Docker
docker ps >nul 2>&1
if errorlevel 1 (
    echo ОШИБКА: Docker Desktop не запущен!
    echo Пожалуйста, запустите Docker Desktop и попробуйте снова.
    pause
    exit /b 1
)

echo Остановка контейнера...
docker stop knowledge_base 2>nul

echo Запуск контейнера...
docker-compose up -d

echo.
echo Ожидание запуска сервера...
timeout /t 5 /nobreak >nul

echo Проверка статуса...
docker ps | findstr knowledge_base

echo.
echo Просмотр логов (последние 50 строк):
echo ========================================
docker logs --tail=50 knowledge_base

echo.
echo Готово! Сервер должен быть доступен на http://localhost:5000
pause

