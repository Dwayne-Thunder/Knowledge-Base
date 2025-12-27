@echo off
chcp 65001 >nul
echo ========================================
echo Проверка Docker Desktop
echo ========================================
echo.

cd /d "%~dp0"

echo Проверка установки Docker...
docker --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo ❌ ОШИБКА: Docker не установлен!
    echo.
    echo Установите Docker Desktop:
    echo https://www.docker.com/products/docker-desktop
    echo.
    pause
    exit /b 1
)

echo ✅ Docker установлен
docker --version

echo.
echo Проверка запуска Docker Desktop...
docker info >nul 2>&1
if errorlevel 1 (
    echo.
    echo ❌ Docker Desktop не запущен!
    echo.
    echo Выполните следующие действия:
    echo 1. Откройте меню Пуск
    echo 2. Найдите "Docker Desktop"
    echo 3. Запустите приложение
    echo 4. Дождитесь полного запуска (иконка в трее)
    echo.
    echo Или попробуйте запустить через PowerShell:
    echo Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    echo.
    set /p start="Попробовать запустить Docker Desktop автоматически? (y/n): "
    if /i "%start%"=="y" (
        echo.
        echo Попытка запуска Docker Desktop...
        start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
        echo.
        echo Ожидание запуска Docker (30 секунд)...
        timeout /t 30 /nobreak >nul
        echo.
        echo Проверка снова...
        docker info >nul 2>&1
        if errorlevel 1 (
            echo ❌ Docker все еще не запущен. Запустите вручную.
        ) else (
            echo ✅ Docker Desktop запущен!
        )
    )
    pause
    exit /b 1
)

echo ✅ Docker Desktop запущен и работает!
echo.
echo Теперь вы можете собрать образ:
echo   docker-compose build
echo.
pause

